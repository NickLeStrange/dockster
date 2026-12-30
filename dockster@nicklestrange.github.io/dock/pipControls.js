// SPDX-License-Identifier: GPL-2.0-or-later
//
// The controls over a picture in picture (pipWindow.js): they fade in when the pointer comes to it and out when it
// goes. Playing is the app's own doing (mediaPlayers.js); the sound is that of the app (sounds.js).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Slider from 'resource:///org/gnome/shell/ui/slider.js';

import {_, n_} from '../shared/language.js';
import {arrow} from './reading.js';
import {LOUDEST, setTogether, volumesOf} from './sounds.js';
import {iconFor} from './volumePanel.js';

const FADE_IN_MS = 200, FADE_OUT_MS = 350;
const ICON = 18, LARGE = 26; // px
const [ROOM_FOR_SLIDER, ROOM_FOR_ALL] = [330, 230]; // px wide

/** 10 seconds, 1.5 seconds, 250 milliseconds: as set */
function spoken(ms, unit) {
    return unit === 'ms'
        ? n_('1 millisecond', '{count} milliseconds', ms)
        : n_('1 second', '{count} seconds', ms / 1000);
}

export const PipControls = GObject.registerClass(
class PipControls extends St.BoxLayout {
    /** does: {back, close, crop, full, skip(ms)}; player(): what plays, or null; sounds(): what is heard of it */
    constructor(settings, {does, player, sounds}) {
        super({style_class: 'dockster-pip-controls', orientation: Clutter.Orientation.VERTICAL, opacity: 0});
        this._settings = settings;
        this._player = player;
        this._sounds = sounds;
        this.dragging = false; // the volume
        const back = this._button('go-jump-symbolic', _('Go to the window'), does.back);
        this._hint = new St.Label({
            style_class: 'dockster-pip-hint',
            x_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        const close = this._button('window-close-symbolic', _('Close'), does.close);
        this._line([back, this._hint, close]);
        this.add_child(new St.Widget({y_expand: true}));
        const earlier = this._button(`${arrow('media-seek-backward', false)}-symbolic`, '', () => this._skip(-1));
        this.play = this._button('media-playback-start-symbolic', _('Play'), () => this._player()?.playPause(), LARGE);
        const later = this._button(`${arrow('media-seek-forward', false)}-symbolic`, '', () => this._skip(1));
        this.skips = [earlier, later];
        this.mute = this._button('audio-volume-high-symbolic', _('Mute'), () => this._toggleMute());
        this.slider = new Slider.Slider(1);
        this.slider.set({accessible_name: _('Volume'), x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this.slider.maximumValue = settings.get_boolean('volume-boost') ? LOUDEST : 1;
        this.slider.connect('drag-begin', () => {
            this.dragging = true;
            this._sounds().forEach(sound => sound.remember());
            this._from = volumesOf(this._sounds());
        });
        this.slider.connect('drag-end', () => {
            this.dragging = false;
            this._from = null;
            this.sync();
        });
        this._valueId = this.slider.connect('notify::value', () => this._setVolume(this.slider.value));
        this.crop = this._button('edit-select-all-symbolic', _('Choose what shows'), does.crop);
        this.full = this._button('view-fullscreen-symbolic', _('Full screen'), does.full);
        this._gap = new St.Widget({x_expand: true});
        this._line([earlier, this.play, later, this.mute, this.slider, this._gap, this.crop, this.full]);
        this.sync();
        this._letThrough(true);
    }

    _line(children) {
        const line = new St.BoxLayout({style_class: 'dockster-pip-line', x_expand: true});
        children.forEach(child => line.add_child(child));
        this.add_child(line);
    }

    _button(icon, name, clicked, size = ICON) {
        const button = new St.Button({
            style_class: 'dockster-pip-button',
            child: new St.Icon({icon_name: icon, icon_size: size}),
            accessible_name: name,
            can_focus: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        button.connect('clicked', clicked);
        button.connect('notify::hover', () => this._say(button.hover ? button.accessible_name : ''));
        return button;
    }

    _say(text) {
        this._hint.text = text;
        this._hint.opacity = text ? 255 : 0;
    }

    _skip(way) {
        this._player()?.skip(way * this._settings.get_int(way < 0 ? 'pip-skip-back' : 'pip-skip-ahead'));
    }

    // ---- The sound ----

    _toggleMute() {
        const sounds = this._sounds(), silent = sounds.some(sound => !sound.silent);
        sounds.forEach(sound => (sound.silent = silent));
        this.sync();
    }

    _setVolume(value) {
        setTogether(this._from ?? volumesOf(this._sounds()), value);
        this._showVolume(value, value === 0);
    }

    /** Louder or softer, by the wheel. */
    turn(by) {
        const sounds = this._sounds();
        if (sounds.length)
            this.slider.value = Math.max(0,
                Math.min(this.slider.maximumValue,
                    Math.max(...sounds.map(sound => sound.silent ? 0 : sound.volume)) + by));
    }

    _showVolume(value, silent) {
        this.mute.child.icon_name = iconFor(value, silent);
        this._name(this.mute, silent ? _('Unmute') : _('Mute'));
    }

    _name(button, name) {
        if (button.accessible_name === name)
            return;
        button.accessible_name = name;
        if (button.hover)
            this._say(name);
    }

    // ---- What there is to control ----

    sync({isFull = this._isFull ?? false} = {}) {
        this._isFull = isFull;
        const player = this._player();
        const sounds = this._sounds();
        const unit = this._settings.get_string('pip-skip-unit');
        this.play.visible = Boolean(player);
        this.play.child.icon_name = player?.playing ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
        this._name(this.play, player?.playing ? _('Pause') : _('Play'));
        this.skips.forEach((button, i) => {
            const ms = this._settings.get_int(i ? 'pip-skip-ahead' : 'pip-skip-back');
            button.visible = Boolean(player);
            button.reactive = Boolean(player?.canSeek);
            button.opacity = player?.canSeek ? 255 : 90;
            this._name(button,
                i ? _('Ahead {time}', {time: spoken(ms, unit)}) : _('Back {time}', {time: spoken(ms, unit)}));
        });
        for (const part of [this.mute, this.slider]) {
            part.reactive = sounds.length > 0;
            part.opacity = sounds.length ? 255 : 90;
        }
        if (sounds.length && !this.dragging) {
            const value = Math.max(...sounds.map(sound => sound.silent ? 0 : sound.volume));
            this.slider.block_signal_handler(this._valueId);
            this.slider.value = Math.min(value, this.slider.maximumValue);
            this.slider.unblock_signal_handler(this._valueId);
            this._showVolume(value, value === 0);
        }
        this.full.child.icon_name = isFull ? 'view-restore-symbolic' : 'view-fullscreen-symbolic';
        this._name(this.full, isFull ? _('Back to its size') : _('Full screen'));
    }

    /** px of CSS it is wide: in a small one only what matters most. */
    fit(width) {
        this.slider.visible = width >= ROOM_FOR_SLIDER;
        this._gap.visible = !this.slider.visible;
        this.crop.visible = this.mute.visible = width >= ROOM_FOR_ALL;
    }

    /** Out of sight, a press on it is meant for the picture. */
    _letThrough(on) {
        Shell.util_set_hidden_from_pick(this, on);
    }

    get shown() {
        return Boolean(this._shown);
    }

    fade(on) {
        if (on === this._shown)
            return;
        this._shown = on;
        this._letThrough(!on);
        this.ease({
            opacity: on ? 255 : 0,
            duration: on ? FADE_IN_MS : FADE_OUT_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }
});
