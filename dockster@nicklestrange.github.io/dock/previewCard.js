// SPDX-License-Identifier: GPL-2.0-or-later
//
// The preview of one window (previews.js): a live picture of it, under its title. A click switches to the window; a
// middle click or the × closes it. A bar shows what its app is busy with (progress.js), and music or a video has a
// button to pause it.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {appPicture} from './appPictures.js';
import {PRIMARY_AND_MIDDLE} from './buttons.js';
import {pipPicture} from './pipPicture.js';
import {ProgressBar} from './progressBar.js';
import {scaleFactor} from './util.js';

const APP_ICON = 16;
const ICON_ROOM = APP_ICON + 6, CLOSE_ROOM = 30, PIP_ROOM = 24; // px of CSS of the title's row

export const PreviewCard = GObject.registerClass(
class PreviewCard extends St.Button {
    /** size: [width, height] of the picture; withIcon: its app's, as there are other apps' too;
     * pointedAt(over): the pointer came or went; used(): the window was switched to; closed(): it was closed */
    constructor(dock, app, window, size, {withIcon, pointedAt, used, closed}) {
        super({
            style_class: 'dockster-preview',
            reactive: true,
            can_focus: true,
            track_hover: true,
            button_mask: PRIMARY_AND_MIDDLE,
            accessible_name: window.get_title() ?? '',
        });
        Object.assign(this, {_dock: dock, _app: app, _window: window, _used: used, _closed: closed});
        [this._width] = size;
        const column = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style: 'spacing: 6px;'});
        column.add_child(this._makeHeader(withIcon));
        column.add_child(this._makePicture(...size));
        this.set_child(column);
        this.connect('notify::hover', () => pointedAt(this.hover));
        window.connectObject('unmanaging', () => this._leave(), this);
        this.connect('clicked', (_b, button) => {
            if (button === Clutter.BUTTON_MIDDLE) {
                window.delete(global.get_current_time());
                return;
            }
            Main.activateWindow(window);
            used();
        });
        this.syncProgress();
        this.syncMedia();
    }

    _makeHeader(withIcon) {
        const {pip} = this._dock.docks, plays = pip.plays(this._app);
        const header = new St.BoxLayout({style_class: 'dockster-preview-header', x_expand: true});
        if (withIcon)
            header.add_child(appPicture(this._dock.settings, this._app, APP_ICON));
        const title = new St.Label({style_class: 'dockster-preview-title', text: this._window.get_title() ?? '',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            width: this._width - (CLOSE_ROOM + (withIcon ? ICON_ROOM : 0) + (plays ? PIP_ROOM : 0)) * scaleFactor()});
        title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        header.add_child(title);
        const add = (child, name, clicked) => {
            const button = new St.Button({style_class: 'dockster-preview-close', child, accessible_name: name});
            button.connect('clicked', clicked);
            header.add_child(button);
        };
        if (plays) {
            add(pipPicture(14), _('Picture in picture'), () => {
                this._used();
                pip.toggle(this._window);
            });
        }
        add(new St.Icon({icon_name: 'window-close-symbolic', icon_size: 14}), _('Close window'), () => {
            this._window.delete(global.get_current_time());
            this._leave();
        });
        return header;
    }

    /** Its window is closed. */
    _leave() {
        const closed = this._closed;
        this.destroy();
        closed();
    }

    _makePicture(width, height) {
        const frame = new St.Widget({width, height, layout_manager: new Clutter.BinLayout(), y_expand: false});
        const source = this._window.get_compositor_private();
        if (source) {
            const [w, h] = [Math.max(source.width, 1), Math.max(source.height, 1)];
            const scale = Math.min(width / w, height / h, 1);
            frame.add_child(new Clutter.Clone({
                source,
                width: Math.round(w * scale),
                height: Math.round(h * scale),
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            }));
        }
        this.bar = new ProgressBar();
        frame.add_child(this.bar);
        this.mediaButton = new St.Button({
            style_class: 'dockster-preview-media',
            child: new St.Icon({icon_size: 18}),
            can_focus: true,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.END,
        });
        this.mediaButton.connect('clicked', () => this._player?.playPause());
        frame.add_child(this.mediaButton);
        if (this._window.minimized)
            frame.add_style_class_name('dockster-preview-minimized');
        return frame;
    }

    /** Of what plays in it, or null. It may be another app's, with this one's windows (windowGroups.js). */
    get _player() {
        const app = Shell.WindowTracker.get_default().get_window_app(this._window) ?? this._app;
        return this._dock.docks.players.inWindow(app, this._window);
    }

    get app() {
        return this._app;
    }

    syncMedia() {
        const player = this._player;
        this.mediaButton.visible = Boolean(player);
        if (player) {
            this.mediaButton.child.icon_name = `media-playback-${player.playing ? 'pause' : 'start'}-symbolic`;
            this.mediaButton.accessible_name = player.playing ? _('Pause') : _('Play');
        }
    }

    syncProgress() {
        this.bar.setState(this._dock.progressOf(this._app), {
            width: this._width,
            colours: this._dock.markColours(this._app, false),
            track: 'rgba(0, 0, 0, 0.6)',
        });
    }
});
