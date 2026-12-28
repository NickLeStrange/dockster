// SPDX-License-Identifier: GPL-2.0-or-later
//
// The window to draw on a screenshot in, with its bars, layers and the room around the picture (editor.sh runs it).
// gjs -m editor-test.js FOLDER
import Adw from 'gi://Adw?version=1';
import Cairo from 'cairo';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

const [dir] = System.programArgs;
const {Editor} = await import(`file://${dir}/tools/editorWindow.js`), {ownSettings} = await import(`file://${dir}/tools/ownSettings.js`);
const {beside} = await import(`file://${dir}/tools/around.js`);
let failed = 0;
const check = (name, ok, detail = '') => {
    failed += !ok;
    print(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -- ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};
const settle = (ms = 400) => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));

// ---- A picture ----
const [W, H] = [800, 460], surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, W, H), cr = new Cairo.Context(surface);
cr.setSourceRGB(0.93, 0.95, 0.98);
cr.paint();
for (const [colour, ...box] of [[[1, 1, 1], 60, 50, 680, 360], [[0.75, 0.82, 0.92], 60, 50, 680, 44], [[0.55, 0.75, 0.6], 90, 130, 240, 150],
    [[0.85, 0.87, 0.9], 360, 140, 340, 16], [[0.85, 0.87, 0.9], 360, 176, 300, 16], [[0.85, 0.87, 0.9], 360, 212, 320, 16], [[0.3, 0.5, 0.85], 560, 340, 130, 40]]) {
    cr.setSourceRGB(...colour);
    cr.rectangle(...box);
    cr.fill();
}
cr.$dispose();
const file = Gio.File.new_for_path('/tmp/Screenshot.png');
surface.writeToPNG(file.get_path());

Adw.init();
Gtk.Settings.get_default().gtk_enable_animations = false;
Adw.StyleManager.get_default().color_scheme = Adw.ColorScheme.FORCE_DARK;
const settings = ownSettings();
const app = new Adw.Application({application_id: 'io.github.dockster.EditorTest', flags: Gio.ApplicationFlags.NON_UNIQUE});
app.register(null);
const window = new Editor(app, file), {layers, tools, list} = window;
window.present();
await settle(1500);

function picture(name) {
    const w = window.get_width(), h = window.get_height(), snapshot = new Gtk.Snapshot();
    new Gtk.WidgetPaintable({widget: window}).snapshot(snapshot, w, h);
    const node = snapshot.to_node();
    if (!node) { // it is being drawn again right now
        GLib.MainContext.default().iteration(true);
        picture(name);
        return;
    }
    window.get_renderer().render_texture(node, new Graphene.Rect().init(0, 0, w, h)).save_to_png(`/out/${name}.png`);
}
/** As the gesture does, with places in px of the picture. */
const drag = (kind, ...points) => {
    if (kind)
        tools.kinds.get(kind).active = true;
    const {scale, x, y} = window._fit(), at = ([px, py]) => [x + px * scale, y + py * scale];
    window._begin(...at(points[0]));
    points.slice(1).forEach(point => layers.go(window._at(...at(point))));
    layers.end();
};
const kept = () => {
    window._write(Gio.File.new_for_path('/tmp/kept.png'));
    return GdkPixbuf.Pixbuf.new_from_file('/tmp/kept.png');
};
const pixel = (p, x, y) => [...p.get_pixels().slice(y * p.rowstride + x * p.n_channels, y * p.rowstride + x * p.n_channels + 4)].slice(0, p.n_channels).join();

check('the first line is as thick as it says, with nothing chosen before', Math.abs(layers.unit - 1 / Math.min(1, window._fit().scale)) < 0.001, `${layers.unit}`);
const natural = () => tools.measure(Gtk.Orientation.HORIZONTAL, -1)[0];
check('all tools fit in the window', [...tools.kinds.keys()].every(kind => {
    layers.setKind(kind);
    return natural() <= window.get_width();
}), `${natural()} ${window.get_width()}`);
drag('rectangle', [340, 120], [710, 240]);
tools.looks.dash.get('dashed').active = true;
tools.looks.fill.get('tint').active = true;
check('the bar changes the drawing that is chosen', layers.selected?.dash === 'dashed' && layers.selected.fill === 'tint', layers.selected);
check('and offers what it has', tools._boxes.fill.visible && !tools._boxes.style.visible && tools._chosen.visible);
drag('arrow', [420, 330], [545, 358]);
check('for an arrow others', tools._boxes.style.visible && !tools._boxes.fill.visible);
tools.looks.style.get('curved').active = true;
tools.thickness.set_value(9);
tools.colours.get('#1c71d8').active = true;
check('its kind, thickness and colour', layers.selected.style === 'curved' && layers.selected.width === 9 * layers.unit && layers.selected.colour[2] > 0.8, layers.selected);
layers.addText([110, 330], 'Our holiday!');
window._addEmoji('😎');
await settle();
picture('editor-emoji');
const {selected: emoji} = layers;
check('an emoji lands in the middle, chosen', emoji.text === '😎' && tools.kinds.get('select').active);
drag(null, [W / 2, H / 2], [210, 205]);
const [, corner] = layers.selected.points;
drag(null, corner, corner.map(v => v + 40));
check('moved and made larger', layers.selected.points[1][0] - layers.selected.points[0][0] > 100, layers.selected.points);
check('all within: the picture is as large as it was', kept().width === W && kept().height === H, `${kept().width}`);
layers.select(layers.items[1].id);
check('with another chosen, the bar shows how that looks', tools.looks.style.get('curved').active && tools.thickness.get_value() === 9 && tools.colours.get('#1c71d8').active);
window._listButton.active = true;
await settle();
check('the layers are listed, the one in front first', list.rows.length === 4 && list.rows[0].drawing.kind === 'emoji' && list._list.get_selected_row() === list.rows[2]);
picture('editor-layers');
list._list.select_row(list.rows[1]);
check('a click there chooses one', layers.selected.kind === 'text');
const undos = layers._past.length;
check('looking at them changes nothing', layers._past.length === undos && window.lookup_action('undo').enabled);
window._listButton.active = false;

// ---- The room around it ----
drag('star', [-90, -60], [60, 60]);
await settle();
let p = kept();
check('beside the picture it gets larger, in the colour of GNOME’s windows', p.width > W + 80 && p.height > H + 50 && pixel(p, 1, p.height - 2).startsWith('34,34,38'), `${p.width} ${p.height} ${pixel(p, 1, p.height - 2)}`);
picture('editor-around');
window._saved = layers.state;
settings.set_string('screenshot-around-colour', '#ff0080');
settings.set_string('screenshot-around', 'own');
p = kept();
check('or in the user’s own', pixel(p, 1, p.height - 2).startsWith('255,0,128') && window._unsaved, pixel(p, 1, p.height - 2));
check('the picture itself keeps its colours', /^23[78],24[23],250/.test(pixel(p, p.width - 5, p.height - 5)), pixel(p, p.width - 5, p.height - 5));
settings.set_string('screenshot-around', 'accent');
check('or the accent colour', !['34,34,38', '255,0,128'].some(c => pixel(kept(), 1, p.height - 2).startsWith(c)));
settings.set_string('screenshot-around', 'transparent');
p = kept();
await settle();
check('or see-through', p.has_alpha && pixel(p, 1, p.height - 2).endsWith(',0'), pixel(p, 1, p.height - 2));
picture('editor-see-through');
check('the four sides fit together', beside({x: -10, y: -20, width: 130, height: 150}, 100, 100).reduce((sum, [, , w, h]) => sum + w * h, 0) === 130 * 150 - 100 * 100);
layers.undo();
check('undone, it is as large as before', kept().width === W);
window._saved = layers.state;
window.close();
print(failed ? `${failed} failed` : 'editor: all as it should be');
System.exit(failed ? 1 : 0);
