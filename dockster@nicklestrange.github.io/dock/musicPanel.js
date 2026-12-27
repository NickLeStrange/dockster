// SPDX-License-Identifier: GPL-2.0-or-later
//
// The cover, the song, how far it is, and the buttons to control it: in the bubble of the music widget
// (musicBubble.js), and by itself over the windows (pinnedMusic.js).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Slider from 'resource:///org/gnome/shell/ui/slider.js';

import {_} from '../shared/language.js';
import {drawGlow, GLOW, SOUNDS} from '../shared/soundLooks.js';
import {Pen} from '../shared/pen.js';
import {accentColour} from './accent.js';
import {paragraph, tool} from './controls.js';
import {Cover} from './cover.js';
import {soundFace} from './musicPicture.js';
import {keepPlaced} from './reading.js';

const COVER = 180;
const SOUND = [260, 44]; // px
const GLOWS = 1.3; // times the cover: the room for the light behind it
const PLAY_ICON = 24;
const OFF = 90; // opacity, of what can't be done
const S = 1e6; // a second, as players count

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

export const MusicPanel = GObject.registerClass(
class MusicPanel extends St.BoxLayout {
    /** pin(): the user wants it over the windows, or no more; isPinned: it is; it then keeps the last song */
    constructor(docks, {pin, isPinned = false}) {
        super({style_class: 'dockster-bubble-frame dockster-music', orientation: Clutter.Orientation.VERTICAL});
        this._docks = docks;
        this._isPinned = isPinned;
        this._timeoutId = 0;
        this._cover = new St.Widget({layout_manager: new Clutter.BinLayout(), x_align: Clutter.ActorAlign.CENTER});
        [this.title, this.artist] = [centred('dockster-music-title'), centred('dockster-music-artist')];
        this._sound = new St.Bin({x_align: Clutter.ActorAlign.CENTER});
        this._none = paragraph(_('Nothing is playing. Start some music or a video, and it shows up here.'),
            {style_class: 'dockster-stack-note'});
        this.pin = tool(isPinned ? 'window-close' : 'view-pin', isPinned ? _('Close') : _('Keep above other windows'),
            pin);
        this.pin.x_align = Clutter.ActorAlign.END;
        for (const part of [this.pin, this._cover, this.title, this.artist, this._sound, this._makeProgress(),
            this._makeButtons(), this._none])
            this.add_child(part);
        docks.settings.connectObject('changed', (_settings, key) => {
            if (key.startsWith('music-sound'))
                this._showSong();
        }, this);
        this.connect('notify::mapped', () => this.mapped ? this._follow() : this._stopFollowing());
        this.connect('destroy', () => {
            this._stopFollowing();
            docks.settings.disconnectObject(this);
            this._docks = null;
        });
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
        return this._docks?.players.current ?? null;
    }

    sync() {
        const {_player: player} = this, stays = this._isPinned && Boolean(this._song);
        for (const part of [this._cover, this.title, this.artist, this._sound, this._progress, this._buttons])
            part.visible = Boolean(player) || stays;
        this._none.visible = !player && !stays;
        this.artist.visible &&= Boolean(this.artist.text);
        for (const [button, can] of [[this.previous, player?.canGoPrevious], [this.play, player],
            [this.next, player?.canGoNext]]) {
            button.reactive = button.can_focus = Boolean(can);
            button.opacity = can ? 255 : OFF;
        }
        this.play.child.icon_name = `media-playback-${player?.playing ? 'pause' : 'start'}-symbolic`;
        this.play.accessible_name = player?.playing ? _('Pause') : _('Play');
        this.slider.reactive = Boolean(player?.canSeek);
        if (!player) {
            this._sound.visible = false;
            return;
        }
        const song = [player.name, player.title, player.cover, player.playing].join('\n');
        if (song !== this._song) {
            this._song = song;
            this._showSong();
        }
        this.title.text = player.title || player.app.get_name();
        this.artist.text = [player.artist, player.album].filter(Boolean).join(' – ');
        this.artist.visible = Boolean(this.artist.text);
        this._progress.visible = player.length > 0;
        this._syncPosition();
    }

    /** The cover, and the sound if that is wanted. */
    _showSong() {
        const {_player: player, _docks: docks} = this;
        if (!player)
            return;
        const look = docks.settings.get_string('music-sound-look'), {wanted} = docks.listening;
        const [red, green, blue] = accentColour();
        const glows = wanted && look === GLOW;
        const isShown = wanted && !glows;
        this._cover.destroy_all_children();
        this._sound.child?.destroy();
        if (glows) {
            const room = Math.round(COVER * GLOWS), edge = (1 - 1 / GLOWS) / 2;
            this._cover.add_child(soundFace(docks, room, room, (cr, w, h, levels) =>
                drawGlow(new Pen(cr, w, h), levels, [edge, edge, 1 / GLOWS], false, [red, green, blue])));
        }
        this._cover.add_child(new St.Bin({
            child: new Cover(player, COVER),
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        this._sound.visible = isShown;
        if (isShown) {
            const [width, height] = SOUND, aspect = width / height;
            this._sound.child = soundFace(docks, width, height, (cr, w, h, levels) =>
                SOUNDS[look](new Pen(cr, w, h, aspect), levels, [0, 0.04, aspect, 0.92], [red, green, blue]));
        }
    }

    /** Players don't say how far they are unless asked. */
    async _syncPosition() {
        const player = this._player;
        if (!player?.length || this._isAsking)
            return;
        this._isAsking = true;
        const position = await player.position();
        this._isAsking = false;
        if (!this._docks || player !== this._player || this.slider._dragging)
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
});
