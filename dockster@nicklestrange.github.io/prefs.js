// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dockster's settings window (Extensions app → Dockster → Settings).

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const MINIMIZE_EFFECTS = [
    ['black-hole', 'Black hole', 'the window is sucked into its icon, stretching into a thin, curling strand.'],
    ['magic-lamp', 'Magic lamp', 'the window is poured into its icon, like a genie going back into its lamp.'],
    ['scale', 'Scale', 'the window simply shrinks into its icon. The calmest one.'],
    ['spin', 'Spin', 'the window turns round while it shrinks into its icon.'],
    ['fold', 'Fold', 'the window folds up like a letter and slips into its icon.'],
    ['shatter', 'Shatter', 'the window breaks into pieces that fly into its icon.'],
    ['gnome', 'GNOME', 'the plain animation your computer comes with. The two settings below don’t change it.'],
];
const SEPARATORS = [
    ['line', 'Thin line', 'one fine line.'],
    ['faded', 'Faded line', 'a line that fades away at both ends.'],
    ['double', 'Double line', 'two fine lines side by side.'],
    ['bar', 'Short bar', 'a short, thick bar with round ends.'],
    ['dots', 'Dots', 'three small dots.'],
];
const INDICATORS = [
    ['dots', 'Dots', 'a small round dot for each window.'],
    ['squares', 'Squares', 'a small square for each window.'],
    ['diamonds', 'Diamonds', 'a small diamond for each window.'],
    ['rings', 'Rings', 'a small hollow dot for each window.'],
    ['dashes', 'Dashes', 'a short dash for each window.'],
    ['line', 'Line', 'one line, longer for the app you’re using.'],
    ['segments', 'Segments', 'a line as long as the icon, cut into a piece for each window.'],
    ['outline', 'Outline', 'a thin frame around the icon.'],
    ['highlight', 'Highlight', 'a coloured tile behind the icon.'],
    ['glow', 'Glow', 'a soft light shining from behind the icon.'],
];
const AROUND = ['outline', 'highlight', 'glow']; // these have no side
const SIDES = [
    ['bottom', 'Bottom', 'under the icon.'],
    ['top', 'Top', 'above the icon.'],
    ['left', 'Left', 'to the left of the icon.'],
    ['right', 'Right', 'to the right of the icon.'],
];
const INDICATOR_COLOURS = [
    ['app', 'Icon’s own', 'each app gets the main colour of its icon.'],
    ['custom', 'Your colour', 'the colour you pick below, for every app.'],
    ['off', 'Off', 'no colour: plain white, or dark grey if the dock is a light colour.'],
];
const DROP_ACTIONS = [
    ['ask', 'Ask each time', 'a small menu asks whether to move or copy them.'],
    ['move', 'Move', 'they go to the folder and leave the place they were in.'],
    ['copy', 'Copy', 'the folder gets a copy, and the originals stay where they are.'],
];
const MAX_MENU_APPS = 5; // as in menu.js
const POSITIONS = [
    ['bottom', 'Bottom', 'along the bottom of the screen.'],
    ['left', 'Left', 'down the left side of the screen.'],
    ['right', 'Right', 'down the right side of the screen.'],
];
const HIDE_MODES = [
    ['intellihide', 'Smart', 'the dock stays in view until a window needs the space.'],
    ['autohide', 'Always', 'the dock stays hidden until you push the mouse pointer against its edge of the screen.'],
    ['fixed', 'Never', 'the dock is always in view, and windows don’t cover it.'],
];

/** A list of choices. Under its title: what the setting is for, then what the choice made does. */
function comboRow(settings, key, title, help, choices) {
    // (Adw.ComboRow cuts its choice short beside a long explanation)
    const row = new Adw.ActionRow({title});
    const menu = new Gtk.DropDown({model: Gtk.StringList.new(choices.map(c => c[1])), valign: Gtk.Align.CENTER});
    row.add_suffix(menu);
    row.activatable_widget = menu;
    const sync = () => {
        menu.selected = Math.max(0, choices.findIndex(c => c[0] === settings.get_string(key)));
        const [, name, does] = choices[menu.selected];
        row.subtitle = `${help}\n${name}: ${does}`;
    };
    sync();
    menu.connect('notify::selected', () => settings.set_string(key, choices[menu.selected][0]));
    settings.connect(`changed::${key}`, sync);
    return row;
}

function switchRow(settings, key, title, subtitle) {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

function sliderRow(settings, key, title, subtitle, {lower, upper, step, marks = [],
    format = value => `${Math.round(value)}%`}) {
    const row = new Adw.ActionRow({title, subtitle});
    const scale = new Gtk.Scale({
        adjustment: new Gtk.Adjustment({lower, upper, step_increment: step, page_increment: step * 2}),
        draw_value: true,
        value_pos: Gtk.PositionType.RIGHT,
        digits: 0,
        width_request: 200,
        valign: Gtk.Align.CENTER,
    });
    scale.set_format_value_func((_s, value) => format(value));
    for (const mark of marks)
        scale.add_mark(mark, Gtk.PositionType.BOTTOM, null);
    settings.bind(key, scale.adjustment, 'value', Gio.SettingsBindFlags.DEFAULT);
    row.add_suffix(scale);
    row.activatable_widget = scale;
    return row;
}

/** A colour to choose, and a button back to the default. */
function colourRow(settings, key, title, subtitle) {
    const row = new Adw.ActionRow({title, subtitle});
    const reset = new Gtk.Button({icon_name: 'edit-undo-symbolic', valign: Gtk.Align.CENTER,
        tooltip_text: 'Use the default', css_classes: ['flat']});
    reset.connect('clicked', () => settings.reset(key));
    const button = new Gtk.ColorDialogButton({dialog: new Gtk.ColorDialog({title, with_alpha: false}),
        valign: Gtk.Align.CENTER});
    row.add_suffix(reset);
    row.add_suffix(button);
    row.activatable_widget = button;
    const hex = ({red, green, blue}) =>
        `#${[red, green, blue].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
    const sync = () => {
        const colour = new Gdk.RGBA();
        if (colour.parse(settings.get_string(key)) && hex(colour) !== hex(button.rgba))
            button.rgba = colour;
        reset.visible = settings.get_user_value(key) !== null;
    };
    sync();
    button.connect('notify::rgba', () => {
        if (hex(button.rgba) !== settings.get_string(key))
            settings.set_string(key, hex(button.rgba));
    });
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** Whether Blur my Shell is there and on, said under its switch. */
function blurSubtitle() {
    const help = 'Blur my Shell is a separate extension that gives things a frosted-glass look.';
    const id = 'blur-my-shell@aunetx';
    const installed = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()].some(dir =>
        GLib.file_test(GLib.build_filenamev([dir, 'gnome-shell', 'extensions', id]), GLib.FileTest.IS_DIR));
    if (!installed)
        return `${help} You don’t have it installed, so this does nothing for now.`;
    const on = new Gio.Settings({schema_id: 'org.gnome.shell'}).get_strv('enabled-extensions').includes(id);
    return on ? `${help} On: it blurs what’s behind the dock. Transparency then only counts if you’ve picked a dock colour, which goes over the blur.`
        : `${help} You have it, but it’s turned off, so this does nothing for now.`;
}

function appearanceGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Appearance', description: 'How the dock looks.'});
    group.add(colourRow(settings, 'dock-colour', 'Dock colour',
        'The colour of the dock’s background. Turn Transparency down to make it stronger.'));
    group.add(switchRow(settings, 'transparent', 'Transparent background',
        'Lets you see your wallpaper and windows through the dock. Off: the dock has a solid background.'));
    const level = sliderRow(settings, 'transparency', 'Transparency',
        'How see-through the dock is. 0% is solid; at 100% only the icons are left.', {lower: 0, upper: 100, step: 5});
    settings.bind('transparent', level, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(level);
    group.add(switchRow(settings, 'blur-my-shell', 'Blur my Shell', blurSubtitle()));
    group.add(sliderRow(settings, 'corner-roundness', 'Rounded corners',
        'How round the dock’s corners are. 0% is square; at 100% the ends are half circles.',
        {lower: 0, upper: 100, step: 5, marks: [50]}));
    group.add(switchRow(settings, 'separators', 'Separators',
        'Small dividers on the dock that keep your pinned apps, other open apps and folders apart.'));
    const style = comboRow(settings, 'separator-style', 'Separator style', 'What those dividers look like.', SEPARATORS);
    settings.bind('separators', style, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(style);
    group.add(switchRow(settings, 'icon-zoom', 'Zoom icons', 'Icons get bigger as you move the mouse pointer over them, like under a magnifying glass.'));
    const zoom = sliderRow(settings, 'icon-zoom-size', 'Zoom size',
        'How big an icon gets when you point at it. 200% is twice its normal size.', {lower: 110, upper: 250, step: 10});
    settings.bind('icon-zoom', zoom, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(zoom);
    return group;
}

/** The marks that show an app is open. */
function indicatorGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Running indicator',
        description: 'The marks on an icon that show the app is open, or busy with something.'});
    group.add(comboRow(settings, 'indicator-style', 'Style', 'What the marks look like.', INDICATORS));
    const side = comboRow(settings, 'indicator-side', 'Side of the icon',
        'Where the marks go. Outline, Highlight and Glow go all the way round, so they don’t use this.', SIDES);
    group.add(side);
    group.add(comboRow(settings, 'indicator-colour', 'Colour', 'What colour the marks are.', INDICATOR_COLOURS));
    const own = colourRow(settings, 'indicator-custom-colour', 'Your colour',
        'Used when Colour above is set to “Your colour”.');
    group.add(own);
    group.add(switchRow(settings, 'show-progress', 'Progress of tasks',
        'A bar under the icon fills up while an app is copying, downloading and so on. If the app doesn’t say how far it is, a light glides back and forth. Not every app reports this. It uses the colour above.'));
    const sync = () => {
        side.sensitive = !AROUND.includes(settings.get_string('indicator-style'));
        own.sensitive = settings.get_string('indicator-colour') === 'custom';
    };
    sync();
    settings.connect('changed::indicator-style', sync);
    settings.connect('changed::indicator-colour', sync);
    return group;
}

/** The minimise effect, and its speed and scale (which GNOME's own animation doesn't have). */
function effectsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Minimise effect',
        description: 'Minimising puts a window away without closing it. To try a change, minimise a window and bring it back.'});
    group.add(comboRow(settings, 'minimize-effect', 'Effect',
        'What a window looks like on its way to the dock. Coming back, it does the same in reverse.', MINIMIZE_EFFECTS));
    const rows = [
        sliderRow(settings, 'effect-speed', 'Animation speed',
            'How fast it plays. 100% is normal, 200% is twice as fast, 50% is half as fast.',
            {lower: 25, upper: 300, step: 5, marks: [100]}),
        sliderRow(settings, 'effect-scale', 'Animation scale',
            'How big and showy the movement is. 100% is normal; lower is calmer, higher is wilder.',
            {lower: 50, upper: 200, step: 5, marks: [100]}),
    ];
    const sync = () => rows.forEach(row => (row.sensitive = settings.get_string('minimize-effect') !== 'gnome'));
    settings.connect('changed::minimize-effect', sync);
    sync();
    rows.forEach(row => group.add(row));
    return group;
}

/** Show Apps: which end of the dock it is at, and its image (any image file, or GNOME's icon). */
function showAppsGroup(settings, window) {
    const key = 'show-apps-image';
    const group = new Adw.PreferencesGroup({title: 'Show Apps button',
        description: 'The button on the dock that shows all your apps. Right-click it to lock, restart or shut down your PC.'});
    group.add(switchRow(settings, 'show-apps-first', 'On the left',
        'Puts the button first on the dock instead of last. If the dock is on a side of the screen, that’s at the top.'));

    const row = new Adw.ActionRow({title: 'Image'});
    const preview = new Gtk.Image({pixel_size: 32});
    row.add_prefix(preview);
    const reset = new Gtk.Button({icon_name: 'edit-undo-symbolic', valign: Gtk.Align.CENTER,
        tooltip_text: 'Use GNOME’s icon', css_classes: ['flat']});
    reset.connect('clicked', () => settings.reset(key));
    const choose = new Gtk.Button({label: 'Choose…', valign: Gtk.Align.CENTER});
    choose.connect('clicked', () => {
        const images = new Gtk.FileFilter({name: 'Images'});
        images.add_mime_type('image/*');
        const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
        filters.append(images);
        const dialog = new Gtk.FileDialog({title: 'Image for Show Apps', modal: true, filters});
        dialog.open(window, null, (_d, res) => {
            try {
                const file = dialog.open_finish(res);
                if (file)
                    settings.set_string(key, file.get_uri());
            } catch {
                // cancelled
            }
        });
    });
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
        row.subtitle = `The picture on the button. You can use one of your own.\nNow: ${file ? `${GLib.markup_escape_text(file.get_basename(), -1)}${there ? '' : ' (not found)'}`
            : 'GNOME’s icon'}`;
        reset.visible = Boolean(file);
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    window.connect('close-request', () => settings.disconnect(id));
    group.add(row);
    return group;
}

const isMonitor = app => (app.get_categories?.() ?? '').split(';').includes('Monitor');

/** A searchable list of every app; calls back with the one picked. Apps for watching the system come first when that is
 * what is being chosen (current is given). */
function chooseApp(window, title, current, picked) {
    const apps = Gio.AppInfo.get_all().filter(a => a.should_show() && a.get_id());
    apps.sort((a, b) => (current ? isMonitor(b) - isMonitor(a) : 0) || a.get_display_name().localeCompare(b.get_display_name()));
    const dialog = new Adw.Dialog({title, content_width: 420, content_height: 560});
    const search = new Gtk.SearchEntry({placeholder_text: 'Search apps', hexpand: true});
    const list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list'],
        valign: Gtk.Align.START, margin_start: 12, margin_end: 12, margin_top: 6, margin_bottom: 12});
    for (const app of apps) {
        const row = new Adw.ActionRow({title: GLib.markup_escape_text(app.get_display_name(), -1), activatable: true});
        row.add_prefix(new Gtk.Image({gicon: app.get_icon(), pixel_size: 32}));
        if (app.get_id() === current)
            row.add_suffix(new Gtk.Image({icon_name: 'object-select-symbolic'}));
        row._app = app;
        list.append(row);
    }
    list.set_filter_func(row => row._app.get_display_name().toLowerCase().includes(search.text.trim().toLowerCase()));
    search.connect('search-changed', () => list.invalidate_filter());
    list.connect('row-activated', (_l, row) => {
        picked(row._app);
        dialog.close();
    });
    const view = new Adw.ToolbarView({
        content: new Gtk.ScrolledWindow({child: list, hscrollbar_policy: Gtk.PolicyType.NEVER, vexpand: true}),
    });
    view.add_top_bar(new Adw.HeaderBar());
    const bar = new Adw.Clamp({child: search, margin_start: 12, margin_end: 12, margin_bottom: 6});
    view.add_top_bar(bar);
    dialog.child = view;
    dialog.focus_widget = search;
    dialog.present(window);
    return dialog;
}

/** The app right-clicking an empty part of the dock offers for watching the system: any app. */
function resourceManagerRow(settings, window) {
    const key = 'resource-manager';
    const row = new Adw.ActionRow({title: 'Resource manager', activatable: true});
    const icon = new Gtk.Image({pixel_size: 32});
    row.add_prefix(icon);
    const reset = new Gtk.Button({icon_name: 'edit-undo-symbolic', valign: Gtk.Align.CENTER,
        tooltip_text: 'Use the default', css_classes: ['flat']});
    reset.connect('clicked', () => settings.reset(key));
    const change = new Gtk.Button({label: 'Change…', valign: Gtk.Align.CENTER});
    change.connect('clicked', () =>
        chooseApp(window, 'Resource Manager', settings.get_string(key), app => settings.set_string(key, app.get_id())));
    row.add_suffix(reset);
    row.add_suffix(change);
    row.activatable_widget = change;
    const sync = () => {
        const id = settings.get_string(key);
        const app = Gio.AppInfo.get_all().find(a => a.get_id() === id);
        const name = app ? app.get_display_name() : `${id} (not installed)`;
        row.subtitle = 'The app that shows how busy your computer is. It’s at the top of this menu, for when things feel slow.' +
            `\nNow: ${GLib.markup_escape_text(name, -1)}`;
        icon.set_from_gicon(app?.get_icon() ?? Gio.ThemedIcon.new('application-x-executable'));
        reset.visible = settings.get_user_value(key) !== null;
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    window.connect('close-request', () => settings.disconnect(id));
    return row;
}

/** The dock's menu: its resource manager, and up to five apps of the user's own. */
function menuGroup(settings, window) {
    const key = 'menu-apps';
    const group = new Adw.PreferencesGroup({title: 'Dock menu',
        description: 'The menu you get by right-clicking an empty part of the dock.'});
    group.add(resourceManagerRow(settings, window));
    const own = new Adw.ActionRow({title: 'Your own apps'});
    const add = new Gtk.Button({label: 'Add App…', valign: Gtk.Align.CENTER});
    add.connect('clicked', () => chooseApp(window, 'Add an App to the Menu', null, app => {
        const ids = settings.get_strv(key);
        if (!ids.includes(app.get_id()) && ids.length < MAX_MENU_APPS)
            settings.set_strv(key, [...ids, app.get_id()]);
    }));
    own.add_suffix(add);
    own.activatable_widget = add;
    group.add(own);

    let rows = [];
    const sync = () => {
        rows.forEach(row => group.remove(row));
        const ids = settings.get_strv(key);
        const apps = Gio.AppInfo.get_all();
        rows = ids.map(id => {
            const app = apps.find(a => a.get_id() === id);
            const row = new Adw.ActionRow({title: GLib.markup_escape_text(app?.get_display_name() ?? id, -1),
                subtitle: app ? 'In the dock’s menu' : 'Not installed any more, so the menu leaves it out'});
            row.add_prefix(new Gtk.Image({gicon: app?.get_icon() ?? Gio.ThemedIcon.new('application-x-executable'),
                pixel_size: 32}));
            const remove = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER,
                tooltip_text: 'Remove from the menu', css_classes: ['flat']});
            remove.connect('clicked', () => settings.set_strv(key, settings.get_strv(key).filter(i => i !== id)));
            row.add_suffix(remove);
            group.add(row);
            return row;
        });
        const full = ids.length >= MAX_MENU_APPS;
        add.sensitive = !full;
        own.subtitle = 'Add up to five apps you’d like to open from this menu.' +
            (full ? '\nThat’s all five. Remove one to add another.' : ids.length ? `\nNow: ${ids.length} of 5` : '');
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    window.connect('close-request', () => settings.disconnect(id));
    return group;
}

/** Folders: those pinned, each with a remove button; Add Folder… (any folder); items shown before scrolling. */
function foldersGroup(settings, window) {
    const group = new Adw.PreferencesGroup({
        title: 'Folders',
        description: 'Folders you’ve put on the dock. Click one there to see what’s in it, without opening Files.',
    });
    const add = new Gtk.Button({label: 'Add Folder…', valign: Gtk.Align.CENTER, css_classes: ['flat']});
    add.connect('clicked', () => {
        const dialog = new Gtk.FileDialog({title: 'Add a Folder to the Dock', modal: true});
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
    group.set_header_suffix(add);

    const items = new Adw.SpinRow({
        title: 'Items shown before scrolling',
        subtitle: 'How many files or apps you see at once when you click a folder on the dock. Scroll to see the rest.',
        adjustment: new Gtk.Adjustment({lower: 1, upper: 60, step_increment: 1}),
    });
    settings.bind('folder-items', items, 'value', Gio.SettingsBindFlags.DEFAULT);
    group.add(items);
    group.add(comboRow(settings, 'drop-action', 'Dropping files on a folder',
        'Drag files from the Files app onto a folder on the dock to put them there. Hold Ctrl to copy or Shift to move, whatever you choose here.',
        DROP_ACTIONS));

    let rows = [];
    const sync = () => {
        for (const row of rows)
            group.remove(row);
        rows = settings.get_strv('folders').map(uri => {
            const file = Gio.File.new_for_uri(uri);
            const row = new Adw.ActionRow({title: file.get_basename() ?? uri, subtitle: file.get_path() ?? uri});
            row.add_prefix(new Gtk.Image({icon_name: 'folder-symbolic'}));
            const remove = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER,
                tooltip_text: 'Remove from Dock', css_classes: ['flat']});
            remove.connect('clicked', () =>
                settings.set_strv('folders', settings.get_strv('folders').filter(u => u !== uri)));
            row.add_suffix(remove);
            group.add(row);
            return row;
        });
        if (!rows.length) {
            const row = new Adw.ActionRow({title: 'No folders yet',
                subtitle: 'Choose “Add Folder…” above to put one on the dock, such as Downloads.'});
            group.add(row);
            rows = [row];
        }
    };
    sync();
    const id = settings.connect('changed::folders', sync);
    window.connect('close-request', () => settings.disconnect(id));
    return group;
}

/** App folders: each one's name, to change, and a button to take it apart. They are made on the dock. */
function appFoldersGroup(settings, window) {
    const key = 'app-groups';
    const group = new Adw.PreferencesGroup({title: 'App folders',
        description: 'Several apps under one icon. To make one, drag an app on the dock onto the middle of another. ' +
            'Drag more apps onto it to add them.'});
    const read = () => settings.get_value(key).deepUnpack();
    const write = groups => settings.set_value(key, new GLib.Variant('a(ssas)', groups));
    let rows = [];
    const sync = () => {
        rows.forEach(row => group.remove(row));
        const apps = Gio.AppInfo.get_all();
        rows = read().map(([id, name, ids]) => {
            const names = ids.map(i => apps.find(a => a.get_id() === i)?.get_display_name()).filter(Boolean);
            const row = new Adw.EntryRow({title: `Name of the folder with ${GLib.markup_escape_text(names.join(', '), -1)}`,
                text: name, show_apply_button: true});
            row.add_prefix(new Gtk.Image({icon_name: 'view-grid-symbolic'}));
            row.connect('apply', () => {
                const text = row.text.trim();
                if (text)
                    write(read().map(g => g[0] === id ? [id, text, g[2]] : g));
                else
                    row.text = name;
            });
            const separate = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER,
                tooltip_text: 'Remove the folder; its apps stay on the dock', css_classes: ['flat']});
            separate.connect('clicked', () => write(read().filter(g => g[0] !== id)));
            row.add_suffix(separate);
            group.add(row);
            return row;
        });
        if (!rows.length) {
            rows = [new Adw.ActionRow({title: 'No app folders yet',
                subtitle: 'Once you’ve made one on the dock, you can rename or remove it here.'})];
            group.add(rows[0]);
        }
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    window.connect('close-request', () => settings.disconnect(id));
    return group;
}

export default class DockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();

        const look = new Adw.PreferencesGroup({title: 'Dock',
            description: 'The dock is the bar with your apps. Changes here show at once.'});
        look.add(comboRow(settings, 'position', 'Position', 'Which edge of the screen the dock is on.', POSITIONS));
        look.add(comboRow(settings, 'hide-mode', 'Auto-hide',
            'Whether the dock slides out of sight to leave more room for your windows.', HIDE_MODES));
        const iconSize = new Adw.SpinRow({
            title: 'Icon size',
            subtitle: 'How big the icons are. A higher number makes the icons, and the dock, bigger.',
            adjustment: new Gtk.Adjustment({lower: 24, upper: 96, step_increment: 4}),
        });
        settings.bind('icon-size', iconSize, 'value', Gio.SettingsBindFlags.DEFAULT);
        look.add(iconSize);
        look.add(switchRow(settings, 'floating', 'Float above the edge',
            'Leaves a small gap between the dock and the edge of the screen. Off: the dock touches the edge.'));
        look.add(switchRow(settings, 'stretch', 'Stretch when a window is maximised',
            'When a window fills the screen, the dock becomes a bar along the whole edge. It goes back when the window does.'));
        look.add(switchRow(settings, 'show-running', 'Show running apps that aren’t pinned',
            'Pinned apps are the ones you keep on the dock. On: other apps appear there too while they’re open.'));
        page.add(look);
        page.add(appearanceGroup(settings));
        page.add(indicatorGroup(settings));
        page.add(showAppsGroup(settings, window));

        page.add(effectsGroup(settings));

        const behaviour = new Adw.PreferencesGroup({title: 'Behaviour',
            description: 'What happens when you click an app on the dock or point at it.'});
        behaviour.add(switchRow(settings, 'click-minimizes', 'Click to minimise',
            'Click the icon of the app you’re using to put its windows away. Click it again to bring them back.'));
        behaviour.add(switchRow(settings, 'show-previews', 'Window previews on hover',
            'Rest the mouse pointer on an open app, or a folder of apps, to see small pictures of its windows. Click one to go to it.'));
        const size = sliderRow(settings, 'preview-size', 'Preview size',
            'How big those pictures are. 200% is twice the normal size. If they don’t all fit, they shrink.',
            {lower: 50, upper: 250, step: 10, marks: [100]});
        settings.bind('show-previews', size, 'sensitive', Gio.SettingsBindFlags.GET);
        behaviour.add(size);
        behaviour.add(switchRow(settings, 'preview-focused-app', 'Previews for the focused app too',
            'Also show those pictures for the app you’re using right now. Off: only for your other open apps.'));
        behaviour.add(switchRow(settings, 'show-labels', 'Names on hover',
            'Shows the name of an app, folder or button when you point at it. Off: no name appears.'));
        behaviour.add(sliderRow(settings, 'hover-delay', 'Hover delay',
            'How long to rest the pointer on an icon before its previews or name appear.',
            {lower: 0, upper: 2000, step: 50, format: ms => `${(ms / 1000).toFixed(2)} s`}));
        page.add(behaviour);

        page.add(appFoldersGroup(settings, window));
        page.add(foldersGroup(settings, window));

        page.add(menuGroup(settings, window));

        window.add(page);
    }
}
