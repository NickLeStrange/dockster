// SPDX-License-Identifier: GPL-2.0-or-later
//
// Choosing one of a widget's looks. A row has a picture of the one there is, and opens a dialog with all of them: on
// one page as they stand still, and on another as they move.

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import {_} from '../shared/language.js';
import {chooseLook} from '../shared/moving.js';
import {chooseOwn, lookName, ownId, ownLook, ownName, replaceOwn} from '../shared/ownLooks.js';
import {LOOKS} from '../shared/looks.js';
import {drawFitting, lookAspect, lookMoves, ON_DOCK} from '../shared/lookPictures.js';
import {chooseOrdinary} from '../shared/superWidgets.js';
import {ownNames, removeLook} from './lookFiles.js';
import {canChange, changeLook, giveLook, makeLook, openLook} from './lookMaker.js';
import {LOOK_NAMES} from './lookNames.js';
import {drawOnDock, pictureTime, preview, whileShown, withPreview} from './preview.js';
import {iconButton, withNow} from './rows.js';
import {paintWorn, SUPER_KEYS, superPage, superTitle, wornAspect, wornLook, wornShowsSound} from './superLooks.js';

const WIDEST = 130; // px, of the picture on the row
const [PICTURE_WIDTH, PICTURE_HEIGHT] = [118, 64];
const LARGER = 1.45; // those for the desktop
const SAME = 'same'; // as on the dock

const titleOf = (key, name) => ownLook(name)?.name ?? _(LOOK_NAMES[key][name]);

/** Only what is on the dock can have the look of a super theme. */
const onDock = key => !key.startsWith('desktop-');

/** What the look is called that a widget has now. */
export function lookTitle(settings, key) {
    if (wornLook(settings, key))
        return superTitle(settings, key);
    const name = lookName(settings, key), title = titleOf(key, name);
    return lookMoves(settings, key, name) ? _('{look} (animated)', {look: title}) : title;
}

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
        css_classes: ['look'],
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
 * own; made(tile, name): there is one more to choose
 */
function looksPage(settings, key, animated, {chosen, ownButtons, made}) {
    const grid = new Gtk.FlowBox({
        min_children_per_line: 1,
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
        buttons.forEach(button => {
            grid.append(button);
            made(button, button.name);
        });
    };
    fill();
    grid.connect('child-activated', (_g, {name}) => chosen(name));
    /**
     * The chosen one is marked, if it is on this page, and no other: going to one with the keyboard would mark that.
     */
    const mark = () => {
        const name = wornLook(settings, key) ? null : lookName(settings, key);
        const isHere = name && lookMoves(settings, key, name) === animated;
        const now = isHere ? buttons.find(button => button.name === name) : null;
        if (now && !now.is_selected())
            grid.select_child(now);
        else if (!now && grid.get_selected_children().length)
            grid.unselect_all();
        return now;
    };
    grid.connect('selected-children-changed', mark);
    mark();
    const isInView = button => {
        const around = grid.get_ancestor(Gtk.ScrolledWindow), [known, {origin, size}] = button.compute_bounds(around);
        return known && origin.y + size.height > 0 && origin.y < around.get_height();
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
    page.append(grid);
    return {page, mark, fill};
}

/**
 * All looks for a setting, in `stack`, with `switcher` between those that stand still and those that move, and `buttons`
 * for one of the user's own. The one clicked is used at once, so it can be seen on the dock, and another tried.
 */
export class LookChooser {
    /** made(tile, name, animated): there is one more to choose */
    constructor(settings, key, made = () => {}) {
        Object.assign(this, {_settings: settings, _key: key, _pages: new Map()});
        const stack = this.stack = new Adw.ViewStack({vhomogeneous: false});
        for (const [animated, name, icon] of [[false, _('Still'), 'media-playback-pause-symbolic'],
            [true, _('Animated'), 'media-playback-start-symbolic']]) {
            this._pages.set(animated, looksPage(this._settings, this._key, animated, {
                chosen: chosen => this._choose(chosen, animated),
                ownButtons: id => this._ownButtons(id),
                made: (tile, look) => made(tile, look, animated),
            }));
            stack.add_titled_with_icon(this._pages.get(animated).page, `${animated}`, name, icon);
        }
        if (onDock(key)) {
            this._super = superPage(settings, key, () => {
                this._mark();
                this._offerSound();
            });
            stack.add_titled_with_icon(this._super.page, 'super', _('Super themes'), 'starred-symbolic');
        }
        this.switcher = new Adw.ViewSwitcher({stack, policy: Adw.ViewSwitcherPolicy.WIDE, halign: Gtk.Align.CENTER});
        const add = new Gtk.Button({child: new Adw.ButtonContent({icon_name: 'list-add-symbolic',
            label: _('Make your own')})});
        add.connect('clicked', () => makeLook(this._settings, this._key, add, id => this._added(id)));
        this.buttons = [add, iconButton('folder-open-symbolic', _('Open a look from a folder'), () =>
            openLook(this._key, stack, id => this._added(id), problem => this._tell(problem)))];
        this.chosen = this._show();
        stack.connect('map', () => { // (a super theme may have been turned on or off since)
            if (wornLook(this._settings, this._key) !== this._worn)
                this._show();
        });
    }

    /** The page with the chosen one, which it returns. */
    _show() {
        this._worn = wornLook(this._settings, this._key);
        if (this._worn) {
            this.stack.visible_child_name = 'super';
            this._mark();
            return this._super.mark();
        }
        const animated = lookMoves(this._settings, this._key, lookName(this._settings, this._key));
        this.stack.visible_child_name = `${animated}`;
        return this._mark().get(animated);
    }

    _mark() {
        this._super?.mark();
        return new Map([...this._pages].map(([animated, {mark}]) => [animated, mark()]));
    }

    _choose(name, animated) {
        chooseLook(this._settings, this._key, name, animated && name !== SAME);
        if (this._super)
            chooseOrdinary(this._settings, this._key);
        this._mark();
        this._offerSound();
    }

    /** A look that is about the sound of the music stands still until the user lets Dockster listen. */
    _offerSound() {
        const {_settings: settings, _key: key} = this;
        const needsIt = wornLook(settings, key) ? wornShowsSound(settings, key)
            : LOOKS[key].get(lookName(settings, key))?.hears;
        this._offer?.dismiss();
        this._offer = null;
        if (!needsIt || settings.get_boolean('music-sound') || !GLib.find_program_in_path('pw-record'))
            return;
        this._offer = new Adw.Toast({button_label: _('Turn On'), timeout: 20});
        this._offer.custom_title = new Gtk.Label({wrap: true, xalign: 0, label: _(
            'Let this look move with the music? Dockster then listens to your music app, never to your microphone.')});
        this._offer.connect('button-clicked', () => settings.set_boolean('music-sound', true));
        this._around.add_toast(this._offer);
    }

    get _around() {
        return this.stack.get_ancestor(Adw.ToastOverlay) ?? this.stack.get_root();
    }

    /** In the dialog, or else the window, it is in. */
    _tell(text) {
        this._around.add_toast(new Adw.Toast({title: GLib.markup_escape_text(text, -1), timeout: 8}));
    }

    /** One of the user's own is there now, instead of `old` if it was changed. */
    _added(id, old = null) {
        if (old)
            replaceOwn(this._settings, old, id);
        chooseOwn(this._settings, this._key, id);
        if (this._super)
            chooseOrdinary(this._settings, this._key);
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
        dialog.present(this.stack);
    }
}

function showLooks(settings, key, title, parent) {
    const chooser = new LookChooser(settings, key), header = new Adw.HeaderBar();
    const scroller = new Gtk.ScrolledWindow({child: chooser.stack, hscrollbar_policy: Gtk.PolicyType.NEVER});
    const view = new Adw.ToolbarView({content: new Adw.ToastOverlay({child: scroller})});
    chooser.buttons.forEach(button => header.pack_start(button));
    view.add_top_bar(header);
    chooser.switcher.margin_bottom = 6;
    view.add_top_bar(chooser.switcher);
    new Adw.Dialog({title, child: view, content_width: 720, content_height: 560, focus_widget: chooser.chosen})
        .present(parent);
}

/** also: other settings its picture shows. The row says which setting it is for: `lookKey`. */
export function lookRow(settings, key, title, help, also = []) {
    const row = new Adw.ActionRow({title, activatable: true});
    const name = () => lookName(settings, key);
    const moves = () => lookMoves(settings, key, name());
    const worn = () => wornLook(settings, key);
    const aspect = () => worn() ? wornAspect(settings, key) : lookAspect(settings, key, name());
    row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
    row.connect('activated', () => showLooks(settings, key, title, row));
    const sync = () => (row.subtitle = GLib.markup_escape_text(withNow(help, lookTitle(settings, key)), -1));
    sync();
    row.lookKey = key;
    const keys = [key, 'animated-looks', 'own-looks', ...onDock(key) ? SUPER_KEYS : [], ...ON_DOCK[key] ? [ON_DOCK[key]] : []];
    keys.forEach(changed => settings.connect(`changed::${changed}`, sync));
    const area = preview(settings, [...keys, ...also], (cr, w, h) => {
        if (worn())
            paintWorn(cr, w, h, settings, key, () => area.queue_draw());
        else
            drawFitting(cr, w, h, settings, key, name(), moves() ? pictureTime() : 0);
    }, aspect, WIDEST, moves);
    return withPreview(row, area);
}
