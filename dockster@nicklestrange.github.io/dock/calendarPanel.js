// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a click on the calendar opens: a day, a week or a month, with what is in the user's calendars and the public
// holidays, and the weather if they like. The month and the year are always there to go back and forth.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {addDays, addMonths, dayKey, dayOf, weekOf, weeksOf} from '../shared/calendarDays.js';
import {isLight} from '../shared/colours.js';
import {calendarWords, firstWeekday} from '../shared/dates.js';
import {Holidays, holidayCountry} from '../shared/holidays.js';
import {_} from '../shared/language.js';
import {CalendarEvents} from './calendarEvents.js';
import {MONTH_LINES, makeDay, makeMonth, makeWeek} from './calendarViews.js';
import {button, column, scrolling, tool} from './controls.js';
import {DockBubble} from './popup.js';
import {arrow} from './reading.js';
import {chips} from './timeControls.js';
import {scaleFactor} from './util.js';
import {NOTHING} from './weatherWidget.js';
import {notches} from './wheel.js';

const {CENTER} = Clutter.ActorAlign;
const WIDTH = 540, HEIGHT = 490; // px of CSS: of what is below the buttons
const AROUND = 190; // px of CSS, above and below that
const MAKE = {day: makeDay, week: makeWeek, month: makeMonth};

export class CalendarBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-bubble'});
        this._widget = widget;
        this._events = new CalendarEvents(() => this._queueSync());
        this._holidays = new Holidays(() => this._queueSync());
        this._weather = widget.dock.docks.weather;
        this.connect('open-state-changed', (_m, open) => !open && this._stop());
    }

    open(animate) {
        if (!this.isOpen) {
            this.prepare();
            this._today = this.day = dayOf(new Date());
            this._view = this._settings.get_string('calendar-view');
            this._events.start();
            this._followWeather();
            this._build();
        }
        super.open(animate);
        this._place();
    }

    /** The month doesn't show it: nothing is asked for that. */
    _followWeather() {
        const isWanted = this._view !== 'month' && this._settings.get_boolean('calendar-weather');
        if (isWanted) {
            this._stopWeather ??= this._weather.follow(() => this._queueSync());
        } else {
            this._stopWeather?.();
            this._stopWeather = null;
        }
    }

    get _settings() {
        return this.dock.docks.settings;
    }

    get view() {
        return this._view;
    }

    _stop() {
        this._events.stop();
        this._holidays.stop();
        this._stopWeather?.();
        this._stopWeather = null;
        if (this._syncId)
            GLib.Source.remove(this._syncId);
        this._syncId = 0;
    }

    destroy() {
        this._stop();
        super.destroy();
    }

    // ---- What the views are made from ----

    get today() {
        return this._today;
    }

    get tag() {
        return this._settings.get_string('calendar-region');
    }

    get start() {
        return firstWeekday(this.tag);
    }

    get isLight() {
        return isLight(this.colour);
    }

    eventsOn(day) {
        return this._events.between(day, addDays(day, 1));
    }

    detailsOf(event) {
        return this._events.detailsOf(event);
    }

    holidaysOn(day) {
        return this._holidays.on(dayKey(day));
    }

    /** {days, place, credit, problem}: the forecast, or why there is none; null if it isn't to be seen here. */
    _findWeather() {
        const {state, report} = this._weather;
        if (!this._stopWeather || state === 'unset' || state === 'looking')
            return null;
        const {days = [], place} = this._weather.view(this.dock.docks.time.halves) ?? {};
        return {days, place, credit: report?.credit, problem: report ? null : _(NOTHING[state])};
    }

    /** The weather on a day (shared/weather.js), if it is known. */
    weatherOn(day) {
        const key = dayKey(day);
        return this.weather?.days.find(({date, isPart}) => date === key && !isPart) ?? null;
    }

    get clockText() {
        const {time} = this.dock.docks;
        return date => time.clockText(date);
    }

    showDay(day) {
        this.show('day', day);
    }

    // ---- Going about ----

    /** view: 'day', 'week' or 'month' */
    show(view, day = this.day) {
        this._view = view;
        this._followWeather();
        this.day = day;
        this._chips.sync();
        this._sync();
    }

    /** To the day, week or month after this one, or before it. */
    _step(by) {
        const {day} = this;
        this.show(this._view, this._view === 'month' ? addMonths(day, by)
            : addDays(day, this._view === 'week' ? by * 7 : by));
    }

    /** A new day has begun. */
    newDay() {
        this._today = dayOf(new Date());
        if (this.isOpen)
            this._queueSync();
    }

    // ---- How it looks ----

    _build() {
        this.empty();
        this.monthLines = MONTH_LINES;
        const frame = column('dockster-bubble-frame', {width: WIDTH * scaleFactor()});
        const top = new St.BoxLayout({style: 'spacing: 14px;'}), below = new St.BoxLayout({style: 'spacing: 6px;'});
        const turnMonth = by => this.show(this._view, addMonths(this.day, by));
        this._month = this._addSteps(top, 'dockster-calendar-month', turnMonth,
            [_('Previous month'), _('Next month')]);
        this._year = this._addSteps(top, 'dockster-calendar-year', by => turnMonth(by * 12),
            [_('Previous year'), _('Next year')]);
        top.add_child(new St.Widget({x_expand: true}));
        top.add_child(button(_('Today'), null, () => this.show(this._view, this._today)));
        frame.add_child(top);
        this._chips = chips([['day', _('Day')], ['week', _('Week')], ['month', _('Month')]],
            view => view === this._view, view => this.show(view));
        below.add_child(this._chips);
        below.add_child(new St.Widget({x_expand: true}));
        this._steps = new St.BoxLayout();
        this._period = this._addSteps(this._steps, 'dockster-calendar-period', by => this._step(by),
            [_('Earlier'), _('Later')]);
        below.add_child(this._steps);
        frame.add_child(below);
        const height = Math.min(HEIGHT, this.room[1] - AROUND);
        this.content = new St.Bin({x_expand: true, height: height * scaleFactor(),
            y_align: Clutter.ActorAlign.FILL});
        frame.add_child(this.content);
        if (this._widget.appId)
            frame.add_child(button(_('Open Calendar App'), 'x-office-calendar', () => this._openApp()));
        this.box.add_child(frame);
        this._sync();
    }

    /** What it is now, between a button for the one before and one for the next. Returns the label. */
    _addSteps(box, styleClass, step, [before, after]) {
        const steps = new St.BoxLayout(), label = new St.Label({style_class: styleClass, y_align: CENTER});
        steps.add_child(tool(arrow('go-previous'), before, () => step(-1)));
        steps.add_child(label);
        steps.add_child(tool(arrow('go-next'), after, () => step(1)));
        box.add_child(steps);
        return label;
    }

    _openApp() {
        this.close();
        this._widget.openApp();
    }

    /** Once for all that came at the same time. */
    _queueSync() {
        this._syncId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._syncId = 0;
            if (this.isOpen)
                this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    _sync() {
        const {day, tag} = this, words = calendarWords(day, tag), weeks = weeksOf(day, this.start);
        this._month.text = words.month;
        this._year.text = words.year;
        this._steps.visible = this._view !== 'month'; // (the month is above)
        const [first, last] = [0, -1].map(i => weekOf(day, this.start).at(i));
        this._period.text = this._view === 'day' ? `${words.weekday}, ${words.date}`
            : `${calendarWords(first, tag).dateShort} – ${calendarWords(last, tag).dateShort}`;
        const begin = weeks[0][0], end = addDays(weeks.at(-1).at(-1), 1);
        this._events.want(begin, end);
        this._holidays.useCountry(this._settings.get_boolean('calendar-holidays')
            ? holidayCountry(this._settings.get_string('calendar-country')) : null);
        [begin.getFullYear(), end.getFullYear()].forEach(year => this._holidays.want(year));
        this._fill();
    }

    _fill() {
        const {content} = this, old = content.child, focus = global.stage.key_focus;
        const hadFocus = Boolean(old && focus && old.contains(focus));
        const isSame = this._shown === `${this._view} ${dayKey(this.day)}`;
        const at = old?.vadjustment?.value; // more came in: stay where they had scrolled to
        this._theirs = isSame && at !== this._scrolledTo ? at ?? null : null;
        this.weather = this._findWeather();
        const made = MAKE[this._view](this);
        if (hadFocus) // (what they pressed goes away)
            this._chips.get_children().find(chip => chip.checked)?.grab_key_focus();
        if (this._view === 'month') {
            made.reactive = true;
            made.connect('scroll-event', (_a, event) => this._turn(event));
            content.child = made;
        } else {
            content.child = scrolling(made);
        }
        this._shown = `${this._view} ${dayKey(this.day)}`;
        old?.destroy();
        this._place();
    }

    /** Has the chosen day in view, or what they had scrolled to. A month has as many names as there is room for. */
    _place() {
        const scroll = this.content.child, bar = scroll.vadjustment;
        if (!scroll.mapped)
            return;
        if (!bar) {
            if (this.monthLines && scroll.get_preferred_height(-1)[0] > this.content.height) {
                this.monthLines--;
                this._fill();
            }
            return;
        }
        const {chosen} = scroll.child;
        chosen?.get_allocation_box(); // (has everything laid out now)
        const {y = 0, height = 0} = chosen ?? {};
        bar.value = this._theirs ?? Math.min(Math.max(0, y + height - bar.page_size), y);
        this._scrolledTo = this._theirs === null ? bar.value : null;
    }

    /** The wheel over a month goes to the next one. */
    _turn(event) {
        this._turned = (this._turned ?? 0) - notches(event);
        const by = Math.trunc(this._turned);
        if (by) {
            this._turned = 0;
            this._step(Math.sign(by));
        }
        return Clutter.EVENT_STOP;
    }
}
