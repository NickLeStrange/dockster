// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dresses a dock in a super theme: its bar, a slot for each app and widget, orbs for the meters and corners for a
// taskbar. Only for a dock or taskbar at the bottom; without a super theme, none of this is there.
//
// A theme measures in units: an app's slot is 100 of them high. How large that is on the screen follows from the size
// the user gave the icons.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {cssColour} from '../shared/colours.js';
import {shortDate} from '../shared/dates.js';
import {pictureFolders} from '../shared/superTheme.js';
import {isBuiltIn, readTheme, themeFile} from '../shared/superThemes.js';
import {wornTheme} from '../shared/superWidgets.js';
import {watchFile, watchFolder} from '../shared/watching.js';
import {PRIMARY_AND_SECONDARY} from './buttons.js';
import {SuperLook} from './superLook.js';
import {isMeter, meterNow} from './superSign.js';
import {focusRing, Slot} from './superSlot.js';
import {SuperPictures} from '../shared/superPictures.js';
import {scaleFactor, toggleStyleClass} from './util.js';

const METER = /^show-(cpu|memory|disk|gpu|network)$/;
const KINDS = {'show-start-menu': 'start', 'show-digital-clock': 'clock'};
const SIDES = ['left', 'right'];
const OVERLAP = 34; // units that an end reaches over the bar
const LOWER_S = 0.42; // unless the theme says otherwise
const MOVE = Clutter.AnimationMode.EASE_IN_OUT_CUBIC;
const POWER = 'org.freedesktop.UPower', DISPLAY = '/org/freedesktop/UPower/devices/DisplayDevice';

/** What stands at an end of the dock: a corner, a meter's orb, or that in this. */
const End = GObject.registerClass(
class End extends St.Button {
    constructor(skin) {
        super({button_mask: PRIMARY_AND_SECONDARY, track_hover: true, can_focus: true});
        this._skin = skin;
        [this._holder, this._low] = [0, 1].map(() => new St.Widget({layout_manager: new Clutter.FixedLayout()}));
        this._both = new St.Widget({layout_manager: new Clutter.FixedLayout()});
        this._both.add_child(this._holder);
        this._both.add_child(this._low);
        this.set_child(this._both);
        this.lower(0);
        this.connect('clicked', (_button, button) => {
            if (button === Clutter.BUTTON_SECONDARY)
                this.widget?.openMenu();
            else
                this.widget?.activate();
        });
        this.connect('popup-menu', () => this.widget?.openMenu());
        this.connect('key-press-event', (_button, event) => skin.dock.onKey(event));
        for (const change of ['notify::hover', 'key-focus-in', 'key-focus-out'])
            this.connect(change, () => this.sync());
        this._keyLabel = new St.Label({visible: false});
        this._keyPlace = new St.Bin({child: this._keyLabel, x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER});
        this._both.add_child(this._keyPlace);
    }

    /** What is in it as well: a button would put that in its middle. */
    setSize(width, height) {
        this.set_size(width, height);
        this._both.set_size(width, height);
        this._holder.set_size(width, height);
        this._keyPlace.set_size(width, height);
        this._dropRing(); // (it has another size now)
    }

    /** As indicators.js has it; as large as those on the dock, also while this is lowered. */
    showKey(key, chosen = false) {
        const size = Math.max(11, Math.round(this._skin.dock.iconSize * 0.34));
        this._keyLabel.set({visible: key !== null, text: key ?? '',
            style_class: `dockster-key${chosen ? ' dockster-key-chosen' : ''}`});
        this._keyLabel.set_style(`font-size: ${Math.round(size / this.scale_x)}px;`);
    }

    _dropRing() {
        this._ring?.destroy();
        this._ring = null;
    }

    /** Another one, as it may be lowered or raised meanwhile. */
    syncRing() {
        if (this._ringScale !== this.scale_x)
            this._dropRing();
        this._ringScale = this.scale_x;
        if (!this.has_key_focus()) {
            this._dropRing();
        } else if (!this._ring) {
            const {theme, unit} = this._skin, {width, height} = this;
            this._ring = focusRing(theme, unit, width, height, Math.min(width, height) / 2, this.scale_x);
            this._both.add_child(this._ring);
        }
    }

    /**
     * looks: the ready ones, the lowest first; widget: whose orb it is, or null; low: those for while it is lowered, if
     * the theme has some, `x` px from its left and `smallest` times its size
     */
    show(key, looks, widget, low = {looks: []}) {
        this.widget = widget;
        this.reactive = this.can_focus = Boolean(widget);
        if (key !== this._key) {
            this._holder.destroy_all_children();
            this._low.destroy_all_children();
            looks.forEach(look => this._holder.add_child(this._skin.makeLook(look)));
            low.looks.forEach(look => this._low.add_child(this._skin.makeLook(look)));
            this._key = key;
        }
        if (low.looks.length) { // as large as it is meant to be once all of this is that small
            this._low.set_scale(1 / low.smallest, 1 / low.smallest);
            this._low.x = low.x / low.smallest;
        }
        this.sync();
    }

    /** How far it is lowered, 0..1: one turns into the other on the way. */
    lower(part) {
        const between = (from, to) => Math.min(1, Math.max(0, (part - from) / (to - from)));
        const isDrawn = this._low.get_n_children() > 0;
        const tall = isDrawn ? 1 - between(0.4, 0.95) : 1;
        for (const [actor, seen] of [[this._holder, tall], [this._low, between(0.3, 0.8)]])
            actor.set({opacity: Math.round(255 * seen), visible: seen > 0});
    }

    sync() {
        this.syncRing();
        const {isLow} = this._skin, isPointed = this.hover || this.has_key_focus();
        const {states, fields, level} = this._skin.stateOf(this.widget, isPointed);
        this.accessible_name = this.widget?.labelText ?? '';
        for (const look of [...this._holder.get_children(), ...this._low.get_children()]) {
            Object.entries({...states, empty: !this.widget, lowered: isLow, raised: !isLow})
                .forEach(([name, on]) => look.setState(name, on));
            look.setFields(fields);
            if (level !== null)
                look.setLevel(level);
        }
    }
});

export class SuperSkin {
    /** Nothing is dressed before load(), which needs the dock to be there as a whole, and among all docks. */
    constructor(dock) {
        this._dock = dock;
        this._slots = new Map(); // item -> Slot
        this._ends = new Map(); // side -> End
        this.on = false;
        this._charge = 1;
        this._bars = [null, null]; // {folder, width, actor}: the usual one, and over it that between lowered ends
        this.isLow = false; // tall ends make room for a window
        this._lowering = new St.Adjustment({actor: dock, lower: 0, upper: 1, value: 0});
        this._lowering.connect('notify::value', () => this._lower());
        dock.settings.connectObject('changed::super-themes', () => this.load(), 'changed::super-theme',
            () => this.load(), 'changed::super-lower', () => dock.autohide.queueCheck(), this);
    }

    get dock() {
        return this._dock;
    }

    // ---- By keyboard ----

    /** Those at its ends that can be used. */
    get _usableEnds() {
        return this.on ? [...this._ends.values()].filter(end => end.visible && end.widget) : [];
    }

    get endItems() {
        return this._usableEnds.map(({widget}) => widget);
    }

    /** Where this is, if it is at an end; it has showKey() as well. */
    endOf(item) {
        return this._usableEnds.find(({widget}) => widget === item) ?? null;
    }

    get hasKeys() {
        return this._usableEnds.some(end => end.has_key_focus());
    }

    /** The arrow keys go on from the dock to its ends, and back. Says whether they did. */
    goByKey(event) {
        const way = {[Clutter.KEY_Left]: -1, [Clutter.KEY_Right]: 1}[event.get_key_symbol()], ends = this._usableEnds;
        const middle = actor => actor.get_transformed_position()[0] + actor.get_transformed_size()[0] / 2;
        if (!way || !ends.length)
            return false;
        const all = this._dock.zoomItems.filter(item => item.can_focus && item.reactive).concat(ends)
            .map(actor => ({actor, x: middle(actor)})).sort((a, b) => a.x - b.x).map(({actor}) => actor);
        const from = global.stage.key_focus, to = all.includes(from) && all[all.indexOf(from) + way];
        if (!to || !ends.includes(from) && !ends.includes(to))
            return false;
        to.grab_key_focus();
        return true;
    }

    /** The keys on the dock came, or went. */
    syncKeys() {
        this._slots.forEach(slot => slot.sync());
    }

    // ---- The theme ----

    get _wanted() {
        const {docks, settings, position, free} = this._dock;
        return settings.get_boolean('super-themes') && position === 'bottom' && !free.on && !docks.contrast.on;
    }

    /** The theme is another, or has changed. A broken one leaves the last good one. */
    load() {
        const was = this.on;
        if (!this._wanted) {
            this._drop();
        } else {
            const name = wornTheme(this._dock.settings), file = themeFile(name);
            const isKept = this.theme && name === this.name && isBuiltIn(file);
            this._watch(file);
            try {
                // (after an update, the files are already the next version's, until the next login)
                const {theme, path} = isKept ? this : readTheme(name);
                if (theme.key !== this.theme?.key) {
                    this._undress();
                    this.name = name;
                    this.theme = theme;
                    this.pictures?.stop();
                    this.pictures = new SuperPictures(path, theme, {
                        made: () => this.sync(),
                        failed: message => this._tell(message),
                    });
                }
                this.on = true;
                this._hideWhileLoading();
            } catch (e) {
                this._tell(e.message);
            }
        }
        if (this.on) {
            this._followCharge();
            this._dock.docks.superBrings.queueSync();
        }
        if (was !== this.on || this.on)
            this._refit();
    }

    /** Not for the same one again, as when an icon has another size: what is there stays until there is better. */
    _hideWhileLoading() {
        const loaded = `${this.theme.key} ${this.layout}`;
        if (loaded === this._loaded)
            return;
        this._loaded = loaded;
        this._dock.docks.superLoading.begin(this._dock);
    }

    _tell(message) {
        if (message !== this._told)
            Main.notifyError('Dockster', message);
        this._told = message;
        console.warn(`dockster: super theme: ${message}`);
    }

    /** Whoever makes a theme sees each change as the file, or a picture of it, is saved. */
    _watch(file) {
        if (isBuiltIn(file)) {
            this._stopWatching();
            return;
        }
        let folders = [];
        try {
            folders = pictureFolders(new TextDecoder().decode(file.load_contents(null)[1]))
                .map(name => name ? file.get_parent().resolve_relative_path(name) : file.get_parent());
        } catch {} // it is gone, or can't be read: load() says so
        const all = [file, ...folders].map(one => one.get_path()).join('\n');
        if (this._watched === all)
            return;
        this._stopWatching();
        this._watched = all;
        const changed = () => {
            this._loadId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
                this._loadId = 0;
                this._told = null;
                this.load();
                return GLib.SOURCE_REMOVE;
            });
        };
        this._watches = [watchFile(file, changed), ...folders.map(folder => watchFolder(folder, changed))];
    }

    _stopWatching() {
        this._watches?.forEach(stop => stop());
        this._watches = this._watched = null;
    }

    /** All sizes on the dock are others now. */
    _refit() {
        const dock = this._dock;
        dock.docks.superPanels.sync();
        dock.docks.superTopBar.sync();
        dock.docks.superGnome.queue();
        dock.docks.superApps.queue();
        dock.docks.radial?.prepareSoon();
        toggleStyleClass(dock, 'dockster-super', this.on);
        dock.look.backdrop.syncVisible();
        dock.syncZoomSetting();
        dock.resizeIcons();
        dock.onLightChanged();
        dock.autohide.onGeometryChanged();
        this.sync();
    }

    // ---- Sizes ----

    /** px of the pictures for one of the stage */
    get density() {
        return this._dock.get_resource_scale();
    }

    get clock() {
        return this._dock.docks.lookClock;
    }

    /** px of the stage for one unit */
    get unit() {
        return this._dock.iconSize * scaleFactor() / (100 - 2 * this.insetOf('app', 'icon', 12));
    }

    /** units of room round the picture in a slot of this kind */
    insetOf(kind, name, usual) {
        return this.theme.number(this.theme.find(this.theme.slot(kind, this.layout), name), 'inset', usual);
    }

    /** px, as icons are measured, of the picture of a widget. */
    get widgetSize() {
        return Math.max(8, Math.round((100 - 2 * this.insetOf('widget', 'symbol', 25)) * this.unit / scaleFactor()));
    }

    /** For the system's own symbols in the slots. */
    get inkStyle() {
        return `color: ${cssColour(this.ink, 1)};`;
    }

    /** What is drawn in the slots is in this colour, [r, g, b]; null: the theme is off. */
    get ink() {
        return this.on ? this.theme.ink(this.layout) : null;
    }

    get layout() {
        return this._dock.placement.hasAreas ? 'taskbar' : 'dock';
    }

    _d(key, usual) {
        return this.theme.number(this.theme.dock, key, usual);
    }

    /** What is worked out from the theme and the widgets there are, once: it is asked for again and again. */
    _known(key, make) {
        const {theme, layout} = this;
        if (this._facts?.theme !== theme || this._facts.layout !== layout)
            this._facts = {theme, layout, all: new Map()};
        const {all} = this._facts;
        if (!all.has(key))
            all.set(key, make());
        return all.get(key);
    }

    /** How far each end reaches into the dock, units; what is there stands a little before the bar. */
    get _reach() {
        return this._known('reach', () => Object.fromEntries(SIDES.map(side => {
            const all = this._endParts(side).map(({element}) => element);
            const width = Math.max(0, ...all.map(e => this._widthOf(e)));
            const over = Math.max(0, ...all.map(e => this.theme.number(e, 'overlap', OVERLAP)));
            return [side, {width, over, in: Math.max(0, width - over)}];
        })));
    }

    _widthOf(element) {
        return this.theme.number(element, 'width', this.theme.number(element, 'size', 100));
    }

    /** The room round its things, and between them, px of CSS: {padding: [top, right, bottom, left], spacing} */
    get room() {
        const side = this._d('padding', 12), top = this._d('slots-at', 10), high = this._d('height', 120);
        const px = this.unit / scaleFactor(), of = units => Math.max(0, Math.round(units * px));
        return {padding: [of(top), of(side), of(high - top - 100), of(side)], spacing: of(this._d('gap', 8))};
    }

    /** px of the screen that its things leave to the ends, [left, right], as those are, or are to be */
    get insets() {
        return SIDES.map(side => Math.round(this._endRoom(side) * this.unit));
    }

    /** Units that things on a taskbar leave to the end at this side */
    _endRoom(side, isLow = this.isLow) {
        const raised = this.layout === 'taskbar' ? this._reach[side].in : 0;
        return isLow ? Math.min(raised, this._lowReach(side)) : raised;
    }

    /** px of the screen that ends on their way down still take: there is no room for more apps yet */
    get claimed() {
        return this.isLow && this._isMoving
            ? SIDES.reduce((sum, side) => sum + this._endRoom(side, false) - this._endRoom(side), 0) * this.unit : 0;
    }

    /** px of the screen that the ends take beside a dock */
    get outside() {
        const {left, right} = this._reach;
        return this.layout === 'taskbar' ? 0 : (left.in + right.in) * this.unit;
    }

    /** What the ends take of the bar, and beside it, px of the screen (shared/petGround.js) */
    get ends() {
        if (!this.on)
            return null;
        const {left, right} = this._reach, px = units => Math.ceil(units * this.unit);
        return this.layout === 'taskbar' ? {before: px(left.width), after: px(right.width)}
            : {before: px(left.width - left.in), after: px(right.width - right.in),
                beside: [px(left.in), px(right.in)]};
    }

    // ---- What goes where ----

    /** The corner and the orb at this side: [{element, widget}] */
    _endParts(side) {
        return this._known(`parts ${side}`, () => this._findEndParts(side));
    }

    _findEndParts(side) {
        const layout = this.layout, corner = this.theme.corner(side, layout);
        const found = this._dock.widgets.filter(widget => this._isOrb(widget))
            .map(widget => ({widget, element: this.theme.orb(widget.key.match(METER)[1], layout)}))
            .find(({element}) => element?.get('place') === side);
        return [...corner ? [{element: corner, widget: null}] : [], ...found ? [found] : []];
    }

    /** A meter whose look is this theme's, not another the user chose. */
    _isOrb(widget) {
        const {superWidgets} = this._dock.docks;
        return widget.dock === this._dock && isMeter(widget) && superWidgets.followsDock(widget) &&
            !superWidgets.hasShape(widget);
    }

    _elementFor(item) {
        const meter = this._isOrb(item) && item.key.match(METER)[1], layout = this.layout;
        const {superWidgets} = this._dock.docks, orb = meter && this.theme.orb(meter, layout);
        if (orb && orb.get('place', 'row') === 'row')
            return orb;
        // (the user chose another)
        const isOwn = item.key in KINDS && (!superWidgets.followsDock(item) ||
            KINDS[item.key] === 'clock' && superWidgets.hasShape(item));
        const isApp = item.isLauncher && item !== this._dock.showApps;
        return this.theme.slot(isApp ? 'app' : !isOwn && KINDS[item.key] || 'widget', layout);
    }

    _job(element, w, h, more = {}) {
        const density = this._dock.get_resource_scale();
        return {element: this.theme.things.indexOf(element), w, h, scale: this.unit * density,
            layout: this.layout, ...more};
    }

    makeLook(look) {
        const actor = new SuperLook(look, this._dock.get_resource_scale(), this._dock.docks.lookClock, this._fields);
        actor.name = look.folder.split('/').at(-1);
        return actor;
    }

    /** Everything that is on the dock now gets what is its own. */
    sync() {
        if (!this.on || !this._dock.get_stage() || this._syncing)
            return;
        this._facts = null;
        this._hideWhileLoading(); // (a dock that becomes a taskbar has other ends)
        this._syncing = true;
        const dock = this._dock;
        this._hidden = (this._hidden ?? []).filter(widget => dock.widgets.includes(widget)); // others are gone
        // (those there is no room for are ready for when there is)
        const items = [...new Set([...dock.zoomItems, ...this._hidden, ...dock.moreApps.waiting])];
        const atEnds = SIDES.flatMap(side => this._endParts(side)).map(({widget}) => widget).filter(Boolean);
        this._hidden.filter(widget => !atEnds.includes(widget)).forEach(widget => widget.show());
        this._hidden = atEnds;
        atEnds.forEach(widget => widget.hide());
        const here = new Set(items.filter(item => !atEnds.includes(item) && item.frame && dock.contains(item)));
        for (const [item, slot] of this._slots) {
            if (!here.has(item)) {
                slot.stop();
                this._slots.delete(item);
            }
        }
        here.forEach(item => this._dress(item));
        const {separators, ownSeparators} = dock.items, added = new Set(ownSeparators.values());
        separators.forEach(line => line.dress(this._separator(added.has(line))));
        this._syncing = false;
        this.place();
    }

    /** What is in it may be wider now. */
    refit(item) {
        this._facts = null; // (it may be a meter with another look now)
        if (this.on && !this._syncing && this._slots.has(item))
            this._dress(item);
    }

    _dress(item) {
        const element = this._elementFor(item);
        if (!element)
            return;
        const shows = this.theme.find(element, 'icon') || this.theme.find(element, 'symbol'), {unit} = this;
        const {filling} = item;
        if (!filling.get_stage())
            return; // it is only just being made
        // (as much room at its sides as above it)
        const [[, across], [, high]] = [filling.get_preferred_width(-1), filling.get_preferred_height(-1)];
        const wide = shows ? 100 + (across - Math.min(high, 100 * unit)) / unit : 0;
        const w = Math.max(this._widthOf(element), Math.round(wide));
        item.set_size(Math.round(w * unit), Math.round(100 * unit));
        filling.opacity = shows ? 255 : 0;
        filling.style = this.inkStyle;
        const job = this._job(element, w, 100), look = this.pictures.get(job);
        if (!this._slots.has(item)) {
            this._slots.set(item, new Slot(this, item));
        }
        if (look)
            item.slot.show(job, look);
        item.frame.badges?.refresh();
    }

    /** px, as icons are measured, of a slot */
    get slotSize() {
        return 100 * this.unit / scaleFactor();
    }

    /**
     * What the theme has for a badge (badges.js) that is `height` px high and `aspect` times as wide: a SuperLook, or
     * null as long as there is none.
     */
    makeBadge(kind, height, aspect) {
        const element = this.theme.badge(kind === 'badge' ? 'count' : kind, this.layout);
        const scale = height * scaleFactor() * this.density / 100;
        const job = element && {...this._job(element, 100 * aspect, 100), scale};
        const look = job && this.pictures.get(job);
        return look ? this.makeLook(look) : null;
    }

    /** isOwn: one the user added */
    _separator(isOwn) {
        const element = this.theme.separatorFor(isOwn);
        if (!element)
            return null;
        const w = this.theme.number(element, 'width', 20), look = this.pictures.get(this._job(element, w, 100));
        return {width: Math.round(w * this.unit), height: Math.round(100 * this.unit), key: look?.folder ?? '',
            make: () => look && this.makeLook(look)};
    }

    // ---- The bar and its ends ----

    /** The dock is in another place, or of another size. */
    place() {
        const dock = this._dock;
        if (!this.on || !dock.width || this._syncing)
            return;
        this._makeLayers();
        const {unit} = this, high = this._d('height', 120), reach = this._reach, w = Math.round(dock.width / unit);
        const isBar = this.layout === 'taskbar';
        // Between its ends, as they are now and with them the other way, which is made before it is needed.
        const [usual, low] = [1, 0].map(up => {
            const [l, r] = SIDES.map(side => up ? reach[side].in : this._lowReach(side));
            return this.pictures.get(this._job(this.theme.dock, w, high, isBar ? {l, r: w - r} : {l: 0, r: w}));
        });
        this._showBars(usual, low);
        for (const layer of [this._under, this._over])
            layer.set_position(dock.x, dock.y);
        const bleedOf = element => this.theme.number(element, 'bleed', 30); // so far over its edge there may be some
        let tallest = high + bleedOf(this.theme.dock);
        for (const side of SIDES) {
            const parts = this._endParts(side), end = this._ends.get(side);
            const looks = parts.map(({element}) => this.pictures.get(this._job(element, this._widthOf(element),
                this._heightOf(element))));
            end.visible = parts.length > 0;
            if (!parts.length || looks.includes(null))
                continue;
            const {width, over} = reach[side], height = Math.max(...parts.map(({element}) => this._heightOf(element)));
            tallest = Math.max(tallest, height + Math.max(...parts.map(({element}) => bleedOf(element))));
            end.setSize(Math.round(width * unit), Math.round(height * unit));
            const out = isBar ? 0 : (width - over) * unit; // it stands beside a dock, and on a taskbar
            const x = side === 'left' ? -out : dock.width - width * unit + out;
            const low = this._lowLook(side, width, over);
            end.show([...looks, ...low.looks].map(({folder}) => folder).join(), looks, parts.at(-1).widget, low);
            end.set_position(Math.round(x), Math.round(dock.height - height * unit));
            // Lowered, it stays in the corner of the screen, or against the dock.
            end.set_pivot_point((side === 'left') === isBar ? 0 : 1, 1);
        }
        this._ratio = tallest / high;
        this._lower();
        this._follow();
    }

    /** Both are kept, so that one can turn into the other at once. Until there is a new one, the old one stays. */
    _showBars(usual, low) {
        const {width} = this._dock, isOne = usual && usual.folder === low?.folder;
        [usual, low].forEach((look, i) => {
            const old = this._bars[i];
            if (i && isOne) {
                old?.actor.destroy();
                this._bars[i] = null;
            } else if (look && look.folder !== old?.folder) {
                const actor = this.makeLook(look);
                this._under.insert_child_at_index(actor, i ? -1 : 0);
                actor.opacity = i && !this.isLow ? 0 : 255;
                old?.actor.destroy();
                this._bars[i] = {folder: look.folder, width, actor};
                this._syncBar();
            }
            this._bars[i]?.actor.set_scale(width / this._bars[i].width, 1);
        });
        this._turnBars();
    }

    /** From one to the other. What nobody sees isn't drawn. */
    _turnBars() {
        const [usual, low] = this._bars, wanted = this.isLow ? 255 : 0;
        const rest = () => {
            if (low)
                low.actor.visible = low.actor.opacity > 0;
            if (usual)
                usual.actor.visible = low?.actor.opacity !== 255;
        };
        if (!low || low.actor.opacity === wanted && !low.actor.get_transition('opacity')) {
            rest();
            return;
        }
        if (low.wanted === wanted && low.actor.get_transition('opacity'))
            return; // on its way
        low.wanted = wanted;
        usual?.actor.show();
        low.actor.show();
        low.actor.ease({opacity: wanted, duration: this._lowerMs, mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD,
            onStopped: isDone => isDone && rest()});
    }

    get _shownBar() {
        return this._bars[1] && this.isLow ? this._bars[1] : this._bars[0];
    }

    get _bar() {
        return this._shownBar?.actor ?? null;
    }

    get _barFolder() {
        return this._shownBar?.folder ?? null;
    }

    // ---- Out of the way of a window ----

    get _lowerMs() {
        return Math.min(5000, Math.max(0, 1000 * this.theme.number(this.theme.dock, 'lower-seconds', LOWER_S)));
    }

    /** What stands at a side while it is lowered, as _endParts() has it; none: the same, only smaller. */
    _lowParts(side) {
        return this._known(`low ${side}`, () => this._findLowParts(side));
    }

    _findLowParts(side) {
        const layout = this.layout, {widget = null} = this._endParts(side).at(-1) ?? {};
        const corner = this.theme.corner(side, layout, true);
        const orb = widget && this.theme.orb(widget.key.match(METER)[1], layout, true);
        if (widget && orb?.get('place') !== side) // its level has to be seen
            return [];
        return [corner, orb].filter(Boolean);
    }

    /** Units of the bar that the end at this side takes while it is lowered. */
    _lowReach(side) {
        const parts = this._lowParts(side);
        return parts.length && this._smallest(side) < 1
            ? Math.max(...parts.map(e => this._widthOf(e) - this.theme.number(e, 'overlap', OVERLAP)))
            : this._reach[side].in * this._smallest(side);
    }

    /** For End.show(). width, over: units of what stands there otherwise */
    _lowLook(side, width, over) {
        const parts = this._lowParts(side), smallest = this._smallest(side), {unit} = this;
        const looks = parts.map(e => this.pictures.get(this._job(e, this._widthOf(e), this._heightOf(e))));
        if (looks.includes(null) || smallest === 1)
            return {looks: []};
        const isBar = this.layout === 'taskbar', wide = Math.max(0, ...parts.map(e => this._widthOf(e)));
        // It ends where the other does: at the edge of the screen, or as far over the dock as it says.
        const inwards = isBar ? 0 : Math.max(0, ...parts.map(e => this.theme.number(e, 'overlap', OVERLAP))) - over;
        const isAtLeft = (side === 'left') === isBar;
        const x = isAtLeft ? -inwards : width * smallest - wide + inwards;
        return {looks, smallest, x: x * unit};
    }

    /** How small the end at this side gets, times its size: as high as the bar, or as its theme says. */
    _smallest(side) {
        return this._known(`smallest ${side}`, () => this._findSmallest(side));
    }

    _findSmallest(side) {
        const parts = this._endParts(side).map(({element}) => element), high = this._d('height', 120);
        const said = parts.find(element => element.has('lowered'));
        if (!parts.length || said?.get('lowered') === 'no')
            return 1;
        const own = this._lowParts(side);
        const low = own.length ? Math.max(...own.map(e => this._heightOf(e))) : this.theme.number(said, 'lowered', high);
        return Math.min(1, Math.max(10, low) /
            Math.max(1, ...parts.map(element => this._heightOf(element))));
    }

    /** Whether windows need the room that tall ends take. watch: the windows (windowWatch.js) */
    syncLow(watch) {
        const {monitorIndex, settings, placement} = this._dock;
        let isLow = false;
        if (this.on && settings.get_boolean('super-lower') && !Main.overview.visible) {
            const bar = placement.shownRect(), {unit, _reach: reach} = this, isBar = this.layout === 'taskbar';
            const raised = SIDES.filter(side => this._smallest(side) < 1).map(side => {
                const width = reach[side].width * unit, out = isBar ? 0 : reach[side].in * unit;
                const height = Math.max(...this._endParts(side).map(({element}) => this._heightOf(element))) * unit;
                return {x: side === 'left' ? bar.x - out : bar.x + bar.width - width + out, width,
                    y: bar.y + bar.height - height, height: Math.max(0, height - bar.height)};
            });
            isLow = raised.length > 0 && (watch.on(monitorIndex).some(window => window.is_maximized()) ||
                raised.some(rect => watch.overlaps(monitorIndex, rect)));
        }
        if (isLow === this.isLow)
            return;
        this.isLow = isLow;
        if (!this.on) { // the theme was taken off meanwhile
            this._lowering.ease(0, {duration: 0});
            return;
        }
        this._isMoving = true;
        if (this.layout === 'taskbar')
            placement.slide(this._lowerMs, MOVE); // (that calls place())
        else
            this.place();
        this._lowering.ease(isLow ? 1 : 0, {duration: this._lowerMs, mode: MOVE, onStopped: isDone => {
            if (!isDone)
                return;
            this._isMoving = false;
            placement.queueUpdate(); // there may be room for more apps now
        }});
        this._syncBar();
        this._ends.forEach(end => end.sync());
    }

    /** As far as it is now. */
    _lower() {
        if (!this.on)
            return;
        for (const [side, end] of this._ends) {
            const scale = 1 - this._lowering.value * (1 - this._smallest(side));
            end.set_scale(scale, scale);
            end.syncRing();
            end.lower(this._lowering.value);
        }
    }

    _heightOf(element) {
        return this.theme.number(element, 'height', this._widthOf(element));
    }

    /** All that it shows, also what is on the dock. */
    get shown() {
        return [this._under, this._over, this._dock];
    }

    _makeLayers() {
        if (this._under)
            return;
        const dock = this._dock, parent = dock.get_parent();
        [this._under, this._over] = ['Under', 'Over'].map(name => new St.Widget({name: `docksterSuper${name}`,
            layout_manager: new Clutter.FixedLayout(), width: 0, height: 0}));
        for (const layer of [this._under, this._over]) // GNOME may be first, at logout
            layer.connect('destroy', () => (this._under = this._over = null, this._bars = [null, null]));
        parent.insert_child_below(this._under, dock);
        parent.insert_child_above(this._over, dock);
        for (const side of SIDES) {
            this._ends.set(side, new End(this));
            this._over.add_child(this._ends.get(side));
        }
        dock.connectObject('notify::translation-y', () => this._follow(), 'notify::scale-y', () => this._follow(),
            'notify::opacity', () => this._follow(), 'notify::visible', () => this._follow(), this);
    }

    /** They come and go with the dock; what is higher goes further. Hidden, only a strip of the dock itself is left. */
    _follow() {
        const {translation_y: y, scale_y, opacity, autohide} = this._dock;
        const visible = this._dock.visible && autohide.inSight;
        for (const layer of [this._under, this._over].filter(Boolean)) {
            const squeezed = (1 - scale_y) * this._dock.height;
            layer.set({translation_y: (y + squeezed) * this._ratio, opacity, visible});
        }
    }

    /** The dock is all out of sight now, or on its way back. */
    syncSeen() {
        this._follow();
    }

    // ---- What is going on ----

    get _fields() {
        return {battery: this._charge};
    }

    /** What bars show that aren't on the dock. */
    get fields() {
        return this._fields;
    }

    /** What a thing on the dock is up to: {states: {name: on}, fields, level: 0..1 or null} */
    stateOf(item, hover = item?.hover || item?.has_key_focus()) {
        const states = {hover, numbers: hover}, fields = {...this._fields};
        let level = null;
        if (!item)
            return {states, fields, level};
        if (isMeter(item) && item.value) {
            const now = meterNow(item, this.theme.orb(item.key.match(METER)[1], this.layout));
            ({level} = now);
            states.low = now.states.includes('low');
            Object.assign(fields, now.fields);
        }
        if (KINDS[item.key] === 'clock') {
            fields.time = item.lookData(true).time ?? this._dock.docks.time.clockText(new Date());
            fields.date = shortDate(new Date(), this._dock.settings.get_string('calendar-region'));
        }
        if (item.windows) {
            const focus = global.display.focus_window;
            states.running = item.windows.length > 0;
            states.focused = item.windows.includes(focus);
            states.urgent = item.windows.some(window => window.demands_attention || window.urgent);
            const at = this._dock.zoomItems.filter(({windows}) => windows).indexOf(item) + 1;
            fields.key = at > 0 && at < 10 && !this._dock.keysShown ? `${at}` : ''; // (dockKeys.js has others)
        }
        return {states, fields, level};
    }

    /** Something about it has changed; also of a meter whose orb is at an end. */
    syncItem(item) {
        this._slots.get(item)?.sync();
        for (const end of this._ends.values()) {
            if (end.widget === item)
                end.sync();
        }
    }

    _followCharge() {
        if (this._power || !this.theme.find(this.theme.root, 'bar'))
            return;
        this._cancellable = new Gio.Cancellable();
        this._power = true;
        Gio.DBusProxy.new_for_bus(Gio.BusType.SYSTEM, Gio.DBusProxyFlags.NONE, null, POWER, DISPLAY, `${POWER}.Device`,
            this._cancellable, (_source, result) => {
                try {
                    this._power = Gio.DBusProxy.new_for_bus_finish(result);
                    this._power.connectObject('g-properties-changed', () => this._syncCharge(), this);
                    this._syncCharge();
                } catch {} // without UPower it stays full
            });
    }

    _syncCharge() {
        const read = name => this._power?.get_cached_property?.(name)?.unpack();
        this._charge = read('IsPresent') ? read('Percentage') / 100 : 1;
        this._syncBar();
        this._dock.docks.superTopBar.syncState();
    }

    _syncBar() {
        for (const {actor} of this._bars.filter(Boolean)) {
            actor.setFields(this._fields);
            actor.setState('lowered', this.isLow, this._lowerMs);
            actor.setState('raised', !this.isLow, this._lowerMs);
        }
    }

    /** Whether something is on the bar or at its ends. */
    holds(actor) {
        return Boolean(this._under?.contains(actor) || this._over?.contains(actor));
    }

    // ---- The end ----

    /** isEnding: what is on the dock goes as well, or is gone already */
    _undress(isEnding) {
        this._slots.forEach((slot, item) => {
            slot.stop();
            if (!slot._gone) {
                item.set_size(-1, -1);
                item.filling.set({opacity: 255, style: null});
            }
        });
        this._slots.clear();
        if (!isEnding) {
            this._hidden?.filter(widget => this._dock.widgets.includes(widget)).forEach(widget => widget.show());
            this._dock.items.separators.forEach(line => line.dress(null));
        }
        this._hidden = null;
        this._dock.disconnectObject(this);
        [this._under, this._over].forEach(layer => layer?.destroy()); // (no longer known after that)
        this._ends.clear();
    }

    _drop(isEnding = false) {
        if (this.on)
            this._undress(isEnding);
        this.on = false;
        this._loaded = null;
        this._dock.docks.superLoading.drop(this._dock);
        if (!isEnding)
            this._dock.autohide.appear();
        this.pictures?.stop();
        this.pictures = this.theme = null;
        this._stopWatching();
        if (this._loadId)
            GLib.Source.remove(this._loadId);
        this._loadId = 0;
        this._cancellable?.cancel();
        this._power?.disconnectObject?.(this);
        this._power = null;
    }

    /** Not the actors on the dock: GNOME may be destroying them. */
    stop() {
        this._dock.settings.disconnectObject(this);
        this._lowering.remove_transition('value');
        this._drop(true);
    }
}
