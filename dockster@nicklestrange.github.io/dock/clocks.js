// SPDX-License-Identifier: GPL-2.0-or-later
//
// The widgets that go with the time: the clocks and the calendar. How they look is in shared/faces.js.

import Gio from 'gi://Gio';
import GnomeDesktop from 'gi://GnomeDesktop';
import GObject from 'gi://GObject';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {fullDate, pageText, timeText} from '../shared/dates.js';
import {DIGITAL, drawAnalog, drawCalendar} from '../shared/faces.js';
import {DockWidget, openApp} from './widget.js';

/** Drawn again each minute, or each second. */
const TimeWidget = GObject.registerClass(
class TimeWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this._clock = new GnomeDesktop.WallClock({time_only: true});
        // (it also follows the clock being set, the time zone and waking up)
        this._clock.connectObject('notify::clock', () => this.tick(), 'notify::timezone', () => this.tick(), this);
        this.refresh();
    }

    get now() {
        return new Date();
    }

    get withSeconds() {
        return false;
    }

    refresh() {
        this._clock.force_seconds = this.withSeconds;
        super.refresh();
    }

    tick() {
        this.repaint();
    }

    get labelText() {
        return fullDate(this.now, this.settings.get_string('calendar-region'));
    }

    activate() {
        if (!openApp('org.gnome.clocks.desktop'))
            Main.panel.toggleCalendar();
    }

    stop() {
        this._clock?.disconnectObject(this);
        this._clock = null;
    }
});

export const DigitalClock = GObject.registerClass(
class DigitalClock extends TimeWidget {
    get _look() {
        return DIGITAL[this.settings.get_string('digital-clock-look')];
    }

    get aspect() {
        return this._look.aspect;
    }

    get _desktopFormat() {
        this._desktop ??= new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}); // (the clock ticks when it changes)
        return this._desktop.get_string('clock-format');
    }

    get time() {
        const format = this.settings.get_string('digital-clock-format');
        if (format !== 'system')
            return timeText(this.now, format);
        return timeText(this.now, this._desktopFormat === '12h' ? '12-ampm' : '24');
    }

    draw(cr, w, h) {
        this._look.draw(cr, w, h, this.time, this.dock.ink);
    }
});

export const AnalogClock = GObject.registerClass(
class AnalogClock extends TimeWidget {
    get withSeconds() {
        return this.settings.get_boolean('analog-clock-seconds');
    }

    draw(cr, w, h) {
        drawAnalog(cr, w, h, this.settings.get_string('analog-clock-look'), this.now, this.withSeconds, this.dock.ink);
    }
});

export const Calendar = GObject.registerClass(
class Calendar extends TimeWidget {
    tick() {
        const today = this.now.toDateString();
        if (today !== this._today)
            this.repaint();
        this._today = today;
    }

    draw(cr, w, h) {
        const [shows, region] = ['shows', 'region'].map(key => this.settings.get_string(`calendar-${key}`));
        drawCalendar(cr, w, h, pageText(this.now, shows, region));
    }

    /** The user's app, or else the PC's default one, or else GNOME's own calendar in the top bar. */
    activate() {
        const usual = Gio.AppInfo.get_default_for_type('text/calendar', false)?.get_id();
        if (!openApp(this.settings.get_string('calendar-app'), usual))
            Main.panel.toggleCalendar();
    }
});
