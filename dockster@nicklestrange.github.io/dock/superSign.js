// SPDX-License-Identifier: GPL-2.0-or-later
//
// Widgets as a super theme has them: which look each has (shared/superWidgets.js says whose), and the picture of it,
// which stands where that of an ordinary look would.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {pageText, shortDate} from '../shared/dates.js';
import {SuperPictures} from '../shared/superPictures.js';
import {readTheme} from '../shared/superThemes.js';
import {choiceOf, shapeOf, superLookOf} from '../shared/superWidgets.js';
import {lookKeyOf} from '../shared/widgetNames.js';
import {levelsNow} from './musicPicture.js';
import {SuperLook} from './superLook.js';
import {scaleFactor} from './util.js';

const LOW = 0.9; // so busy that little is left
const METERS = ['cpu', 'memory', 'disk', 'gpu', 'network'];

const nameOf = widget => widget.key.replace('show-', '');
export const isMeter = widget => METERS.includes(widget.key?.replace('show-', ''));

/** What a meter's orb shows: {states: [name], fields, level} */
export function meterNow(widget, orb) {
    const {fraction, text} = widget.value, isUsed = orb?.get('shows') === 'used';
    return {
        states: (fraction ?? 0) >= LOW ? ['low'] : [],
        fields: {value: text, name: widget.lookData(false).name.split(' ')[0]},
        level: isUsed ? fraction ?? 0 : 1 - (fraction ?? 0),
    };
}

/** The same for a sign: how busy it is also as states, over-0 to over-90, and as a needle's turn. */
function gaugeNow(widget, element) {
    const {states, fields, ...rest} = meterNow(widget, element), part = Math.min(1, widget.value.fraction ?? 0);
    return {...rest, fields: {...fields, gauge: 0.7 * part - 0.35},
        states: [...states, ...Array.from({length: 10}, (_v, i) => part > i / 10 && `over-${10 * i}`)]};
}

/** What there is to show of each widget: {states: [name], fields}. index: of a workspace */
const NOW = {
    'start-menu': ({logo}) => ({states: [logo ? 'logo' : 'no-logo'], fields: {logo}}),
    'trash': widget => ({states: [widget.state]}),
    'notifications': widget => {
        const {waiting, quiet} = widget.lookData();
        return {states: [waiting && 'waiting', quiet && 'quiet']};
    },
    'weather': widget => {
        const {kind, day, temp} = widget.lookData();
        return {states: [kind, day ? 'day' : 'night'], fields: {temp}};
    },
    'calendar': widget => {
        const {head, body, foot} = pageText(widget.now, 'weekday-day-month',
            widget.settings.get_string('calendar-region'));
        return {fields: {weekday: head, day: body, month: foot}};
    },
    'analog-clock': widget => {
        const {time, seconds} = widget.lookData(), second = time.getSeconds() / 60;
        const minute = (time.getMinutes() + (seconds ? second : 0)) / 60;
        return {states: [seconds && 'seconds'], fields: {second, minute, hour: (time.getHours() % 12 + minute) / 12}};
    },
    'digital-clock': widget => {
        const {hours, minutes, half} = widget.lookData(false);
        const date = shortDate(new Date(), widget.settings.get_string('calendar-region'));
        return {fields: {hours, minutes, date, time: `${hours}:${minutes}${half ? ` ${half}` : ''}`}};
    },
    'music': ({player, dock: {docks}, settings}) => ({
        states: [player && 'song', player?.playing && 'playing'],
        fields: {player, sound: () => levelsNow(docks), hears: docks.listening.wanted && player?.playing,
            soundLook: settings.get_string('music-sound-look'), title: player?.title ?? '', artist: player?.artist ?? '',
            song: player ? `${player.cover}\n${player.title}` : ''},
    }),
    'background-apps': (widget, index) => ({
        fields: {apps: widget.isSingle ? widget.items.slice(0, 4) : [widget.items[index]]},
    }),
    'workspaces': (_widget, index) => ({
        states: [index === global.workspace_manager.get_active_workspace_index() && 'current'],
        fields: {number: `${index + 1}`},
    }),
};

function widgetNow(widget, element, index = 0) {
    const now = isMeter(widget) ? gaugeNow(widget, element) : NOW[nameOf(widget)]?.(widget, index);
    return {states: [], fields: {}, level: null, ...now};
}

/** One widget's picture, `size` px high. */
export const SuperSign = GObject.registerClass(
class SuperSign extends St.Widget {
    constructor(widget, size, {theme, pictures, element, aspect}, index = 0) {
        const px = size * scaleFactor(), isNarrow = widget.dock.vertical && aspect > 1;
        super({layout_manager: new Clutter.FixedLayout(), width: px * (isNarrow ? 1 : aspect), height: px,
            y_align: Clutter.ActorAlign.CENTER});
        Object.assign(this, {_widget: widget, _pictures: pictures, _element: element, _index: index});
        const {width, height} = theme.sizeOf(element), unit = px / height / (isNarrow ? aspect : 1);
        const density = widget.dock.get_resource_scale();
        this._density = density;
        this._down = (px - height * unit) / 2;
        this._job = {element: theme.idOf(element), w: width, h: height, scale: unit * density, layout: 'dock'};
        this.connect('destroy', () => this._stopWaiting?.());
        if (!this._show())
            this._stopWaiting = pictures.follow(() => this._show());
    }

    /** Once its pictures are there; says whether they are. */
    _show() {
        const look = this._look ? null : this._pictures.get(this._job);
        if (!look)
            return Boolean(this._look);
        this._stopWaiting?.();
        this._stopWaiting = null;
        const {docks} = this._widget.dock;
        this._look = new SuperLook(look, this._density, docks.lookClock,
            widgetNow(this._widget, this._element, this._index).fields);
        this._look.y = this._down;
        this.add_child(this._look);
        this.syncSign(0);
        return true;
    }

    /** What it shows is something else now. duration: ms until all of that is there */
    syncSign(duration) {
        if (!this._look)
            return;
        const {states, fields, level} = widgetNow(this._widget, this._element, this._index);
        this._look.setStates(new Set(states.filter(Boolean)), duration);
        this._look.setFields(fields);
        if (level !== null)
            this._look.setLevel(level);
    }
});

export class SuperWidgets {
    constructor(docks) {
        this._docks = docks;
        this._themes = new Map(); // name -> {theme, pictures}, or null: it can't be used
        docks.settings.connectObject('changed::super-widgets', () => this._changed(), this);
    }

    _changed() {
        this._forget();
        this._docks.all.forEach(dock => dock.refreshWidgets());
    }

    _forget() {
        this._themes.forEach(found => found?.pictures.stop());
        this._themes.clear();
    }

    /** Those of the themes that no dock wears. */
    get pictures() {
        return [...this._themes.values()].map(found => found?.pictures).filter(Boolean);
    }

    /** That of a dock, if it wears it, which is up to date as the user changes it; or else read now. */
    _theme(name, {skin}) {
        if (skin?.on && skin.name === name)
            return skin;
        if (!this._themes.has(name)) {
            let found = null;
            try {
                const {theme, path} = readTheme(name);
                const failed = message => console.warn(`dockster: super theme ${name}: ${message}`);
                found = {theme, pictures: new SuperPictures(path, theme, {failed})};
            } catch (e) {
                console.warn(`dockster: super theme ${name}: ${e.message}`);
            }
            this._themes.set(name, found);
        }
        return this._themes.get(name);
    }

    /** Whether it is the dock's own theme that says what this looks like. */
    followsDock(widget) {
        const {skin} = widget.dock;
        return Boolean(skin?.on) && superLookOf(this._docks.settings, lookKeyOf(widget.key)) === skin.name;
    }

    /** The other look that its theme has for it, if the user chose one and it is there. */
    _shape(widget, isWide = false) {
        const {settings} = this._docks, lookKey = lookKeyOf(widget.key), look = shapeOf(settings, lookKey);
        const name = look && superLookOf(settings, lookKey);
        return name ? this._theme(name, widget.dock)?.theme.look(nameOf(widget), look, isWide) ?? null : null;
    }

    hasShape(widget) {
        return Boolean(this._shape(widget));
    }

    /** {theme, pictures, element, aspect}, or null: it has an ordinary look; isWide: with the title of a song */
    lookFor(widget, isWide = Boolean(widget.showsTitle)) {
        const {dock} = widget, {settings} = this._docks, lookKey = lookKeyOf(widget.key), kind = nameOf(widget);
        const name = superLookOf(settings, lookKey);
        if (!name || this._docks.contrast.on || !dock.skin?.on && !choiceOf(settings, lookKey))
            return null;
        if (!dock.skin?.isRound && this.followsDock(widget) && (kind === 'digital-clock' || isMeter(widget)) &&
            !this.hasShape(widget))
            return null; // these are a slot or an orb (superSkin.js)
        const found = this._theme(name, dock);
        if (!found)
            return null;
        const element = this._shape(widget, isWide) ?? (isWide && found.theme.widget('music-wide') || found.theme.widget(kind));
        if (!element)
            return null;
        const {width, height} = found.theme.sizeOf(element);
        return {theme: found.theme, pictures: found.pictures, element, aspect: width / height};
    }

    stop() {
        this._docks.settings.disconnectObject(this);
        this._forget();
    }
}
