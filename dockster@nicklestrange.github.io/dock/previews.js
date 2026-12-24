// SPDX-License-Identifier: GPL-2.0-or-later
//
// Hover popups above dock icons: live window previews for running apps, or just the app's name.
//
// Names can be turned off (setting show-labels), and previews made larger or smaller (preview-size).
//
// Previews appear on hover (no click) when the app is running and not the focused app (setting
// preview-focused-app also shows them for the focused one). An app folder shows those of all its apps, each with its
// app's icon. A bar on a preview shows what its app is busy with (progress.js). Each preview is a live clone of the window: click it to
// switch to that window, middle-click or the × to close it. The popup stays while the pointer is on the icon or on
// the popup, and goes away shortly after it leaves both.
//
// Under either are the app's notifications (noticeList.js), and the volume of what it plays (volumePanel.js), for as long
// as there are any.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {appPicture} from './appPictures.js';
import {PRIMARY_AND_MIDDLE} from './buttons.js';
import {NoticeList} from './noticeList.js';
import {ProgressBar} from './progressBar.js';
import {VolumePanel} from './volumePanel.js';

const PREVIEW_W = 220; // at 100 %
const PREVIEW_H = 140;
// What there is around a window's picture, px (stylesheet.css): its card's padding and the space to the next, then its title.
const CARD = 20;
const TITLE = 36;
const APP_ICON = 16;
const MAX_PREVIEWS = 8;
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
        this._label = null;
        this._volume = null; // the VolumePanel, if there is one
        this._notices = null; // the NoticeList, likewise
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
     * recently used first. Without the app in use, unless the setting says so. */
    _windowsOf(icon) {
        const apps = this._appsOf(icon);
        const focus = global.display.focus_window;
        return apps.map(app => this._dock.windowsFor(app).map(window => ({app, window})))
            .filter(list => this.settings.get_boolean('preview-focused-app') || !list.some(({window}) => window === focus))
            .flat().sort((a, b) => icon.apps ? b.window.get_user_time() - a.window.get_user_time() : 0);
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
            if (this._icon === icon && this._popup)
                return;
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
            this._queueLeave();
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
        this._leaveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, LEAVE_DELAY_MS, () => {
            this._leaveId = 0;
            if (!this._popup?.hover && !this._icon?.hover && !this._volume?.dragging)
                this.close();
            return GLib.SOURCE_REMOVE;
        });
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
        if (this._placeId) {
            global.compositor.get_laters().remove(this._placeId);
            this._placeId = 0;
        }
        if (this._popup) {
            this._popup.destroy();
            this._popup = null;
            this._bars = [];
            this._label = this._volume = this._notices = null;
        }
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
        const size = this._previewSize(windows.length);
        for (const {app, window} of windows)
            box.add_child(this._buildPreview(box, app, window, size, Boolean(icon.apps)));
        this.syncProgress();
        return box;
    }

    /** [width, height] of each window's picture: the size set, or as large as lets them all fit on the screen. */
    _previewSize(count) {
        const m = this._dock.monitor;
        const room = this._dock.vertical
            ? ((m.height - Main.layoutManager.panelBox.height - 4 * GAP) / count - CARD - TITLE) / PREVIEW_H
            : ((m.width - 4 * GAP) / count - CARD) / PREVIEW_W;
        const scale = Math.min(this.settings.get_int('preview-size') / 100, room);
        return [PREVIEW_W, PREVIEW_H].map(v => Math.floor(v * scale));
    }

    /** withIcon: its app's, as there are other apps' too */
    _buildPreview(box, app, window, [width, height], withIcon) {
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
            card.destroy();
            if (!box.get_n_children())
                this.close();
        });
        if (withIcon)
            header.add_child(appPicture(this.settings, app, APP_ICON));
        header.add_child(title);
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
        if (window.minimized)
            frame.add_style_class_name('dockster-preview-minimized');

        column.add_child(header);
        column.add_child(frame);
        card.set_child(column);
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

    /** Above the icon (bottom dock) or beside it (side docks), kept on the monitor. */
    _place(icon, popup) {
        const m = this._dock.monitor;
        const [ix, iy] = icon.get_transformed_position();
        const [iw, ih] = icon.get_transformed_size();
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
            y = dy - ph - GAP;
        }
        // Clear of the icon at its largest (zoom.js), whatever its size at the moment.
        const grown = (this._dock.iconZoomMax - 1) * (this._dock.vertical ? icon.width : icon.height);
        if (this._dock.zoom.enabled) {
            x += {left: grown, right: -grown}[this._dock.position] ?? 0;
            y -= this._dock.vertical ? 0 : grown;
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
