// SPDX-License-Identifier: GPL-2.0-or-later
//
// The apps that run in the background, such as a chat or a cloud app whose window is closed: their icons side by side,
// or all together, which a click lists (shared/backgroundLooks.js). A click does what the app has for it, or opens the
// app's menu; a right click always opens the menu, a middle click and the wheel go to the app too.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {isTogether} from '../shared/backgroundLooks.js';
import {LOOKS} from '../shared/looks.js';
import {lookName} from '../shared/ownLooks.js';
import {_, N_, n_} from '../shared/language.js';
import {ALL_BUTTONS} from './buttons.js';
import {column, paragraph, scrolling} from './controls.js';
import {carry, LookPicture} from './lookPicture.js';
import {besidePointer, DockBubble, DockPopup} from './popup.js';
import {rectOf} from './standOff.js';
import {StatusMenu} from './statusMenu.js';
import {SuperSign} from './superSign.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {DockWidget} from './widget.js';

const LOOK = 'background-apps-look';
const ICON = 0.5, CELL = 0.7; // of the dock's icons
const DRAWN_ON_SIDE = 0.84; // of an icon's height: a drawn one, on a dock at the side
const IN_TILE = 4; // icons on the one that has them all behind it
const [ROW_ICON, ROW_HEIGHT, LIST_ROWS] = [24, 44, 8];
const NOTHING = N_('No apps in the background');

const iconFor = (item, size) => new St.Icon({
    gicon: item.icon(Math.round(size * scaleFactor())),
    icon_size: size,
    x_expand: true,
    y_expand: true,
    x_align: Clutter.ActorAlign.CENTER,
    y_align: Clutter.ActorAlign.CENTER,
});

/** Adds the app's own menu to one of the dock's. Resolves once it is there. */
async function addOwnMenu(menu, item) {
    if (item.addActions)
        item.addActions(menu);
    if (!item.menuPath)
        return;
    const section = new PopupMenu.PopupMenuSection();
    menu.addMenuItem(section);
    await new StatusMenu(section, item).load();
}

/** The list a click on the one icon opens. */
class AppsBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource);
        this._widget = widget;
    }

    open(animate) {
        if (!this.isOpen)
            this.build();
        super.open(animate);
    }

    build() {
        this._menu?.destroy(); // it hangs from a row
        this._menu = null;
        this.empty();
        const {items} = this._widget;
        const frame = column('dockster-bubble-frame');
        const list = column('dockster-background-list');
        frame.add_child(new St.Label({text: _('Running in the background'), style_class: 'dockster-bubble-title'}));
        this.rows = items.map(item => this._makeRow(item));
        this.rows.forEach(row => list.add_child(row));
        frame.add_child(items.length ? scrolling(list,
            {style: `max-height: ${Math.min(LIST_ROWS * ROW_HEIGHT, this.room[1] - 80)}px;`})
            : paragraph(_('No apps run in the background now. Those that do, such as chat and cloud apps, show up here.'),
                {style_class: 'dockster-stack-note'}));
        this.box.add_child(frame);
    }

    _makeRow(item) {
        const box = new St.BoxLayout({style_class: 'dockster-start-row-box', x_expand: true});
        const icon = iconFor(item, ROW_ICON);
        icon.x_expand = false;
        box.add_child(icon);
        const label = new St.Label({text: item.title, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        box.add_child(label);
        const row = new St.Button({
            child: box,
            style_class: 'dockster-start-row',
            can_focus: true,
            x_expand: true,
            button_mask: ALL_BUTTONS,
            accessible_name: item.title,
        });
        row.connect('clicked', (_b, button) => this._widget.use(item, button, row));
        row.connect('popup-menu', () => this.openMenu(item, row));
        return row;
    }

    /** The app's menu, beside its row. */
    async openMenu(item, row) {
        this._menu?.destroy();
        this._menu = new DockPopup(this.dock, row, {within: this.actor, at: besidePointer(row), alignment: 0});
        this._menu.connect('activate', () => this.close());
        const menu = this._menu;
        await addOwnMenu(menu, item); // (GNOME opens no empty ones)
        if (this._menu === menu && this.isOpen)
            menu.open();
    }

    get menu() {
        return this._menu ?? null;
    }

    close(animate) {
        this._menu?.close();
        super.close(animate);
    }

    destroy() {
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
}

export const BackgroundAppsWidget = GObject.registerClass(
class BackgroundAppsWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.button_mask = ALL_BUTTONS;
        this._stopFollowing = dock.docks.statusItems.follow(() => this._onChanged());
        this.connect('scroll-event', (_a, event) => this._onScroll(event));
        this.connect('motion-event', () => this._syncOver());
        this.connect('notify::hover', () => this._syncOver());
        this.refresh();
    }

    get items() {
        return this.dock.docks.statusItems.items;
    }

    get _look() {
        return lookName(this.settings, LOOK);
    }

    get _clock() {
        return this.clockFor(LOOK);
    }

    /** All of them behind one icon: as set, or where there is only room for one. */
    get isSingle() {
        const {superLook} = this;
        return Boolean(this.dock.onlySquares) ||
            (superLook ? superLook.element.get('together') === 'yes' : isTogether(this._look));
    }

    get labelText() {
        const {items} = this, over = this._over;
        if (over)
            return over.hint ? `${over.title}\n${over.hint}` : over.title;
        return !items.length
            ? _(NOTHING)
            : n_('1 app in the background', '{count} apps in the background', items.length);
    }

    makeContent() {
        this._cells = new St.BoxLayout({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        return this._cells;
    }

    get cells() {
        return this._cells.get_children();
    }

    refresh() {
        const {vertical, iconSize, skin} = this.dock, size = skin?.on ? skin.widgetSize : iconSize;
        const scale = scaleFactor();
        const {items, isSingle, superLook} = this;
        this._over = null;
        this._cells.destroy_all_children();
        this._cells.orientation = vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        if (superLook && items.length) {
            this._addSigns(superLook, size, isSingle ? [null] : items);
        } else if (isSingle || !items.length) {
            this._cells.add_child(this._makeTile(size, items));
        } else {
            const drawn = this._look !== 'icons';
            const length = drawn ? LOOKS[LOOK].get(this._look).aspect : CELL;
            for (const [i, item] of items.entries()) {
                const cell = new St.Widget({
                    style_class: 'dockster-background-cell',
                    layout_manager: new Clutter.BinLayout(),
                    width: Math.round(size * (vertical ? 1 : length)) * scale,
                    height: Math.round(size * (vertical ? drawn ? DRAWN_ON_SIDE : CELL : 1)) * scale,
                });
                cell.item = item;
                cell.add_child(drawn ? this._makeAlone(item, i) : iconFor(item, Math.round(size * ICON)));
                if (!drawn)
                    carry(cell.get_first_child(), this._clock, LOOKS[LOOK].get('icons'), size, {index: i});
                toggleStyleClass(cell, 'dockster-background-urgent', item.isUrgent);
                this._cells.add_child(cell);
            }
        }
        this._syncOver();
        this.sync();
        this.syncLabel();
    }

    /** Those of a super theme (superSign.js): one for each, or [null]: one for all. */
    _addSigns(superLook, size, items) {
        items.forEach((item, index) => {
            const cell = new St.Widget({style_class: item ? 'dockster-background-cell' : '',
                layout_manager: new Clutter.BinLayout()});
            cell.item = item;
            cell.add_child(new SuperSign(this, size, superLook, index));
            toggleStyleClass(cell, 'dockster-background-urgent', Boolean(item?.isUrgent));
            this._cells.add_child(cell);
        });
        this.dock.skin?.refit(this);
    }

    /** One of them in a look with a drawing for each. */
    _makeAlone(item, index) {
        const {vertical, iconSize, ink} = this.dock, look = LOOKS[LOOK].get(this._look);
        const picture = new LookPicture(vertical ? iconSize * DRAWN_ON_SIDE : iconSize, look, {
            ink,
            data: () => index,
            clock: this._clock,
            icons: [{place: look.icon, make: px => new St.Icon({gicon: item.icon(px * scaleFactor()), icon_size: px})}],
        });
        picture.set({x_expand: true, x_align: Clutter.ActorAlign.CENTER});
        return picture;
    }

    /**
     * Up to four of them on a tile, or whatever the look has for them; without any, a faint icon that says what will be
     * there.
     */
    _makeTile(size, items) {
        const scale = scaleFactor();
        const tile = new St.Widget({
            width: size * scale,
            height: size * scale,
            layout_manager: new Clutter.FixedLayout(),
        });
        if (!items.length) {
            const px = Math.round(size * ICON), at = Math.round((size - px) / 2) * scale;
            tile.add_child(new St.Icon({
                icon_name: 'application-x-addon-symbolic',
                icon_size: px,
                x: at,
                y: at,
                opacity: 110,
            }));
            return tile;
        }
        if (isTogether(this._look) && this._look !== 'single') {
            tile.destroy();
            const look = LOOKS[LOOK].get(this._look);
            return new LookPicture(size, look, {
                ink: this.dock.ink,
                clock: this._clock,
                icons: items.slice(0, IN_TILE).map((item, i) =>
                    ({place: look.places[i], make: px => new St.Icon({gicon: item.icon(px * scale), icon_size: px})})),
            });
        }
        const edge = Math.round(size * 0.07);
        const inner = size - 2 * edge;
        const shown = items.slice(0, IN_TILE);
        const one = shown.length === 1;
        tile.add_child(new St.Widget({
            style_class: 'dockster-group-tile',
            style: `border-radius: ${Math.round(size * 0.24)}px;`,
            x: edge * scale,
            y: edge * scale,
            width: inner * scale,
            height: inner * scale,
        }));
        const px = Math.round(inner * (one ? 0.56 : 0.34));
        const gap = Math.round(inner * 0.08);
        const wide = one ? px : 2 * px + gap;
        const from = edge + (inner - wide) / 2;
        const rows = shown.length > 2 ? 2 : 1;
        const down = edge + (inner - (rows * px + (rows - 1) * gap)) / 2;
        shown.forEach((item, i) => {
            const icon = new St.Icon({
                gicon: item.icon(px * scale),
                icon_size: px,
                x: Math.round(from + i % 2 * (px + gap)) * scale,
                y: Math.round(down + Math.floor(i / 2) * (px + gap)) * scale,
            });
            tile.add_child(icon);
            carry(icon, this._clock, LOOKS[LOOK].get('single'), size, {i});
        });
        return tile;
    }

    repaint() {
        this.refresh();
    }

    _onChanged() {
        if (this._bubble?.isOpen)
            this._bubble.build();
        this.refresh();
    }

    setZoom(scale) {
        this.set_scale(scale, scale);
    }

    getDragActor() {
        const [width, height] = this._cells.get_size();
        return new Clutter.Clone({source: this._cells, width, height});
    }

    getDragActorSource() {
        return this._cells;
    }

    // ---- Which one the pointer is on ----

    _cellAt() {
        if (!this.hover)
            return null;
        const pointer = global.get_pointer(), along = this.dock.vertical ? 1 : 0;
        const distances = this.cells.filter(cell => cell.item).map(cell =>
            [Math.abs(cell.get_transformed_position()[along] + cell.get_transformed_size()[along] / 2 - pointer[along]),
                cell]);
        return distances.sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
    }

    _syncOver() {
        const cell = this._cellAt(), item = cell?.item ?? null;
        for (const other of this.cells)
            toggleStyleClass(other, 'dockster-background-over', other === cell);
        if (item === this._over)
            return;
        this._over = item;
        this.syncLabel();
    }

    _onScroll(event) {
        const item = this._cellAt()?.item;
        const steps = {[Clutter.ScrollDirection.UP]: 1,
            [Clutter.ScrollDirection.DOWN]: -1}[event.get_scroll_direction()] ?? 0;
        if (!item)
            return Clutter.EVENT_PROPAGATE;
        if (steps)
            item.scroll(steps * 120);
        return Clutter.EVENT_STOP;
    }

    // ---- Using them ----

    clicked(button) {
        const cell = this._cellAt();
        if (cell)
            this.use(cell.item, button, cell);
        else if (button === Clutter.BUTTON_SECONDARY)
            this.openMenu();
        else
            this.activate();
    }

    /** A click on one, on the dock or in the list. from: what was clicked */
    async use(item, button, from) {
        const [x, y] = global.get_pointer();
        const inList = !this._cells.contains(from);
        const where = rectOf(from); // (it may be made anew meanwhile)
        const openMenu = () => {
            if (!item.menuPath && !item.addActions)
                item.ownMenu(x, y);
            else if (!inList)
                this._openAppMenu(item, where);
            else if (this._bubble?.rows.includes(from))
                this._bubble.openMenu(item, from);
        };
        if (button === Clutter.BUTTON_SECONDARY && !inList) {
            this._chosen = item;
            this.openMenu();
            this._chosen = null;
        } else if (button === Clutter.BUTTON_SECONDARY) {
            openMenu();
        } else if (button === Clutter.BUTTON_MIDDLE) {
            item.secondary(x, y);
        } else if (!await item.activate(x, y)) {
            openMenu();
        } else if (inList) {
            this._bubble?.close();
        }
    }

    /** Only what the app has in it. */
    async _openAppMenu(item, over) {
        this._appMenu?.destroy();
        this._appMenu = new DockPopup(this.dock, this.menuSource, {over: this.dock.menuSource ? null : over});
        const menu = this._appMenu;
        await addOwnMenu(menu, item);
        if (this._appMenu === menu)
            menu.open();
    }

    get appMenu() {
        return this._appMenu ?? null;
    }

    get bubble() {
        return this._bubble ?? null;
    }

    /** The list of them all. */
    activate() {
        this._bubble ??= new AppsBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        const item = this._chosen;
        if (!item)
            return;
        addOwnMenu(menu, item);
        if (item.menuPath || item.addActions)
            menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        else
            menu.addAction(_('Open {name}', {name: item.title}), () => item.activate(...global.get_pointer()));
    }

    stop() {
        this._stopFollowing?.();
        this._stopFollowing = null;
    }

    destroy() {
        this._appMenu?.destroy();
        this._bubble?.destroy();
        this._appMenu = this._bubble = null;
        super.destroy();
    }
});
