// SPDX-License-Identifier: GPL-2.0-or-later
//
// A row to choose one of a widget's looks: with a picture of the one there is, and all of them to pick from in a dialog.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import {_} from '../shared/language.js';
import {drawLook, lookAspect} from './lookPictures.js';
import {LOOK_NAMES} from './lookNames.js';
import {drawOnDock, preview, withPreview} from './preview.js';
import {withNow} from './rows.js';

const WIDEST = 130; // px, of the picture on the row
const [PICTURE_WIDTH, PICTURE_HEIGHT] = [118, 64];
const LARGER = 1.45; // those for the desktop

/** Draws a look as large as fits in w by h, in the middle. */
function drawFitting(cr, w, h, settings, key, name) {
    const aspect = lookAspect(settings, key, name), high = Math.min(h, w / aspect);
    cr.translate((w - high * aspect) / 2, (h - high) / 2);
    drawLook(cr, high * aspect, high, settings, key, name);
}

function lookButton(settings, key, name) {
    const size = key.startsWith('desktop-') ? LARGER : 1, [width, height] = [PICTURE_WIDTH, PICTURE_HEIGHT].map(px => Math.round(px * size));
    const picture = new Gtk.DrawingArea({content_width: width, content_height: height});
    picture.set_draw_func(drawOnDock((cr, w, h) => drawFitting(cr, w, h, settings, key, name)));
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6, margin_top: 6, margin_bottom: 6, margin_start: 6, margin_end: 6});
    box.append(picture);
    box.append(new Gtk.Label({label: _(LOOK_NAMES[key][name]), ellipsize: Pango.EllipsizeMode.END, max_width_chars: 16, css_classes: ['caption']}));
    return new Gtk.FlowBoxChild({child: box, name});
}

/** The one clicked is used at once, and the dialog stays: so it can be seen on the dock, and another tried. */
function chooseLook(settings, key, title, parent) {
    const grid = new Gtk.FlowBox({min_children_per_line: 2, max_children_per_line: 5, homogeneous: true, valign: Gtk.Align.START,
        activate_on_single_click: true,
        margin_start: 12, margin_end: 12, margin_top: 6, margin_bottom: 18, row_spacing: 6, column_spacing: 6});
    const buttons = Object.keys(LOOK_NAMES[key]).map(name => lookButton(settings, key, name));
    buttons.forEach(button => grid.append(button));
    const now = buttons.find(button => button.name === settings.get_string(key));
    grid.select_child(now);
    grid.connect('child-activated', (_g, {name}) => settings.set_string(key, name));
    const view = new Adw.ToolbarView({content: new Gtk.ScrolledWindow({child: grid, hscrollbar_policy: Gtk.PolicyType.NEVER, vexpand: true})});
    view.add_top_bar(new Adw.HeaderBar());
    const dialog = new Adw.Dialog({title, child: view, content_width: 720, content_height: 560, focus_widget: now});
    dialog.present(parent);
}

/** also: other settings its picture shows */
export function lookRow(settings, key, title, help, also = []) {
    const row = new Adw.ActionRow({title, activatable: true}), name = () => settings.get_string(key);
    const aspect = () => lookAspect(settings, key, name());
    row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
    row.connect('activated', () => chooseLook(settings, key, title, row));
    const sync = () => (row.subtitle = withNow(help, _(LOOK_NAMES[key][name()])));
    sync();
    settings.connect(`changed::${key}`, sync);
    return withPreview(row, preview(settings, [key, ...also], (cr, w, h) => drawFitting(cr, w, h, settings, key, name()), aspect, WIDEST));
}
