// SPDX-License-Identifier: GPL-2.0-or-later
//
// The widgets that go with the time: the clocks, which open the alarms and the stopwatch, and the calendar. How they
// look is in shared/.

import Gio from 'gi://Gio';
import GnomeDesktop from 'gi://GnomeDesktop';
import GObject from 'gi://GObject';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {spanText, whenText} from '../shared/alarmTimes.js';
import {dateWords, dayText, fullDate, monthPage, numericDate, pageText, timeText} from '../shared/dates.js';
import {_} from '../shared/language.js';
import {CalendarBubble} from './calendarPanel.js';
import {ClockBubble} from './clockPanel.js';
import {DockWidget, findApp, openApp} from './widget.js';

/** Drawn again each minute, or each second. */
const TimeWidget = GObject.registerClass(
class TimeWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this._clock = new GnomeDesktop.WallClock({time_only: true});
        // (it also follows the clock being set, the time zone and waking up)
        this._clock.connectObject('notify::clock', () => this.tick(), 'notify::timezone', () => this.tick(), this);
        dock.docks.quiet.follow(this, () => this.refresh());
        this.refresh();
    }

    get now() {
        return new Date();
    }

    get withSeconds() {
        return false;
    }

    refresh() {
        this._clock.force_seconds = this.withSeconds && !this.dock.docks.quiet.on;
        super.refresh();
    }

    tick() {
        this.repaint();
    }

    get allData() {
        const {now} = this;
        return {
            ...dateWords(now, this.settings.get_string('calendar-region')),
            ...timeText(now, this._format),
            seconds: this.withSeconds,
        };
    }

    get _format() {
        const format = this.settings.get_string('digital-clock-format');
        // (the clock ticks when it changes)
        this._desktop ??= new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        return format !== 'system' ? format : this._desktop.get_string('clock-format') === '12h' ? '12-ampm' : '24';
    }

    get labelText() {
        return fullDate(this.now, this.settings.get_string('calendar-region'));
    }

    stop() {
        this.dock.docks.quiet.leave(this);
        this._clock?.disconnectObject(this);
        this._clock = null;
    }
});

const ClockWidget = GObject.registerClass(
class ClockWidget extends TimeWidget {
    constructor(dock, key) {
        super(dock, key);
        this._stopListening = dock.docks.time.listen(() => this.syncLabel());
    }

    /** The date, the next alarm, and the stopwatch if it runs. */
    get labelText() {
        const {time} = this.dock.docks, {alarms: {next}, stopwatch} = time;
        return [super.labelText,
            next && _('Alarm {when} at {time}',
                {when: whenText(next.at, this.now), time: time.clockText(new Date(next.at))}) +
                (next.name ? `: ${next.name}` : ''),
            stopwatch.running && _('Stopwatch: {time}', {time: spanText(stopwatch.elapsed)})].filter(Boolean)
            .join('\n');
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        if (this.settings.get_string('clock-opens') === 'app') {
            this._openClocks();
        } else {
            this._bubble ??= new ClockBubble(this);
            this._bubble.toggle();
        }
    }

    _openClocks() {
        if (!openApp('org.gnome.clocks.desktop'))
            Main.panel.toggleCalendar();
    }

    /** One of the panel's tabs, or a new alarm. */
    _open(tab) {
        this._bubble ??= new ClockBubble(this);
        this._bubble.show(tab);
        this._bubble.open();
    }

    addMenuItems(menu) {
        const {stopwatch} = this.dock.docks.time;
        menu.addAction(_('Alarms'), () => this._open('alarms'));
        menu.addAction(_('Stopwatch'), () => this._open('stopwatch'));
        if (stopwatch.running)
            menu.addAction(_('Pause the Stopwatch'), () => stopwatch.toggle());
        menu.addAction(_('Open Clocks'), () => this._openClocks());
    }

    stop() {
        this._stopListening?.();
        super.stop();
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});

export const DigitalClock = GObject.registerClass(
class DigitalClock extends ClockWidget {
    get lookKeys() {
        return {dock: 'digital-clock-look', desktop: 'desktop-digital-look'};
    }

    get time() {
        return {...timeText(this.now, this._format),
            date: numericDate(this.now, this.settings.get_string('calendar-region'))};
    }

    lookData(onDesktop) {
        const {now} = this;
        return onDesktop
            ? {...this.time, ...dayText(now, this.settings.get_string('calendar-region')), now}
            : this.time;
    }
});

export const AnalogClock = GObject.registerClass(
class AnalogClock extends ClockWidget {
    get withSeconds() {
        return this.settings.get_boolean('analog-clock-seconds');
    }

    get lookKeys() {
        return {dock: 'analog-clock-look', desktop: 'desktop-analog-look'};
    }

    lookData() {
        return {time: this.now, seconds: this.withSeconds};
    }
});

export const Calendar = GObject.registerClass(
class Calendar extends TimeWidget {
    tick() {
        const today = this.now.toDateString();
        if (today !== this._today) {
            this.repaint();
            this._bubble?.newDay();
        }
        this._today = today;
    }

    get lookKeys() {
        return {dock: 'calendar-look', desktop: 'desktop-calendar-look'};
    }

    lookData(onDesktop) {
        const [shows, region] = ['shows', 'region'].map(key => this.settings.get_string(`calendar-${key}`));
        return onDesktop ? monthPage(this.now, region) : pageText(this.now, shows, region);
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        if (this.settings.get_string('calendar-click') === 'app')
            this.openApp();
        else
            this._toggle();
    }

    _toggle() {
        this._bubble ??= new CalendarBubble(this);
        this._bubble.toggle();
    }

    /** The user's app, or else the PC's default one; null: there is none. */
    get appId() {
        const usual = Gio.AppInfo.get_default_for_type('text/calendar', false)?.get_id();
        return [this.settings.get_string('calendar-app'), usual].find(id => id && findApp(id)) ?? null;
    }

    /** Without an app it is GNOME's own calendar in the top bar. */
    openApp() {
        if (!openApp(this.appId))
            Main.panel.toggleCalendar();
    }

    addMenuItems(menu) {
        menu.addAction(_('Show the Calendar'), () => this._toggle());
        if (this.appId)
            menu.addAction(_('Open Calendar App'), () => this.openApp());
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
