// SPDX-License-Identifier: GPL-2.0-or-later
//
// The weather on the dock (weather.js), in one of its looks (shared/). A click opens the forecast.

import GObject from 'gi://GObject';
import Shell from 'gi://Shell';

import {_, N_} from '../shared/language.js';
import {BLANK, degrees} from '../shared/weather.js';
import {WeatherBubble} from './weatherPanel.js';
import {DockWidget, openApp} from './widget.js';

const WEATHER_APP = 'org.gnome.Weather.desktop';
/** What to say while there is no forecast. */
export const NOTHING = {
    unset: N_('Weather: click to choose a place'),
    looking: N_('Weather: getting the forecast…'),
    off: N_('Weather: location services are off'),
    lost: N_('Weather: can’t find where you are'),
    offline: N_('Weather: no forecast. Are you online?'),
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

    get lookKeys() {
        return {dock: 'weather-look', desktop: 'desktop-weather-look'};
    }

    lookData() {
        return this.view ?? BLANK;
    }

    get labelText() {
        const {view} = this;
        if (!view)
            return _(NOTHING[this.weather?.state] ?? '');
        return `${view.place}: ${view.temp}${view.text ? `, ${view.text}` : ''}\n${
            _('Highest {high}, lowest {low}', {high: degrees(view.high), low: degrees(view.low)})}`;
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
            menu.addAction(_('Refresh'), () => this.weather.update());
            menu.addAction(_('Change Place…'), () => {
                this._bubble ??= new WeatherBubble(this);
                this._bubble.choosePlace();
            });
        }
        if (Shell.AppSystem.get_default().lookup_app(WEATHER_APP))
            menu.addAction(_('Open Weather'), () => openApp(WEATHER_APP));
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
