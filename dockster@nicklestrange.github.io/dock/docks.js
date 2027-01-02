// SPDX-License-Identifier: GPL-2.0-or-later
//
// The docks: one on each display the settings choose. What there is only one of, however many docks: following what
// apps are busy with, their notifications and sounds, browsers' tabs, what is on the desktop, the sticky notes and mind
// maps, the effects of minimising, and standing in for GNOME's dash. Each dock has its own menus, previews and hiding,
// so what is opened on a display stays there.

import GLib from 'gi://GLib';

import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {flownOut, isStart, SHOW_APPS} from '../shared/layout.js';
import {splitDelays} from '../shared/modes.js';
import {dataFile} from '../shared/storage.js';
import {Backups} from './backups.js';
import {Assistive} from './assistive.js';
import {Attention} from './attention.js';
import {BrowserTabs} from './browserTabs.js';
import {ClipboardHistory} from './clipboardHistory.js';
import {forgetCovers} from './cover.js';
import {chosenDisplays, displays} from './displays.js';
import {Desktop} from './desktop.js';
import {Dock} from './dock.js';
import {settingChanged} from './dockSettings.js';
import {Drives} from './drives.js';
import {DragOff} from './dragOff.js';
import {Hotkeys} from './hotkeys.js';
import {LaunchMotion} from './launchMotion.js';
import {Listening} from './listening.js';
import {LookClock} from './lookClock.js';
import {OwnLooks} from './ownLooks.js';
import {Pets} from './pets.js';
import {openTool} from './ownWindow.js';
import {followOwnPictures} from './ownPictures.js';
import {Contrast} from './contrast.js';
import {Magnifier} from './magnifier.js';
import {MediaPlayers} from './mediaPlayers.js';
import {MindDesktop} from './mindDesktop.js';
import {MindMaps} from './mindMaps.js';
import {MinimizeEffects} from './minimize.js';
import {OpenCloseEffects} from './openClose.js';
import {Notices} from './notices.js';
import {OverviewDash} from './overviewDash.js';
import {OverviewEdge} from './overviewEdge.js';
import {PasswordStore} from './passwordStore.js';
import {PictureInPicture} from './pip.js';
import {PinnedMusic} from './pinnedMusic.js';
import {PopupPlaces} from './popupPlaces.js';
import {ProgressWatcher} from './progress.js';
import {RadialDock} from './radialDock.js';
import {Sounds} from './sounds.js';
import {StatusItems} from './statusItems.js';
import {ShellService} from './shellService.js';
import {StickyNotes} from './stickyNotes.js';
import {Quiet} from './quiet.js';
import {Screenshots} from './screenshot.js';
import {ClearDesktop} from './showDesktop.js';
import {Store} from './store.js';
import {SuperBrings} from './superBrings.js';
import {SuperApps} from './superApps.js';
import {SuperGnome} from './superGnome.js';
import {SuperLoading} from './superLoading.js';
import {SuperPanels} from './superPanels.js';
import {SuperTopBar} from './superTopBar.js';
import {SuperWidgets} from './superSign.js';
import {TopBar} from './topBar.js';
import {Weather} from './weather.js';
import {WindowGroups} from './windowGroups.js';

const SETTINGS = 'io.github.nicklestrange.dockster.Settings'; // also in tools/settings.js
const BADGE_SETTINGS = /^(show-)?(badges?|sound|media)\b/;

export class Docks {
    constructor(extension) {
        this.settings = extension.getSettings();
        this._extension = extension;
        splitDelays(this.settings);
        this._docks = new Map(); // display's index -> Dock
        this._windows = new Set(); // whose workspace is followed
        this.contrast = new Contrast(this.settings, () => this._syncContrast());
        this.progress = new ProgressWatcher(() => {
            this.all.forEach(dock => dock.syncProgress());
            this.desktop.sync();
            this.radial?.sync();
        });
        this.notices = new Notices(() => this._queueBadges()); // (and what else shows them)
        this.sounds = new Sounds(this.settings, () => {
            this._queueBadges();
            this.all.forEach(dock => dock.previews.syncVolume());
            this.pip?.syncControls();
        });
        this.players = new MediaPlayers(() => {
            this._queueBadges();
            this.all.forEach(dock => dock.previews.syncMedia());
            this.pip?.syncControls();
        });
        followOwnPictures(() => this._syncOwnPictures());
        this.drives = new Drives(this.settings, () => this.all.forEach(dock => dock.queueRedisplay()));
        this.windowGroups = new WindowGroups(this.settings, () => this.all.forEach(dock => dock.queueRedisplay()));
        this.assistive = new Assistive();
        this.browserTabs = new BrowserTabs(this.assistive);
        this.backups = new Backups(this);
        this.time = extension.time; // it goes on without the docks
        this.time.touched = () => this.backups.changed();
        this.notes = new Store(dataFile('notes.json'), {touched: () => this.backups.changed()});
        this._loadNotes();
        this.clipboard = new ClipboardHistory(this.settings);
        this.passwords = new PasswordStore(this.settings, this.clipboard, () => this.backups.changed());
        this.clearDesktop = new ClearDesktop();
        this.statusItems = new StatusItems();
        this.weather = new Weather(this.settings);
        this.screenshots = new Screenshots(this.settings);
        this.quiet = new Quiet(this);
        this.lookClock = new LookClock(this);
        this.superWidgets = new SuperWidgets(this);
        this.superPanels = new SuperPanels(this);
        this.superTopBar = new SuperTopBar(this);
        this.superGnome = new SuperGnome(this);
        this.superApps = new SuperApps(this);
        this.superBrings = new SuperBrings(this);
        this.superLoading = new SuperLoading(this);
        this.listening = new Listening(this);
        this.pets = new Pets(this);
        this.magnifier = new Magnifier(this);
        this.launchMotion = new LaunchMotion(this);
        this.dragOff = new DragOff(this);
        this.desktop = new Desktop(this);
        this.stickyNotes = new StickyNotes(this);
        this.mindMaps = new MindMaps(this);
        this.mindDesktop = new MindDesktop(this);
        this._service = new ShellService(this);
        this.overviewDash = new OverviewDash(this);
        this._overviewEdge = new OverviewEdge(this);
        this.minimizeEffect = new MinimizeEffects(this);
        this.openClose = new OpenCloseEffects(this.settings);

        Main.layoutManager.connectObject('monitors-changed', () => this._sync(), this);
        this.settings.connectObject(
            'changed::data-restored', () => this._reload(),
            'changed::displays', () => this._queueSync(),
            'changed::chosen-displays', () => this._queueSync(),
            'changed::show-apps-first', () => this._forgetShowApps(),
            'changed::taskbar-start', () => this._forgetStart(), this);
        this.settings.connectObject('changed', (_settings, key) => {
            if (BADGE_SETTINGS.test(key))
                this._queueBadges();
            if (key === 'taskbar' || key === 'taskbar-places' || key === 'dock-fly-out' || key.startsWith('show-'))
                this._followFlyOut();
        }, this);
        // For what only shows on some displays or workspaces.
        const moved = () => this._queueMoved();
        global.display.connectObject(
            'window-entered-monitor', moved,
            'window-created', (_display, window) => this._follow(window), this);
        global.workspace_manager.connectObject('active-workspace-changed', moved, 'notify::n-workspaces', moved, this);
        for (const window of global.display.list_all_windows())
            this._follow(window);
        this._followFlyOut();
        this._sync();
        this.ownLooks = new OwnLooks(this.settings, () => {
            this.all.forEach(dock => dock.refreshWidgets());
            this.desktop.refreshWidgets();
        });
        this.pip = new PictureInPicture(this);
        this.pinnedMusic = new PinnedMusic(this);
        this.radial = new RadialDock(this);
        this.hotkeys = new Hotkeys(this);
        this.attention = new Attention(this);
        this._topBar = new TopBar(this.settings, () => this.all.forEach(dock => dock.placement.syncPanel()));
        this.all.forEach(dock => dock.placement.syncPanel());
        this._popupPlaces = new PopupPlaces(this);
    }

    /** All that has colours of its own; what opens from the dock takes them as it opens. */
    _syncContrast() {
        for (const dock of this.all) {
            dock.previews.close();
            dock.skin?.load(); // (a super theme is set aside meanwhile)
            dock.look.makeBackdrop();
            dock.syncMarks();
            dock.refreshWidgets();
        }
        this.desktop.areas.forEach(area => area.onSettingChanged('desktop-panel-colour'));
        this.desktop.refreshWidgets();
        this.pinnedMusic.match();
        this.mindDesktop.match();
    }

    /** As if the settings for them had changed. */
    _syncOwnPictures() {
        for (const key of ['app-icons', 'show-apps-image', 'start-menu-icon']) {
            this.all.forEach(dock => settingChanged(dock, key));
            this.desktop.areas.forEach(area => area.onSettingChanged(key));
        }
    }

    /** connectors: of the displays with a dock, also of one whose dock is still to be made */
    _loadNotes() {
        this.notesRead = this.notes.load().catch(e => console.error(`dockster: can't read the notes: ${e.message}`));
    }

    /** A backup was put back, in the settings window. */
    _reload() {
        splitDelays(this.settings);
        this.notes.forget();
        this._loadNotes();
        this.time.alarms.store.forget();
        this.time.alarms.load();
        this.passwords.forget();
        this.clipboard.reload();
        this.ownLooks.reload();
    }

    get all() {
        return [...this._docks.values()];
    }

    /** The primary display's, or the first there is. */
    get main() {
        return this.on(Main.layoutManager.primaryIndex) ?? this.all[0];
    }

    on(index) {
        return this._docks.get(index) ?? null;
    }

    get topBar() {
        return this._topBar;
    }

    /**
     * Dockster's own settings window, or GNOME's if that can't be started. page: as in window/pages.js, such as a
     * widget's key; none: where it is
     */
    openSettings(page = null) {
        const open = global.display.list_all_windows()
            .find(window => window.get_wm_class() === SETTINGS && !window.get_transient_for());
        if (open && !page) {
            if (open.get_frame_rect().width) // (else it is still opening)
                Main.activateWindow(open);
            return;
        }
        try {
            openTool('settings', Config.PACKAGE_VERSION, ...page ? [page] : []);
            Main.overview.hide();
        } catch (e) {
            console.warn(`dockster: can't open its settings: ${e.message}`);
            this._extension.openPreferences();
        }
    }

    menuProviders() {
        return this._extension.menuProviders();
    }

    /** Not at once: a dock may go with the menu item that was just clicked. */
    _queueSync() {
        this._syncId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._syncId = 0;
            this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** A dock on each display there should be one on. */
    _sync() {
        this.connected = displays();
        const wanted = chosenDisplays(this.settings, this.connected, Main.layoutManager.primaryIndex);
        this.connectors = this.connected.filter(({index}) => wanted.includes(index)).map(({connector}) => connector);
        for (const [index, dock] of this._docks) {
            if (!wanted.includes(index)) {
                this._docks.delete(index);
                dock.destroy();
            }
        }
        for (const index of wanted) {
            const dock = this._docks.get(index);
            if (dock)
                dock.onDisplayChanged();
            else
                this._add(index);
        }
        this.desktop.syncDisplays();
        this.stickyNotes.place();
        this.mindDesktop.place();
        this.overviewDash.sync();
    }

    _add(index) {
        const dock = new Dock(this, index);
        this._docks.set(index, dock);
        dock.skin.load();
        // GNOME destroys actors directly at logout or shutdown, without turning the extension off.
        dock.connect('destroy', () => {
            if (this._docks.get(index) !== dock)
                return;
            this._docks.delete(index);
            if (!this._docks.size)
                this._stop();
        });
    }

    _forgetShowApps() {
        const order = this.settings.get_strv('dock-order');
        if (order.includes(SHOW_APPS))
            this.settings.set_strv('dock-order', order.filter(key => key !== SHOW_APPS));
    }

    /** The same for the taskbar's start menu and Show Apps. */
    _forgetStart() {
        const places = this.settings.get_value('taskbar-places').deepUnpack();
        const order = this.settings.get_strv('taskbar-order');
        if (places.some(([key]) => isStart(key)))
            this.settings.set_value('taskbar-places',
                new GLib.Variant('a(ss)', places.filter(([key]) => !isStart(key))));
        if (order.some(isStart))
            this.settings.set_strv('taskbar-order', order.filter(key => !isStart(key)));
    }

    /**
     * With only one widget left in it, the fly-out goes, and that one is back on the dock. (Not when it is the first.)
     */
    _followFlyOut() {
        const {settings} = this;
        const bar = settings.get_boolean('taskbar');
        const count = flownOut(settings, bar).length;
        const before = this._flown;
        this._flown = {bar, count};
        if (before?.bar === bar && before.count > 1 && count === 1) {
            this._flyOutId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { // (what changed it isn't done yet)
                this._flyOutId = 0;
                if (flownOut(settings, bar).length === 1 && settings.get_boolean('taskbar') === bar)
                    this.main?.arrangement.emptyFlyOut();
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _follow(window) {
        if (this._windows.has(window))
            return;
        this._windows.add(window);
        this.desktop.queuePlace();
        window.connectObject(
            'workspace-changed', () => this._queueMoved(),
            'notify::window-type', () => this.desktop.queuePlace(),
            'notify::minimized', () => this.minimizeEffect.tell(window),
            'unmanaged', () => {
                window.disconnectObject(this);
                this._windows.delete(window);
            }, this);
    }

    /** Whether anything depends on the display or the workspace. */
    get _divided() {
        return this.settings.get_boolean('isolate-displays') || this.settings.get_boolean('isolate-workspaces') ||
            this.settings.get_value('item-places').n_children() > 0;
    }

    /** What the badges on an icon say, for these apps together: {count, sound, media}, as in shared/badges.js. */
    badgesOf(apps) {
        const count = this.settings.get_boolean('show-badges')
            ? apps.reduce((sum, app) => sum + Math.max(this.notices.countFor(app), this.progress.countFor(app)), 0) : 0;
        return {
            count,
            sound: this.settings.get_boolean('show-sound') ? this.sounds.stateOf(apps) : null,
            media: this.settings.get_boolean('show-media') ? this.players.stateOf(apps) : null,
        };
    }

    _queueBadges() {
        this._badgesId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._badgesId = 0;
            this.all.forEach(dock => {
                dock.syncBadges();
                dock.previews.syncNotices();
                ['show-notifications', 'show-music'].forEach(key => dock.widgetFor(key)?.sync());
            });
            this.desktop.sync();
            this.radial?.sync();
            this.pinnedMusic?.sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    _queueMoved() {
        if (this._divided)
            this.all.forEach(dock => dock.queueRedisplay());
    }

    /** Everything that is going on or listened to. */
    _stop() {
        this.hotkeys.stop();
        this.attention.stop();
        this._topBar.stop();
        this._popupPlaces.stop();
        this.screenshots.stop();
        this.pip.stop();
        this.pinnedMusic.stop();
        this.radial.stop();
        this.dragOff.destroy();
        this.clearDesktop.stop();
        this._service.stop();
        this.mindDesktop.stop();
        this.stickyNotes.destroy();
        this.desktop.destroy();
        this.openClose.destroy();
        this.minimizeEffect.destroy(); // finishes any window still on its way in
        for (const source of [Main.layoutManager, this.settings, global.display, global.workspace_manager,
            ...this._windows])
            source.disconnectObject(this);
        this._windows.clear();
        for (const id of [this._syncId, this._flyOutId, this._badgesId]) {
            if (id)
                GLib.Source.remove(id);
        }
        this._syncId = this._flyOutId = this._badgesId = 0;
        this.overviewDash.stop();
        this.notices.stop();
        this.contrast.stop();
        this.listening.stop();
        this.magnifier.stop();
        this.sounds.stop();
        this.players.stop();
        forgetCovers();
        this.drives.stop();
        this.windowGroups.stop();
        this.progress.stop();
        this.assistive.stop();
        this.statusItems.stop();
        this.weather.stop();
        this.pets.stop();
        this.superWidgets.stop();
        this.superApps.stop();
        this.superGnome.stop();
        this.superTopBar.stop();
        this.superPanels.stop();
        this.superBrings.stop();
        this.superLoading.stop();
        this.lookClock.stop();
        this.quiet.stop();
        this.launchMotion.stop();
        this.time.touched = null;
        this.saved = Promise.all([this.notes, this.passwords, this.clipboard, this.mindMaps, this.ownLooks]
            .map(kept => kept.stop()));
        this.backups.stop();
    }

    destroy() {
        this._stop();
        const docks = this.all;
        this._docks.clear();
        docks.forEach(dock => dock.destroy());
        this.overviewDash.destroy();
        this._overviewEdge.destroy();
        this.screenshots.destroy();
        this.backups.destroy();
        this.superApps.reopening.destroy();
    }
}
