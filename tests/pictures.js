// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures of the settings window for the guide (`just pictures`): the real prefs.js, in a window of its own, one
// picture for each page and each group of settings, named after them. gjs -m pictures.js FOLDER
import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

const [dir] = System.programArgs, blue = new Gdk.RGBA({red: 0.11, green: 0.44, blue: 0.85, alpha: 1});
const work = GLib.dir_make_tmp('prefs-XXXXXX');
// GNOME's own module for settings pages needs its Extensions app: this stand-in gives the page its settings.
GLib.file_set_contents(`${work}/base.js`, `
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
export class ExtensionPreferences {
    path = '${dir}';
    metadata = JSON.parse(new TextDecoder().decode(GLib.file_get_contents('${dir}/metadata.json')[1]));
    getSettings() {
        const source = Gio.SettingsSchemaSource.new_from_directory('${dir}/schemas',
            Gio.SettingsSchemaSource.get_default(), false);
        const settings = new Gio.Settings({settings_schema: source.lookup('org.gnome.shell.extensions.dockster', false)});
        // An app folder to show.
        const apps = Gio.AppInfo.get_all().filter(a => a.should_show()).map(a => a.get_id());
        const known = ['org.gnome.Nautilus.desktop', 'org.gnome.SystemMonitor.desktop'].filter(a => apps.includes(a));
        settings.set_value('app-groups', new GLib.Variant('a(ssas)', [['1', 'Tools', known]]));
        globalThis.settings = settings;
        return settings;
    }
}
export const gettext = t => t;
`);
GLib.file_set_contents(`${work}/config.js`, "export const PACKAGE_VERSION = '50.1';\n");
const [, bytes] = GLib.file_get_contents(`${dir}/prefs.js`);
const code = new TextDecoder().decode(bytes)
    .replace('resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js', `file://${work}/base.js`)
    .replace('resource:///org/gnome/Shell/Extensions/js/misc/config.js', `file://${work}/config.js`)
    .replaceAll(/(from |import\()'\.\//g, `$1'file://${dir}/`);
GLib.file_set_contents(`${work}/prefs.js`, code);

Adw.init();
Gtk.Settings.get_default().gtk_enable_animations = false;  // (they stand still without a screen)
Adw.StyleManager.get_default().color_scheme = Adw.ColorScheme.FORCE_DARK;
const {default: Prefs} = await import(`file://${work}/prefs.js`);
const window = new Adw.PreferencesWindow({default_width: 700, default_height: 820});
const pages = [];
const add = window.add.bind(window);
window.add = page => {
    pages.push(page);
    add(page);
};
await new Prefs().fillPreferencesWindow(window);
window.present();

const find = (widget, type) => {
    const todo = [widget];
    while (todo.length) {
        const w = todo.shift();
        if (w instanceof type && w.get_mapped())
            return w;
        for (let c = w.get_first_child(); c; c = c.get_next_sibling())
            todo.push(c);
    }
    return null;
};
/** The first thing in it that is as wanted. */
const firstIn = (top, isWanted) => {
    const todo = [top];
    for (let w = todo.shift(); w; w = todo.shift()) {
        if (isWanted(w))
            return w;
        for (let c = w.get_first_child(); c; c = c.get_next_sibling())
            todo.push(c);
    }
    return null;
};
const settle = () => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));

function picture(widget, name) {
    const [w, h] = [widget.get_width(), widget.get_height()];
    const snapshot = new Gtk.Snapshot();
    new Gtk.WidgetPaintable({widget}).snapshot(snapshot, w, h);
    const node = snapshot.to_node();
    if (!node) { // it is being drawn again right now
        GLib.MainContext.default().iteration(true);
        picture(widget, name);
        return;
    }
    const file = `settings-${name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}`;
    window.get_renderer().render_texture(node, new Graphene.Rect().init(0, 0, w, h)).save_to_png(`/out/${file}.png`);
    print(`PASS ${file} ${w}x${h}`);
}

function groups() {
    const all = [];
    for (let group = find(window, Adw.PreferencesGroup); group; group = group.get_next_sibling())
        if (group.get_mapped())
            all.push(group);
    return all;
}

await settle();
// Every setting has an explanation.
const unexplained = [];
const walk = w => {
    if (w instanceof Adw.ActionRow && !w.subtitle)
        unexplained.push(w.title);
    if (w instanceof Adw.ExpanderRow)
        return; // it explains what is in it
    for (let c = w.get_first_child(); c; c = c.get_next_sibling())
        walk(c);
};
walk(window);
print(unexplained.length ? `FAIL not explained: ${unexplained.join(', ')}` : 'PASS every setting is explained');

// The search finds a setting, and a click on it goes there.
const button = firstIn(window, w => w instanceof Gtk.ToggleButton && w.icon_name === 'edit-find-symbolic');
button.active = true;
firstIn(window, w => w instanceof Gtk.SearchEntry).text = 'weather';
await settle();
await settle();
picture(window, 'search');
const result = firstIn(window, w => w instanceof Adw.ActionRow && w.get_mapped() && w.title === 'Weather look');
result?.get_ancestor(Gtk.ListBox).emit('row-activated', result); // as a click does
await settle();
print(`${result && window.visible_page.title === 'Widgets' && !button.active ? 'PASS' : 'FAIL'} the search finds a setting and goes to it`);

for (const page of pages) {
    window.visible_page = page;
    await settle();
    picture(window, `page ${page.title}`);
    groups().filter(group => group.title).forEach(group => picture(group, group.title));
    if (page === pages[0])
        picture(groups()[0], 'language'); // (it has no title)
}
// All looks to choose from: one of the dock's and one of the desktop's.
window.visible_page = pages.find(page => page.title === 'Widgets');
await settle();
const rowNamed = title => firstIn(window, w => w instanceof Adw.ActionRow && w.title === title);
window.set_default_size(800, 1200);
for (const title of (GLib.getenv('DOCKSTER_LOOKS') ?? 'Analogue clock look,Weather on the desktop').split(',')) {
    rowNamed(title).activate();
    await settle();
    window.queue_draw();
    await settle();
    picture(window, `choose ${title}`);
    find(window.visible_dialog, Adw.ViewStack).visible_child_name = 'true';
    Gtk.Settings.get_default().gtk_enable_animations = true;
    await settle();
    picture(window, `choose ${title} animated`);
    Gtk.Settings.get_default().gtk_enable_animations = false;
    window.visible_dialog.force_close();
    await settle();
}
// An update, as far as it can be: at the top of the first page, and on the page About.
settings.set_string('update-info', JSON.stringify({version: '9.9', size: 1900000, news: [['New widgets', 'They are lovely.']]}));
for (const [state, progress] of [['found', 0], ['downloading', 62], ['ready', 100], ['installed', 100], ['failed', 0]]) {
    settings.set_int('update-progress', progress);
    settings.set_string('update-state', state);
    window.visible_page = pages[0];
    await settle();
    picture(state === 'found' ? window : groups()[0], state === 'found' ? 'page update' : `update ${state}`);
}
settings.set_string('update-closed', '9.9');
await settle();
const isShown = () => Boolean(firstIn(pages[0], w => w instanceof Gtk.DrawingArea && w.get_mapped() && w.width_request === 92));
print(`${isShown() ? 'FAIL' : 'PASS'} a message about an update stays away once closed`);
window.visible_page = pages.at(-1);
await settle();
picture(window, 'update about');
['info', 'state', 'progress', 'closed'].forEach(key => settings.reset(`update-${key}`));
await settle();
// A look of one's own: made, kept, and there to choose.
const rowIn = (top, type, title) => firstIn(top, w => w instanceof type && (w.title ?? w.child?.label ?? w.label) === title);
rowNamed('Digital clock look').activate();
await settle();
const looks = window.visible_dialog;
rowIn(looks, Gtk.Button, 'Make your own').emit('clicked');
await settle();
const maker = window.visible_dialog;
rowIn(maker, Adw.EntryRow, 'Name of the look').text = 'Blue tile';
rowIn(maker, Adw.SpinRow, 'Width').value = 2;
rowIn(maker, Adw.SwitchRow, 'Tile').active = true;
rowIn(rowIn(maker, Adw.ActionRow, 'Colour of the tile'), Gtk.ColorDialogButton).set_rgba(blue);
rowIn(maker, Adw.SpinRow, 'Size').value = 55;
rowIn(maker, Adw.SpinRow, 'How far down').value = 25;
rowIn(rowIn(maker, Adw.PreferencesGroup, 'Second text'), Gtk.DropDown).selected = 2;
await settle();
picture(window, 'look maker');
find(maker, Gtk.ScrolledWindow).vadjustment.value = 620;
await settle();
picture(window, 'look maker texts');
rowIn(maker, Gtk.Button, 'Save').emit('clicked');
await settle();
await settle();
window.queue_draw();
await settle();
picture(window, 'choose own look');
const kept = settings.get_value('own-looks').deepUnpack()['digital-clock-look'];
print(`${kept && window.visible_dialog === looks && rowIn(looks, Gtk.Label, 'Blue tile') ? 'PASS' : 'FAIL'} a look of one's own is kept and chosen`);
looks.force_close();
settings.reset('own-looks');
await settle();
window.set_default_size(700, 820);
await settle();
// What else there is to set once a gradient is chosen.
window.visible_page = pages[1];
settings.set_string('dock-fill', 'linear');
settings.set_string('indicator-colour', 'gradient');
await settle();
groups().filter(group => ['Appearance', 'Running indicator'].includes(group.title)).forEach(group => picture(group, `gradient ${group.title}`));
// The solid background, once it is on.
settings.reset('dock-fill');
settings.set_string('solid-when', 'near');
settings.set_string('solid-fill', 'other');
await settle();
picture(groups().find(group => group.title === 'Background near windows'), 'background near windows');
// The start menu's icon, to choose from.
window.visible_page = pages[2];
settings.set_boolean('show-start-menu', true);
await settle();
const startMenu = groups().find(group => group.title === 'Start menu');
const expander = find(startMenu, Adw.ExpanderRow);
expander.expanded = true;
await settle();
picture(expander, 'start icon');
// Widgets in the fly-out of a dock.
settings.set_boolean('taskbar', false);
for (const key of ['notes', 'calendar', 'trash', 'cpu', 'memory'])
    settings.set_boolean(`show-${key}`, true);
settings.set_strv('dock-fly-out', ['widget:show-cpu', 'widget:show-memory']);
await settle();
const flyOut = groups().find(group => group.title === 'Widget fly-out');
find(flyOut, Adw.ExpanderRow).expanded = true;
await settle();
picture(flyOut, 'widget fly-out');
['calendar', 'trash', 'memory'].forEach(key => settings.reset(`show-${key}`));
// A dock at an edge, and one that floats freely.
window.visible_page = pages[0];
settings.set_boolean('dock-free', true);
await settle();
picture(groups().find(group => group.title === 'Dock'), 'free-floating dock');
settings.reset('dock-free');
// The taskbar's own settings, once it is one.
window.visible_page = pages[0];
settings.set_boolean('taskbar', true);
for (const key of ['notes', 'workspaces', 'notifications', 'tray', 'digital-clock', 'cpu'])
    settings.set_boolean(`show-${key}`, true);
settings.set_value('taskbar-places', new GLib.Variant('a(ss)', [['widget:show-cpu', 'fly-out'], ['widget:show-notes', 'left']]));
settings.set_string('taskbar-apps', 'centre');
settings.set_string('notifications-at', 'bottom-right');
await settle();
const taskbar = groups().find(group => group.title === 'Taskbar');
const where = find(taskbar, Adw.ExpanderRow);
where.expanded = true;
await settle();
picture(taskbar, 'taskbar');
picture(groups().find(group => group.title === 'Notifications and pop-ups'), 'notifications and pop-ups');
// What only shows in some places.
window.visible_page = pages.find(page => page.title === 'Apps');
settings.set_strv('group-openers', ['org.gnome.Nautilus.desktop']);
settings.set_value('window-groups', new GLib.Variant('a{ss}', {'class:Previewer': 'org.gnome.Nautilus.desktop'}));
settings.set_strv('hidden-icons', ['org.gnome.Nautilus.desktop']);
settings.set_value('item-places', new GLib.Variant('a(sasai)', [['widget:show-cpu', [], [0, 1]], ['widget:show-notes', [], [1]]]));
await settle();
picture(groups().find(group => group.title === 'Windows that belong together'), 'windows that belong together');
const places = groups().find(group => group.title.startsWith('Hidden on'));
find(places, Adw.ExpanderRow).expanded = true;
await settle();
picture(places, 'hidden places');
System.exit(0);
