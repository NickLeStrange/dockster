// SPDX-License-Identifier: GPL-2.0-or-later
//
// The weather on the dock (weather.js), in one of the looks of shared/weatherLooks.js. A click opens the forecast.

import GObject from 'gi://GObject';
import Shell from 'gi://Shell';

import {BLANK, degrees} from '../shared/weather.js';
import {weatherLook} from '../shared/weatherLooks.js';
import {WeatherBubble} from './weatherPanel.js';
import {DockWidget, openApp} from './widget.js';

const WEATHER_APP = 'org.gnome.Weather.desktop';
const NOTHING = {
    unset: 'Weather: click to choose a place',
    looking: 'Weather: getting the forecast…',
    off: 'Weather: location services are off',
    lost: 'Weather: can’t find where you are',
    offline: 'Weather: no forecast. Are you online?',
};

export const WeatherWidget = GObject.registerClass(
class WeatherWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.weather = dock.docks.weather;
        this._stopFollowing = this.weather.follow(() => {
            this.repaint();
            this._bubble?.sync();
        });
        this.refresh();
    }

    get view() {
        return this.weather?.view(this.dock.docks.time.halves) ?? null;
    }

    get _look() {
        return weatherLook(this.settings.get_string('weather-look'));
    }

    get aspect() {
        return this._look.aspect;
    }

    get labelText() {
        const {view} = this;
        if (!view)
            return NOTHING[this.weather?.state] ?? '';
        return `${view.place}: ${view.temp}${view.text ? `, ${view.text.toLowerCase()}` : ''}\nHighest ${degrees(view.high)}, lowest ${degrees(view.low)}`;
    }

    draw(cr, w, h) {
        this._look.draw(cr, w, h, this.view ?? BLANK, this.dock.ink);
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new WeatherBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        if (this.weather.state !== 'unset') {
            menu.addAction('Refresh', () => this.weather.update());
            menu.addAction('Change Place…', () => {
                this._bubble ??= new WeatherBubble(this);
                this._bubble.choosePlace();
            });
        }
        if (Shell.AppSystem.get_default().lookup_app(WEATHER_APP))
            menu.addAction('Open Weather', () => openApp(WEATHER_APP));
    }

    stop() {
        this._stopFollowing?.();
        this._stopFollowing = null;
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
