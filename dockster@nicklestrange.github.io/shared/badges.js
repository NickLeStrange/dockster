// SPDX-License-Identifier: GPL-2.0-or-later
//
// The small icons over an app's icon: how many notifications wait, a loudspeaker for one that plays sound, and a
// button to pause or play its music or video. How they look and where they go; the dock
// (dock/badges.js) and the settings window (prefs/badges.js) both use this.

import Cairo from 'cairo';

import {isLight, parseColour} from './colours.js';
import {_} from './language.js';
import {write} from './pen.js';
import {roundedBox} from './shapes.js';

const [LIGHT, DARK] = [[255, 255, 255], [30, 30, 34]];
const MOST = 99;
const OUTSIDE = 0.12; // of a badge, past the icon's corner

const corners = points => (cr, w, h) => {
    cr.newSubPath();
    points.forEach(([x, y]) => cr.lineTo(x * w, y * h));
    cr.closePath();
};

const around = (count, radius) => Array.from({length: count}, (_, i) => {
    const angle = -Math.PI / 2 + i * 2 * Math.PI / count, r = radius(i);
    return [0.5 + r * Math.cos(angle), 0.5 + r * Math.sin(angle)];
});

/** Each: its outline, the room in it, [x, y, width, height] of its size, and whether it gets wider for more figures. */
const SHAPES = {
    circle: {path: (cr, w, h) => roundedBox(cr, 0, 0, w, h, h / 2), room: [0.17, 0.2, 0.66, 0.6], grows: true},
    rounded: {path: (cr, w, h) => roundedBox(cr, 0, 0, w, h, h * 0.28), room: [0.14, 0.18, 0.72, 0.64], grows: true},
    square: {path: (cr, w, h) => roundedBox(cr, 0, 0, w, h, h * 0.06), room: [0.14, 0.18, 0.72, 0.64], grows: true},
    diamond: {path: corners([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]), room: [0.24, 0.27, 0.52, 0.46]},
    triangle: {path: corners([[0.5, 0.02], [1, 0.96], [0, 0.96]]), room: [0.27, 0.45, 0.46, 0.44]},
    hexagon: {path: corners(around(6, () => 0.5)), room: [0.18, 0.24, 0.64, 0.52]},
    star: {path: corners(around(5 * 2, i => i % 2 ? 0.31 : 0.52)), room: [0.27, 0.32, 0.46, 0.4]},
};

/** What a badge says for so many. */
const countText = count => count > MOST ? `${MOST}+` : `${count}`;

/** How wide it is for its height. */
export function badgeAspect(shape, text) {
    return SHAPES[shape].grows ? 1 + 0.32 * (Math.max(1, text.length) - 1) : 1;
}

/** A loudspeaker in the box; with a cross through it if it is silent. */
function drawSpeaker(cr, [x, y, w, h], ink, behind, silent) {
    const s = Math.min(w, h);
    const paint = ([r, g, b]) => cr.setSourceRGB(r / 255, g / 255, b / 255);
    cr.save();
    cr.translate(x + (w - s) / 2, y + (h - s) / 2);
    cr.scale(s, s);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    if (silent)
        cr.translate(0.22, 0); // without its waves, in the middle
    paint(ink);
    corners([[-0.04, 0.32], [0.2, 0.32], [0.56, 0], [0.56, 1], [0.2, 0.68], [-0.04, 0.68]])(cr, 1, 1);
    cr.fill();
    if (silent) {
        cr.translate(-0.22, 0);
        paint(isLight(behind) ? [192, 28, 40] : [255, 96, 96]); // the speaker still shows under it
        cr.setLineWidth(0.14);
        for (const [from, to] of [[0, 1], [1, 0]]) {
            cr.moveTo(from, 0);
            cr.lineTo(to, 1);
            cr.stroke();
        }
    } else {
        cr.setLineWidth(0.11);
        for (const radius of [0.24, 0.46]) {
            cr.newSubPath();
            cr.arc(0.54, 0.5, radius, -0.8, 0.8);
            cr.stroke();
        }
    }
    cr.restore();
}

/** Two bars: it plays, and a click pauses it; or a triangle. */
function drawMedia(cr, [x, y, w, h], ink, paused) {
    const s = Math.min(w, h);
    cr.save();
    cr.translate(x + (w - s) / 2, y + (h - s) / 2);
    cr.scale(s, s);
    cr.setSourceRGB(...ink.map(c => c / 255));
    if (paused)
        corners([[0.16, 0.02], [1, 0.5], [0.16, 0.98]])(cr, 1, 1);
    else
        [0.12, 0.58].forEach(left => cr.rectangle(left, 0.06, 0.3, 0.88));
    cr.fill();
    cr.restore();
}

/** what: a text, which may be empty, {silent} for a loudspeaker, or {paused} for a play or pause button */
export function drawBadge(cr, w, h, {shape, colour, what}) {
    const {path, room: [rx, ry, rw, rh]} = SHAPES[shape];
    const ink = isLight(colour) ? DARK : LIGHT;
    const line = Math.max(1, h * 0.05);
    cr.save();
    cr.translate(line / 2, line / 2);
    [w, h] = [w - line, h - line];
    path(cr, w, h);
    cr.setSourceRGB(...colour.map(c => c / 255));
    cr.fillPreserve();
    // A fine edge, to stand out from an icon of the same colour.
    cr.setSourceRGBA(...ink.map(c => c / 255), 0.55);
    cr.setLineWidth(line);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    cr.stroke();
    const room = [rx * w, ry * h, rw * w, rh * h];
    if (what.paused !== undefined)
        drawMedia(cr, room, ink, what.paused);
    else if (typeof what !== 'string')
        drawSpeaker(cr, room, ink, colour, what.silent);
    else if (what)
        write(cr, what, ...room, ink, {like: what.length > 1 ? what : '8'});
    cr.restore();
}

/**
 * What the settings say, for {count, sound: 'on', 'silent' or null, media: 'playing', 'paused' or null}: the badges by
 * where they go, [[place, [{kind, shape, colour, what}]]]. In the same place the notifications come first.
 */
export function badgesFor(settings, {count, sound, media}) {
    const badges = [];
    if (count > 0) {
        badges.push({kind: 'badge', what: settings.get_string('badge-content') === 'number' ? countText(count) : ''});
    }
    if (sound)
        badges.push({kind: 'sound', what: {silent: sound === 'silent'},
            does: sound === 'silent' ? _('Unmute') : _('Mute')});
    if (media)
        badges.push({kind: 'media', what: {paused: media === 'paused'},
            does: media === 'paused' ? _('Play') : _('Pause')});
    const places = new Map();
    for (const badge of badges) {
        const read = name => settings.get_string(`${badge.kind}-${name}`);
        const colour = parseColour(read('colour')) ??
            parseColour(settings.get_default_value(`${badge.kind}-colour`).unpack());
        const place = read('place');
        places.set(place, [...places.get(place) ?? [], {...badge, shape: read('shape'), colour}]);
    }
    return [...places];
}

/**
 * How high badges are on an icon of this size: as set, but so that those in one place fit beside each other. least: px
 */
export function badgeHeight(settings, size, badges, least = 12) {
    const wide = badges.reduce((sum, b) => sum + badgeAspect(b.shape, typeof b.what === 'string' ? b.what : ''), 0);
    return Math.round(Math.min(Math.max(least, size * settings.get_int('badge-size') / 100), size * 1.1 / wide));
}

/** Where a row of badges of this size goes on an icon, [x, y]. */
export function badgeSpot(place, size, width, height) {
    if (place === 'centre')
        return [(size - width) / 2, (size - height) / 2];
    const out = height * OUTSIDE;
    const [up, side] = place.split('-');
    return [side === 'left' ? -out : size - width + out, up === 'top' ? -out : size - height + out];
}
