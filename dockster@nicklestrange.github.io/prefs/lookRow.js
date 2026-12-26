// SPDX-License-Identifier: GPL-2.0-or-later
//
// A row to choose one of a widget's looks: with a picture of the one there is, and all of them to pick from in a dialog, on one
// page as they stand still and on another as they move.

import Adw from 'gi://Adw';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import {_} from '../shared/language.js';
import {setAnimated} from '../shared/moving.js';
import {drawLook, lookAspect, lookMoves, ON_DOCK} from './lookPictures.js';
import {LOOK_NAMES} from './lookNames.js';
import {drawOnDock, pictureTime, preview, whileShown, withPreview} from './preview.js';
import {withNow} from './rows.js';

const WIDEST = 130; // px, of the picture on the row
const [PICTURE_WIDTH, PICTURE_HEIGHT] = [118, 64];
const LARGER = 1.45; // those for the desktop
const SAME = 'same'; // as on the dock

/** Draws a look as large as fits in w by h, in the middle. */
function drawFitting(cr, w, h, settings, key, name, time) {
    const aspect = lookAspect(settings, key, name), high = Math.min(h, w / aspect);
    cr.translate((w - high * aspect) / 2, (h - high) / 2);
    drawLook(cr, high * aspect, high, settings, key, name, time);
}

function lookButton(settings, key, name, animated) {
    const size = key.startsWith('desktop-') ? LARGER : 1, [width, height] = [PICTURE_WIDTH, PICTURE_HEIGHT].map(px => Math.round(px * size));
    const picture = new Gtk.DrawingArea({content_width: width, content_height: height});
    picture.set_draw_func(drawOnDock((cr, w, h) => drawFitting(cr, w, h, settings, key, name, animated ? pictureTime() : 0)));
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6, margin_top: 6, margin_bottom: 6, margin_start: 6, margin_end: 6});
    box.append(picture);
    box.append(new Gtk.Label({label: _(LOOK_NAMES[key][name]), ellipsize: Pango.EllipsizeMode.END, max_width_chars: 16, css_classes: ['caption']}));
    const button = new Gtk.FlowBoxChild({child: box, name});
    button.picture = picture;
    return button;
}

/** All looks, still or moving. chosen(name): one was clicked */
function looksPage(settings, key, animated, chosen) {
    const grid = new Gtk.FlowBox({min_children_per_line: 2, max_children_per_line: 5, homogeneous: true, valign: Gtk.Align.START,
        activate_on_single_click: true,
        margin_start: 12, margin_end: 12, margin_top: 6, margin_bottom: 18, row_spacing: 6, column_spacing: 6});
    const names = Object.keys(LOOK_NAMES[key]).filter(name => name !== SAME || lookMoves(settings, key, SAME) === animated);
    const buttons = names.map(name => lookButton(settings, key, name, animated));
    buttons.forEach(button => grid.append(button));
    grid.connect('child-activated', (_g, {name}) => chosen(name));
    /** The chosen one is marked, if it is on this page, and no other: going to one with the keyboard would mark that. */
    const mark = () => {
        const name = settings.get_string(key), now = lookMoves(settings, key, name) === animated ? buttons.find(button => button.name === name) : null;
        if (now && !now.is_selected())
            grid.select_child(now);
        else if (!now && grid.get_selected_children().length)
            grid.unselect_all();
        return now;
    };
    grid.connect('selected-children-changed', mark);
    mark();
    const scroller = new Gtk.ScrolledWindow({child: grid, hscrollbar_policy: Gtk.PolicyType.NEVER, vexpand: true});
    const isInView = button => {
        const [known, {origin, size}] = button.compute_bounds(scroller);
        return known && origin.y + size.height > 0 && origin.y < scroller.get_height();
    };
    if (animated)
        whileShown(grid, () => buttons.filter(isInView).forEach(({picture}) => picture.queue_draw()));
    const page = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
    if (animated) {
        const banner = new Adw.Banner({title: _('Animations are turned off in your computer’s settings, so these stand still for now.')});
        Gtk.Settings.get_default().bind_property('gtk-enable-animations', banner, 'revealed',
            GObject.BindingFlags.SYNC_CREATE | GObject.BindingFlags.INVERT_BOOLEAN);
        page.append(banner);
    }
    page.append(scroller);
    return {page, mark};
}

/** The one clicked is used at once, and the dialog stays: so it can be seen on the dock, and another tried. */
function chooseLook(settings, key, title, parent) {
    const stack = new Adw.ViewStack(), pages = new Map();
    for (const [animated, name, icon] of [[false, _('Still'), 'media-playback-pause-symbolic'], [true, _('Animated'), 'media-playback-start-symbolic']]) {
        pages.set(animated, looksPage(settings, key, animated, chosen => {
            setAnimated(settings, key, animated && chosen !== SAME);
            settings.set_string(key, chosen);
            pages.forEach(({mark}) => mark());
        }));
        stack.add_titled_with_icon(pages.get(animated).page, `${animated}`, name, icon);
    }
    const animated = lookMoves(settings, key, settings.get_string(key)), now = pages.get(animated).mark();
    stack.visible_child_name = `${animated}`;
    const view = new Adw.ToolbarView({content: stack});
    view.add_top_bar(new Adw.HeaderBar());
    view.add_top_bar(new Adw.ViewSwitcher({stack, policy: Adw.ViewSwitcherPolicy.WIDE, halign: Gtk.Align.CENTER, margin_bottom: 6}));
    const dialog = new Adw.Dialog({title, child: view, content_width: 720, content_height: 560, focus_widget: now});
    dialog.present(parent);
}

/** also: other settings its picture shows */
export function lookRow(settings, key, title, help, also = []) {
    const row = new Adw.ActionRow({title, activatable: true}), name = () => settings.get_string(key), moves = () => lookMoves(settings, key, name());
    const aspect = () => lookAspect(settings, key, name());
    row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
    row.connect('activated', () => chooseLook(settings, key, title, row));
    const sync = () => {
        const look = _(LOOK_NAMES[key][name()]);
        row.subtitle = withNow(help, moves() ? _('{look} (animated)', {look}) : look);
    };
    sync();
    const keys = [key, 'animated-looks', ...ON_DOCK[key] ? [ON_DOCK[key]] : []];
    keys.forEach(changed => settings.connect(`changed::${changed}`, sync));
    return withPreview(row, preview(settings, [...keys, ...also],
        (cr, w, h) => drawFitting(cr, w, h, settings, key, name(), moves() ? pictureTime() : 0), aspect, WIDEST, moves));
}
