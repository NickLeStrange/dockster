// SPDX-License-Identifier: GPL-2.0-or-later
//
// What opens from the music widget (musicWidget.js): the cover, the song, how far it is, and the buttons to control it.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Slider from 'resource:///org/gnome/shell/ui/slider.js';

import {_} from '../shared/language.js';
import {column, paragraph, tool} from './controls.js';
import {DockBubble} from './popup.js';
import {keepPlaced} from './reading.js';

const COVER = 180;
const PLAY_ICON = 24;
const S = 1e6; // a second, as players count

/** The cover of what a player plays, or a note if it has none. */
export function coverPicture(player, size) {
    const icon = {icon_size: size, fallback_icon_name: 'audio-x-generic-symbolic'};
    return new St.Icon(player?.cover ? {...icon, gicon: new Gio.FileIcon({file: Gio.File.new_for_uri(player.cover)})}
        : {...icon, icon_name: 'audio-x-generic-symbolic'});
}

/** 3:07, or 1:03:07 */
function timeText(length) {
    const seconds = Math.max(0, Math.floor(length / S)), two = n => `${n}`.padStart(2, '0');
    const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

function centred(styleClass) {
    const label = new St.Label({style_class: styleClass, x_align: Clutter.ActorAlign.CENTER});
    label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return label;
}

export class MusicBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource);
        this._widget = widget;
        this._timeoutId = 0;
    }

    open(animate) {
        if (!this.isOpen) {
            this._build();
            this._follow();
        }
        super.open(animate);
    }

    close(animate) {
        this._stopFollowing();
        super.close(animate);
    }

    _build() {
        this.empty();
        this._song = null;
        const frame = column('dockster-bubble-frame dockster-music');
        this._cover = new St.Bin({x_align: Clutter.ActorAlign.CENTER});
        [this.title, this.artist] = [centred('dockster-music-title'), centred('dockster-music-artist')];
        this._none = paragraph(_('Nothing is playing. Start some music or a video, and it shows up here.'),
            {style_class: 'dockster-stack-note'});
        for (const part of [this._cover, this.title, this.artist, this._makeProgress(),
            this._makeButtons(), this._none])
            frame.add_child(part);
        this.box.add_child(frame);
        this.sync();
    }

    _makeProgress() {
        this.slider = new Slider.Slider(0);
        this.slider.accessible_name = _('How far it is');
        this.slider.connect('drag-end', () => this._player?.seekTo(this.slider.value * this._player.length));
        [this._now, this._length] = [new St.Label({style_class: 'dockster-music-time'}),
            new St.Label({style_class: 'dockster-music-time'})];
        this._progress = new St.BoxLayout({style_class: 'dockster-volume-line'});
        for (const part of [this._now, this.slider, this._length])
            this._progress.add_child(part);
        this._now.y_align = this._length.y_align = Clutter.ActorAlign.CENTER;
        keepPlaced(this._progress);
        return this._progress;
    }

    _makeButtons() {
        this.previous = tool('media-skip-backward', _('Previous Song'), () => this._player?.previous());
        this.play = tool('media-playback-start', _('Play'), () => this._player?.playPause());
        this.play.child.icon_size = PLAY_ICON;
        this.next = tool('media-skip-forward', _('Next Song'), () => this._player?.next());
        this._buttons = new St.BoxLayout({style: 'spacing: 12px;', x_align: Clutter.ActorAlign.CENTER});
        for (const button of [this.previous, this.play, this.next])
            this._buttons.add_child(button);
        keepPlaced(this._buttons);
        return this._buttons;
    }

    get _player() {
        return this._widget.player;
    }

    sync() {
        if (!this.title)
            return;
        const {_player: player} = this;
        for (const part of [this._cover, this.title, this.artist, this._progress, this._buttons])
            part.visible = Boolean(player);
        this._none.visible = !player;
        if (!player)
            return;
        const song = [player.name, player.title, player.cover].join('\n');
        if (song !== this._song) {
            this._song = song;
            this._cover.child = coverPicture(player, COVER);
        }
        this.title.text = player.title || player.app.get_name();
        this.artist.text = [player.artist, player.album].filter(Boolean).join(' – ');
        this.artist.visible = Boolean(this.artist.text);
        this.previous.reactive = this.previous.can_focus = player.canGoPrevious;
        this.next.reactive = this.next.can_focus = player.canGoNext;
        this.previous.opacity = player.canGoPrevious ? 255 : 90;
        this.next.opacity = player.canGoNext ? 255 : 90;
        this.play.child.icon_name = `media-playback-${player.playing ? 'pause' : 'start'}-symbolic`;
        this.play.accessible_name = player.playing ? _('Pause') : _('Play');
        this._progress.visible = player.length > 0;
        this.slider.reactive = player.canSeek;
        this._syncPosition();
    }

    /** Players don't say how far they are unless asked. */
    async _syncPosition() {
        const player = this._player;
        if (!player?.length || this._isAsking)
            return;
        this._isAsking = true;
        const position = await player.position();
        this._isAsking = false;
        if (!this.isOpen || player !== this._player || this.slider._dragging)
            return;
        this.slider.value = Math.min(1, position / player.length);
        this._now.text = timeText(position);
        this._length.text = timeText(player.length);
    }

    _follow() {
        this._timeoutId ||= GLib.timeout_add_seconds(GLib.PRIORITY_LOW, 1, () => {
            this._syncPosition();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopFollowing() {
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
    }

    destroy() {
        this._stopFollowing();
        this.title = null;
        super.destroy();
    }
}
