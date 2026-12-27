// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the maker of looks (lookMaker.js) has chosen, `made`, turned into the parts of a look (shared/ownLooks.js). It
// is kept in look.json too, so that the look can be changed later.

import {N_} from '../shared/language.js';
import {kindOf, WIDGET_KINDS} from '../shared/ownLooks.js';

/** The fields a text can have, and what they are called. */
export const FIELD_NAMES = {
    time: N_('Time'), weekday: N_('Day of the week'), day: N_('Day of the month'), month: N_('Month'),
    year: N_('Year'), date: N_('Date'),
    temperature: N_('Temperature'), high: N_('Highest temperature'), low: N_('Lowest temperature'),
    conditions: N_('Kind of weather'), place: N_('Place'),
    title: N_('Song'), artist: N_('Artist'), name: N_('Name'), value: N_('Value'), detail: N_('What there is to tell'), number: N_('Number of the workspace'),
};
/** Moments with a picture of their own. */
export const STATE_NAMES = {
    waiting: N_('While notifications wait'), quiet: N_('While Do Not Disturb is on'),
    empty: N_('While the trash is empty'),
    full: N_('While the trash is full'),
    current: N_('The workspace you’re on'), high: N_('When it’s nearly full'), clear: N_('Clear sky'),
    partly: N_('Partly cloudy'), cloudy: N_('Cloudy'),
    showers: N_('Showers'), rain: N_('Rain'), storm: N_('Thunderstorm'), snow: N_('Snow'), fog: N_('Fog'),
    wind: N_('Windy'), night: N_('At night'), playing: N_('While music plays'),
    paused: N_('While music is paused'),
};
export const statesOf = kind => WIDGET_KINDS[kind].states.filter(state => state in STATE_NAMES);
export const fieldsOf = kind => Object.keys(WIDGET_KINDS[kind].fields).filter(field => field in FIELD_NAMES);

const FIRST_TEXT = {clock: 'time', calendar: 'day', weather: 'temperature', meter: 'value',
    workspaces: 'number', card: 'name', music: 'title'};

/** What the maker starts with, for the widget with this setting. */
export function startOf(key) {
    const kind = kindOf(key);
    const {width, height = 1, icon, icons} = WIDGET_KINDS[kind];
    const first = FIRST_TEXT[kind] ?? '';
    const isDial = key.includes('analog'), text = {colour: '#ffffff', move: 'none'};
    return {
        name: '',
        kind,
        width,
        height,
        background: '',
        round: 40,
        pictures: {},
        hands: isDial,
        handColour: '#ffffff',
        texts: [{...text, field: isDial ? '' : first, size: 40, at: 50}, {...text, field: '', size: 20, at: 90}],
        level: kind === 'meter' ? 'ring' : 'none',
        levelColour: '#3584e4',
        iconSize: Math.round((icon ?? icons?.[0])?.[2] * 100) || 0,
    };
}

const moving = move => move && move !== 'none' ? {move} : {};
/** Which others a picture makes way for, if both could show. */
const OVER = {waiting: ['quiet'], night: ['clear', 'partly', 'cloudy', 'showers', 'rain', 'storm',
    'snow', 'fog', 'wind']};

function pictureParts({kind, pictures, width}) {
    const others = statesOf(kind).filter(state => pictures[state]);
    return ['main', ...others].filter(state => pictures[state]).map(state => {
        const {picture, frames, columns, seconds, move} = pictures[state];
        const before = OVER[state] ?? [];
        const when = [...state === 'main' ? [] : [state],
            ...others.filter(other => state === 'main' || before.includes(other)).map(other => `!${other}`)];
        return {picture, width, ...frames > 1 && {frames, columns, seconds}, ...when.length && {when}, ...moving(move)};
    });
}

function iconPlaces({kind, width, iconSize}) {
    const {icon, icons} = WIDGET_KINDS[kind], size = iconSize / 100, top = (1 - size) / 2;
    if (kind === 'card' || kind === 'music')
        return {icon: [0.5 - size / 2, top, size]};
    if (icon)
        return {icon: [(width - size) / 2, top, size]};
    return icons ? {icons: icons.map((_icon, i) => [width * (i + 0.5) / icons.length - size / 2, top, size])} : {};
}

const BAR = width => ({x: 0.1, y: 0.8, width: width - 0.2, height: 0.12});
const COLUMN = width => ({x: width - 0.22, y: 0.1, width: 0.12, height: 0.8});

/** As look.json has it. */
export function lookOf(made) {
    const {kind, name, width, height, background, round, hands, handColour, texts, level, levelColour} = made;
    const parts = [];
    if (background)
        parts.push({
            box: true,
            x: 0.02,
            y: 0.02,
            width: width - 0.04,
            height: 0.96,
            colour: background,
            round: round / 100,
        });
    parts.push(...pictureParts(made));
    if (level === 'ring')
        parts.push({
            level,
            x: (width - 0.92) / 2,
            y: 0.04,
            width: 0.92,
            height: 0.92,
            thickness: 0.09,
            colour: levelColour,
        });
    else if (level !== 'none')
        parts.push({level, colour: levelColour, ...level === 'bar' ? BAR(width) : COLUMN(width)});
    for (const {field, colour, size, at, move, font} of texts.filter(text => text.field)) {
        const high = size / 100, left = kind === 'card' ? 1 : 0.08;
        parts.push({
            text: `{${field}}`,
            x: left,
            y: (1 - high) * at / 100,
            width: Math.max(0.1, width - left - 0.08),
            height: high,
            colour,
            ...font && {font},
            ...kind === 'card' && {align: 'left'},
            ...moving(move),
        });
    }
    if (hands) {
        const dial = {x: (width - 1) / 2, y: 0, width: 1, height: 1, colour: handColour};
        const hand = (which, long, thickness) => ({
            hand: which,
            ...dial,
            x: dial.x + (1 - long) / 2,
            y: (1 - long) / 2,
            width: long,
            height: long,
            thickness,
        });
        parts.push(hand('hour', 0.5, 0.065), hand('minute', 0.76, 0.045),
            {...hand('second', 0.82, 0.02), colour: '#ff5a5f'});
    }
    return {name, widget: kind, width, height, ...iconPlaces(made), parts, made};
}
