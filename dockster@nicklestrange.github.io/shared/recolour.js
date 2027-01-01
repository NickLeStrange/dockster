// SPDX-License-Identifier: GPL-2.0-or-later
//
// GNOME's own style sheet in the colours of a super theme. Each grey in it stands for something: how far it is on the
// way from what menus are painted with to what is written on them. The theme's colour that is as far takes its place.
// Sizes, shapes and all that warns (such as red) stay as they are.

import {cssColour, isLight, mix} from './colours.js';

const GREY = 24; // what differs more between red, green and blue is a colour
const MENU = [0x36, 0x36, 0x3a]; // unless the sheet says otherwise
const BUTTON = 0.08; // about as far on that way is what buttons are painted with
const DEEPER = 2; // what lies behind menus is darker by so much more
const COLOUR = new RegExp('#[0-9a-f]{3,8}\\b|rgba?\\([^()]*\\)|-st-accent-fg-color|-st-accent-color|' +
    '(?<![\\w-])(?:white|black)(?![\\w-])', 'gi');
const NAMED = {white: '#ffffff', black: '#000000'};
const PAINTS = new RegExp('^(color|background(-color|-gradient-start|-gradient-end)?|border(-\\w+)?(-color)?|' +
    'outline(-color)?|(box|text)-shadow|caret-color|selection-background-color|selected-color|-[\\w-]*color[\\w-]*)$');
/** These lie on a menu, and are painted as that is so as not to be seen: on one with a frame they would be. */
const SEE_THROUGH = /\.calendar|\.flat\b|datemenu/;
const FAINTEST = 0.72; // of what is written: a theme's colours may be nearer to each other than GNOME's
const FAINTEST_OFF = 0.6; // of what can't be used now
/** Not GNOME's look on the desktop, or what everything else that is on the screen has its colour from */
const LEFT_OUT = /LookingGlass|\.lg-|login-dialog|unlock-dialog|web-login|parental-controls|^stage$/;
const SHADES = {lighten: 'darken', darken: 'lighten'};

const brightness = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
const isGrey = colour => Math.max(...colour) - Math.min(...colour) <= GREY;

/** {colour: [r, g, b], alpha}, or null */
function read(said) {
    const text = NAMED[said.toLowerCase()] ?? said;
    if (text.startsWith('#')) {
        const hex = text.length < 6 ? [...text.slice(1)].map(c => c + c).join('') : text.slice(1);
        const [r, g, b, a = 255] = (hex.match(/../g) ?? []).map(pair => parseInt(pair, 16));
        return b === undefined ? null : {colour: [r, g, b], alpha: a / 255};
    }
    const [r, g, b, a = 1] = (text.match(/[\d.]+/g) ?? []).map(Number);
    return b === undefined ? null : {colour: [r, g, b], alpha: a};
}

/** [{selectors, body}] */
function rulesOf(css) {
    const plain = css.replace(/\/\*[^]*?\*\//g, '');
    return [...plain.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
        .map(([, selectors, body]) => ({selectors: selectors.split(',').map(one => one.trim()), body}));
}

const declarationsOf = body => body.split(/;(?![^(]*\))/).map(one => {
    const at = one.indexOf(':');
    return at < 0 ? null : [one.slice(0, at).trim(), one.slice(at + 1).trim()];
}).filter(Boolean);

/** Gives what puts the theme's colour in the place of one of the sheet's: (colour, alpha) => CSS, or null: it stays. */
function translator(rules, {colour: ground, ink, button}) {
    const menu = rules.filter(({selectors}) => selectors.includes('.popup-menu-content'))
        .flatMap(({body}) => declarationsOf(body)).find(([key]) => key === 'background-color')?.[1];
    const said = menu?.startsWith('#') ? read(menu)?.colour : null;
    const from = brightness(said && isGrey(said) ? said : MENU);
    const isDark = from < 128, to = isDark ? 255 : 34;
    const face = button ?? mix(ground, ink, 0.1), behind = isLight(ground) ? [255, 255, 255] : [0, 0, 0];
    return (colour, alpha, faintest, isOnMenu) => {
        if (!isGrey(colour))
            return null;
        if (isOnMenu && alpha === 1 && Math.abs(brightness(colour) - from) < 1)
            return 'transparent';
        let way = Math.min(1, (brightness(colour) - from) / (to - from));
        if (alpha < 1) // a veil over something: of what is written there, or a shadow
            return way > 0.5 ? cssColour(ink, Math.max(alpha, faintest)) : null;
        if (way > 0.3)
            way = Math.max(way, faintest);
        if (way < 0)
            return cssColour(mix(ground, behind, Math.min(1, -way * DEEPER)));
        return cssColour(way < BUTTON ? mix(ground, face, way / BUTTON)
            : mix(face, ink, (way - BUTTON) / (1 - BUTTON)));
    };
}

/** What of a declaration is its colour, as a list: of an edge that, without how wide it is. */
function onlyPaint([key, value]) {
    const [, colour] = /^border(-\w+)?$/.test(key) ? value.match(/\b(?:solid|none)\s+(.+)$/) ?? [] : [];
    if (colour)
        return [[`${key}-color`, colour]];
    return /^background/.test(key) || PAINTS.test(key) && !/^(border|outline)(-\w+)?$/.test(key) ||
        /^border(-\w+)?-color$/.test(key) ? [[key, value]] : [];
}

/** Whether something in it has a colour that means something, as on a button that deletes. */
const isMeant = declarations => declarations.some(([key, value]) => /^(background|border|box-shadow)/.test(key) &&
    (value.match(COLOUR) ?? []).some(text => !text.startsWith('-') && read(text) && !isGrey(read(text).colour)));

/**
 * css: GNOME's style sheet; style: of the theme (SuperTheme.panelStyle()); address(url): where that is, as the new
 * sheet is in another folder; isOver: that sheet is under the new one, which then only has to have the colours
 */
export function recolour(css, style, address = url => url, isOver = false) {
    const rules = rulesOf(css), translate = translator(rules, style), swaps = !isLight(style.ink);
    const accents = {'-st-accent-color': cssColour(style.accent), '-st-accent-fg-color': cssColour(style.accentInk)};
    const painted = (value, faintest, isOnMenu) => value.replace(COLOUR, text => {
        const was = accents[text] ? null : read(text);
        return accents[text] ?? (was && translate(was.colour, was.alpha, faintest, isOnMenu)) ?? text;
    }).replace(/st-(lighten|darken)/g, (name, way) => swaps ? `st-${SHADES[way]}` : name)
        .replace(/(st-transparentize\(.*, *)([\d.]+)\)$/, (_all, before, part) =>
            `${before}${Math.min(part, 1 - faintest).toFixed(2)})`);
    return rules.map(({selectors, body}) => {
        const wanted = selectors.filter(one => one && !LEFT_OUT.test(one)), declarations = declarationsOf(body);
        if (!wanted.length || !declarations.length || wanted[0].startsWith('@'))
            return '';
        const stays = isMeant(declarations), isOnMenu = wanted.some(one => SEE_THROUGH.test(one));
        const isOff = wanted.every(one => one.includes(':insensitive'));
        const lines = (isOver ? declarations.flatMap(onlyPaint) : declarations).map(([key, value]) => {
            const own = value.replace(/url\(\s*["']?([^"')]+)["']?\s*\)/g, (_all, url) => `url("${address(url)}")`);
            return `  ${key}: ${stays || !PAINTS.test(key) ? own
                : painted(own, key !== 'color' ? 0 : isOff ? FAINTEST_OFF : FAINTEST,
                    key === 'background-color' && isOnMenu && /^#\w+$/.test(own))};`;
        });
        if (!lines.length)
            return '';
        return `${wanted.join(', ')} {\n${lines.join('\n')}\n}\n`;
    }).join('');
}
