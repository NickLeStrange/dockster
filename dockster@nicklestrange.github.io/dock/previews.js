// SPDX-License-Identifier: GPL-2.0-or-later
//
// Hover popups above dock icons: live window previews for running apps, or just the app's name.
//
// Names can be turned off (setting show-labels), and previews made larger or smaller (preview-size).
//
// Previews appear on hover (no click) when the app is running and not the focused app (setting
// preview-focused-app also shows them for the focused one). An app folder shows those of all its apps, each with its
// app's icon. A bar on a preview shows what its app is busy with (progress.js). Each preview is a live clone of the window: click it to
// switch to that window, middle-click or the × to close it. Music or a video in it has a button to pause it.
// The popup stays while the pointer is on the icon or on
// the popup, and goes away shortly after it leaves both.
//
// A stack of windows (stackPicture.js) shows all of them, also for the app in use. When the pointer rests on it for some
// time more (stack-spread-delay), it spreads out into an icon for each window (windowIcons.js), in the order of the
// previews; pointing at one of either marks the other.
//
// Under either are the app's notifications (noticeList.js), and the volume of what it plays (volumePanel.js), for as long
// as there are any.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {appPicture} from './appPictures.js';
import {PRIMARY_AND_MIDDLE} from './buttons.js';
import {NoticeList} from './noticeList.js';
import {pipPicture} from './pipPicture.js';
import {ProgressBar} from './progressBar.js';
import {toggleStyleClass} from './util.js';
import {VolumePanel} from './volumePanel.js';

const PREVIEW_W = 220; // at 100 %
const PREVIEW_H = 140;
// What there is around a window's picture, px (stylesheet.css): its card's padding and the space to the next, then its title.
const CARD = 20;
const TITLE = 36;
const APP_ICON = 16;
const MAX_PREVIEWS = 24;
const SMALLEST = 0.6; // of the size set: smaller than this in one row, they go in several
const GAP = 8;
const MOST_NOTICES = 4; // the rest scrolls
const LEAVE_DELAY_MS = 300;
const FADE_MS = 120;

export class PreviewController {
    constructor(dock) {
        this._dock = dock;
        this._popup = null;
        this._icon = null;
        this._bars = []; // [bar, app] of each preview shown
        this._mediaButtons = []; // likewise, {button, app, window}
        this._cards = new Map(); // window -> its preview
        this._label = null;
        this._volume = null; // the VolumePanel, if there is one
        this._notices = null; // the NoticeList, likewise
        this._marked = null; // the window whose preview and icon stand out
    }

    get isOpen() {
        return Boolean(this._popup);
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
        return this.settings.get_boolean('show-notices') && this._dock.docks.notices.list(this._appsOf(icon)).length > 0;
    }

    get noticeList() {
        return this._notices;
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
            if (this._popup.get_children().some(child => child.visible))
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
        const focus = global.display.focus_window, {windowIcons} = this._dock;
        const windowsOf = app => icon.apps || windowIcons.isSpread(app) ? this._dock.windowsFor(app) : icon.windows;
        return apps.map(app => windowsOf(app).map(window => ({app, window})))
            .filter(list => icon.app && (icon.stackCount > 1 || windowIcons.isSpread(icon.app)) ||
                this.settings.get_boolean('preview-focused-app') || !list.some(({app, window}) => window === focus && !this._dock.docks.players.stateOf([app])))
            .flat().sort((a, b) => icon.apps ? b.window.get_user_time() - a.window.get_user_time() : 0);
    }

    /** An app may have paused what it plays, or begun. */
    syncMedia() {
        for (const {button, app, window} of this._mediaButtons) {
            const player = this._dock.docks.players.inWindow(app, window);
            button.visible = Boolean(player);
            if (player) {
                button.child.icon_name = `media-playback-${player.playing ? 'pause' : 'start'}-symbolic`;
                button.accessible_name = player.playing ? 'Pause' : 'Play';
            }
        }
    }

    /** What an app is busy with may have changed. */
    syncProgress() {
        for (const [bar, app, width] of this._bars) {
            bar.setState(this._dock.progressOf(app), {width, colours: this._dock.markColours(app, false),
                track: 'rgba(0, 0, 0, 0.6)'});
        }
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
            if (this._popup && this._isFor(icon)) {
                this._mark(icon.windows?.[0] ?? null);
                return;
            }
            this._cancelShow();
            // Moving along the dock with a popup open: switch immediately. Otherwise wait for a deliberate hover.
            const delay = this._popup ? 0 : this.settings.get_int('hover-delay');
            this._showId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(delay, 1), () => {
                this._showId = 0;
                if (icon.hover && !this._dock.menuOpen && !this._dock.dragging)
                    this.open(icon);
                return GLib.SOURCE_REMOVE;
            });
        } else {
            this._cancelShow();
            this._cancelSpread();
            this._mark(null);
            this._queueLeave();
        }
    }

    /** What is shown is this icon's; those of a stack spread out have it together. */
    _isFor(icon) {
        return this._icon === icon || Boolean(icon.app && this._icon?.app === icon.app && this._dock.windowIcons.isSpread(icon.app));
    }

    /** The icons the popup is for. */
    get _family() {
        const {_icon: icon} = this;
        return icon?.app && this._dock.windowIcons.isSpread(icon.app) ? this._dock.windowIcons.familyOf(icon) : [icon].filter(Boolean);
    }

    // ---- Stacks ----

    /** The pointer rests on a stack, and its windows are shown: in a while it spreads out. */
    _queueSpread(icon) {
        if (!(icon.stackCount > 1) || !this.settings.get_boolean('stack-spread'))
            return;
        this._spreadId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(1, this.settings.get_int('stack-spread-delay')), () => {
            this._spreadId = 0;
            if (this._icon === icon && icon.hover && !this._dock.menuOpen && !this._dock.dragging)
                this._dock.windowIcons.spread(icon.app, [...this._cards.keys()]);
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelSpread() {
        if (this._spreadId) {
            GLib.Source.remove(this._spreadId);
            this._spreadId = 0;
        }
    }

    /** This window's preview and icon stand out, if the stack is spread out; null: none does. */
    _mark(window) {
        if (!window && !this._marked)
            return;
        this._marked = window;
        const {_family: icons} = this;
        for (const [w, card] of this._cards)
            toggleStyleClass(card, 'dockster-preview-chosen', w === window && icons.length > 1);
        for (const icon of icons)
            toggleStyleClass(icon, 'dockster-item-chosen', icon.windows?.[0] === window && icons.length > 1);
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
        this._leaveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, LEAVE_DELAY_MS, () => {
            this._leaveId = 0;
            if (this._popup?.hover || this._volume?.dragging || this._family.some(icon => icon.hover))
                return GLib.SOURCE_REMOVE;
            if (this._betweenIcons())
                this._queueLeave(); // (no icon will tell when it goes from there)
            else
                this.close();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Whether the pointer is on the narrow gap between two icons of a stack that is spread out. */
    _betweenIcons() {
        if (!this._icon || this._family.length < 2)
            return false;
        const {x, y, width, height} = this._extent(this._icon), [px, py] = global.get_pointer();
        return px >= x && px < x + width && py >= y && py < y + height;
    }

    open(icon) {
        const playing = this._playing(icon).length > 0, noticed = this._noticed(icon);
        const kind = this.kindFor(icon), nothing = !kind && !playing && !noticed;
        this.close(nothing);
        if (nothing)
            return null;
        this._icon = icon;
        this._popup = kind === 'previews' ? this._buildPreviews(icon) : kind ? this._buildLabel(icon) : null;
        if (playing || noticed)
            this._popup = this._withParts(icon, this._popup, {playing, noticed});
        this._popup.connect('notify::hover', () => {
            if (this._popup?.hover)
                this._cancelLeave();
            else
                this._queueLeave();
        });
        Main.layoutManager.addTopChrome(this._popup);
        this._popup.opacity = 0;
        this._queuePlace();
        this._dock.autohide.queueCheck();
        if (kind === 'previews' && icon.hover)
            this._queueSpread(icon);
        return kind ?? (playing ? 'volume' : 'notices');
    }

    /** Places it once it has a size, and shows it if it isn't yet. */
    _queuePlace() {
        this._placeId ||= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._placeId = 0;
            if (this._popup) {
                this._place(this._icon, this._popup);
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
            this._notices = new NoticeList(docks.notices, apps, {most: MOST_NOTICES, opened: () => this.close()});
        const box = new St.BoxLayout({style_class: 'dockster-previews', reactive: true, track_hover: true,
            orientation: Clutter.Orientation.VERTICAL});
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
        this._cancelLeave();
        this._cancelSpread();
        this._mark(null);
        if (this._placeId) {
            global.compositor.get_laters().remove(this._placeId);
            this._placeId = 0;
        }
        if (this._popup) {
            this._popup.destroy();
            this._popup = null;
            this._bars = [];
            this._mediaButtons = [];
            this._cards.clear();
            this._label = this._volume = this._notices = null;
        }
        this._icon = null;
        this._dock.windowIcons.gather();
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
            const card = this._buildPreview(app, window, size, Boolean(icon.apps));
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
        this.syncProgress();
        this.syncMedia();
        return box;
    }

    /** How large the pictures can be, of 100 %, with so many beside each other in so many rows (columns, on a side). */
    _previewScale(count, rows) {
        const m = this._dock.monitor, {vertical} = this._dock;
        const [across, down] = vertical ? [rows, count] : [count, rows];
        const [width, height] = [m.width - 4 * GAP - (vertical ? this._dock.width : 0),
            m.height - Main.layoutManager.panelBox.height - 4 * GAP - (vertical ? 0 : this._dock.height)];
        const fits = [(width / across - CARD) / PREVIEW_W, (height / down - CARD - TITLE) / PREVIEW_H];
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
        const scale = this._previewScale(count, rows);
        return [PREVIEW_W, PREVIEW_H].map(v => Math.floor(v * scale));
    }

    /** withIcon: its app's, as there are other apps' too */
    _buildPreview(app, window, [width, height], withIcon) {
        const card = new St.Button({
            style_class: 'dockster-preview',
            reactive: true,
            can_focus: true,
            track_hover: true,
            button_mask: PRIMARY_AND_MIDDLE,
            accessible_name: window.get_title() ?? '',
        });
        const column = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style: 'spacing: 6px;'});

        const header = new St.BoxLayout({style_class: 'dockster-preview-header', x_expand: true});
        const title = new St.Label({
            style_class: 'dockster-preview-title',
            text: window.get_title() ?? '',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        title.set_width(width - 30 - (withIcon ? APP_ICON + 6 : 0));
        const closeButton = new St.Button({
            style_class: 'dockster-preview-close',
            child: new St.Icon({icon_name: 'window-close-symbolic', icon_size: 14}),
            accessible_name: 'Close window',
        });
        closeButton.connect('clicked', () => {
            window.delete(global.get_current_time());
            this._bars = this._bars.filter(([b]) => b !== bar);
            this._mediaButtons = this._mediaButtons.filter(({button}) => button !== mediaButton);
            this._cards.delete(window);
            card.destroy();
            if (!this._cards.size)
                this.close();
        });
        if (withIcon)
            header.add_child(appPicture(this.settings, app, APP_ICON));
        header.add_child(title);
        if (this._dock.docks.pip.plays(app)) {
            const pipButton = new St.Button({style_class: 'dockster-preview-close', child: pipPicture(14), accessible_name: 'Picture in picture'});
            pipButton.connect('clicked', () => {
                this.close();
                this._dock.docks.pip.toggle(window);
            });
            title.width -= 24;
            header.add_child(pipButton);
        }
        header.add_child(closeButton);

        const frame = new St.Widget({
            width,
            height,
            layout_manager: new Clutter.BinLayout(),
            y_expand: false,
        });
        const actor = window.get_compositor_private();
        if (actor) {
            const [w, h] = [Math.max(actor.width, 1), Math.max(actor.height, 1)];
            const scale = Math.min(width / w, height / h, 1);
            const clone = new Clutter.Clone({
                source: actor,
                width: Math.round(w * scale),
                height: Math.round(h * scale),
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            });
            frame.add_child(clone);
        }
        const bar = new ProgressBar();
        frame.add_child(bar);
        this._bars.push([bar, app, width]);
        const mediaButton = new St.Button({style_class: 'dockster-preview-media', child: new St.Icon({icon_size: 18}), can_focus: true,
            x_expand: true, y_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.END});
        // (it may be another app's, with this one's windows: windowGroups.js)
        const plays = Shell.WindowTracker.get_default().get_window_app(window) ?? app;
        mediaButton.connect('clicked', () => this._dock.docks.players.inWindow(plays, window)?.playPause());
        frame.add_child(mediaButton);
        this._mediaButtons.push({button: mediaButton, app: plays, window});
        if (window.minimized)
            frame.add_style_class_name('dockster-preview-minimized');

        column.add_child(header);
        column.add_child(frame);
        card.set_child(column);
        card.connect('notify::hover', () => this._mark(card.hover ? window : null));
        card.connect('clicked', (_b, button) => {
            if (button === Clutter.BUTTON_MIDDLE) {
                window.delete(global.get_current_time());
                return;
            }
            Main.activateWindow(window);
            this.close();
        });
        return card;
    }

    /** The icon moved (zoom.js): stay with it, unless the pointer has left the dock (perhaps for the preview). */
    follow() {
        if (this._popup && this._icon && this._dock.hover)
            this._place(this._icon, this._popup);
    }

    /** Where the icon is, or the icons, if it is a stack spread out. */
    _extent(icon) {
        const icons = this._isFor(icon) ? this._family : [icon];
        const boxes = (icons.some(i => i.mapped) ? icons.filter(i => i.mapped) : [icon]).map(i => [i.get_transformed_position(), i.get_transformed_size()]);
        const x = Math.min(...boxes.map(([p]) => p[0])), y = Math.min(...boxes.map(([p]) => p[1]));
        return {x, y, width: Math.max(...boxes.map(([p, size]) => p[0] + size[0])) - x, height: Math.max(...boxes.map(([p, size]) => p[1] + size[1])) - y};
    }

    /** Above the icon, below it (a dock at the top) or beside it (on a side), kept on the monitor. */
    _place(icon, popup) {
        const m = this._dock.monitor;
        const {x: ix, y: iy, width: iw, height: ih} = this._extent(icon);
        const [dx, dy] = this._dock.get_transformed_position();
        const [dw, dh] = this._dock.get_transformed_size();
        const [pw, ph] = [popup.width, popup.height];
        let x, y;
        switch (this._dock.position) {
        case 'left':
            x = dx + dw + GAP;
            y = iy + ih / 2 - ph / 2;
            break;
        case 'right':
            x = dx - pw - GAP;
            y = iy + ih / 2 - ph / 2;
            break;
        default:
            x = ix + iw / 2 - pw / 2;
            y = this._dock.position === 'top' ? dy + dh + GAP : dy - ph - GAP;
        }
        // Clear of the icon at its largest (zoom.js), whatever its size at the moment.
        const grown = (this._dock.iconZoomMax - 1) * (this._dock.vertical ? icon.width : icon.height);
        if (this._dock.zoom.enabled) {
            x += {left: grown, right: -grown}[this._dock.position] ?? 0;
            y += {bottom: -grown, top: grown}[this._dock.position] ?? 0;
        }
        x = Math.max(m.x + GAP, Math.min(x, m.x + m.width - pw - GAP));
        y = Math.max(m.y + GAP, Math.min(y, m.y + m.height - ph - GAP));
        popup.set_position(Math.round(x), Math.round(y));
    }

    destroy() {
        this.close(false);
        this._dock = null;
    }
}
