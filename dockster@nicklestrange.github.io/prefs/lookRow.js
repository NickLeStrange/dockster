// SPDX-License-Identifier: GPL-2.0-or-later
//
// A row to choose one of a widget's looks: with a picture of the one there is, and all of them to pick from in a
// dialog, on one page as they stand still and on another as they move.

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import {_} from '../shared/language.js';
import {setAnimated} from '../shared/moving.js';
import {chooseOwn, lookName, ownId, ownLook, ownName, replaceOwn} from '../shared/ownLooks.js';
import {drawLook, lookAspect, lookMoves, ON_DOCK} from './lookPictures.js';
import {ownNames, removeLook} from './lookFiles.js';
import {canChange, changeLook, giveLook, makeLook, openLook} from './lookMaker.js';
import {LOOK_NAMES} from './lookNames.js';
import {drawOnDock, pictureTime, preview, whileShown, withPreview} from './preview.js';
import {iconButton, withNow} from './rows.js';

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

const titleOf = (key, name) => ownLook(name)?.name ?? _(LOOK_NAMES[key][name]);

/** own: the buttons for one of the user's own */
function lookButton(settings, key, name, animated, own = []) {
    const size = key.startsWith('desktop-') ? LARGER : 1;
    const [width, height] = [PICTURE_WIDTH, PICTURE_HEIGHT].map(px => Math.round(px * size));
    const picture = new Gtk.DrawingArea({content_width: width, content_height: height});
    picture.set_draw_func(drawOnDock((cr, w, h) =>
        drawFitting(cr, w, h, settings, key, name, animated ? pictureTime() : 0)));
    const box = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        spacing: 6,
        margin_top: 6,
        margin_bottom: 6,
        margin_start: 6,
        margin_end: 6,
    });
    box.append(picture);
    box.append(new Gtk.Label({
        label: titleOf(key, name),
        ellipsize: Pango.EllipsizeMode.END,
        max_width_chars: 16,
        css_classes: ['caption'],
    }));
    if (own.length) {
        const buttons = new Gtk.Box({halign: Gtk.Align.CENTER});
        own.forEach(button => buttons.append(button));
        box.append(buttons);
    }
    const button = new Gtk.FlowBoxChild({child: box, name});
    button.picture = picture;
    return button;
}

/**
 * All looks, still or moving. chosen(name): one was clicked; ownButtons(id): what can be done with one of the user's
 * own
 */
function looksPage(settings, key, animated, chosen, ownButtons) {
    const grid = new Gtk.FlowBox({
        min_children_per_line: 2,
        max_children_per_line: 5,
        valign: Gtk.Align.START,
        activate_on_single_click: true,
        margin_start: 12,
        margin_end: 12,
        margin_top: 6,
        margin_bottom: 18,
        row_spacing: 6,
        column_spacing: 6,
    });
    const names = Object.keys(LOOK_NAMES[key])
        .filter(name => name !== SAME || lookMoves(settings, key, SAME) === animated);
    const buttons = [];
    const fill = () => {
        grid.remove_all();
        const own = ownNames(key).filter(name => ownLook(name).isMoving === animated);
        buttons.splice(0, buttons.length,
            ...own.map(name => lookButton(settings, key, name, animated, ownButtons(ownId(name)))),
            ...names.map(name => lookButton(settings, key, name, animated)));
        buttons.forEach(button => grid.append(button));
    };
    fill();
    grid.connect('child-activated', (_g, {name}) => chosen(name));
    /**
     * The chosen one is marked, if it is on this page, and no other: going to one with the keyboard would mark that.
     */
    const mark = () => {
        const name = lookName(settings, key);
        const now = lookMoves(settings, key, name) === animated ? buttons.find(button => button.name === name) : null;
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
        const banner =
            new Adw.Banner({title: _('Animations are turned off in your computer’s settings, so these stand still for now.')});
        Gtk.Settings.get_default().bind_property('gtk-enable-animations', banner, 'revealed',
            GObject.BindingFlags.SYNC_CREATE | GObject.BindingFlags.INVERT_BOOLEAN);
        page.append(banner);
    }
    page.append(scroller);
    return {page, mark, fill};
}

/** The one clicked is used at once, and the dialog stays: so it can be seen on the dock, and another tried. */
class LookDialog {
    constructor(settings, key) {
        Object.assign(this, {_settings: settings, _key: key, _pages: new Map()});
    }

    present(title, parent) {
        const stack = this._stack = new Adw.ViewStack();
        for (const [animated, name, icon] of [[false, _('Still'), 'media-playback-pause-symbolic'],
            [true, _('Animated'), 'media-playback-start-symbolic']]) {
            this._pages.set(animated, looksPage(this._settings, this._key, animated,
                chosen => this._choose(chosen, animated), id => this._ownButtons(id)));
            stack.add_titled_with_icon(this._pages.get(animated).page, `${animated}`, name, icon);
        }
        this._toasts = new Adw.ToastOverlay({child: stack});
        const view = new Adw.ToolbarView({content: this._toasts}), header = new Adw.HeaderBar();
        const add = new Gtk.Button({child: new Adw.ButtonContent({icon_name: 'list-add-symbolic',
            label: _('Make your own')})});
        add.connect('clicked', () => makeLook(this._settings, this._key, add, id => this._added(id)));
        header.pack_start(add);
        header.pack_start(iconButton('folder-open-symbolic', _('Open a look from a folder'), () =>
            openLook(this._key, stack, id => this._added(id), problem => this._tell(problem))));
        view.add_top_bar(header);
        view.add_top_bar(new Adw.ViewSwitcher({
            stack,
            policy: Adw.ViewSwitcherPolicy.WIDE,
            halign: Gtk.Align.CENTER,
            margin_bottom: 6,
        }));
        const now = this._show();
        this._dialog = new Adw.Dialog({title, child: view, content_width: 720, content_height: 560, focus_widget: now});
        this._dialog.present(parent);
    }

    /** The page with the chosen one, which it returns. */
    _show() {
        const animated = lookMoves(this._settings, this._key, lookName(this._settings, this._key));
        this._stack.visible_child_name = `${animated}`;
        return this._mark().get(animated);
    }

    _mark() {
        return new Map([...this._pages].map(([animated, {mark}]) => [animated, mark()]));
    }

    _choose(name, animated) {
        const id = ownId(name);
        if (!id) {
            setAnimated(this._settings, this._key, animated && name !== SAME);
            this._settings.set_string(this._key, name);
        }
        chooseOwn(this._settings, this._key, id);
        this._mark();
    }

    _tell(text) {
        this._toasts.add_toast(new Adw.Toast({title: GLib.markup_escape_text(text, -1), timeout: 8}));
    }

    /** One of the user's own is there now, instead of `old` if it was changed. */
    _added(id, old = null) {
        if (old)
            replaceOwn(this._settings, old, id);
        chooseOwn(this._settings, this._key, id);
        if (old)
            removeLook(this._settings, old);
        this._pages.forEach(({fill}) => fill());
        this._show();
    }

    _ownButtons(id) {
        const change = iconButton('document-edit-symbolic', _('Change this look'), () =>
            changeLook(this._settings, this._key, id, change, made => this._added(made, id))
                .catch(e => this._tell(e.message)));
        change.visible = false;
        canChange(id).then(can => (change.visible = can)).catch(e => console.warn(`dockster: ${e.message}`));
        const give = iconButton('document-save-symbolic', _('Save a copy in a folder, to give to others'), () =>
            giveLook(id, give, name => this._tell(_('Saved as “{name}”.', {name})), problem => this._tell(problem)));
        return [change, give, iconButton('user-trash-symbolic', _('Delete this look'), () => this._askToRemove(id))];
    }

    _askToRemove(id) {
        const dialog = new Adw.AlertDialog({
            heading: _('Delete “{name}”?', {name: ownLook(ownName(id)).name}),
            body: _('This can’t be undone. Widgets that use it go back to the look they had before.'),
        });
        dialog.add_response('cancel', _('Cancel'));
        dialog.add_response('delete', _('Delete'));
        dialog.set_response_appearance('delete', Adw.ResponseAppearance.DESTRUCTIVE);
        dialog.connect('response', (_d, response) => {
            if (response !== 'delete')
                return;
            removeLook(this._settings, id);
            this._pages.forEach(({fill}) => fill());
            this._mark();
        });
        dialog.present(this._dialog);
    }
}

/** also: other settings its picture shows */
export function lookRow(settings, key, title, help, also = []) {
    const row = new Adw.ActionRow({title, activatable: true});
    const name = () => lookName(settings, key);
    const moves = () => lookMoves(settings, key, name());
    const aspect = () => lookAspect(settings, key, name());
    row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
    row.connect('activated', () => new LookDialog(settings, key).present(title, row));
    const sync = () => {
        const look = titleOf(key, name());
        row.subtitle = GLib.markup_escape_text(withNow(help, moves() ? _('{look} (animated)', {look}) : look), -1);
    };
    sync();
    const keys = [key, 'animated-looks', 'own-looks', ...ON_DOCK[key] ? [ON_DOCK[key]] : []];
    keys.forEach(changed => settings.connect(`changed::${changed}`, sync));
    return withPreview(row, preview(settings, [...keys, ...also],
        (cr, w, h) => drawFitting(cr, w, h, settings, key, name(), moves() ? pictureTime() : 0),
        aspect, WIDEST, moves));
}
