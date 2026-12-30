// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a click on a clock opens: the alarms, to make and change, and the stopwatch.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ALARM_SOUNDS, STOPWATCH_SOUNDS} from '../shared/alarmSounds.js';
import {dayText, EVERY_DAY, nextTime, repeatText, spanText, whenText} from '../shared/alarmTimes.js';
import {_, N_, dayName} from '../shared/language.js';
import {chooseMusic} from './chooseImage.js';
import {button, column, paragraph, scrolling, tool} from './controls.js';
import {DockBubble} from './popup.js';
import {arrow, keepPlaced} from './reading.js';
import {chips, line, NumberBox, onOff, pane, SoundChoice} from './timeControls.js';

const {CENTER} = Clutter.ActorAlign;
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const REPEATS = [['once', N_('Once')], ['keep', N_('Once, and keep it')], ['days', N_('Repeat')]];
const MEANS = {
    once: N_('It’s removed after it rings.'),
    keep: N_('It’s switched off after it rings, so you can use it again another day.'),
    days: N_('It rings on the days you choose, every week.'),
};
const DAY_MS = 86400000;
const LIST_ROWS = 6, ROW = 64; // px of CSS
const TICK_MS = 200;

export class ClockBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-clock-bubble'});
        this._time = widget.dock.docks.time;
        this._tab = 'alarms';
        this._draft = null; // the alarm being changed
        this._stopListening = this._time.listen(() => this._onChanged());
        this.connect('open-state-changed', (_m, open) => {
            if (!open)
                this._cancelTick();
        });
    }

    open(animate) {
        if (!this.isOpen)
            this.build();
        super.open(animate);
    }

    close(animate) {
        super.close(animate);
        this.sound?.destroy(); // it may be playing
        this.sound = null;
    }

    show(tab) {
        this._tab = tab;
        this._draft = null;
        this.build();
    }

    get draft() {
        return this._draft;
    }

    build() {
        this._cancelTick();
        this.empty();
        this.sound = this._elapsed = null;
        const frame = column('dockster-bubble-frame');
        frame.add_child(chips([['alarms', _('Alarms')], ['stopwatch', _('Stopwatch')]], tab => tab === this._tab,
            tab => this.show(tab), 'dockster-tab'));
        frame.add_child(this._tab === 'stopwatch'
            ? this._makeStopwatch()
            : this._draft ? this._makeEditor() : this._makeList());
        this.box.add_child(frame);
    }

    _onChanged() {
        if (this.isOpen && this._tab === 'alarms' && !this._draft)
            this.build();
        else if (this.isOpen && this._elapsed)
            this._syncStopwatch();
    }

    // ---- The alarms ----

    _makeList() {
        const {alarms} = this._time, made = pane(), rows = column('dockster-alarms');
        const list = [...alarms.items].sort((a, b) => a.hour * 60 + a.minute - b.hour * 60 - b.minute);
        this.rows = list.map(alarm => this._makeRow(alarm));
        this.rows.forEach(row => rows.add_child(row));
        if (list.length) {
            const height = Math.min(LIST_ROWS * ROW, this.room[1] - 150);
            made.add_child(scrolling(rows, {style: `max-height: ${height}px;`}));
        } else {
            made.add_child(paragraph(_('No alarms yet. They ring as long as your computer is on and awake, also when the screen is locked.'),
                {style_class: 'dockster-stack-note'}));
        }
        this.newButton = button(_('New Alarm'), 'list-add', () => this.edit(null), 'dockster-suggested');
        made.add_child(this.newButton);
        return made;
    }

    _makeRow(alarm) {
        const {alarms} = this._time, time = new Date(2000, 0, 1, alarm.hour, alarm.minute);
        const text = column('', {x_expand: true, x_align: Clutter.ActorAlign.FILL});
        const heading = new St.BoxLayout({style: 'spacing: 8px;'});
        heading.add_child(new St.Label({text: this._time.clockText(time), style_class: 'dockster-alarm-time'}));
        const name = new St.Label({text: alarm.name, y_align: CENTER});
        name.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        heading.add_child(name);
        text.add_child(heading);
        const rings = alarm.on && alarm.at ? _('Rings {when}', {when: whenText(alarm.at, new Date())}) : _('Off');
        text.add_child(new St.Label({text: `${rings} · ${alarm.snoozed ? _('Snoozed') : repeatText(alarm)}`,
            style_class: 'dockster-copy-note'}));
        const open = new St.Button({
            child: text,
            x_expand: true,
            can_focus: true,
            style_class: 'dockster-alarm-open',
            accessible_name: _('Change {name}', {name: alarm.name || _('Alarm')}),
        });
        open.connect('clicked', () => this.edit(alarm));
        const row = new St.BoxLayout({style_class: 'dockster-copy dockster-alarm'});
        row.open = open;
        row.toggle = onOff(_('{name} on', {name: alarm.name || _('Alarm')}), alarm.on, on => alarms.setOn(alarm, on));
        row.remove = tool('user-trash', _('Delete'), () => alarms.remove(alarm));
        for (const child of [open, row.toggle, row.remove])
            row.add_child(child);
        row.opacity = alarm.on ? 255 : 160;
        return row;
    }

    /** alarm: or null for a new one, at the next whole hour */
    edit(alarm) {
        const soon = new Date(Date.now() + 3600000);
        this._draft = alarm ? {...alarm, days: [...alarm.days]} : {
            id: GLib.uuid_string_random(),
            name: '',
            hour: soon.getHours(),
            minute: 0,
            repeat: 'once',
            days: [...EVERY_DAY],
            date: '',
            sound: 'sunrise',
            gradual: true,
            isNew: true,
        };
        this.build();
    }

    _makeEditor() {
        const draft = this._draft;
        const made = pane();
        const time = new St.BoxLayout({style_class: 'dockster-alarm-clock', x_align: CENTER});
        const {halves} = this._time;
        keepPlaced(time);
        const dayLine = new St.BoxLayout({style: 'spacing: 6px;', x_align: CENTER});
        const week = chips(DAYS.map(day => [day, dayName(day, 'narrow')]), day => draft.days.includes(day), day => {
            const without = draft.days.filter(d => d !== day);
            // never none
            draft.days = without.length === draft.days.length
                ? [...draft.days, day]
                : without.length ? without : draft.days;
        }, 'dockster-day');
        week.x_align = CENTER;
        this.week = week;
        const day = new St.Label({y_align: CENTER, style_class: 'dockster-alarm-day'});
        day.clutter_text.x_align = CENTER;
        const now = new Date(), means = paragraph('', {style_class: 'dockster-copy-note'});
        const first = () => nextTime({...draft, repeat: 'once', date: ''}, now);
        let ahead = draft.date
            ? Math.max(0,
                Math.round((new Date(`${draft.date}T12:00`).getTime() - new Date(first()).setHours(12, 0)) / DAY_MS))
            : 0;
        const sync = () => {
            const [y, m, d] = (at => [at.getFullYear(), at.getMonth(), at.getDate()])(new Date(first()));
            const at = new Date(y, m, d + ahead);
            draft.date = ahead ? dayText(at) : '';
            const text = whenText(at.getTime(), now);
            day.text = `${text[0].toUpperCase()}${text.slice(1)}`;
            means.text = _(MEANS[draft.repeat]);
            week.visible = draft.repeat === 'days';
            dayLine.visible = !week.visible;
        };
        const move = by => {
            ahead = Math.max(0, ahead + by);
            sync();
        };

        const setHour = (hour, pm) => {
            draft.hour = halves ? hour % 12 + (pm ? 12 : 0) : hour;
            sync();
        };
        this.hour = new NumberBox({
            name: _('Hour'),
            from: halves ? 1 : 0,
            to: halves ? 12 : 23,
            value: halves ? draft.hour % 12 || 12 : draft.hour,
            changed: hour => setHour(hour, draft.hour >= 12),
        });
        this.minute = new NumberBox({
            name: _('Minutes'),
            to: 59,
            value: draft.minute,
            changed: minute => {
                draft.minute = minute;
                sync();
            },
        });
        time.add_child(this.hour);
        time.add_child(new St.Label({text: ':', y_align: CENTER, style_class: 'dockster-alarm-colon'}));
        time.add_child(this.minute);
        if (halves) {
            this.half = chips([[false, 'AM'], [true, 'PM']], pm => pm === draft.hour >= 12,
                pm => setHour(draft.hour % 12, pm));
            this.half.y_align = CENTER;
            time.add_child(this.half);
        }
        made.add_child(time);

        this.earlier = tool(arrow('go-previous'), _('A day earlier'), () => move(-1));
        this.later = tool(arrow('go-next'), _('A day later'), () => move(1));
        for (const child of [this.earlier, day, this.later])
            dayLine.add_child(child);
        made.add_child(dayLine);
        made.add_child(week);

        this.name = new St.Entry({
            text: draft.name,
            hint_text: _('Name, such as “Wake up”'),
            can_focus: true,
            x_expand: true,
            accessible_name: _('Name'),
        });
        this.name.clutter_text.connect('text-changed', () => (draft.name = this.name.text.trim()));
        made.add_child(this.name);
        this.repeats = chips(REPEATS.map(([repeat, name]) => [repeat, _(name)]),
            repeat => repeat === draft.repeat, repeat => {
                draft.repeat = repeat;
                sync();
            }, 'dockster-small-chip');
        made.add_child(this.repeats);
        made.add_child(means);
        this._addSound(made, {
            sounds: ALARM_SOUNDS,
            usual: 'sunrise',
            value: draft.sound,
            gradual: draft.gradual,
            chosen: sound => (draft.sound = sound),
            rises: on => (draft.gradual = on),
        });

        const buttons = new St.BoxLayout({style: 'spacing: 8px;', x_align: Clutter.ActorAlign.END});
        const done = () => {
            this._draft = null;
            this.build();
        };
        buttons.add_child(button(_('Cancel'), null, done));
        this.save = button(_('Save'), null, () => {
            const {isNew: _isNew, ...alarm} = draft;
            this._draft = null; // first: the list shows once it is there
            this._time.alarms.put(alarm);
        }, 'dockster-suggested');
        buttons.add_child(this.save);
        made.add_child(buttons);
        sync();
        return made;
    }

    /** The choice of a sound, and whether it begins softly. */
    _addSound(made, {sounds, usual, value, gradual, chosen, rises}) {
        this.sound = new SoundChoice({
            sounds,
            usual,
            value,
            chosen,
            pick: () => {
                this.close(false); // the window for choosing one would be under this
                const back = () => this._isGone || this.open(false);
                chooseMusic(_('Music for the alarm'), uri => {
                    if (uri)
                        chosen(uri);
                    back();
                }, message => {
                    Main.notifyError(_('Couldn’t show your music'), message);
                    back();
                });
            },
        });
        made.add_child(this.sound);
        this.gradual = onOff(_('Start softly'), gradual, rises);
        made.add_child(line(_('Start softly, and get louder'), this.gradual));
    }

    // ---- The stopwatch ----

    _makeStopwatch() {
        const {stopwatch} = this._time, {settings} = this.dock, made = pane();
        this._elapsed = new St.Label({style_class: 'dockster-stopwatch-time', x_align: CENTER});
        this._left = new St.Label({style_class: 'dockster-copy-note', x_align: CENTER});
        made.add_child(this._elapsed);
        made.add_child(this._left);
        const buttons = new St.BoxLayout({style: 'spacing: 8px;', x_align: CENTER});
        this.start = button(_('Start'), null, () => stopwatch.toggle(), 'dockster-suggested');
        this.reset = button(_('Reset'), null, () => stopwatch.reset());
        buttons.add_child(this.start);
        buttons.add_child(this.reset);
        made.add_child(buttons);

        const goal = settings.get_int('stopwatch-goal');
        const parts = [Math.floor(goal / 3600), Math.floor(goal / 60) % 60, goal % 60];
        const boxes = new St.BoxLayout({style_class: 'dockster-alarm-clock', x_align: CENTER});
        keepPlaced(boxes);
        this.goal = [_('Hours'), _('Minutes'), _('Seconds')].map((name, i) => new NumberBox({
            name,
            to: i ? 59 : 99,
            value: parts[i],
            changed: value => {
                parts[i] = value;
                settings.set_int('stopwatch-goal', parts[0] * 3600 + parts[1] * 60 + parts[2]);
            },
        }));
        this.goal.forEach((box, i) => {
            const part = column('', {style: 'spacing: 2px;'});
            part.add_child(box);
            part.add_child(new St.Label({
                text: [_('hours'), _('min'), _('sec')][i],
                style_class: 'dockster-copy-note',
                x_align: CENTER,
            }));
            boxes.add_child(part);
        });
        made.add_child(new St.Label({text: _('Ring when it reaches'), x_align: CENTER}));
        made.add_child(boxes);
        this._addSound(made, {
            sounds: STOPWATCH_SOUNDS,
            usual: 'chime',
            value: settings.get_string('stopwatch-sound'),
            gradual: settings.get_boolean('stopwatch-gradual'),
            chosen: sound => settings.set_string('stopwatch-sound', sound),
            rises: on => settings.set_boolean('stopwatch-gradual', on),
        });
        this._syncStopwatch();
        return made;
    }

    _syncStopwatch() {
        const {stopwatch} = this._time, {elapsed, goal, running, done} = stopwatch;
        this._elapsed.text = `${spanText(elapsed)}.${Math.floor(elapsed / 100) % 10}`;
        this._left.text = !goal
            ? _('No goal set')
            : elapsed < goal ? _('{time} to go', {time: spanText(goal - elapsed + 999)})
                : done ? _('You’ve reached {time}', {time: spanText(goal)}) : _('Past your goal of {time}',
                    {time: spanText(goal)});
        this.start.setLabel(running ? _('Pause') : done ? _('Start Again') : elapsed ? _('Go On') : _('Start'));
        this.reset.reactive = elapsed > 0;
        this.reset.opacity = elapsed > 0 ? 255 : 120;
        if (!running) {
            this._cancelTick();
        } else {
            this._tickId ??= GLib.timeout_add(GLib.PRIORITY_DEFAULT, TICK_MS, () => {
                this._syncStopwatch();
                return GLib.SOURCE_CONTINUE;
            });
        }
    }

    _cancelTick() {
        if (this._tickId)
            GLib.Source.remove(this._tickId);
        this._tickId = null;
    }

    destroy() {
        this._isGone = true;
        this._cancelTick();
        this._stopListening();
        super.destroy();
    }
}
