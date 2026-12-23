// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures of the settings window for the guide (`just pictures`): the real prefs.js, in a window of its own, one
// picture for each group of settings. gjs -m pictures.js FOLDER
import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

const [dir] = System.programArgs;
const work = GLib.dir_make_tmp('prefs-XXXXXX');
// GNOME's own module for settings pages needs its Extensions app: this stand-in gives the page its settings.
GLib.file_set_contents(`${work}/base.js`, `
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
export class ExtensionPreferences {
    path = '${dir}';
    metadata = {};
    getSettings() {
        const source = Gio.SettingsSchemaSource.new_from_directory('${dir}/schemas',
            Gio.SettingsSchemaSource.get_default(), false);
        const settings = new Gio.Settings({settings_schema: source.lookup('org.gnome.shell.extensions.dockster', false)});
        // An app folder to show.
        const apps = Gio.AppInfo.get_all().filter(a => a.should_show()).map(a => a.get_id());
        const known = ['org.gnome.Nautilus.desktop', 'org.gnome.SystemMonitor.desktop'].filter(a => apps.includes(a));
        settings.set_value('app-groups', new GLib.Variant('a(ssas)', [['1', 'Tools', known]]));
        return settings;
    }
}
export const gettext = t => t;
`);
const [, bytes] = GLib.file_get_contents(`${dir}/prefs.js`);
const code = new TextDecoder().decode(bytes)
    .replace('resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js', `file://${work}/base.js`)
    .replaceAll(/from '\.\//g, `from 'file://${dir}/`);
GLib.file_set_contents(`${work}/prefs.js`, code);

const loop = new GLib.MainLoop(null, false);
Adw.init();
Gtk.Settings.get_default().gtk_enable_animations = false;  // (they stand still without a screen)
Adw.StyleManager.get_default().color_scheme = Adw.ColorScheme.FORCE_DARK;
const {default: Prefs} = await import(`file://${work}/prefs.js`);
const window = new Adw.PreferencesWindow({default_width: 700, default_height: 700});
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
GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1500, () => {
    // Every setting has an explanation.
    const unexplained = [];
    const walk = w => {
        if (w instanceof Adw.ActionRow && !w.subtitle)
            unexplained.push(w.title);
        for (let c = w.get_first_child(); c; c = c.get_next_sibling())
            walk(c);
    };
    walk(window);
    print(unexplained.length ? `FAIL not explained: ${unexplained.join(', ')}` : 'PASS every setting is explained');
    let n = 0;
    const shoot = () => {
        for (let group = find(window, Adw.PreferencesGroup); group; group = group.get_next_sibling()) {
            const [w, h] = [group.get_width(), group.get_height()];
            const snapshot = new Gtk.Snapshot();
            new Gtk.WidgetPaintable({widget: group}).snapshot(snapshot, w, h);
            const file = `dock-settings-${++n}`;
            window.get_renderer().render_texture(snapshot.to_node(), new Graphene.Rect().init(0, 0, w, h))
                .save_to_png(`/out/${file}.png`);
            print(`PASS ${file} ${w}x${h}`);
        }
    };
    shoot();
    // The page of widgets, once it is laid out.
    window.visible_page = pages[1];
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
        shoot();
        loop.quit();
        return GLib.SOURCE_REMOVE;
    });
    return GLib.SOURCE_REMOVE;
});
loop.run();
