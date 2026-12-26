// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for the dock itself: where it is, what is on it and what it does.

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {setBrowserAccess} from '../shared/accessibility.js';
import {restoreDefaults} from '../shared/defaults.js';
import {isFree, isUpright, setFree} from '../shared/dockPlace.js';
import {_, LANGUAGES} from '../shared/language.js';
import {MAX_MENU_APPS} from '../shared/limits.js';
import {appRow, chooseApp, FALLBACK_ICON, isOfKind} from './apps.js';
import {
    ALIGNED_ACROSS, ALIGNED_DOWN, DISPLAY_CHOICES, DRAG_OFF, DROP_ACTIONS, HIDE_ANIMATIONS, HIDE_MODES, HOTKEYS, POSITIONS, TOP_BAR_MODES,
} from './choices.js';
import {chooseImage} from './images.js';
import {comboRow, distanceRow, listRows, lockedBanner, removeButton, resetButton, sliderRow, switchRow, unlessLocked, withNow} from './rows.js';
import {pipGroup} from './pip.js';
import {popupsGroup} from './popups.js';
import {radialGroup} from './radial.js';
import {stacksGroup} from './stacks.js';
import {taskbarGroup} from './taskbar.js';

/** Show Apps: which end of the dock it is at, and its image (any image file, or GNOME's icon). */
function showAppsGroup(settings, window) {
    const key = 'show-apps-image';
    const group = new Adw.PreferencesGroup({title: _('Show Apps button'),
        description: _('The button on the dock that shows all your apps. Right-click it to lock, restart or shut down your PC.')});
    group.add(unlessLocked(settings, switchRow(settings, 'show-apps', _('Show the button'),
        _('Off: the button isn’t on the dock. Your apps are still a press of the Super (Windows) key away.'))));
    group.add(unlessLocked(settings, switchRow(settings, 'show-apps-first', _('On the left'),
        _('Puts the button first on the dock instead of last. If the dock is on a side of the screen, that’s at the top. ' +
            'A taskbar has a setting of its own for this.'))));

    const row = new Adw.ActionRow({title: _('Image')});
    const preview = new Gtk.Image({pixel_size: 32});
    row.add_prefix(preview);
    const reset = resetButton(settings, key, _('Use GNOME’s icon'));
    const choose = new Gtk.Button({label: _('Choose…'), valign: Gtk.Align.CENTER});
    choose.connect('clicked', () => chooseImage(window, _('Image for Show Apps'), uri => settings.set_string(key, uri)));
    row.add_suffix(reset);
    row.add_suffix(choose);
    row.activatable_widget = choose;
    const sync = () => {
        const uri = settings.get_string(key);
        const file = uri ? Gio.File.new_for_uri(uri) : null;
        const there = Boolean(file?.query_exists(null));
        if (there)
            preview.set_from_gicon(new Gio.FileIcon({file}));
        else
            preview.set_from_icon_name('view-app-grid-symbolic');
        row.subtitle = withNow(_('The picture on the button. You can use one of your own.'), !file ? _('GNOME’s icon')
            : there ? GLib.markup_escape_text(file.get_basename(), -1)
                : _('{name} (not found)', {name: GLib.markup_escape_text(file.get_basename(), -1)}));
        reset.visible = Boolean(file);
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    group.add(row);
    return group;
}

/** The dock's menu: its resource manager, and up to five apps of the user's own. */
function menuGroup(settings, window) {
    const key = 'menu-apps';
    const group = new Adw.PreferencesGroup({title: _('Dock menu'),
        description: _('The menu you get by right-clicking an empty part of the dock.')});
    group.add(appRow(settings, window, {
        key: 'resource-manager',
        title: _('Resource manager'),
        dialog: _('Resource Manager'),
        help: _('The app that shows how busy your computer is. It’s at the top of this menu, for when things feel slow.'),
        first: isOfKind('Monitor'),
    }));
    const own = new Adw.ActionRow({title: _('Your own apps')});
    const add = new Gtk.Button({label: _('Add App…'), valign: Gtk.Align.CENTER});
    add.connect('clicked', () => chooseApp(window, _('Add an App to the Menu'), null, app => {
        const ids = settings.get_strv(key);
        if (!ids.includes(app.get_id()) && ids.length < MAX_MENU_APPS)
            settings.set_strv(key, [...ids, app.get_id()]);
    }));
    own.add_suffix(add);
    own.activatable_widget = add;
    group.add(own);

    listRows(settings, key, group, () => {
        const ids = settings.get_strv(key), apps = Gio.AppInfo.get_all();
        const full = ids.length >= MAX_MENU_APPS;
        add.sensitive = !full;
        own.subtitle = _('Add up to five apps you’d like to open from this menu.') +
            (full ? `\n${_('That’s all five. Remove one to add another.')}` : ids.length ? `\n${_('Now: {count} of 5', {count: ids.length})}` : '');
        return ids.map(id => {
            const app = apps.find(a => a.get_id() === id);
            const row = new Adw.ActionRow({
                title: GLib.markup_escape_text(app?.get_display_name() ?? id, -1),
                subtitle: app ? _('In the dock’s menu') : _('Not installed any more, so the menu leaves it out'),
            });
            row.add_prefix(new Gtk.Image({gicon: app?.get_icon() ?? FALLBACK_ICON, pixel_size: 32}));
            row.add_suffix(removeButton(_('Remove from the menu'), () =>
                settings.set_strv(key, settings.get_strv(key).filter(other => other !== id))));
            return row;
        });
    });
    return group;
}

/** Folders: those pinned, each with a remove button; Add Folder… (any folder); items shown before scrolling. */
function foldersGroup(settings, window) {
    const group = new Adw.PreferencesGroup({
        title: _('Folders'),
        description: _('Folders you’ve put on the dock. Click one there to see what’s in it, without opening Files.'),
    });
    const add = new Gtk.Button({label: _('Add Folder…'), valign: Gtk.Align.CENTER, css_classes: ['flat']});
    add.connect('clicked', () => {
        const dialog = new Gtk.FileDialog({title: _('Add a Folder to the Dock'), modal: true});
        dialog.select_folder(window, null, (_d, res) => {
            let folder;
            try {
                folder = dialog.select_folder_finish(res);
            } catch {
                return; // cancelled
            }
            const pinned = settings.get_strv('folders');
            if (folder && !pinned.includes(folder.get_uri()))
                settings.set_strv('folders', [...pinned, folder.get_uri()]);
        });
    });
    group.set_header_suffix(unlessLocked(settings, add));

    const items = new Adw.SpinRow({
        title: _('Items shown before scrolling'),
        subtitle: _('How many files or apps you see at once when you click a folder on the dock. Scroll to see the rest.'),
        adjustment: new Gtk.Adjustment({lower: 1, upper: 60, step_increment: 1}),
    });
    settings.bind('folder-items', items, 'value', Gio.SettingsBindFlags.DEFAULT);
    group.add(items);
    group.add(comboRow(settings, 'drop-action', _('Dropping files on a folder'),
        _('Drag files from the Files app onto a folder on the dock to put them there. Hold Ctrl to copy or Shift to move, whatever you choose here.'),
        DROP_ACTIONS));

    listRows(settings, 'folders', group, () => {
        const uris = settings.get_strv('folders');
        if (!uris.length) {
            return [new Adw.ActionRow({title: _('No folders yet'),
                subtitle: _('Choose “Add Folder…” above to put one on the dock, such as Downloads.')})];
        }
        return uris.map(uri => {
            const file = Gio.File.new_for_uri(uri);
            const [title, subtitle] = [file.get_basename(), file.get_path() ?? uri].map(text => GLib.markup_escape_text(text, -1));
            const row = new Adw.ActionRow({title, subtitle});
            row.add_prefix(new Gtk.Image({icon_name: 'folder-symbolic'}));
            row.add_suffix(unlessLocked(settings, removeButton(_('Remove from Dock'), () =>
                settings.set_strv('folders', settings.get_strv('folders').filter(other => other !== uri)))));
            return row;
        });
    });
    return group;
}

/** App folders: each one's name, to change, and a button to take it apart. They are made on the dock. */
function appFoldersGroup(settings) {
    const key = 'app-groups';
    const group = new Adw.PreferencesGroup({title: _('App folders'),
        description: _('Several apps under one icon. To make one, drag an app on the dock onto the middle of another. ' +
            'Drag more apps onto it to add them.')});
    const read = () => settings.get_value(key).deepUnpack();
    const write = groups => settings.set_value(key, new GLib.Variant('a(ssas)', groups));
    listRows(settings, key, group, () => {
        const groups = read(), apps = Gio.AppInfo.get_all();
        if (!groups.length) {
            return [new Adw.ActionRow({title: _('No app folders yet'),
                subtitle: _('Once you’ve made one on the dock, you can rename or remove it here.')})];
        }
        return groups.map(([id, name, ids]) => {
            const names = ids.map(i => apps.find(a => a.get_id() === i)?.get_display_name()).filter(Boolean);
            const row = new Adw.EntryRow({
                title: _('Name of the folder with {names}', {names: GLib.markup_escape_text(names.join(', '), -1)}),
                text: name,
                show_apply_button: true,
            });
            row.add_prefix(new Gtk.Image({icon_name: 'view-grid-symbolic'}));
            row.connect('apply', () => {
                const text = row.text.trim();
                if (text)
                    write(read().map(g => g[0] === id ? [id, text, g[2]] : g));
                else
                    row.text = name;
            });
            row.add_suffix(unlessLocked(settings, removeButton(_('Remove the folder; its apps stay on the dock'), () =>
                write(read().filter(g => g[0] !== id)))));
            return row;
        });
    });
    return group;
}

/** GNOME's own bar. */
function topBarGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Top bar'),
        description: _('The bar at the top of the screen, with the clock. It belongs to GNOME, but the dock can do its work: ' +
            'see the clocks, system tray and notifications on the Widgets page.')});
    const distance = distanceRow(settings, 'top-bar-distance', _('Top bar dodge distance'),
        _('How near a window may come before the top bar goes, in pixels. ' +
        '0: only when it touches the bar.'));
    group.add(comboRow(settings, 'top-bar', _('Show the top bar'),
        _('While it’s hidden, push the mouse against the top of the screen to see it for a moment. ' +
        '“Never shown” leaves that out.'), TOP_BAR_MODES));
    group.add(distance);
    const sync = () => (distance.visible = settings.get_string('top-bar') === 'dodge');
    sync();
    settings.connect('changed::top-bar', sync);
    return group;
}

/** How near a window may come, and how the dock goes and comes back: only those that count in the way of hiding chosen. */
function hideRows(settings) {
    const distance = distanceRow(settings, 'dodge-distance', _('Dodge distance'),
        _('How near a window may come before the dock gets out of its way, in pixels ' +
        '(the tiny dots your screen is made of). 0: only when it touches the dock.'));
    const time = (key, title, subtitle) => sliderRow(settings, key, title, subtitle,
        {lower: 0, upper: 2000, step: 50, marks: [200], format: ms => `${(ms / 1000).toFixed(2)} s`});
    const rows = [
        comboRow(settings, 'hide-animation', _('Hide animation'), _('How the dock goes out of sight and comes back.'), HIDE_ANIMATIONS),
        time('hide-time', _('Time to hide'), _('How long the dock takes to go out of sight. Shorter is faster.')),
        time('show-time', _('Time to come back'), _('How long the dock takes to appear again. Shorter is faster.')),
    ];
    const sync = () => {
        const mode = settings.get_string('hide-mode');
        distance.visible = mode === 'dodge';
        rows.forEach(row => (row.visible = mode !== 'fixed'));
    };
    sync();
    settings.connect('changed::hide-mode', sync);
    return [distance, ...rows];
}

/** Which displays have a dock, and whether each display and workspace only shows its own windows. */
function displaysGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Displays and workspaces'),
        description: _('For when you use more than one screen, or spread your windows over several workspaces. ' +
            'To show an app, folder or widget on some of them only, right-click it on the dock and choose “Show On”.')});
    group.add(comboRow(settings, 'displays', _('Show the dock on'), _('Which of your screens have a dock.'), DISPLAY_CHOICES));
    const key = 'chosen-displays';
    const monitors = Gdk.Display.get_default().get_monitors();
    for (let i = 0; i < monitors.get_n_items(); i++) {
        const monitor = monitors.get_item(i), connector = monitor.get_connector();
        if (!connector) // it can't be told from others
            continue;
        const row = new Adw.SwitchRow({title: GLib.markup_escape_text(monitor.get_description() ?? connector, -1),
            subtitle: _('Have a dock on this display ({name}).', {name: connector})});
        const sync = () => {
            row.visible = settings.get_string('displays') === 'chosen';
            row.active = settings.get_strv(key).includes(connector);
        };
        sync();
        settings.connect('changed::displays', sync);
        settings.connect(`changed::${key}`, sync);
        row.connect('notify::active', () => {
            const others = settings.get_strv(key).filter(c => c !== connector);
            if (row.active !== settings.get_strv(key).includes(connector))
                settings.set_strv(key, row.active ? [...others, connector] : others);
        });
        group.add(row);
    }
    group.add(switchRow(settings, 'isolate-displays', _('Only windows of the same display'),
        _('Each dock shows only the open windows on its own screen. Off: every dock shows all of them.')));
    group.add(switchRow(settings, 'isolate-workspaces', _('Only windows of the same workspace'),
        _('The dock shows only the open windows of the workspace you’re on. Off: it shows those of all workspaces.')));
    return group;
}

/** Its edge, where along that, or free. */
function placeRows(settings) {
    const title = _('Alignment'), help = _('Where along that edge the dock is. A taskbar takes all of it.');
    const position = comboRow(settings, 'position', _('Position'), _('Which edge of the screen the dock is on.'), POSITIONS);
    const across = comboRow(settings, 'dock-alignment', title, help, ALIGNED_ACROSS), down = comboRow(settings, 'dock-alignment', title, help, ALIGNED_DOWN);
    const free = new Adw.SwitchRow({title: _('Free-floating dock'),
        subtitle: _('Puts the dock wherever you like. Drag it by the dots at its start, or any other empty part. ' +
            'It remembers where you put it, on each display.')});
    free.connect('notify::active', () => free.active !== settings.get_boolean('dock-free') && setFree(settings, free.active));
    const upright = switchRow(settings, 'dock-upright', _('Upright'), _('The free-floating dock stands up, instead of lying down.'));
    const back = new Adw.ActionRow({title: _('Usual place'), subtitle: _('Puts the free-floating dock near the edge chosen above, in case you lost it.')});
    const button = new Gtk.Button({label: _('Put Back'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => settings.reset('dock-places'));
    back.add_suffix(button);
    const sync = () => {
        const isDock = !settings.get_boolean('taskbar'), floats = isFree(settings), isSide = isUpright(settings.get_string('position'));
        position.sensitive = !floats;
        [[across, !isSide], [down, isSide]].forEach(([row, visible]) => row.set({visible, sensitive: isDock && !floats}));
        free.active = settings.get_boolean('dock-free');
        free.sensitive = isDock;
        upright.visible = back.visible = floats;
        button.sensitive = settings.get_value('dock-places').n_children() > 0;
    };
    sync();
    ['position', 'taskbar', 'dock-free', 'dock-places'].forEach(key => settings.connect(`changed::${key}`, sync));
    return [position, across, down, free, upright, back];
}

/** Where the dock is and what is on it. */
function dockGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Dock'),
        description: _('The dock is the bar with your apps. Changes here show at once.')});
    group.add(switchRow(settings, 'locked', _('Lock the dock'),
        _('Keeps everything as it is: apps, folders and widgets can’t be moved, added or removed, on the dock or on the desktop. ' +
        'They still open as usual. You can also right-click an empty part of the dock to lock or unlock it.')));
    placeRows(settings).forEach(row => group.add(row));
    group.add(comboRow(settings, 'hide-mode', _('Auto-hide'),
        _('Whether the dock goes out of sight to leave more room for your windows.'), HIDE_MODES));
    for (const row of hideRows(settings))
        group.add(row);
    const iconSize = new Adw.SpinRow({
        title: _('Icon size'),
        subtitle: _('How big the icons are. A higher number makes the icons, and the dock, bigger.'),
        adjustment: new Gtk.Adjustment({lower: 24, upper: 96, step_increment: 4}),
    });
    settings.bind('icon-size', iconSize, 'value', Gio.SettingsBindFlags.DEFAULT);
    group.add(iconSize);
    for (const row of [
        switchRow(settings, 'floating', _('Float above the edge'),
            _('Leaves a small gap between the dock and the edge of the screen. Off: the dock touches the edge.')),
        switchRow(settings, 'stretch', _('Stretch when a window is maximised'),
            _('When a window fills the screen, the dock becomes a bar along the whole edge. It goes back when the window does.')),
    ]) {
        const sync = () => (row.sensitive = !settings.get_boolean('taskbar') && !settings.get_boolean('dock-free')); // else it has no edge, or all of it
        sync();
        ['taskbar', 'dock-free'].forEach(key => settings.connect(`changed::${key}`, sync));
        group.add(row);
    }
    group.add(switchRow(settings, 'show-running', _('Show running apps that aren’t pinned'),
        _('Pinned apps are the ones you keep on the dock. On: other apps appear there too while they’re open.')));
    return group;
}

/** How much room there is round and between what is on the dock or taskbar. */
function spacingGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Size and spacing'),
        description: _('How much empty room there is on the dock or taskbar, in pixels (the tiny dots your screen is made of).')});
    group.add(switchRow(settings, 'skinny-dock', _('Skinny dock'), _('Makes the dock as thin as it can be, hardly thicker than its icons, all at once. ' +
        'The taskbar has a switch of its own for this, further down.')));
    const slider = (key, title, subtitle, upper, mark) => sliderRow(settings, key, title, subtitle,
        {lower: 0, upper, step: 1, marks: [mark], format: px => `${Math.round(px)}`});
    group.add(slider('item-spacing', _('Between the icons'), _('The room between apps, the start menu, widgets and everything else.'), 60, 12));
    const sides = [['top', _('Above the icons'), _('The room above the icons.')], ['bottom', _('Below the icons'), _('The room below the icons.')],
        ['left', _('Left of the icons'), _('The room to the left of the first icon.')], ['right', _('Right of the icons'),
            _('The room to the right of the last icon.')]]
        .map(([side, title, help]) => [side, help, slider(`padding-${side}`, title, help, 40, 6)]);
    sides.forEach(([, , row]) => group.add(row));
    const keys = ['item-spacing', ...sides.map(([side]) => `padding-${side}`)];
    const row = new Adw.ActionRow({title: _('Usual spacing'), subtitle: _('Puts these five back to how they were.')});
    const button = new Gtk.Button({label: _('Usual Spacing'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => keys.forEach(key => settings.reset(key)));
    row.add_suffix(button);
    group.add(row);
    // A skinny one has its own room above and below (or beside, on a side of the screen).
    const sync = () => {
        const isSide = ['left', 'right'].includes(settings.get_string('position'));
        const skinny = settings.get_boolean(settings.get_boolean('taskbar') ? 'skinny-taskbar' : 'skinny-dock');
        for (const [side, help, made] of sides) {
            made.sensitive = !(skinny && isSide === ['left', 'right'].includes(side));
            made.subtitle = made.sensitive ? help : `${help} ${_('It’s as small as it can be now, as it’s skinny.')}`;
        }
        button.sensitive = keys.some(key => settings.get_user_value(key));
    };
    sync();
    [...keys, 'position', 'taskbar', 'skinny-dock', 'skinny-taskbar'].forEach(key => settings.connect(`changed::${key}`, sync));
    return group;
}

/** Dragging things off the dock, and what is on the desktop. */
function desktopGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Desktop'),
        description: _('Drag an app, folder or widget off the dock to put it on your desktop, behind your windows. ' +
            'To take it away again, right-click it there or drag it back.')});
    group.add(unlessLocked(settings, comboRow(settings, 'drag-off', _('Dragging off the dock'),
        _('What happens when you drag something away from the dock and let go.'), DRAG_OFF)));
    group.add(sliderRow(settings, 'desktop-icon-size', _('Size on the desktop'),
        _('How big the icons and widgets on your desktop are.'), {lower: 32, upper: 256, step: 8, marks: [64], format: px => `${Math.round(px)}`}));
    return group;
}

function behaviourGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Behaviour'),
        description: _('What happens when you click an app on the dock or point at it.')});
    group.add(switchRow(settings, 'click-minimizes', _('Click to minimise'),
        _('Click the icon of the app you’re using to put its windows away. Click it again to bring them back.')));
    group.add(switchRow(settings, 'show-previews', _('Window previews on hover'),
        _('Rest the mouse pointer on an open app, or a folder of apps, to see small pictures of its windows. Click one to go to it.')));
    const size = sliderRow(settings, 'preview-size', _('Preview size'),
        _('How big those pictures are. 200% is twice the normal size. If they don’t all fit, they shrink.'),
        {lower: 50, upper: 250, step: 10, marks: [100]});
    settings.bind('show-previews', size, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(size);
    group.add(switchRow(settings, 'preview-focused-app', _('Previews for the focused app too'),
        _('Also show those pictures for the app you’re using right now. Off: only for your other open apps, and for stacks of windows.')));
    group.add(switchRow(settings, 'show-labels', _('Names on hover'),
        _('Shows the name of an app, folder or button when you point at it. Off: no name appears.')));
    group.add(sliderRow(settings, 'hover-delay', _('Hover delay'),
        _('How long to rest the pointer on an icon before its previews or name appear.'),
        {lower: 0, upper: 2000, step: 50, format: ms => `${(ms / 1000).toFixed(2)} s`}));
    group.add(tabsRow(settings));
    return group;
}

/** A browser's tabs in its menu: switched together with what browsers need for it (accessibility.js). */
function tabsRow(settings) {
    const row = new Adw.SwitchRow({
        title: _('Browser tabs in the menu'),
        subtitle: _('Right-click a browser on the dock to see its open tabs, and click one to go to it. ' +
            'Close the browser and open it again after turning this on.\n' +
            'Browsers only share their tabs through GNOME’s accessibility support, so that is turned on too. ' +
            'It may make some apps use a little more power. Nothing leaves your computer.'),
    });
    const sync = () => (row.active = settings.get_boolean('browser-tabs'));
    sync();
    settings.connect('changed::browser-tabs', sync);
    row.connect('notify::active', () => {
        if (row.active !== settings.get_boolean('browser-tabs'))
            setBrowserAccess(settings, 'browser-tabs', row.active);
    });
    return row;
}

/** Everything back to how the dock came. */
function resetGroup(settings, window) {
    const group = new Adw.PreferencesGroup({title: _('Start again'),
        description: _('If you’ve changed so much that you’d rather have the dock as it was when you installed it.')});
    const row = new Adw.ActionRow({title: _('Restore default settings'), subtitle: _('Undoes all your changes on all pages. You’re asked first.')});
    const button = new Gtk.Button({label: _('Restore…'), valign: Gtk.Align.CENTER, css_classes: ['destructive-action']});
    button.connect('clicked', () => askReset(settings, window));
    row.add_suffix(button);
    row.activatable_widget = button;
    group.add(row);
    return group;
}

function askReset(settings, window) {
    const keep = new Adw.SwitchRow({title: _('Keep my folders, app folders and what’s on the desktop'), active: true});
    const list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list']});
    list.append(keep);
    const dialog = new Adw.AlertDialog({
        heading: _('Restore default settings?'),
        body: _('Everything you’ve changed in Dockster goes back to how it was when you installed it. This can’t be undone. Your pinned apps stay.'),
        extra_child: list,
        default_response: 'cancel',
        close_response: 'cancel',
    });
    dialog.add_response('cancel', _('Cancel'));
    dialog.add_response('reset', _('Restore'));
    dialog.set_response_appearance('reset', Adw.ResponseAppearance.DESTRUCTIVE);
    dialog.connect('response::reset', () => restoreDefaults(settings, {keepFolders: keep.active}));
    dialog.present(window);
}

function languageGroup(settings) {
    const group = new Adw.PreferencesGroup();
    const row = comboRow(settings, 'language', _('Language'),
        _('The language of the dock and of this window. If your PC’s own isn’t in the list, that is British English.'),
        [['', _('Same as this PC')], ...LANGUAGES]);
    row.add_prefix(new Gtk.Image({icon_name: 'preferences-desktop-locale-symbolic'}));
    group.add(row);
    return group;
}

export function dockPage(settings, window) {
    const page = new Adw.PreferencesPage({title: _('Dock'), icon_name: 'user-desktop-symbolic', banner: lockedBanner(settings)});
    for (const group of [languageGroup(settings), dockGroup(settings), spacingGroup(settings), taskbarGroup(settings),
        radialGroup(settings, window, HOTKEYS), pipGroup(settings, window, HOTKEYS),
        topBarGroup(settings), popupsGroup(settings), desktopGroup(settings),
        displaysGroup(settings), behaviourGroup(settings), stacksGroup(settings), showAppsGroup(settings, window),
        appFoldersGroup(settings), foldersGroup(settings, window),
        menuGroup(settings, window), resetGroup(settings, window)])
        page.add(group);
    return page;
}
