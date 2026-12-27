// SPDX-License-Identifier: GPL-2.0-or-later
//
// Picture in picture: a window's video in a small picture over everything else, games that fill the screen too. It is
// opened from the app's menu, its preview or with a hotkey, and there is one at a time.
//
// A browser is asked to take the video out of its page itself (browserVideo.js), and its window for that is looked
// after (videoWindow.js), also when the user opened it there. For anything else the picture is the app's window as
// GNOME draws it, so it works with any app; the video in it is where the browser says (videoFollower.js), or what moves
// (videoFinder.js). Where the user puts it, and how large, is remembered (`pip-place`).

import GLib from 'gi://GLib';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {desktopInterface, isAccessible} from '../shared/accessibility.js';
import {_} from '../shared/language.js';
import {isVideoTitle} from '../shared/videoTitles.js';
import {isBrowser} from './browserTabs.js';
import {BrowserVideo} from './browserVideo.js';
import {PipWindow} from './pipWindow.js';
import {setPlaced} from './reading.js';
import {scaleFactor} from './util.js';
import {VideoFinder} from './videoFinder.js';
import {VideoFollower} from './videoFollower.js';
import {VideoWindow} from './videoWindow.js';

const USUAL_WIDTH = 440; // px
const GAP = 12; // px from the dock
const SETTLE_MS = 400; // a window that changes its size does so many times
const COMES_MS = 2500; // the browser's window, once it has been asked

const appOf = window => Shell.WindowTracker.get_default().get_window_app(window);

export class PictureInPicture {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._pip = null;
        this._own = null; // the browser's window: a VideoWindow
        this._video = new BrowserVideo(docks.assistive);
        this._desktop = desktopInterface();
        this._settings.connectObject('changed', (_settings, key) => {
            if (key.startsWith('pip-'))
                this._pip?.controls.sync();
            if (key === 'pip-from-browser')
                this._syncOwn();
        }, this);
        Main.layoutManager.connectObject('monitors-changed', () => {
            this._pip?.put(this._place(this._pip.aspect));
            this._own?.put();
        }, this);
        // (a window has no title yet as it is made)
        global.display.connectObject('window-created', (_display, window) => {
            window.connectObject('notify::title', () => this._lookAt(window), this);
            this._lookAt(window);
        }, this);
        this._syncOwn();
    }

    /** The window it shows, or null. */
    get window() {
        return this._pip ? this._window : this._own ? this._source : null;
    }

    /** What plays, for all of the dock (docks.js). */
    get players() {
        return this._docks.players;
    }

    get actor() {
        return this._pip;
    }

    /** Whether an app plays anything: then its menu has it. */
    plays(app) {
        return this.players.of(app).length > 0 || this._docks.sounds.playedBy(app).length > 0;
    }

    toggle(window) {
        if (this.window === window)
            this.close();
        else
            this.open(window);
    }

    /** By hotkey: the window in use if its app plays something, else one that does, else the one in use after all. */
    toggleAny() {
        if (this.window || this._own) {
            this.close();
            return;
        }
        const focus = global.display.focus_window, tracker = Shell.WindowTracker.get_default();
        const app = focus && tracker.get_window_app(focus);
        const playing = this.players.all.filter(player => player.playing);
        const other = playing.map(player => this._windowOf(player)).find(Boolean);
        const window = app && playing.some(player => player.app.get_id() === app.get_id()) ? focus : other ?? focus;
        if (window && !window.skip_taskbar)
            this.open(window);
        else
            Main.notify(_('Nothing to show'), _('Open a window with a video first, then try again.'));
    }

    _windowOf(player) {
        const windows = player.app.get_windows().filter(window => !window.skip_taskbar);
        return windows.find(window => player.title && window.get_title()?.includes(player.title)) ?? windows[0];
    }

    /** The browser's own, if it has one for this window; else the picture. */
    open(window) {
        this.close();
        if (!this._canAsk(window)) {
            this._show(window);
            return;
        }
        const asked = this._asked = {window};
        this._video.toggle(window).catch(() => false).then(could => {
            if (this._asked !== asked)
                return;
            if (!could) {
                this._asked = null;
                this._show(window);
                return;
            }
            asked.id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, COMES_MS, () => {
                asked.id = 0;
                this._stopAsking();
                this._show(window);
                return GLib.SOURCE_REMOVE;
            });
        });
    }

    _show(window) {
        if (!window.get_compositor_private())
            return;
        const app = appOf(window);
        this._window = window;
        this._docks.sounds.keep(true);
        this._pip = new PipWindow(window, this._settings, {
            does: {
                back: () => {
                    this.close();
                    Main.activateWindow(window);
                },
                close: () => this.close(),
            },
            player: () => app && this.players.for(app, window),
            sounds: () => app ? this._soundsOf(app, window) : [],
            moved: rect => this._remember(rect),
        });
        // Over everything, also a full screen: GNOME would leave those to draw straight on the display.
        Main.layoutManager.addTopChrome(this._pip);
        setPlaced(this._pip);
        global.compositor.disable_unredirect();
        window.connectObject(
            'unmanaged', () => this.close(),
            'size-changed', () => this._queueResized(), this);
        this._pip.put(this._place(this._pip.aspect));
        this._size = this._sizeOfWindow;
        this._findVideo();
    }

    // ---- The browser's own window ----

    _asks(window) {
        const app = appOf(window);
        return this._settings.get_boolean('pip-from-browser') && app && isBrowser(app);
    }

    /** Browsers only answer while GNOME says that assistive tools are in use. */
    _canAsk(window) {
        return this._asks(window) && isAccessible(this._desktop);
    }

    _stopAsking() {
        if (this._asked?.id)
            GLib.Source.remove(this._asked.id);
        this._asked = null;
    }

    /** Any of its windows may turn out to be the one with the video, also when the user had the browser open it. */
    _lookAt(window) {
        if (this._own || !isVideoTitle(window.get_title()) || !this._asks(window))
            return;
        window.disconnectObject(this);
        const source = this._asked?.window ??
            appOf(window).get_windows().find(other => other !== window && !other.skip_taskbar);
        this._stopAsking();
        this._endPicture();
        this._source = source ?? null;
        this._own = new VideoWindow(window, {
            place: aspect => this._place(aspect),
            moved: rect => this._remember(rect),
            closed: () => (this._own = this._source = null),
        });
    }

    _letGo() {
        const own = this._own;
        this._own = this._source = null;
        own?.letGo();
    }

    /** There may be one already, or it is to be left alone from now on. */
    _syncOwn() {
        if (!this._settings.get_boolean('pip-from-browser'))
            this._letGo();
        for (const window of global.display.list_all_windows())
            this._lookAt(window);
    }

    /** The browser puts the video back on its page, where it plays on; closing the window may pause it. */
    _closeOwn() {
        const {_own: {window}, _source: source} = this;
        const close = () => {
            if (this._own?.window === window)
                window.delete(global.get_current_time());
        };
        if (source && this._canAsk(source))
            this._video.toggle(source).then(could => could || close(), close);
        else
            close();
    }

    // ---- The sound ----

    /** What this window plays, if that can be told from the rest of what the app does. */
    _soundsOf(app, window) {
        const sounds = this._docks.sounds.allOf(app), title = this.players.for(app, window)?.title;
        const own = sounds.filter(sound => title && (sound.title.includes(title) || title.includes(sound.title)));
        return own.length ? own : sounds;
    }

    /** What plays may be louder now, paused, or gone. */
    syncControls() {
        this._pip?.controls.sync();
    }

    // ---- Only the video ----

    _findVideo() {
        this._stopFinding();
        if (!this._settings.get_boolean('pip-only-video'))
            return;
        this._finder = new VideoFinder(this._window, crop => {
            if (this._pip.userChose)
                this._finder.stop();
            else
                this._pip.showPart(crop);
        });
        if (!this._canAsk(this._window))
            return;
        this._follower = new VideoFollower(this._video, this._window, box => {
            this._finder?.stop(); // it knows better
            this._finder = null;
            if (this._pip.userChose)
                this._stopFinding();
            else
                this._pip.showPart(box);
        });
    }

    _stopFinding() {
        this._finder?.stop();
        this._follower?.stop();
        this._finder = this._follower = null;
    }

    get _sizeOfWindow() {
        const {width, height} = this._window.get_frame_rect();
        return `${width}x${height}`;
    }

    _queueResized() {
        this._pip.picture.queue_relayout();
        this._resizedId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
            this._resizedId = 0;
            if (this._size === this._sizeOfWindow)
                return GLib.SOURCE_REMOVE;
            this._size = this._sizeOfWindow;
            this._pip.userChose = false; // what was where is no longer so
            this._pip.showPart(null);
            this._findVideo();
            return GLib.SOURCE_REMOVE;
        });
    }

    // ---- Where it is ----

    /** Where the user left it; at first by the middle of the dock, clear of it. */
    _place(aspect) {
        const [connector, x, y, width] = this._settings.get_value('pip-place').deepUnpack();
        const at = this._docks.connected.find(display => display.connector === connector);
        const known = at && Main.layoutManager.monitors[at.index];
        if (known)
            return {x: known.x + x, y: known.y + y, width};
        const dock = this._docks.main;
        const rect = dock?.placement.shownRect();
        const m = dock?.monitor ?? Main.layoutManager.primaryMonitor;
        const size = width || USUAL_WIDTH * scaleFactor();
        const height = size / aspect;
        const gap = GAP * scaleFactor();
        const middle = {x: m.x + (m.width - size) / 2, y: m.y + (m.height - height) / 2, width: size};
        if (!rect)
            return {...middle, y: m.y + m.height - height - gap};
        return {...middle, ...{
            bottom: {y: rect.y - height - gap},
            top: {y: rect.y + rect.height + gap},
            left: {x: rect.x + rect.width + gap},
            right: {x: rect.x - size - gap},
        }[dock.position]};
    }

    _remember({x, y, width, height}) {
        const index = global.display.get_monitor_index_for_rect(new Mtk.Rectangle({x, y, width, height}));
        const m = Main.layoutManager.monitors[index];
        const connector = this._docks.connected.find(display => display.index === index)?.connector ?? '';
        this._settings.set_value('pip-place',
            new GLib.Variant('(siii)', [connector, ...[x - m.x, y - m.y, width].map(Math.round)]));
    }

    close() {
        this._stopAsking();
        if (this._own)
            this._closeOwn();
        this._endPicture();
    }

    _endPicture() {
        if (!this._pip)
            return;
        if (this._resizedId)
            GLib.Source.remove(this._resizedId);
        this._resizedId = 0;
        this._stopFinding();
        this._window.disconnectObject(this);
        this._window = null;
        global.compositor.enable_unredirect();
        const pip = this._pip;
        this._pip = null;
        pip.destroy();
        this._docks.sounds.keep(false);
    }

    stop() {
        this._stopAsking();
        this._endPicture();
        this._letGo();
        for (const window of global.display.list_all_windows())
            window.disconnectObject(this);
        global.display.disconnectObject(this);
        this._settings.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
    }
}
