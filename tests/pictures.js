// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures of the settings window for the guide (`just pictures`): one for each page and each group of settings, named
// after them. Before that, the real prefs.js in a window like GNOME's: it must have the same settings.
// gjs -m pictures.js FOLDER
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
const {SettingsWindow} = await import(`file://${dir}/window/window.js`);
const {TOPICS} = await import(`file://${dir}/prefs/topics.js`);

/** All in it that is as wanted, from the top. */
const allIn = (top, isWanted) => {
    const found = [], todo = [top];
    for (let w = todo.shift(); w; w = todo.shift()) {
        if (isWanted(w))
            found.push(w);
        for (let c = w.get_first_child(); c; c = c.get_next_sibling())
            todo.push(c);
    }
    return found;
};
const firstIn = (top, isWanted) => allIn(top, isWanted)[0] ?? null;
const rowIn = (top, type, title) => firstIn(top, w => w instanceof type && (w.title ?? w.child?.label ?? w.label) === title);
const settle = (ms = 500) => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
const check = (isRight, what) => print(`${isRight ? 'PASS' : 'FAIL'} ${what}`);
const rowsOf = top => new Set(allIn(top, w => w instanceof Adw.PreferencesRow && w.title).map(w => w.title));

// ---- GNOME's window ----
const {default: Prefs} = await import(`file://${work}/prefs.js`);
const gnome = new Adw.PreferencesWindow({default_width: 700, default_height: 820});
const pages = [], add = gnome.add.bind(gnome);
gnome.add = page => {
    pages.push(page);
    add(page);
};
const prefs = new Prefs();
await prefs.fillPreferencesWindow(gnome);
gnome.present();
await settle(1000);
const unexplained = allIn(gnome, w => w instanceof Adw.ActionRow && !w.subtitle).filter(w => !(w.get_ancestor(Adw.ExpanderRow)));
check(!unexplained.length, `every setting is explained ${unexplained.map(w => w.title).join(', ')}`);
const button = firstIn(gnome, w => w instanceof Gtk.ToggleButton && w.icon_name === 'edit-find-symbolic');
button.active = true;
firstIn(gnome, w => w instanceof Gtk.SearchEntry).text = 'weather';
await settle(1500);
const result = firstIn(gnome, w => w instanceof Adw.ActionRow && w.get_mapped() && w.title === 'Weather look');
result?.get_ancestor(Gtk.ListBox).emit('row-activated', result); // as a click does
await settle();
check(result && gnome.visible_page.title === 'Widgets' && !button.active, 'the search of GNOME’s window finds a setting and goes to it');
const theirs = rowsOf(gnome);
gnome.close();

// ---- Dockster's own ----
const app = new Adw.Application({application_id: 'io.github.dockster.Pictures', flags: Gio.ApplicationFlags.NON_UNIQUE});
app.register(null);
const window = new SettingsWindow(app, prefs, () => prefs.getSettings(), '50.1');
await window.fill();
const {settings} = globalThis;
window.present();
await settle(6000); // (all pages are made meanwhile)
const ours = new Set([...window._pages.values()].flatMap(({page}) => [...rowsOf(page)]));
const missing = [...theirs].filter(title => !ours.has(title)), more = [...ours].filter(title => !theirs.has(title));
check(theirs.size > 200 && !missing.length && !more.length, `both windows have the same ${theirs.size} settings ${[...missing, '|', ...more].join(', ')}`);

/** highest: px, for what goes on and on */
function picture(widget, name, highest = Infinity) {
    const w = widget.get_width(), h = Math.min(highest, widget.get_height()), snapshot = new Gtk.Snapshot();
    new Gtk.WidgetPaintable({widget}).snapshot(snapshot, w, widget.get_height());
    const node = snapshot.to_node();
    if (!node) { // it is being drawn again right now
        GLib.MainContext.default().iteration(true);
        picture(widget, name, highest);
        return;
    }
    const file = `settings-${name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}`;
    window.get_renderer().render_texture(node, new Graphene.Rect().init(0, 0, w, h)).save_to_png(`/out/${file}.png`);
    print(`PASS ${file} ${w}x${h}`);
}
const shown = () => window._stack.visible_child;
const groups = () => allIn(shown(), w => w instanceof Adw.PreferencesGroup && w.get_mapped());
const group = title => groups().find(one => one.title === title);
const go = async id => {
    window.turnTo(id);
    shown().vadjustment.value = 0;
    await settle();
};
/** Of a page, so far down that this is at the top of what is seen. */
const scrollTo = async widget => {
    const [, {origin}] = widget.compute_bounds(shown().child);
    shown().vadjustment.value += origin.y - 12;
    await settle();
};

await settle();
picture(window, 'page home');
picture(allIn(shown(), w => w instanceof Adw.PreferencesGroup).find(one => rowIn(one, Adw.PreferencesRow, 'Language')), 'language');
for (const {id} of TOPICS) {
    await go(id);
    picture(window, `page ${id}`);
    if (id !== 'widgets')
        groups().filter(one => one.title).forEach(one => picture(one, one.title, one.title === 'Themes' ? 480 : Infinity));
    else
        picture(group('Alarms and stopwatch'), 'alarms and stopwatch');
}
window._search.text = 'weather';
await settle();
picture(window, 'search');
const entry = window._found.get_row_at_index(0)?.entry;
if (entry)
    window._goTo(entry);
await settle();
check(entry && window._shown === entry.page && !window._search.text, 'the search finds a setting and goes to it');

// Each widget's page: its settings and the first of its looks.
for (const id of [...window._pages.keys()].filter(key => key.startsWith('widget:'))) {
    await go(id);
    const all = shown().child.child.child, looks = firstIn(all, w => w instanceof Adw.ViewStack);
    let top = 0;
    for (let tries = 0; !top && tries < 40; tries++) { // (a page that is new takes a moment)
        window.queue_resize();
        await settle(100);
        top = looks.compute_point(all, new Graphene.Point({x: 0, y: 0}))[1].y;
    }
    check(top > 0, `the looks of ${id} are below its settings`);
    picture(all, firstIn(all, w => w instanceof Gtk.Label && w.has_css_class('page-title')).label, top + 260);
}

// All looks to choose from: one of the dock's, still and moving, and one of the desktop's.
await go('widget:show-analog-clock');
const moving = firstIn(shown(), w => w instanceof Adw.ViewStack);
await scrollTo(moving.get_parent());
picture(window, 'choose analogue clock look');
moving.visible_child_name = 'true';
Gtk.Settings.get_default().gtk_enable_animations = true;
await settle();
picture(window, 'choose analogue clock look animated');
Gtk.Settings.get_default().gtk_enable_animations = false;
await go('desktop');
rowIn(shown(), Adw.ActionRow, 'Weather on the desktop').activate();
await settle(1000);
picture(window, 'choose weather on the desktop');
window.visible_dialog.force_close();
await settle();

// The looks of super themes, for one widget and for all.
settings.set_boolean('super-themes', true);
await go('colours');
const wholeDesktop = firstIn(group('Super themes'), w => w instanceof Adw.ExpanderRow);
wholeDesktop.expanded = true;
await settle(600);
picture(group('Super themes'), 'super themes');
wholeDesktop.expanded = false;
await go('widget:show-weather');
const looks = firstIn(shown(), w => w instanceof Adw.ViewStack);
await scrollTo(looks.get_parent());
await settle(4000); // (the pictures are being made)
check(looks.visible_child_name === 'super', 'a widget that goes along with a super theme shows those looks first');
picture(window, 'choose super theme');
const lists = firstIn(looks.visible_child, w => w instanceof Gtk.FlowBox);
await scrollTo(looks.visible_child.get_last_child());
await settle(6000);
const drawn = [...looks.visible_child.get_last_child()].length;
check(lists && drawn > 9, 'a theme has many looks for a widget', drawn);
picture(window, 'choose super look');

// A look about the sound of the music offers to let it move.
await go('widget:show-music');
const musicLooks = firstIn(shown(), w => w instanceof Adw.ViewStack);
const offered = () => firstIn(window, w => w instanceof Gtk.Label && w.get_mapped() && w.label.startsWith('Let this look move'));
const choose = async name => {
    const child = firstIn(musicLooks.visible_child, w => w instanceof Gtk.FlowBoxChild && w.name === name);
    child?.activate();
    await settle(2500);
    return Boolean(child);
};
for (const page of ['false', 'super']) {
    musicLooks.visible_child_name = page;
    await settle(4000);
    check(await choose('equaliser') && offered(), `a look about the sound offers to turn it on (${page})`);
    if (page === 'super')
        picture(window, 'choose sound look');
    check(await choose('record') && !offered(), `one that isn't about it doesn't (${page})`);
}
await choose('equaliser');
firstIn(offered().get_ancestor(Adw.ToastOverlay), w => w instanceof Gtk.Button && w.get_mapped() && w.label === 'Turn On').emit('clicked');
check(settings.get_boolean('music-sound'), 'and the button turns it on');
['music-sound', 'music-look', 'super-widgets'].forEach(key => settings.reset(key));
await go('widgets');
await settle(6000);
picture(group('Super themes for widgets'), 'super themes for widgets');

// A theme that draws its widgets in several ways.
const styleRow = rowIn(group('Super themes for widgets'), Adw.ActionRow, 'Widget style'), isThere = [styleRow.visible];
settings.set_string('super-theme', 'afterglow');
await settle(1000);
isThere.push(styleRow.visible);
const styleMenu = firstIn(styleRow, w => w instanceof Gtk.DropDown), worn = () => settings.get_value('super-widgets').print(false);
check(isThere.join() === 'false,true' && styleMenu.model.get_n_items() === 3, 'the style of all widgets is offered if a theme has several');
styleMenu.selected = 2;
await settle();
check(worn() === "{'*': '/colour'}", 'and is for all of them', worn());
settings.set_value('super-widgets', new GLib.Variant('a{ss}', {'*': '/tiles', 'notes-look': '/colour'}));
await settle();
check(styleMenu.selected === 1, 'it follows the setting');
await settle(5000);
picture(group('Super themes for widgets'), 'widget style');
await go('widget:show-notes');
const noteLooks = firstIn(firstIn(shown(), w => w instanceof Adw.ViewStack).visible_child.get_last_child(), w => w.name === '');
noteLooks.activate();
await settle(1000);
check(worn().includes("'notes-look': '/'") && noteLooks.is_selected(), 'one widget can still have the usual look', worn());
picture(window, 'choose style of one');
['super-widgets', 'super-theme'].forEach(key => settings.reset(key));
await go('widgets');
settings.reset('super-themes');

// A widget on its way to the example of the dock.
await go('widgets');
settings.set_boolean('taskbar', false);
await settle();
const example = window._picture;
example.expect({key: 'show-analog-clock', look: null});
example._moveTo(example.get_width() * 0.56, 150);
await settle();
picture(window, 'drag');
example.expect(null);
settings.reset('taskbar');

// An update, as far as it can be.
settings.set_string('update-info', JSON.stringify({version: '9.9', size: 1900000, news: [['New widgets', 'They are lovely.']]}));
await go('home');
for (const [state, progress] of [['found', 0], ['downloading', 62], ['ready', 100], ['installed', 100], ['failed', 0]]) {
    settings.set_int('update-progress', progress);
    settings.set_string('update-state', state);
    await settle();
    picture(state === 'found' ? window : groups()[0], state === 'found' ? 'page update' : `update ${state}`);
}
settings.set_string('update-closed', '9.9');
await settle();
check(!firstIn(shown(), w => w instanceof Gtk.DrawingArea && w.get_mapped() && w.width_request === 92), 'a message about an update stays away once closed');
['info', 'state', 'progress', 'closed'].forEach(key => settings.reset(`update-${key}`));

// A look of one's own: made, kept, and there to choose.
await go('widget:show-digital-clock');
rowIn(shown(), Gtk.Button, 'Make your own').emit('clicked');
await settle(1000);
const maker = window.visible_dialog;
rowIn(maker, Adw.EntryRow, 'Name of the look').text = 'Blue tile';
rowIn(maker, Adw.SpinRow, 'Width').value = 2;
rowIn(maker, Adw.SwitchRow, 'Tile').active = true;
rowIn(rowIn(maker, Adw.ActionRow, 'Colour of the tile'), Gtk.ColorDialogButton).set_rgba(blue);
rowIn(maker, Adw.SpinRow, 'Size').value = 55;
rowIn(maker, Adw.SpinRow, 'How far down').value = 25;
rowIn(rowIn(maker, Adw.PreferencesGroup, 'Second text'), Gtk.DropDown).selected = 2;
await settle(1000);
picture(window, 'look maker');
firstIn(maker, w => w instanceof Gtk.ScrolledWindow && w.get_mapped()).vadjustment.value = 620;
await settle();
picture(window, 'look maker texts');
rowIn(maker, Gtk.Button, 'Save').emit('clicked');
await settle(1500);
await scrollTo(firstIn(shown(), w => w instanceof Adw.ViewStack).get_parent());
picture(window, 'choose own look');
check(settings.get_value('own-looks').deepUnpack()['digital-clock-look'] && !window.visible_dialog && rowIn(shown(), Gtk.Label, 'Blue tile'), 'a look of one’s own is kept and chosen');
settings.reset('own-looks');

// What else there is to set once a gradient, or the solid background, is chosen.
await go('colours');
settings.set_string('dock-fill', 'linear');
await settle();
picture(group('Dock colour'), 'gradient dock colour');
settings.reset('dock-fill');
settings.set_string('solid-when', 'near');
settings.set_string('solid-fill', 'other');
await settle();
picture(group('Background near windows'), 'background near windows');
// The start menu's icon, to choose from.
await go('widget:show-start-menu');
const expander = firstIn(shown(), w => w instanceof Adw.ExpanderRow && w.title === 'Icon');
expander.expanded = true;
await settle();
picture(expander, 'start icon');
// Widgets in the fly-out of a dock.
await go('menus');
settings.set_boolean('taskbar', false);
for (const key of ['notes', 'calendar', 'trash', 'cpu', 'memory'])
    settings.set_boolean(`show-${key}`, true);
settings.set_strv('dock-fly-out', ['widget:show-cpu', 'widget:show-memory']);
await settle();
firstIn(group('Widget fly-out'), w => w instanceof Adw.ExpanderRow).expanded = true;
await settle();
picture(group('Widget fly-out'), 'widget fly-out');
['calendar', 'trash', 'memory'].forEach(key => settings.reset(`show-${key}`));
// A dock at an edge, and one that floats freely.
await go('dock');
picture(group('Place'), 'place');
settings.set_boolean('dock-free', true);
await settle();
picture(group('Place'), 'free-floating dock');
settings.reset('dock-free');
// The taskbar's own settings, once it is one.
settings.set_boolean('taskbar', true);
for (const key of ['notes', 'workspaces', 'notifications', 'tray', 'digital-clock', 'cpu'])
    settings.set_boolean(`show-${key}`, true);
settings.set_value('taskbar-places', new GLib.Variant('a(ss)', [['widget:show-cpu', 'fly-out'], ['widget:show-notes', 'left']]));
settings.set_string('taskbar-apps', 'centre');
settings.set_string('notifications-at', 'bottom-right');
await settle();
firstIn(group('Taskbar'), w => w instanceof Adw.ExpanderRow).expanded = true;
await settle();
picture(group('Taskbar'), 'taskbar');
await go('notices');
picture(group('Notifications and pop-ups'), 'notifications and pop-ups');
// What only shows in some places.
await go('apps');
settings.set_strv('group-openers', ['org.gnome.Nautilus.desktop']);
settings.set_value('window-groups', new GLib.Variant('a{ss}', {'class:Previewer': 'org.gnome.Nautilus.desktop'}));
settings.set_strv('hidden-icons', ['org.gnome.Nautilus.desktop']);
settings.set_value('item-places', new GLib.Variant('a(sasai)', [['widget:show-cpu', [], [0, 1]], ['widget:show-notes', [], [1]]]));
await settle();
picture(group('Windows that belong together'), 'windows that belong together');
const places = groups().find(one => one.title.startsWith('Hidden on'));
firstIn(places, w => w instanceof Adw.ExpanderRow).expanded = true;
await settle();
picture(places, 'hidden places');
System.exit(0);
