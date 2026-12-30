// SPDX-License-Identifier: GPL-2.0-or-later
//
// Hover popups above dock icons: live window previews for running apps, or just the app's name.
//
// Names can be turned off (setting show-labels), and previews made larger or smaller (preview-size).
//
// Previews (previewCard.js) appear on hover (no click) when the app is running and not the focused app (setting
// preview-focused-app also shows them for the focused one). An app folder shows those of all its apps, each with its
// app's icon. The popup stays while the pointer is on the icon or on the popup, and goes away shortly after it leaves
// both. Another icon that the pointer crosses on its way to the popup doesn't replace it. Each icon waits its own time
// before its previews come up; only from name to name it goes at once.
//
// A stack of windows (stackPicture.js) shows all of them, also for the app in use. When the pointer rests on it for
// some time more (stack-spread-delay), also with previews turned off, it spreads out into a panel over the dock with an
// icon for each window (stackRow.js), in the order of the previews; pointing at one of either marks the other. Without
// previews the name that is up says which it is.
//
// Under either are the app's notifications (noticeList.js), and the volume of what it plays (volumePanel.js), for as
// long as there are any.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {NoticeList} from './noticeList.js';
import {Peek} from './peek.js';
import {showPanel} from './panelMotion.js';
import {panelLook, PanelSkin, setInk} from './panelSkin.js';
import {PreviewCard} from './previewCard.js';
import {setPlaced} from './reading.js';
import {StackRow} from './stackRow.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {VolumePanel} from './volumePanel.js';

const PREVIEW_W = 220; // at 100 %
const PREVIEW_H = 140;
// What there is around a window's picture, px (stylesheet.css): its card's padding and the space to the next, then its
// title.
const CARD = 20;
const TITLE = 36;
const MAX_PREVIEWS = 24;
const SMALLEST = 0.6; // of the size set: smaller than this in one row, they go in several
const GAP = 8; // px to the edges of the screen, and between a name and the dock
const MOST_NOTICES = 4; // the rest scrolls
const LEAVE_DELAY_MS = 300;
const FADE_MS = 120;
const ASIDE_MS = 200; // to make room for the names of windows
const AIM_MS = 80; // how often is looked whether the pointer is on its way to what is open
const AIM_SLACK = 40; // px beside it
const THEME = {colour: [28, 28, 28], radius: 14}; // as in stylesheet.css

export class PreviewController {
    constructor(dock) {
        this._dock = dock;
        this._popup = null;
        this._icon = null;
        this._cards = new Map(); // window -> its PreviewCard
        this._label = null;
        this._volume = null; // the VolumePanel, if there is one
        this._notices = null; // the NoticeList, likewise
        this._row = null; // the StackRow, once it is spread out
        this._folding = null; // one on its way back
        this._peek = new Peek(dock.settings); // at the window of the preview the pointer is on
    }

    get isOpen() {
        return Boolean(this._popup || this._row);
    }

    get popup() {
        return this._popup;
    }

    get settings() {
        return this._dock.settings;
    }

    /** What the popup for this icon should show: 'previews', 'label' or null, nothing. */
    kindFor(icon) {
        const label = this.settings.get_boolean('show-labels') ? 'label' : null;
        return this.settings.get_boolean('show-previews') && this._windowsOf(icon).length ? 'previews' : label;
    }

    /** Its apps that play something, if their volume is to be shown. */
    _playing(icon) {
        return this.settings.get_boolean('show-volume')
            ? this._appsOf(icon).filter(app => this._dock.docks.sounds.playedBy(app).length) : [];
    }

    _appsOf(icon) {
        return icon.apps ?? (icon.app ? [icon.app] : []); // (Show Apps and other folders have none)
    }

    /** Whether its apps have notifications that are to be shown. */
    _noticed(icon) {
        return this.settings.get_boolean('show-notices') &&
            this._dock.docks.notices.list(this._appsOf(icon)).length > 0;
    }

    get noticeList() {
        return this._notices;
    }

    get peek() {
        return this._peek;
    }

    get volumePanel() {
        return this._volume;
    }

    /** What apps play may be something else now, or louder. */
    syncVolume() {
        this._syncPart(this._volume, () => this._playing(this._icon).length > 0);
    }

    /** So may its notifications. */
    syncNotices() {
        this._syncPart(this._notices, () => this._noticed(this._icon));
    }

    _syncPart(part, there) {
        if (part) {
            part.sync();
            if (this._content.get_children().some(child => child.visible))
                this._queuePlace();
            else
                this.close(); // there was nothing else in it
        } else if (this._popup && there()) {
            this.open(this._icon); // it began just now
        }
    }

    /** The windows to show for an icon, [{app, window}]: its app's, or those of all apps in an app folder, the most
     * recently used first. Without the app in use, unless the setting says so, or it has something to play or pause. */
    _windowsOf(icon) {
        const apps = this._appsOf(icon);
        const focus = global.display.focus_window;
        const windowsOf = app => icon.apps ? this._dock.windowsFor(app) : icon.windows;
        return apps.map(app => windowsOf(app).map(window => ({app, window})))
            .filter(list => icon.stackCount > 1 ||
                this.settings.get_boolean('preview-focused-app') ||
                !list.some(({app, window}) => window === focus && !this._dock.docks.players.stateOf([app])))
            .flat().sort((a, b) => icon.apps ? b.window.get_user_time() - a.window.get_user_time() : 0);
    }

    /** An app may have paused what it plays, or begun. */
    syncMedia() {
        this._cards.forEach(card => card.syncMedia());
    }

    /** What an app is busy with may have changed. */
    syncProgress() {
        this._cards.forEach(card => card.syncProgress());
    }

    /** The label it has up may have changed. */
    syncLabel(icon) {
        if (this._icon === icon && this._label && this._label.text !== icon.labelText) {
            this._label.text = icon.labelText;
            this._place(icon, this._popup);
        }
    }

    hoverChanged(icon) {
        if (!this._dock)
            return; // (a menu closing with the dock can still move the hover)
        if (icon.hover) {
            this._hovered = icon;
            this._cancelLeave();
            if (this._icon === icon) {
                this._queueSpread(icon); // (the previews can pass under the pointer as they come up)
                return;
            }
            this._cancelShow();
            if (this.isOpen)
                this._queueLeave(); // what is open goes while this one waits
            const least = this._popup === this._label ? 1 : AIM_MS; // to see whether it is on its way there
            const delay = this._popup && this._isOnlyName(icon) ? least : Math.max(least, this._delayFor(icon));
            let from = global.get_pointer();
            this._showId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
                const to = global.get_pointer();
                if (this._headsForPopup(from, to)) {
                    from = to;
                    return GLib.SOURCE_CONTINUE;
                }
                this._showId = 0;
                if (icon.hover && !this._dock.menuOpen && !this._dock.dragging)
                    this.open(icon);
                return GLib.SOURCE_REMOVE;
            });
        } else {
            this._cancelShow();
            this._cancelSpread();
            this._queueLeave();
        }
    }

    _isOnlyName(icon) {
        return this.kindFor(icon) !== 'previews' && !this._playing(icon).length && !this._noticed(icon);
    }

    /** ms the pointer is to rest on it first. */
    _delayFor(icon) {
        return this.settings.get_int(this.kindFor(icon) === 'previews' ? 'preview-delay' : 'hover-delay');
    }

    /** Going on like this, the pointer comes to what is open (unless that is only a name). */
    _headsForPopup(from, to) {
        const [along, off] = this._dock.vertical ? [1, 0] : [0, 1], popup = this._popup;
        if (!popup || popup === this._label)
            return false;
        const [start, size] = [popup.get_transformed_position(), popup.get_transformed_size()];
        const speed = to[off] - from[off];
        const left = (to[off] < start[off] ? start[off] : start[off] + size[off]) - to[off];
        if (speed * left <= 0)
            return false; // along the dock, or back to the edge of the screen
        const there = to[along] + (to[along] - from[along]) * left / speed;
        return there >= start[along] - AIM_SLACK && there <= start[along] + size[along] + AIM_SLACK;
    }

    // ---- Stacks ----

    _canSpread(icon) {
        return icon.stackCount > 1 && this.settings.get_boolean('stack-spread');
    }

    /** The pointer rests on a stack: in a while it spreads out. */
    _queueSpread(icon) {
        if (this._spreadId || this._row || !this._canSpread(icon))
            return;
        this._spreadId = GLib.timeout_add(GLib.PRIORITY_DEFAULT,
            Math.max(1, this.settings.get_int('stack-spread-delay')), () => {
                this._spreadId = 0;
                if (this._icon === icon && icon.hover && !this._dock.menuOpen && !this._dock.dragging)
                    this._spread();
                return GLib.SOURCE_REMOVE;
            });
    }

    _cancelSpread() {
        if (this._spreadId) {
            GLib.Source.remove(this._spreadId);
            this._spreadId = 0;
        }
    }

    /** An icon for each of its windows, over the dock. */
    _spread() {
        const windows = this._cards.size
            ? [...this._cards.keys()]
            : this._windowsOf(this._icon).slice(0, MAX_PREVIEWS).map(({window}) => window);
        const row = this._row = new StackRow(this._dock, this._icon, windows, THEME, {
            pointedAt: window => {
                this._mark(window);
                if (!window)
                    this._queueLeave();
            },
            used: () => this.close(),
            emptied: () => this._row === row && this.close(),
        });
        this._followHover(row);
        Main.layoutManager.addTopChrome(row);
        setPlaced(row);
        row.spread();
        if (this._popup && this._isIn && row.beyond)
            this._place(this._icon, this._popup, ASIDE_MS);
    }

    /** Its icons go back into the stack while something else may come up already. */
    _fold() {
        const row = this._folding = this._row;
        row.connect('destroy', () => {
            if (this._folding === row)
                this._folding = null;
        });
        row.fold();
    }

    /** What is open stays for as long as the pointer is on this. */
    _followHover(actor) {
        actor.connect('notify::hover', () => {
            if (actor.hover)
                this._cancelLeave();
            else
                this._queueLeave();
        });
    }

    /**
     * This window's preview is pointed at, or its icon, if the stack is spread out: they stand out. null: none does.
     */
    _mark(window) {
        this._peek.point(window);
        if (!this._row)
            return;
        this._row.mark(window);
        this._cards.forEach((card, w) => toggleStyleClass(card, 'dockster-preview-chosen', w === window));
        if (this._label) {
            const icon = this._row.iconFor(window) ?? this._icon;
            this._label.text = icon.labelText;
            this._place(icon, this._popup);
        }
    }

    /** The icon is going: nothing may come up for it, or stay. */
    forget(icon) {
        if (icon === this._hovered || icon === this._icon) {
            this._hovered = null;
            this.close();
        }
    }

    _cancelShow() {
        if (this._showId) {
            GLib.Source.remove(this._showId);
            this._showId = 0;
        }
    }

    _cancelLeave() {
        if (this._leaveId) {
            GLib.Source.remove(this._leaveId);
            this._leaveId = 0;
        }
    }

    _queueLeave() {
        this._cancelLeave();
        let from = global.get_pointer();
        this._leaveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, LEAVE_DELAY_MS, () => {
            const to = global.get_pointer();
            if (this._headsForPopup(from, to)) {
                from = to;
                return GLib.SOURCE_CONTINUE;
            }
            this._leaveId = 0;
            if (![this._popup, this._icon, this._row].some(actor => actor?.hover) && !this._volume?.dragging &&
                !this._row?.menuOpen)
                this._shut(); // (another icon may be waiting for its time)
            return GLib.SOURCE_REMOVE;
        });
    }

    open(icon) {
        const playing = this._playing(icon).length > 0, noticed = this._noticed(icon);
        const kind = this.kindFor(icon), nothing = !kind && !playing && !noticed;
        this.close(nothing);
        this._folding?.destroy();
        if (nothing) {
            if (icon.hover && this._canSpread(icon)) {
                this._icon = icon;
                this._queueSpread(icon);
            }
            return null;
        }
        this._icon = icon;
        this._popup = kind === 'previews' ? this._buildPreviews(icon) : kind ? this._buildLabel(icon) : null;
        if (playing || noticed)
            this._popup = this._withParts(icon, this._popup, {playing, noticed});
        this._content = this._popup;
        if (this._popup !== this._label)
            this._popup = this._dress(this._popup);
        this._followHover(this._popup);
        Main.layoutManager.addTopChrome(this._popup);
        setPlaced(this._popup); // in the order of the icons of a stack
        this._popup.opacity = 0;
        this._isIn = false;
        this._queuePlace();
        this._dock.autohide.queueCheck();
        if (icon.hover)
            this._queueSpread(icon);
        return kind ?? (playing ? 'volume' : 'notices');
    }

    /** In the colours of all that opens from the dock. */
    _dress(content) {
        const look = panelLook(this._dock.docks, THEME);
        if (!look)
            return content;
        const layers = new St.Widget({layout_manager: new Clutter.BinLayout(), reactive: true, track_hover: true});
        const skin = new PanelSkin();
        layers.add_child(skin);
        layers.add_child(content);
        content.set_style('background-color: transparent; border-color: transparent;' +
            `${look.dress ? ` padding: ${look.dress.padding}px;` : ''}`);
        skin.setLook(look);
        setInk(layers, look, THEME);
        return layers;
    }

    /** Places it once it has a size, and shows it if it isn't yet. */
    _queuePlace() {
        this._placeId ||= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._placeId = 0;
            if (this._popup) {
                this._place(this._icon, this._popup);
                if (this._isIn)
                    return GLib.SOURCE_REMOVE;
                this._isIn = true;
                if (this._popup === this._label || !showPanel(this._popup, this._dock.side, this.settings))
                    this._popup.ease({opacity: 255, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    /** What the popup shows, if anything, with the notifications and the volume under it. */
    _withParts(icon, content, {playing, noticed}) {
        const {docks} = this._dock, apps = this._appsOf(icon);
        if (playing) {
            this._volume = new VolumePanel(docks, apps, () => {
                this._volume?.sync();
                if (!this._popup?.hover)
                    this._queueLeave();
            });
        }
        if (noticed)
            this._notices = new NoticeList(docks.notices, apps,
                {most: MOST_NOTICES, opened: () => this.close(), time: docks.time});
        const box = new St.BoxLayout({
            style_class: 'dockster-previews',
            reactive: true,
            track_hover: true,
            orientation: Clutter.Orientation.VERTICAL,
        });
        if (content) {
            content.style_class = content === this._label ? 'dockster-volume-name' : 'dockster-cards';
            box.add_child(content);
        }
        for (const part of [this._notices, this._volume].filter(Boolean))
            box.add_child(part);
        return box;
    }

    close(notify = true) {
        this._cancelShow();
        this._shut(notify);
    }

    _shut(notify = true) {
        this._cancelLeave();
        this._cancelSpread();
        this._peek.hide();
        this._row?.mark(null);
        if (this._placeId) {
            global.compositor.get_laters().remove(this._placeId);
            this._placeId = 0;
        }
        if (this._row)
            this._fold();
        this._popup?.destroy();
        this._popup = this._content = null;
        this._cards.clear();
        this._label = this._volume = this._notices = this._row = null;
        this._icon = null;
        if (notify)
            this._dock.autohide.queueCheck();
    }

    _buildLabel(icon) {
        this._label = new St.Label({style_class: 'dockster-label', text: icon.labelText});
        return this._label;
    }

    _buildPreviews(icon) {
        const box = new St.BoxLayout({
            style_class: 'dockster-previews',
            reactive: true,
            track_hover: true,
            orientation: this._dock.vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL,
        });
        const windows = this._windowsOf(icon).slice(0, MAX_PREVIEWS);
        const rows = this._rowsFor(windows.length), across = Math.ceil(windows.length / rows);
        const size = this._previewSize(across, rows);
        const cards = windows.map(({app, window}) => {
            const card = new PreviewCard(this._dock, app, window, size, {
                withIcon: Boolean(icon.apps),
                pointedAt: over => this._mark(over ? window : null),
                used: () => this.close(),
                closed: () => {
                    if (this._cards.get(window) !== card)
                        return; // (it is on its way out)
                    this._cards.delete(window);
                    if (!this._cards.size)
                        this.close();
                },
            });
            this._cards.set(window, card);
            return card;
        });
        if (rows === 1) {
            cards.forEach(card => box.add_child(card));
        } else {
            box.orientation = this._dock.vertical ? Clutter.Orientation.HORIZONTAL : Clutter.Orientation.VERTICAL;
            for (let i = 0; i < cards.length; i += across) {
                const row = new St.BoxLayout({style_class: 'dockster-cards',
                    orientation: this._dock.vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL});
                cards.slice(i, i + across).forEach(card => row.add_child(card));
                box.add_child(row);
            }
        }
        return box;
    }

    /** How far from the dock they are: as all else that opens from it. */
    get _away() {
        return this.settings.get_int('panels-distance') * scaleFactor();
    }

    /** How large the pictures can be, of 100 %, with so many beside each other in so many rows (columns, on a side). */
    _previewScale(count, rows) {
        const m = this._dock.monitor, {vertical} = this._dock;
        const [across, down] = vertical ? [rows, count] : [count, rows];
        const [width, height] = [m.width - 3 * GAP - (vertical ? this._dock.width + this._away : GAP),
            m.height - Main.layoutManager.panelBox.height - 3 * GAP -
                (vertical ? GAP : this._dock.height + this._away)];
        const px = scaleFactor();
        const fits = [(width / across - CARD * px) / (PREVIEW_W * px),
            (height / down - (CARD + TITLE) * px) / (PREVIEW_H * px)];
        // (in one row, only the way it runs matters)
        const room = rows > 1 ? Math.min(...fits) : fits[vertical ? 1 : 0];
        return Math.min(this.settings.get_int('preview-size') / 100, room);
    }

    /** One, unless they would get very small. */
    _rowsFor(count) {
        const wanted = this.settings.get_int('preview-size') / 100 * SMALLEST;
        let best = 1;
        for (let rows = 1; rows <= Math.min(4, count); rows++) {
            const scale = this._previewScale(Math.ceil(count / rows), rows);
            if (scale > this._previewScale(Math.ceil(count / best), best) + 0.01)
                best = rows;
            if (this._previewScale(Math.ceil(count / best), best) >= wanted)
                break;
        }
        return best;
    }

    /** [width, height] of each window's picture: the size set, or as large as lets them all fit on the screen. */
    _previewSize(count, rows = 1) {
        const scale = this._previewScale(count, rows) * scaleFactor();
        return [PREVIEW_W, PREVIEW_H].map(v => Math.floor(v * scale));
    }

    /**
     * The icon moved (zoom.js): stay with it, unless the pointer has left it (perhaps for the preview, which holds
     * still then).
     */
    follow() {
        if (this._popup && this._icon?.hover)
            this._place(this._icon, this._popup);
    }

    /** Above the icon, below it (a dock at the top) or beside it (on a side), kept on the monitor.
     * ms: how long it takes to go there */
    _place(icon, popup, ms = 0) {
        const m = this._dock.monitor;
        const [ix, iy] = icon.get_transformed_position(), [iw, ih] = icon.get_transformed_size();
        const [dx, dy] = this._dock.get_transformed_position();
        const [dw, dh] = this._dock.get_transformed_size();
        const [pw, ph] = [popup.width, popup.height], away = popup === this._label ? GAP : this._away;
        let x, y;
        switch (this._dock.position) {
        case 'left':
            x = dx + dw + away;
            y = iy + ih / 2 - ph / 2;
            break;
        case 'right':
            x = dx - pw - away;
            y = iy + ih / 2 - ph / 2;
            break;
        default:
            x = ix + iw / 2 - pw / 2;
            y = this._dock.position === 'top' ? dy + dh + away : dy - ph - away;
        }
        // Clear of the icon at its largest (zoom.js), whatever its size at the moment.
        const grown = (this._dock.iconZoomMax - 1) * (this._dock.vertical ? this._icon.width : this._icon.height);
        const off = Math.max(this._dock.zoom.enabled ? grown : 0, this._row?.beyond ?? 0);
        x += {left: off, right: -off}[this._dock.position] ?? 0;
        y += {bottom: -off, top: off}[this._dock.position] ?? 0;
        x = Math.max(m.x + GAP, Math.min(x, m.x + m.width - pw - GAP));
        y = Math.max(m.y + GAP, Math.min(y, m.y + m.height - ph - GAP));
        // (a name can go before the next frame: see labelBeside in dragPreview.js)
        const [across, down] = popup === this._label ? ['translation_x', 'translation_y'] : ['x', 'y'];
        popup.ease({[across]: Math.round(x), [down]: Math.round(y), duration: ms,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    destroy() {
        this.close(false);
        this._folding?.destroy();
        this._peek.destroy();
        this._dock = null;
    }
}
