// SPDX-License-Identifier: GPL-2.0-or-later
//
// Picture in picture: a window's video in a small picture over everything else, games that fill the screen too. It is
// opened from the app's menu, its preview or with a hotkey, and there is one at a time.
//
// The picture is the window itself as GNOME draws it, so it works with any app; the video in it is found by what moves
// (videoFinder.js). Where the user puts it, and how large, is remembered (`pip-place`).

import GLib from 'gi://GLib';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {MediaPlayers} from './mediaPlayers.js';
import {PipWindow} from './pipWindow.js';
import {scaleFactor} from './util.js';
import {VideoFinder} from './videoFinder.js';

const USUAL_WIDTH = 440; // px
const GAP = 12; // px from the dock
const SETTLE_MS = 400; // a window that changes its size does so many times

export class PictureInPicture {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._pip = null;
        this.players = new MediaPlayers(() => this._pip?.controls.sync());
        this._settings.connectObject('changed', (_settings, key) => {
            if (key.startsWith('pip-'))
                this._pip?.controls.sync();
        }, this);
        Main.layoutManager.connectObject('monitors-changed', () => this._pip?.put(this._place()), this);
    }

    /** The window it shows, or null. */
    get window() {
        return this._pip ? this._window : null;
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
        if (this._pip) {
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
            Main.notify('Nothing to show', 'Open a window with a video first, then try again.');
    }

    _windowOf(player) {
        const windows = player.app.get_windows().filter(window => !window.skip_taskbar);
        return windows.find(window => player.title && window.get_title()?.includes(player.title)) ?? windows[0];
    }

    open(window) {
        this.close();
        if (!window.get_compositor_private())
            return;
        const app = Shell.WindowTracker.get_default().get_window_app(window);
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
        global.compositor.disable_unredirect();
        window.connectObject(
            'unmanaged', () => this.close(),
            'size-changed', () => this._queueResized(), this);
        this._pip.put(this._place());
        this._size = this._sizeOfWindow;
        this._findVideo();
    }

    // ---- The sound ----

    /** What this window plays, if that can be told from the rest of what the app does. */
    _soundsOf(app, window) {
        const sounds = this._docks.sounds.allOf(app), title = this.players.for(app, window)?.title;
        const own = sounds.filter(sound => title && (sound.title.includes(title) || title.includes(sound.title)));
        return own.length ? own : sounds;
    }

    /** It may be louder now, or gone. */
    syncVolume() {
        this._pip?.controls.sync();
    }

    // ---- Only the video ----

    _findVideo() {
        this._finder?.stop();
        this._finder = null;
        if (!this._settings.get_boolean('pip-only-video'))
            return;
        this._finder = new VideoFinder(this._window, crop => {
            if (this._pip.userChose)
                this._finder.stop();
            else
                this._pip.showPart(crop);
        });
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
    _place() {
        const [connector, x, y, width] = this._settings.get_value('pip-place').deepUnpack();
        const at = this._docks.connected.find(display => display.connector === connector);
        const known = at && Main.layoutManager.monitors[at.index];
        if (known)
            return {x: known.x + x, y: known.y + y, width};
        const dock = this._docks.main, rect = dock?.placement.shownRect(), m = dock?.monitor ?? Main.layoutManager.primaryMonitor;
        const size = width || USUAL_WIDTH * scaleFactor(), height = size / this._pip.aspect, gap = GAP * scaleFactor();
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
        const m = Main.layoutManager.monitors[index], connector = this._docks.connected.find(display => display.index === index)?.connector ?? '';
        this._settings.set_value('pip-place', new GLib.Variant('(siii)', [connector, ...[x - m.x, y - m.y, width].map(Math.round)]));
    }

    close() {
        if (!this._pip)
            return;
        if (this._resizedId)
            GLib.Source.remove(this._resizedId);
        this._resizedId = 0;
        this._finder?.stop();
        this._finder = null;
        this._window.disconnectObject(this);
        this._window = null;
        global.compositor.enable_unredirect();
        const pip = this._pip;
        this._pip = null;
        pip.destroy();
        this._docks.sounds.keep(false);
    }

    stop() {
        this.close();
        this._settings.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        this.players.stop();
    }
}
