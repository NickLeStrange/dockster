// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a click on the weather opens: the weather now, the next hours and the week; or a choice of a place.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {findCities, forgetCities} from '../shared/cities.js';
import {isLight} from '../shared/colours.js';
import {_, N_} from '../shared/language.js';
import {roundedBox} from '../shared/shapes.js';
import {clockText, degrees} from '../shared/weather.js';
import {drawScene, warmth} from '../shared/weatherSky.js';
import {drawSign, palette} from '../shared/weatherSigns.js';
import {button, column, paragraph, scrolling, symbolic, tool} from './controls.js';
import {Face} from './face.js';
import {DockBubble} from './popup.js';
import {arrow} from './reading.js';
import {scaleFactor} from './util.js';
import {openApp} from './widget.js';

const {CENTER, END, START} = Clutter.ActorAlign;
const WIDTH = 380, SCENE = 158; // px of CSS
const HOURS = 6, DAYS = 7;
const PROBLEMS = {
    off: ['find-location', N_('Location services are off'),
        N_('No app may know where you are at the moment. You can change that in GNOME’s Settings, under Privacy, or choose a city instead.')],
    lost: ['find-location', N_('Can’t find where you are'),
        N_('GNOME’s location service has no answer. It works best with Wi-Fi switched on. You can also choose a city instead.')],
    offline: ['network-offline', N_('No forecast'),
        N_('It didn’t come. Check that you’re online. Dockster tries again every few minutes by itself.')],
};

const row = (params = {}) => new St.BoxLayout({x_expand: true, ...params});
const label = (text, styleClass = '', params = {}) => new St.Label({
    text,
    style_class: styleClass,
    y_align: CENTER,
    ...params,
});

export class WeatherBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-bubble'});
        this._weather = widget.weather;
        this._widget = widget;
        this._choosing = false;
    }

    open(animate) {
        if (!this.isOpen) {
            this.prepare();
            this._build();
        }
        super.open(animate);
        this._focus();
    }

    close(animate) {
        super.close(animate);
        this._choosing = false;
        forgetCities();
    }

    /** Opens with the choice of a place. */
    choosePlace() {
        this._choosing = true;
        if (this.isOpen)
            this._build();
        else
            this.open();
        this._focus();
    }

    /** Something changed. While a place is being typed, that stays. */
    sync() {
        if (this.isOpen && !this._isChoosing)
            this._build();
    }

    get _isChoosing() {
        return this._choosing || this._weather.state === 'unset';
    }

    _focus() {
        if (this._isChoosing)
            this.search?.grab_key_focus();
    }

    _build() {
        this.empty();
        this.search = this.cities = null;
        const {view} = this._widget;
        const frame = column('dockster-bubble-frame', {width: WIDTH * scaleFactor()});
        // (on a small screen it is longer than there is room for)
        const all = column(''); // (what scrolls by itself doesn't keep to its width)
        all.add_child(frame);
        this.box.add_child(scrolling(all, {style: `max-height: ${this.room[1]}px;`}));
        if (this._isChoosing)
            this._addChoice(frame);
        else if (view)
            this._addForecast(frame, view);
        else
            this._addProblem(frame, PROBLEMS[this._weather.state]);
    }

    // ---- Where it is for ----

    _addChoice(frame) {
        const header = row();
        header.add_child(label(_('Weather'), 'dockster-bubble-title', {x_expand: true}));
        if (this._weather.state !== 'unset') {
            header.add_child(tool(arrow('go-previous'), _('Back'), () => {
                this._choosing = false;
                this._build();
            }));
        }
        frame.add_child(header);
        frame.add_child(paragraph(_('Where should it be for? The forecast comes from the Norwegian Meteorological Institute, which is told the place.'),
            {style_class: 'dockster-weather-note'}));
        frame.add_child(button(_('Use My Location'), 'find-location', () => {
            this._choosing = false;
            this._weather.useLocation();
        }, 'dockster-suggested'));
        this.search = new St.Entry({
            hint_text: _('Or type the name of a city'),
            can_focus: true,
            x_expand: true,
            primary_icon: symbolic('edit-find'),
        });
        this.search.clutter_text.connect('text-changed', () => this._fillCities());
        this.search.clutter_text.connect('activate', () => this._found[0] && this._choose(this._found[0]));
        frame.add_child(this.search);
        this.cities = column('dockster-start-list', {x_expand: true});
        frame.add_child(this.cities);
        this._fillCities();
    }

    _fillCities() {
        const typed = this.search.text.trim();
        this._found = findCities(typed);
        this.cities.destroy_all_children();
        for (const city of this._found) {
            const lines = column('', {x_expand: true, x_align: START});
            lines.add_child(new St.Label({text: city.name}));
            lines.add_child(new St.Label({text: city.where, style_class: 'dockster-copy-note'}));
            const made = new St.Button({
                child: lines,
                style_class: 'dockster-copy',
                can_focus: true,
                x_expand: true,
                x_align: Clutter.ActorAlign.FILL,
                accessible_name: `${city.name}, ${city.where}`,
            });
            made.connect('clicked', () => this._choose(city));
            this.cities.add_child(made);
        }
        if (typed && !this._found.length)
            this.cities.add_child(paragraph(_('No city with that name. Try a larger one nearby.'),
                {style_class: 'dockster-weather-note'}));
    }

    _choose(city) {
        this._choosing = false;
        this._weather.useCity(city);
        this.sync(); // (the same one again changes nothing)
    }

    // ---- Nothing to show ----

    _addProblem(frame, [icon, title, text] = ['weather-few-clouds', N_('One moment…'), N_('Getting the forecast.')]) {
        frame.add_child(new St.Bin({child: symbolic(icon, 48), x_align: CENTER}));
        frame.add_child(label(_(title), 'dockster-unlock-title', {x_align: CENTER}));
        frame.add_child(paragraph(_(text), {style_class: 'dockster-unlock-text'}));
        const {state} = this._weather;
        if (state === 'off')
            frame.add_child(button(_('Open Settings'), null, () => this._open('gnome-privacy-panel.desktop'),
                'dockster-suggested'));
        else if (state !== 'looking')
            frame.add_child(button(_('Try Again'), null, () => this._weather.update(), 'dockster-suggested'));
        frame.add_child(button(_('Choose a City'), null, () => this.choosePlace()));
    }

    _open(id) {
        this.close();
        openApp(id);
    }

    // ---- The forecast ----

    _addForecast(frame, view) {
        const {report} = this._weather, twelve = this.dock.docks.time.halves;
        frame.add_child(this._makeScene(view));
        frame.add_child(this._makeHours(view.hours.slice(0, HOURS)));
        frame.add_child(this._makeDays(view.days.slice(0, DAYS)));
        const sun = report.sun &&
            [report.sun.rise, report.sun.set].map(time => clockText(time, report, twelve)).join(' – ');
        const facts = [[_('Feels like'), Number.isFinite(view.feels) && degrees(view.feels)],
            [_('Humidity'), view.humidity], [_('Wind'), view.wind],
            [_('Sun'), sun]]
            .filter(([, value]) => value);
        const grid = row({style: 'spacing: 6px;'});
        grid.layout_manager.homogeneous = true;
        for (const [name, value] of facts) {
            const fact = column('dockster-weather-fact', {x_expand: true});
            fact.add_child(label(name, 'dockster-copy-note'));
            fact.add_child(paragraph(value));
            grid.add_child(fact);
        }
        frame.add_child(grid);
        const updated = this.dock.docks.time.clockText(new Date(report.taken * 1000));
        const last = row({style: 'spacing: 4px;'});
        last.add_child(paragraph(`${report.credit} ${_('Updated at {time}.', {time: updated})}`, {
            style_class: 'dockster-weather-credit',
            x_expand: true,
            y_align: CENTER,
        }));
        last.add_child(tool('view-refresh', _('Refresh'), () => this._weather.update()));
        last.add_child(tool('find-location', _('Change place'), () => this.choosePlace()));
        frame.add_child(last);
    }

    /** The sky, with the weather now written on it. */
    _makeScene(view) {
        const scene = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true});
        scene.add_child(new Face(WIDTH, SCENE, (cr, w, h) => drawScene(cr, w, h, view, h * 0.12)));
        const over = row({style_class: 'dockster-weather-scene', y_expand: true});
        const texts = column('', {x_expand: true, y_align: CENTER});
        texts.add_child(label(view.place, 'dockster-weather-place'));
        texts.add_child(label(view.temp, 'dockster-weather-now'));
        texts.add_child(label(view.text));
        texts.add_child(label(_('Highest {high}  Lowest {low}', {high: degrees(view.high), low: degrees(view.low)})));
        over.add_child(texts);
        scene.add_child(over);
        return scene;
    }

    get _isLight() {
        return isLight(this.colour);
    }

    _sign(what, size) {
        const colours = palette(this._isLight);
        return new Face(size, size, (cr, w, h) => drawSign(cr, what, 0, 0, Math.min(w, h), colours));
    }

    _makeHours(hours) {
        const box = row({style_class: 'dockster-weather-part'});
        box.layout_manager.homogeneous = true;
        for (const hour of hours) {
            const cell = column('dockster-weather-hour', {x_expand: true});
            cell.add_child(label(hour.name, 'dockster-copy-note', {x_align: CENTER}));
            cell.add_child(new St.Bin({child: this._sign(hour, 30), x_align: CENTER}));
            cell.add_child(label(degrees(hour.value), '', {x_align: CENTER}));
            box.add_child(cell);
        }
        return box;
    }

    /** A line for each, with a bar from its lowest to its highest, on the scale of all of them. */
    _makeDays(days) {
        const box = column('dockster-weather-part', {x_expand: true}), grey = this._isLight ? 0 : 1;
        const coldest = Math.min(...days.map(day => day.coldest));
        const range = Math.max(1, Math.max(...days.map(day => day.warmest)) - coldest);
        box.add_child(label(_('Next {count} days', {count: days.length}), 'dockster-copy-note'));
        for (const day of days) {
            const line = row({style: 'spacing: 10px;'});
            line.add_child(label(day.name, '', {x_expand: true}));
            line.add_child(this._sign({kind: day.kind, day: true}, 24));
            line.add_child(label(degrees(day.low), 'dockster-weather-low'));
            line.add_child(new St.Bin({y_align: CENTER, child: new Face(110, 6, (cr, w, h) => {
                roundedBox(cr, 0, 0, w, h, h / 2);
                cr.setSourceRGBA(grey, grey, grey, 0.14);
                cr.fill();
                const from = (day.coldest - coldest) / range * w;
                const to = Math.max(from + h, (day.warmest - coldest) / range * w);
                roundedBox(cr, Math.min(from, w - h), 0, to - from, h, h / 2);
                cr.setSourceRGBA(...warmth((day.coldest + day.warmest) / 2).map(c => c / 255), 1);
                cr.fill();
            })}));
            line.add_child(label(degrees(day.high), 'dockster-weather-high', {x_align: END}));
            box.add_child(line);
        }
        return box;
    }
}
