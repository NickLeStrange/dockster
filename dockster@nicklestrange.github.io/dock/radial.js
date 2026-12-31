// SPDX-License-Identifier: GPL-2.0-or-later
//
// The radial dock: a ring in the middle of the screen, there only while it is wanted. A hotkey brings it: for as long
// as that is held, or until it is pressed again, Escape, or something is chosen. A page at a time, it has what is
// pinned, what else is open, and the widgets (shared/radial.js); the arrows on its sides go from one to the next. By
// keyboard, the arrow keys go round it and past its sides to the next page, letters find something by its name, Enter
// uses it.
//
// Its background is an actor of its own under it, as the dock's is, for Blur my Shell to blur behind it (backdrop.js).
//
// All that moves is worked out for each frame of one timeline: coming and going, one page after another, and the zoom.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {angleOf, nearness, pagesOf, RADIAL_ANIMATIONS, ringRadius, towards} from '../shared/radial.js';
import {Backdrop} from './backdrop.js';
import {RadialContents} from './radialContents.js';
import {RadialHost} from './radialHost.js';
import {RadialSkin} from './radialSkin.js';
import {arrow, setPlaced} from './reading.js';
import {notches} from './wheel.js';
import {reducedMotion, scaleFactor, toggleStyleClass} from './util.js';

const PAGE_S = 0.26; // from one page to the next
const PAGE_TURN = 0.8; // radians it turns meanwhile
const ZOOM_S = 0.05; // how quickly icons follow the pointer
const LONGEST_FRAME_S = 0.05;
const WHEEL_MS = 180; // apart, at least, for one more page
const FAINTEST = 0.4; // its background, however clear the dock's is
const MARGIN = 24; // px between the ring and the edge of the screen
const ARROW = 44, ARROW_GAP = 14; // px
const plain = text => text.toLocaleLowerCase();

const isStill = () => !St.Settings.get().enable_animations || reducedMotion();
const zooms = settings => settings.get_boolean('icon-zoom') && !isStill();

const pagesFor = (contents, settings) => pagesOf(contents.sections, settings.get_int('radial-items'));

/** Its icons as large as is set, or as fits on the screen. skin: a RadialSkin, or null */
function sizeOfRing(dock, pages, skin) {
    const {settings, monitor: {width, height}} = dock, scale = scaleFactor();
    const most = Math.max(4, ...pages.map(({keys}) => keys.length));
    const zoom = zooms(settings) ? (dock.iconZoomMax - 1) * 0.5 : 0;
    const sizes = size => {
        const length = (skin?.lengthOf(size) ?? size + 18) * scale, radius = ringRadius(most, length);
        const rim = skin ? skin.rimOf(size) * scale : length * 0.72;
        return {size, length, radius, outer: radius + rim + length * zoom};
    };
    const fits = ({outer}) => outer * 2 + MARGIN * 2 * scale <= height &&
        (outer + (ARROW + ARROW_GAP * 2) * scale) * 2 <= width;
    let found = sizes(settings.get_int('radial-icon-size'));
    while (!fits(found) && found.size > 24)
        found = sizes(found.size - 2);
    return found;
}

/** Has the pictures made that a super theme has for the ring, so that they are there when it opens. */
export function prepareRing(dock) {
    const skin = new RadialSkin(dock.skin), pages = pagesFor(new RadialContents(dock), dock.settings);
    const {size, radius, outer} = sizeOfRing(dock, pages, skin);
    skin.iconSize = size;
    skin.prepare({outer, radius, arrow: ARROW * scaleFactor(), keys: pages.flatMap(({keys}) => keys)});
}

export const Radial = GObject.registerClass({
    Signals: {'closed': {}},
}, class Radial extends St.Widget {
    /**
     * dock: the one whose things it has; mask, code: the hotkey's modifiers and key; held: it goes when they are let go
     */
    constructor(dock, {mask = 0, code = 0, held = false} = {}) {
        const m = dock.monitor;
        super({
            name: 'docksterRadial',
            style_class: 'dockster-radial',
            reactive: true,
            can_focus: true,
            accessible_name: _('Radial dock'),
            layout_manager: new Clutter.FixedLayout(),
            x: m.x,
            y: m.y,
            width: m.width,
            height: m.height,
        });
        this._dock = dock;
        this._settings = dock.settings;
        this._mask = mask;
        this._code = code;
        this._held = held && Boolean(mask || code);
        this._come = 0; // 0: gone, 1: all there
        this._way = 1; // coming; -1: going
        this._middle = [m.width / 2, m.height / 2];
        this._items = []; // [{item, angle, zoom}]
        this._leaving = []; // those of the page before
        this._contents = new RadialContents(dock);
        this._pages = pagesFor(this._contents, this._settings);
        this._page = 0;
        this._skin = dock.skin?.on ? new RadialSkin(dock.skin, () => this._dress()) : null;
        this._measure();
        this._host = new RadialHost(this, dock, this._iconSize, {
            hovered: item => this._sayName(item),
            used: () => this._used(),
            menuChanged: () => this._menuChanged(),
        }, this._skin);
        this._build();
        this._timeline = new Clutter.Timeline({actor: this, duration: 1000, repeat_count: -1});
        this._timeline.connect('new-frame', () => this._frame());
        this.connect('destroy', () => this._stop());
    }

    // ---- What it looks like ----

    _measure() {
        const found = sizeOfRing(this._dock, this._pages, this._skin);
        [this._iconSize, this._length, this._radius, this._outer] = [found.size, found.length, found.radius,
            found.outer];
        if (this._skin)
            this._skin.iconSize = found.size;
    }

    _build() {
        const scale = scaleFactor(), [cx, cy] = this._middle, {_outer: outer} = this;
        this._text = new St.BoxLayout({style_class: 'dockster-radial-text', orientation: Clutter.Orientation.VERTICAL});
        this._name = new St.Label({style_class: 'dockster-radial-name', x_align: Clutter.ActorAlign.CENTER});
        this._name.clutter_text.set({
            line_wrap: true,
            line_alignment: Pango.Alignment.CENTER,
            ellipsize: Pango.EllipsizeMode.END,
        });
        this._title = new St.Label({style_class: 'dockster-radial-title', x_align: Clutter.ActorAlign.CENTER});
        this._dots = new St.BoxLayout({style_class: 'dockster-radial-dots', x_align: Clutter.ActorAlign.CENTER});
        [this._name, this._title, this._dots].forEach(child => this._text.add_child(child));
        this.add_child(this._text);

        this._ring = new St.Widget({
            style_class: 'dockster-radial-ring',
            layout_manager: new Clutter.FixedLayout(),
            width: this.width,
            height: this.height,
        });
        toggleStyleClass(this._ring, 'dockster-zooms', this._zooms);
        toggleStyleClass(this._ring, 'dockster-super', Boolean(this._skin));
        toggleStyleClass(this, 'dockster-light', this._dock.isLight && !this._panel);
        this.add_child(this._ring);

        const size = ARROW * scale, off = outer + ARROW_GAP * scale;
        const arrows = [
            ['go-previous', _('Back'), -1, cx - off - size],
            ['go-next', _('Next'), 1, cx + off],
        ];
        this.arrows = arrows.map(([icon, name, by, x]) => {
            const button = new St.Button({
                style_class: 'dockster-radial-arrow',
                child: new St.Icon({icon_name: `${arrow(icon, false)}-symbolic`, icon_size: 22}),
                can_focus: true,
                accessible_name: name,
                x,
                y: cy - size / 2,
                width: size,
                height: size,
                visible: this._pages.length > 1,
            });
            button.connect('clicked', () => this.turn(by));
            this.add_child(button);
            return button;
        });
        for (const actor of this._panel ? [this._text, ...this.arrows] : [])
            actor.add_style_class_name('dockster-super-panel');
    }

    /** Under it: the screen a little darker, and its disc. */
    _makeBackground() {
        const {x, y, width, height} = this;
        const [cx, cy] = this._middle;
        const size = Math.round(this._outer) * 2;
        this._veil = new St.Widget({style_class: 'dockster-radial-veil', x, y, width, height, opacity: 0});
        this._disc = new Backdrop({blurrable: this._settings.get_boolean('radial-blur')});
        this._disc.set_pivot_point(0.5, 0.5);
        this._disc.bgActor.add_style_class_name('dockster-radial-disc');
        for (const actor of [this._veil, this._disc])
            this.get_parent().insert_child_below(actor, this);
        this._disc.setRect({
            x: Math.round(x + cx - size / 2),
            y: Math.round(y + cy - size / 2),
            width: size,
            height: size,
        });
        this._disc.connectObject('blurred-changed', () => this._syncDisc(), this);
        this._syncDisc();
        this._dress();
    }

    /** What fly-outs look like in the super theme, or null. */
    get _panel() {
        return this._skin?.theme.panelStyle() ?? null;
    }

    /** All that is the super theme's, as far as its pictures are there. */
    _dress() {
        if (!this._skin || !this._disc)
            return;
        [...this._items, ...this._leaving].forEach(({item}) => this._skin.dress(item));
        for (const [i, button] of this.arrows.entries()) {
            const look = button.has_style_class_name('dockster-super-arrow') ? null
                : this._skin.makeArrow(button, button.width, i === 0);
            if (look) {
                button.add_style_class_name('dockster-super-arrow');
                button.set_child(look);
            }
        }
        if (this._art)
            return;
        this._art = this._skin.makeDisc(this._outer, this._radius);
        if (!this._art)
            return;
        const {x, y, _middle: [cx, cy], _outer: outer} = this;
        this._art.set_position(Math.round(x + cx - outer), Math.round(y + cy - outer));
        this.get_parent().insert_child_above(this._art, this._disc);
        this._draw();
    }

    /** As the dock's: blurred, only a colour the user has chosen goes over it (DockLook.sync). */
    _syncDisc() {
        const {colour, gradient, opacity, chosen} = this._dock.look.background;
        const {blurred} = this._disc, {_panel: panel} = this;
        if (panel) {
            const tint = {opacity: blurred ? 0 : panel.opacity, tint: blurred ? panel.opacity : 0};
            this._disc.setLook({colour: panel.colour, gradient: null, ...tint,
                radius: this._outer / scaleFactor(), edge: null});
            return;
        }
        this._disc.setLook({
            colour,
            gradient: blurred && !chosen ? null : gradient,
            opacity: blurred ? 0 : Math.max(FAINTEST, opacity),
            tint: blurred && chosen ? opacity : 0,
            radius: this._outer / scaleFactor(),
            edge: null,
            border: this._dock.look.border,
        });
    }

    get backdrop() {
        return this._disc;
    }

    /** The page of the moment. */
    _fill() {
        const page = this._pages[this._page], keys = page?.keys ?? [];
        this._items = keys.map((key, i) => {
            const item = this._contents.make(key, this._host);
            this._ring.add_child(item);
            item.setIconSize(this._iconSize);
            item.setZoomPivot(0.5, 0.5);
            item.sync();
            this._skin?.dress(item);
            return {item, n: i, angle: angleOf(i, keys.length), zoom: 0};
        });
        this._title.text = page
            ? page.parts > 1 ? _('{title}, {part} of {parts}', page) : page.title
            : _('Nothing to show yet');
        this._dots.destroy_all_children();
        const dot = here => new St.Widget({style_class: `dockster-radial-dot${here ? ' dockster-radial-here' : ''}`});
        if (this._pages.length > 1)
            this._pages.forEach((_p, i) => this._dots.add_child(dot(i === this._page)));
        this._sayName(null);
    }

    /** What the pointer or the keyboard is on, in the middle; else which page it is. */
    _sayName(item) {
        if (item && !item.hover && item === this._named)
            item = this._items.map(({item: other}) => other).find(other => other.hover) ?? null;
        else if (item && !item.hover && item !== global.stage.key_focus)
            return; // (a widget says something new: only if it is the one)
        this._named = item;
        this._name.text = item?.labelText ?? '';
        this._name.visible = Boolean(item);
        this._title.visible = !item;
        this._placeText();
    }

    _placeText() {
        const [cx, cy] = this._middle, width = Math.round((this._radius - this._length * 0.62) * 2);
        this._text.width = width;
        const [, height] = this._text.get_preferred_height(width);
        this._text.set_position(Math.round(cx - width / 2), Math.round(cy - height / 2));
    }

    /** Notifications, sounds, windows and progress may be others now. */
    sync() {
        this._items.forEach(({item}) => item.sync());
    }

    get items() {
        return this._items.map(({item}) => item);
    }

    get page() {
        return this._page;
    }

    get pages() {
        return this._pages;
    }

    get isOpen() {
        return this._way > 0;
    }

    get settled() {
        return this._come === 1 && !this._leaving.length;
    }

    get menuManager() {
        return this._host.menuManager;
    }

    // ---- Coming and going ----

    get _still() {
        return isStill();
    }

    get _zooms() {
        return zooms(this._settings);
    }

    get _animation() {
        return RADIAL_ANIMATIONS[this._settings.get_string('radial-animation')] ?? RADIAL_ANIMATIONS.vacuum;
    }

    /** Says whether it could: something else may have the keyboard. */
    open() {
        Main.layoutManager.addTopChrome(this);
        setPlaced(this);
        this._grab = Main.pushModal(this, {actionMode: Shell.ActionMode.SYSTEM_MODAL});
        if (this._grab.is_revoked()) {
            this.destroy();
            return false;
        }
        global.compositor.disable_unredirect(); // over full screens too
        this._shownOver = true;
        this._makeBackground();
        this._dock.connectObject('destroy', () => this.close({now: true}), this);
        const before = global.display.focus_window;
        global.display.connectObject('window-created', () => this.close(), 'notify::focus-window', () => {
            const now = global.display.focus_window;
            if (now && now !== before)
                this.close();
        }, this);
        if (this._still)
            this._come = 1;
        this._fill();
        this._draw();
        this._timeline.start();
        return true;
    }

    close({now = false} = {}) {
        if (this._way < 0 && !now)
            return;
        this._way = -1;
        this._release();
        this.reactive = false;
        this._host.menuManager.activeMenu?.close();
        this.emit('closed');
        if (now || this._still)
            this.destroy();
        else
            this._timeline.start();
    }

    destroy() {
        this._veil?.destroy();
        this._disc?.disconnectObject(this);
        this._disc?.destroy();
        this._art?.destroy();
        this._skin?.stop();
        this._veil = this._disc = this._art = null;
        super.destroy();
    }

    _release() {
        if (!this._grab)
            return;
        Main.popModal(this._grab);
        this._grab = null;
    }

    _stop() {
        this._release();
        this._timeline.stop();
        for (const id of [this._closeId, this._refreshId].filter(Boolean))
            global.compositor.get_laters().remove(id);
        this._closeId = this._refreshId = 0;
        global.display.disconnectObject(this);
        if (this._shownOver)
            global.compositor.enable_unredirect();
        this._shownOver = false;
        for (const {item} of [...this._items, ...this._leaving])
            item.destroy();
        this._items = [];
        this._leaving = [];
    }

    /** Something on it was clicked. It goes, unless that opened a menu or a panel that points at it. */
    _used() {
        // The camera must not have it in its picture.
        const camera = this._items.some(({item}) => item.key === 'show-screenshot' && item.hover);
        if (camera && global.get_pointer()[2] & Clutter.ModifierType.BUTTON3_MASK)
            return;
        if (camera)
            [this, this._veil, this._disc, this._art].forEach(actor => actor?.hide());
        this._closeId ||= global.compositor.get_laters().add(Meta.LaterType.IDLE, () => {
            this._closeId = 0;
            if (!this._host.menuManager.activeMenu)
                this.close({now: camera});
            return false;
        });
    }

    /** A menu of its own opened, or closed: if the hotkey was let go meanwhile, it goes too. */
    _menuChanged() {
        if (this._host.menuManager.activeMenu)
            return;
        this._timeline.start();
        if (this._stale)
            this.queueRefresh();
        if (this._held && this._letGo)
            this.close();
    }

    // ---- Pages ----

    /** A setting changed, so what is on it may have: made anew, once no menu points at it. */
    queueRefresh() {
        this._stale = true;
        this._refreshId ||= global.compositor.get_laters().add(Meta.LaterType.IDLE, () => {
            this._refreshId = 0;
            if (this.isOpen && !this._host.menuManager.activeMenu)
                this._refresh();
            return false;
        });
    }

    _refresh() {
        this._stale = false;
        const old = this._items;
        this._pages = pagesOf(this._contents.sections, this._settings.get_int('radial-items'));
        this._page = Math.max(0, Math.min(this._page, this._pages.length - 1));
        this.arrows.forEach(arrow => (arrow.visible = this._pages.length > 1));
        this.grab_key_focus(); // before the item that has it goes
        this._fill();
        old.forEach(({item}) => item.destroy());
        this._draw();
        this._timeline.start();
    }

    /** by: 1 or -1; after the last comes the first */
    turn(by) {
        const {length} = this._pages;
        this._goTo((this._page + by + length) % Math.max(1, length), by);
    }

    /** by: which way it goes round meanwhile */
    _goTo(page, by) {
        if (page === this._page || !this.isOpen)
            return;
        if (this.items.includes(global.stage.key_focus))
            this.grab_key_focus(); // before the item that has it goes
        this._leaving.forEach(({item}) => item.destroy());
        this._leaving = this._items;
        this._leaving.forEach(({item}) => (item.reactive = false));
        this._turned = 0;
        this._by = Math.sign(by);
        this._page = page;
        this._fill();
        if (this._still)
            this._turned = 1;
        this._draw();
        this._timeline.start();
    }

    // ---- Each frame ----

    _frame() {
        const dt = Math.min(this._timeline.get_delta() / 1000, LONGEST_FRAME_S);
        const time = Math.max(0.05, this._settings.get_int('radial-time') / 1000);
        this._come = Math.max(0, Math.min(1, this._come + this._way * dt / time));
        if (this._leaving.length)
            this._turned = Math.min(1, this._turned + dt / PAGE_S);
        const zooming = this._followPointer(dt);
        this._draw();
        if (this._come === 0 && this._way < 0) {
            this.destroy();
            return;
        }
        if (this.settled && this.isOpen && !zooming)
            this._timeline.stop();
    }

    /** Says whether anything still changes. */
    _followPointer(dt) {
        const [x, y] = global.get_pointer();
        const [cx, cy] = this._middle;
        const wanted = this._zooms && this.isOpen && !this._host.menuManager.activeMenu;
        const near = Math.exp(-dt / ZOOM_S);
        let moving = false;
        for (const entry of this._items) {
            const chosen = this._byKeys && entry.item === global.stage.key_focus;
            const to = !wanted
                ? 0
                : this._byKeys
                    ? Number(chosen)
                    : nearness(x - this.x - cx, y - this.y - cy, entry.angle, this._radius, this._length);
            const next = to + (entry.zoom - to) * near;
            moving ||= Math.abs(to - next) > 0.002;
            entry.zoom = Math.abs(to - next) > 0.002 ? next : to;
        }
        return moving;
    }

    _draw() {
        const {_animation: animation, _come: come} = this, disc = animation.disc(come);
        this._veil.opacity = Math.round(255 * come);
        for (const actor of [this._disc, this._art].filter(Boolean))
            actor.set({opacity: Math.round(255 * disc.alpha), scale_x: disc.scale, scale_y: disc.scale});
        for (const actor of [this._text, ...this.arrows])
            actor.opacity = Math.round(255 * Math.max(0, come * 2 - 1));
        const e = this._leaving.length ? 1 - (1 - this._turned) ** 3 : 1;
        for (const entry of this._items)
            this._place(entry, this._items.length, {turn: this._by * PAGE_TURN * (1 - e) || 0, alpha: e});
        if (this._leaving.length && this._turned === 1) {
            this._leaving.forEach(({item}) => item.destroy());
            this._leaving = [];
        }
        for (const entry of this._leaving)
            this._place(entry, this._leaving.length, {turn: -this._by * PAGE_TURN * e, alpha: 1 - e});
    }

    _place({item, n, angle, zoom}, count, {turn, alpha}) {
        const [cx, cy] = this._middle;
        const state = this._animation.at(this._come, n, count);
        const at = angle + state.turn + turn;
        const more = 1 + (this._dock.iconZoomMax - 1) * zoom; // (outwards too, as there is room)
        const r = this._radius * state.r + (more - 1) * this._length * 0.32;
        const [, , width, height] = item.get_preferred_size();
        item.set_position(Math.round(cx + r * Math.cos(at) - width / 2),
            Math.round(cy + r * Math.sin(at) - height / 2));
        item.opacity = Math.round(255 * state.alpha * alpha);
        item.setZoom(more);
        if (state.scale !== 1 || state.stretch !== 1) {
            const along = 1 + (state.stretch - 1) * Math.abs(Math.cos(at));
            const down = 1 + (state.stretch - 1) * Math.abs(Math.sin(at));
            item.set_scale(more * state.scale * along / down, more * state.scale * down / along);
        }
    }

    // ---- The mouse and the keyboard ----

    vfunc_event(event) {
        switch (event.type()) {
        case Clutter.EventType.MOTION:
            this._pointed();
            return Clutter.EVENT_PROPAGATE;
        case Clutter.EventType.BUTTON_PRESS:
            return this._pressed(event);
        case Clutter.EventType.SCROLL:
            return this._scrolled(event);
        case Clutter.EventType.KEY_PRESS:
            return this._keyPressed(event);
        case Clutter.EventType.KEY_RELEASE:
            return this._keyReleased(event);
        default:
            return Clutter.EVENT_PROPAGATE;
        }
    }

    /** Beside it: it goes. */
    _pressed(event) {
        const target = global.stage.get_event_actor(event);
        const [x, y] = event.get_coords();
        const [cx, cy] = this._middle;
        if (target !== this || Math.hypot(x - this.x - cx, y - this.y - cy) < this._outer)
            return Clutter.EVENT_PROPAGATE;
        this.close();
        return Clutter.EVENT_STOP;
    }

    _scrolled(event) {
        const by = notches(event), now = Date.now();
        if (by && now - (this._wheeled ?? 0) > WHEEL_MS) {
            this._wheeled = now;
            this.turn(by > 0 ? -1 : 1);
        }
        return Clutter.EVENT_STOP;
    }

    /** The pointer has it again. */
    _pointed() {
        if (this._byKeys) {
            this._byKeys = false;
            this.grab_key_focus();
            this._sayName(null);
        }
        this._timeline.start();
    }

    _keyPressed(event) {
        const {items} = this;
        const symbol = event.get_key_symbol();
        const control = event.get_state() & Clutter.ModifierType.CONTROL_MASK;
        switch (symbol) {
        case Clutter.KEY_Escape:
            this.close();
            break;
        case Clutter.KEY_Page_Up:
        case Clutter.KEY_Page_Down:
            this._turnByKey(symbol === Clutter.KEY_Page_Up ? -1 : 1);
            break;
        case Clutter.KEY_Left:
        case Clutter.KEY_KP_Left:
        case Clutter.KEY_Right:
        case Clutter.KEY_KP_Right: {
            const way = symbol === Clutter.KEY_Left || symbol === Clutter.KEY_KP_Left ? -1 : 1;
            if (control || !this._chooseTowards([way, 0]))
                this._turnByKey(way, true);
            break;
        }
        case Clutter.KEY_Up:
        case Clutter.KEY_KP_Up:
            this._chooseTowards([0, -1]);
            break;
        case Clutter.KEY_Down:
        case Clutter.KEY_KP_Down:
            this._chooseTowards([0, 1]);
            break;
        case Clutter.KEY_Tab:
            this._chooseNext(1);
            break;
        case Clutter.KEY_ISO_Left_Tab:
            this._chooseNext(-1);
            break;
        case Clutter.KEY_Home:
            this._choose(items[0]);
            break;
        case Clutter.KEY_End:
            this._choose(items.at(-1));
            break;
        default:
            return !control && this._findByLetter(event) ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    /** Which one the keyboard is on, or null. */
    get _at() {
        const at = this.items.indexOf(global.stage.key_focus);
        return at < 0 ? null : at;
    }

    /** By keyboard: Enter then uses it, and the Menu key opens its menu. */
    _choose(item) {
        if (!item)
            return;
        this._byKeys = true;
        item.grab_key_focus();
        this._sayName(item);
        this._timeline.start();
    }

    /** Says whether there was anything further that way. */
    _chooseTowards(way) {
        const {items} = this, next = towards(this._at, items.length, way);
        this._choose(items[next]);
        return next !== null;
    }

    _chooseNext(by) {
        const {items, _at: at} = this, {length} = items;
        this._choose(items[at === null ? by > 0 ? 0 : length - 1 : (at + by + length) % length]);
    }

    /** on: it goes on from the side it came in at; else from the top */
    _turnByKey(by, on = false) {
        const chosen = this._at !== null;
        this.turn(by);
        if (chosen)
            this._choose(this.items[on ? towards(null, this.items.length, [-by, 0]) : 0]);
    }

    /** The next one with a name that begins with it, here or on the pages after. */
    _findByLetter(event) {
        const letter = plain(event.get_key_unicode() ?? '');
        if (!/[\p{L}\p{N}]/u.test(letter))
            return false;
        const all = this._pages.flatMap(({keys}, page) => keys.map((key, n) => ({
            page,
            n,
            name: plain(this._contents.nameOf(key)),
        })));
        const from = all.findIndex(({page, n}) => page === this._page && n === (this._at ?? 0)) +
            (this._at === null ? 0 : 1);
        const found = [...all.slice(from), ...all.slice(0, from)].find(({name}) => name.startsWith(letter));
        if (!found)
            return false;
        this._goTo(found.page, found.page < this._page ? -1 : 1);
        this._choose(this.items[found.n]);
        return true;
    }

    /** The hotkey was let go: its modifiers, or its key if it has none. An open menu may still be used. */
    _keyReleased(event) {
        if (this._mask ? !(global.get_pointer()[2] & this._mask) : event.get_key_code() === this._code)
            this._letGo = true;
        if (!this._held || !this._letGo || this._host.menuManager.activeMenu)
            return Clutter.EVENT_PROPAGATE;
        this.close();
        return Clutter.EVENT_STOP;
    }
});
