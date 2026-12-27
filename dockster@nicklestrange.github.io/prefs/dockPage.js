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
import {
    ALIGNED_ACROSS, ALIGNED_DOWN, CLICKS_IN_USE, CONTRAST_CHOICES, DISPLAY_CHOICES, DRAG_OFF,
    HIDE_ANIMATIONS, HIDE_MODES, HOTKEYS,
    POSITIONS, TOP_BAR_MODES,
} from './choices.js';
import {menuGroup, showAppsGroup} from './dockButtons.js';
import {appFoldersGroup, foldersGroup} from './folders.js';
import {comboRow, distanceRow, lockedBanner, sliderRow, switchRow, unlessLocked} from './rows.js';
import {pipGroup} from './pip.js';
import {popupsGroup} from './popups.js';
import {radialGroup} from './radial.js';
import {stacksGroup} from './stacks.js';
import {taskbarGroup} from './taskbar.js';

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

/**
 * How near a window may come, and how the dock goes and comes back: only those that count in the way of hiding chosen.
 */
function hideRows(settings) {
    const distance = distanceRow(settings, 'dodge-distance', _('Dodge distance'),
        _('How near a window may come before the dock gets out of its way, in pixels ' +
        '(the tiny dots your screen is made of). 0: only when it touches the dock.'));
    const time = (key, title, subtitle) => sliderRow(settings, key, title, subtitle,
        {lower: 0, upper: 2000, step: 50, marks: [200], format: ms => `${(ms / 1000).toFixed(2)} s`});
    const rows = [
        comboRow(settings, 'hide-animation', _('Hide animation'), _('How the dock goes out of sight and comes back.'),
            HIDE_ANIMATIONS),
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
    group.add(comboRow(settings, 'displays', _('Show the dock on'), _('Which of your screens have a dock.'),
        DISPLAY_CHOICES));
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
    const title = _('Alignment');
    const help = _('Where along that edge the dock is. A taskbar takes all of it.');
    const position = comboRow(settings, 'position', _('Position'),
        _('Which edge of the screen the dock is on.'), POSITIONS);
    const across = comboRow(settings, 'dock-alignment', title, help, ALIGNED_ACROSS);
    const down = comboRow(settings, 'dock-alignment', title, help, ALIGNED_DOWN);
    const free = new Adw.SwitchRow({title: _('Free-floating dock'),
        subtitle: _('Puts the dock wherever you like. Drag it by the dots at its start, or any other empty part. ' +
            'It remembers where you put it, on each display.')});
    free.connect('notify::active',
        () => free.active !== settings.get_boolean('dock-free') && setFree(settings, free.active));
    const upright = switchRow(settings, 'dock-upright', _('Upright'),
        _('The free-floating dock stands up, instead of lying down.'));
    const back = new Adw.ActionRow({title: _('Usual place'),
        subtitle: _('Puts the free-floating dock near the edge chosen above, in case you lost it.')});
    const button = new Gtk.Button({label: _('Put Back'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => settings.reset('dock-places'));
    back.add_suffix(button);
    const sync = () => {
        const isDock = !settings.get_boolean('taskbar');
        const floats = isFree(settings);
        const isSide = isUpright(settings.get_string('position'));
        position.sensitive = !floats;
        [[across, !isSide],
            [down, isSide]].forEach(([row, visible]) => row.set({visible, sensitive: isDock && !floats}));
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
    group.add(switchRow(settings, 'over-fullscreen', _('Over full-screen apps too'),
        _('Push the mouse against the dock’s edge to see it over a film, game or anything else that fills the whole screen. Off: it stays away there.')));
    const iconSize = new Adw.SpinRow({
        title: _('Icon size'),
        subtitle: _('How big the icons are. A higher number makes the icons, and the dock, bigger.'),
        adjustment: new Gtk.Adjustment({lower: 24, upper: 96, step_increment: 4}),
    });
    settings.bind('icon-size', iconSize, 'value', Gio.SettingsBindFlags.DEFAULT);
    group.add(iconSize);
    group.add(switchRow(settings, 'fit-icons', _('Shrink to fit'),
        _('Makes the icons smaller when there are too many for your screen, and larger again when there’s room. Off: some may not fit.')));
    for (const row of [
        switchRow(settings, 'floating', _('Float above the edge'),
            _('Leaves a small gap between the dock and the edge of the screen. Off: the dock touches the edge.')),
        switchRow(settings, 'stretch', _('Stretch when a window is maximised'),
            _('When a window fills the screen, the dock becomes a bar along the whole edge. It goes back when the window does.')),
    ]) {
        // else it has no edge, or all of it
        const sync = () => (row.sensitive = !settings.get_boolean('taskbar') && !settings.get_boolean('dock-free'));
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
    group.add(switchRow(settings, 'skinny-dock', _('Skinny dock'),
        _('Makes the dock as thin as it can be, hardly thicker than its icons, all at once. ' +
            'The taskbar has a switch of its own for this, further down.')));
    const slider = (key, title, subtitle, upper, mark) => sliderRow(settings, key, title, subtitle,
        {lower: 0, upper, step: 1, marks: [mark], format: px => `${Math.round(px)}`});
    group.add(slider('item-spacing', _('Between the icons'),
        _('The room between apps, the start menu, widgets and everything else.'), 60, 12));
    const sides = [['top', _('Above the icons'), _('The room above the icons.')],
        ['bottom', _('Below the icons'), _('The room below the icons.')],
        ['left', _('Left of the icons'), _('The room to the left of the first icon.')],
        ['right', _('Right of the icons'),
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
    [...keys, 'position', 'taskbar', 'skinny-dock',
        'skinny-taskbar'].forEach(key => settings.connect(`changed::${key}`, sync));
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
        _('How big the icons and widgets on your desktop are.'), {
            lower: 32,
            upper: 256,
            step: 8,
            marks: [64],
            format: px => `${Math.round(px)}`,
        }));
    return group;
}

function behaviourGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Behaviour'),
        description: _('What happens when you click an app on the dock or point at it.')});
    group.add(comboRow(settings, 'click-in-use', _('Clicking the app you’re using'),
        _('What a click on its icon does while you’re already in that app.'), CLICKS_IN_USE));
    group.add(switchRow(settings, 'show-labels', _('Names on hover'),
        _('Shows the name of an app, folder or button when you point at it. Off: no name appears.')));
    group.add(sliderRow(settings, 'hover-delay', _('Time before a name appears'),
        _('How long to rest the pointer on something first. For the pictures of an app’s windows, see Window previews and stacks.'),
        {lower: 0, upper: 2000, step: 50, format: ms => `${(ms / 1000).toFixed(2)} s`}));
    group.add(switchRow(settings, 'show-recent-files', _('Recent files in the menu'),
        _('Right-click an app to see the files you last opened with it, and open one again.')));
    group.add(tabsRow(settings));
    group.add(switchRow(settings, 'skip-overview', _('Go straight to the desktop'),
        _('When you log in, you see your desktop at once. Off: Dockster leaves it to GNOME, which may show all your windows and a search box first.')));
    return group;
}

/** For who can't see it well, or can't use a mouse. */
function accessGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Accessibility'),
        description: _('To use the dock without a mouse, press Ctrl+Alt+Tab until Dock is chosen. Then the arrow keys go from icon to icon, Enter opens one, the Menu key opens its menu, and Escape goes back. A screen reader says what you’re on.')});
    group.add(comboRow(settings, 'contrast', _('High contrast'),
        _('Makes the dock and all that opens from it black, with white edges and clear marks. Your own colours come back when it’s off.'),
        CONTRAST_CHOICES));
    return group;
}

/** When an app wants something from the user. */
function attentionGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Apps that need you'),
        description: _('Sometimes an app wants you to look at it, for example because it has a question or has finished something.')});
    group.add(switchRow(settings, 'attention-motion', _('Wiggle the icon'),
        _('The app’s icon wiggles now and then until you go to it. It stands still if animations are switched off in GNOME’s own settings.')));
    group.add(switchRow(settings, 'attention-reveal', _('Show a hidden dock'),
        _('If the dock is out of sight, it comes out for a moment so that you see which app it is.')));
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
    const row = new Adw.ActionRow({title: _('Restore default settings'),
        subtitle: _('Undoes all your changes on all pages. You’re asked first.')});
    const button = new Gtk.Button({
        label: _('Restore…'),
        valign: Gtk.Align.CENTER,
        css_classes: ['destructive-action'],
    });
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
    const page = new Adw.PreferencesPage({
        title: _('Dock'),
        icon_name: 'user-desktop-symbolic',
        banner: lockedBanner(settings),
    });
    for (const group of [languageGroup(settings), dockGroup(settings), spacingGroup(settings), taskbarGroup(settings),
        radialGroup(settings, window, HOTKEYS), pipGroup(settings, window, HOTKEYS),
        topBarGroup(settings), popupsGroup(settings), desktopGroup(settings),
        displaysGroup(settings), behaviourGroup(settings), accessGroup(settings), attentionGroup(settings),
        stacksGroup(settings),
        showAppsGroup(settings, window),
        appFoldersGroup(settings), foldersGroup(settings, window),
        menuGroup(settings, window), resetGroup(settings, window)])
        page.add(group);
    return page;
}
