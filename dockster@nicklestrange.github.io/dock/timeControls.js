// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the alarms' and the stopwatch's panes are made of (clockPanel.js): numbers to set, one-of-several, on and off,
// and choosing a sound.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {soundName} from '../shared/alarmSounds.js';
import {_} from '../shared/language.js';
import {column, symbolic} from './controls.js';
import {SoundPlayer} from './soundPlayer.js';
import {toggleStyleClass} from './util.js';

const {CENTER} = Clutter.ActorAlign;

/** Two figures with a button over and under them; the wheel and typing work too. */
export const NumberBox = GObject.registerClass(
class NumberBox extends St.BoxLayout {
    /** changed(value): the user made it another; from: the lowest, which follows on the highest */
    constructor({name, value, from = 0, to, changed}) {
        super({orientation: Clutter.Orientation.VERTICAL, style_class: 'dockster-number', reactive: true});
        Object.assign(this, {_from: from, _to: to, _changed: changed});
        const step = (icon, by, what) => {
            const made = new St.Button({
                child: symbolic(icon, 14),
                style_class: 'dockster-number-step',
                can_focus: true,
                x_expand: true,
                accessible_name: `${name}: ${what}`,
            });
            made.connect('clicked', () => this._set(this.value + by));
            return made;
        };
        this._name = name;
        this._entry = new St.Button({
            style_class: 'dockster-number-entry',
            can_focus: true,
            x_align: CENTER,
            label: '',
        });
        this._entry.connect('clicked', () => this._entry.grab_key_focus());
        this._entry.connect('key-focus-in', () => (this._typed = ''));
        this._entry.connect('key-press-event', (_e, event) => this._onKey(event));
        this.connect('scroll-event', (_a, event) => {
            const by = {[Clutter.ScrollDirection.UP]: 1,
                [Clutter.ScrollDirection.DOWN]: -1}[event.get_scroll_direction()];
            if (by)
                this._set(this.value + by);
            return Clutter.EVENT_STOP;
        });
        this.add_child(step('pan-up', 1, 'more'));
        this.add_child(this._entry);
        this.add_child(step('pan-down', -1, 'less'));
        this.value = value;
        this._show();
    }

    _onKey(event) {
        const by = {[Clutter.KEY_Up]: 1, [Clutter.KEY_Down]: -1}[event.get_key_symbol()];
        const figure = event.get_key_unicode();
        if (by) {
            this._set(this.value + by);
        } else if (/^[0-9]$/.test(figure)) {
            // A second figure goes behind the first, if that makes one it can be.
            const both = Number(this._typed + figure);
            this._typed = this._typed.length === 1 && both <= this._to ? this._typed + figure : figure;
            if (Number(this._typed) >= this._from)
                this._set(Number(this._typed));
        } else {
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    _set(value) {
        this.value = value > this._to ? this._from : value < this._from ? this._to : value;
        this._show();
        this._changed(this.value);
    }

    _show() {
        this._entry.label = `${this.value}`.padStart(2, '0');
        this._entry.accessible_name = `${this._name}: ${this.value}`;
    }

    get entry() {
        return this._entry;
    }
});

/**
 * Buttons of which some are chosen. choices: [[value, name]]; isOn(value); clicked(value). They follow isOn() after a
 * click.
 */
export function chips(choices, isOn, clicked, styleClass = '') {
    const box = new St.BoxLayout({style: 'spacing: 6px;'});
    let there = true; // a click may have made what they are in anew
    box.connect('destroy', () => (there = false));
    box.sync = () => box.get_children().forEach(chip => {
        const on = isOn(chip.value);
        toggleStyleClass(chip, 'dockster-suggested', on);
        chip.checked = on;
    });
    for (const [value, name] of choices) {
        const chip = new St.Button({
            label: name,
            style_class: `button dockster-chip ${styleClass}`,
            can_focus: true,
            accessible_name: name,
        });
        chip.value = value;
        chip.connect('clicked', () => {
            clicked(value);
            if (there)
                box.sync();
        });
        box.add_child(chip);
    }
    box.sync();
    return box;
}

export function onOff(name, on, toggled) {
    const mark = new PopupMenu.Switch(on);
    const made = new St.Button({
        child: mark,
        can_focus: true,
        accessible_name: name,
        y_align: CENTER,
        style_class: 'dockster-switch',
    });
    mark.reactive = false; // the button is
    made.connect('clicked', () => {
        mark.toggle();
        toggled(mark.state);
    });
    return made;
}

/** A line with what it is for, and something to set it with. */
export function line(text, control) {
    const box = new St.BoxLayout({style: 'spacing: 12px;', x_expand: true});
    box.add_child(new St.Label({text, x_expand: true, y_align: CENTER}));
    box.add_child(control);
    return box;
}

/** One of Dockster's sounds, or a file, which can be listened to. */
export const SoundChoice = GObject.registerClass(
class SoundChoice extends St.BoxLayout {
    /** sounds, usual: as in alarmSounds.js; pick(): asks for a file */
    constructor({sounds, value, usual, chosen, pick}) {
        super({orientation: Clutter.Orientation.VERTICAL, style: 'spacing: 6px;', x_expand: true});
        this.value = value;
        this._usual = usual;
        this._player = new SoundPlayer();
        const own = value.includes('://');
        this._listen = new St.Button({
            child: symbolic('media-playback-start'),
            style_class: 'dockster-round-button',
            can_focus: true,
            accessible_name: _('Listen'),
        });
        this._listen.connect('clicked', () => this._toggle());
        this.add_child(line(_('Sound'), this._listen));
        const choose = sound => {
            this.value = sound;
            chosen(sound);
            if (this._player.playing)
                this._play();
        };
        this.chips = chips(sounds.map(([sound, name]) => [sound, _(name)]), sound => sound === this.value, choose,
            'dockster-small-chip');
        this.add_child(this.chips);
        const name = new St.Label({text: own ? `♪ ${soundName(value)}` : _('My own music…')});
        name.clutter_text.ellipsize = Pango.EllipsizeMode.MIDDLE;
        this._file = new St.Button({
            style_class: 'button dockster-chip dockster-small-chip',
            can_focus: true,
            x_align: Clutter.ActorAlign.START,
            child: name,
            accessible_name: _('Choose a music file'),
        });
        toggleStyleClass(this._file, 'dockster-suggested', own);
        this._file.connect('clicked', () => {
            this._stop();
            pick();
        });
        this.add_child(this._file);
        this.connect('destroy', () => this._player.stop());
    }

    get isPlaying() {
        return this._player.playing;
    }

    _play() {
        this._player.play(this.value, this._usual, false);
        this._listen.child.icon_name = 'media-playback-stop-symbolic';
        this._listen.accessible_name = _('Stop listening');
    }

    _stop() {
        this._player.stop();
        this._listen.child.icon_name = 'media-playback-start-symbolic';
        this._listen.accessible_name = _('Listen');
    }

    _toggle() {
        if (this._player.playing)
            this._stop();
        else
            this._play();
    }
});

export const pane = () => column('dockster-clock-pane');
