// SPDX-License-Identifier: GPL-2.0-or-later
//
// The volume of what apps play, in the popup over their icon (previews.js): a slider for each sound, and one for all of
// them if there are several. Past full volume, if that is allowed, a slider is orange.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Slider from 'resource:///org/gnome/shell/ui/slider.js';

import {_} from '../shared/language.js';
import {LOUDEST} from './sounds.js';

export function iconFor(volume, silent) {
    const level = silent
        ? 'muted'
        : volume > 1 ? 'overamplified' : ['low', 'medium', 'high'][Math.min(2, Math.floor(volume * 3))];
    return `audio-volume-${level}-symbolic`;
}

const VolumeRow = GObject.registerClass(
class VolumeRow extends St.BoxLayout {
    /** sounds(): those it is for; dragged(): it was let go */
    constructor({sounds, loudest, dragged}) {
        super({orientation: Clutter.Orientation.VERTICAL, style_class: 'dockster-volume-row'});
        this._sounds = sounds;
        this.title = new St.Label({style_class: 'dockster-volume-title'});
        this.title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this._icon = new St.Icon({icon_size: 16});
        this.button = new St.Button({style_class: 'dockster-volume-mute', child: this._icon, can_focus: true});
        this.button.connect('clicked', () => this._toggle());
        this.slider = new Slider.Slider(0);
        this.slider.maximumValue = loudest;
        if (loudest > 1)
            this.slider.addMark?.(1); // full volume is easy to stop at
        this._percent = new St.Label({style_class: 'dockster-volume-percent', y_align: Clutter.ActorAlign.CENTER});
        const line = new St.BoxLayout({style_class: 'dockster-volume-line'});
        for (const child of [this.button, this.slider, this._percent])
            line.add_child(child);
        this.add_child(this.title);
        this.add_child(line);
        this.slider.connect('drag-begin', () => {
            this.dragging = true;
            sounds().forEach(sound => sound.remember());
            this._from = this._volumes();
        });
        this.slider.connect('drag-end', () => {
            this.dragging = false;
            this._from = null;
            dragged();
        });
        this._valueId = this.slider.connect('notify::value', () => this._set(this.slider.value));
    }

    _volumes() {
        return this._sounds().map(sound => [sound, sound.silent ? 0 : sound.volume]);
    }

    /** Several keep their loudness beside each other. */
    _set(value) {
        const from = this._from ?? this._volumes();
        const most = Math.max(...from.map(([, volume]) => volume));
        for (const [sound, volume] of from) {
            if (volume || !most) // one that is muted stays so
                sound.volume = most ? volume / most * value : value;
        }
        this._say(value, value === 0);
    }

    _toggle() {
        const sounds = this._sounds(), silent = sounds.some(sound => !sound.silent);
        sounds.filter(sound => sound.silent !== silent).forEach(sound => (sound.silent = silent));
    }

    _say(value, silent) {
        this._icon.icon_name = iconFor(value, silent);
        this.button.accessible_name = silent ? _('Unmute') : _('Mute');
        this._percent.text = `${Math.round(value * 100)}%`;
        this._percent.style = value > 1 ? 'color: #ff9f43;' : null;
    }

    sync(title) {
        this.title.text = title ?? '';
        this.title.visible = Boolean(title);
        this.slider.accessible_name = title ? _('Volume of {name}', {name: title}) : _('Volume');
        const volumes = this._volumes().map(([, volume]) => volume);
        if (this.dragging || !volumes.length)
            return; // the hand knows better than what comes back a moment later
        const value = Math.max(...volumes);
        this.slider.block_signal_handler(this._valueId);
        this.slider.value = Math.min(value, this.slider.maximumValue);
        this.slider.unblock_signal_handler(this._valueId);
        this._say(value, value === 0);
    }
});

export const VolumePanel = GObject.registerClass(
class VolumePanel extends St.BoxLayout {
    /** released(): a slider was let go */
    constructor(docks, apps, released) {
        super({orientation: Clutter.Orientation.VERTICAL, style_class: 'dockster-volume'});
        this._docks = docks;
        this._apps = apps;
        this._options = {loudest: docks.settings.get_boolean('volume-boost') ? LOUDEST : 1, dragged: released};
        this._rows = new Map(); // Sound -> VolumeRow
        this._all = new VolumeRow({...this._options, sounds: () => [...this._rows.keys()]});
        this.add_child(this._all);
        this.sync();
    }

    get dragging() {
        return [this._all, ...this._rows.values()].some(row => row.dragging);
    }

    get rows() {
        return [...this._rows.values()];
    }

    get all() {
        return this._all;
    }

    /** What is played may be something else, or as loud as another program made it. */
    sync() {
        const sounds = this._apps.flatMap(app => this._docks.sounds.playedBy(app));
        for (const [sound, row] of this._rows) {
            if (!sounds.includes(sound) && !row.dragging) {
                this._rows.delete(sound);
                row.destroy();
            }
        }
        for (const sound of sounds) {
            if (!this._rows.has(sound)) {
                const row = new VolumeRow({...this._options, sounds: () => [sound]});
                this._rows.set(sound, row);
                this.add_child(row);
            }
        }
        const all = [...this._rows.keys()], several = all.length > 1;
        this.visible = all.length > 0;
        this._all.visible = several;
        this._all.sync(_('Everything'));
        all.forEach((sound, i) => {
            const same = all.filter(other => other.title === sound.title && other.app === sound.app).length > 1;
            const title = `${sound.title}${same ? ` (${i + 1})` : ''}`;
            this._rows.get(sound)
                .sync(several ? this._apps.length > 1 ? `${sound.app.get_name()}: ${title}` : title : null);
        });
    }
});
