// SPDX-License-Identifier: GPL-2.0-or-later
//
// Gradients: how each style is drawn, and the ready-made ones. The dock (backdrop.js) and the settings window both use
// these, so nothing of either is in here.
//
// A gradient is {style, angle, colours}: colours are [r, g, b], two or more; the angle is in degrees, 0 = to the right,
// 90 = down.

import Cairo from 'cairo';

export const MIN_COLOURS = 2;
export const MAX_COLOURS = 6;
const WEDGES = 180; // a sweep is drawn as so many slices

/** [name, colours] */
export const PRESETS = [
    ['Sunset', ['#ff5f6d', '#ffc371']],
    ['Ocean', ['#2193b0', '#6dd5ed']],
    ['Aurora', ['#0f2027', '#2c7744', '#7ee8a2']],
    ['Grape', ['#41295a', '#b15fd6']],
    ['Midnight', ['#0f0c29', '#302b63', '#24243e']],
    ['Candy', ['#fc5c7d', '#6a82fb']],
    ['Ember', ['#200122', '#6f0000', '#f0591e']],
    ['Rainbow', ['#e01b24', '#ff7800', '#f6d32d', '#33d17a', '#3584e4', '#9141ac']],
];

/** The colour at t, 0..1, of the way through them. */
export function colourAt(colours, t) {
    if (colours.length === 1)
        return colours[0];
    const at = Math.min(1, Math.max(0, t)) * (colours.length - 1);
    const i = Math.min(Math.floor(at), colours.length - 2);
    return colours[i].map((c, k) => Math.round(c + (colours[i + 1][k] - c) * (at - i)));
}

/** All of them as one, to tell whether it is light or dark. */
export function average(colours) {
    return [0, 1, 2].map(k => Math.round(colours.reduce((sum, c) => sum + c[k], 0) / colours.length));
}

function addStops(pattern, colours, alpha, from = 0, to = 1) {
    colours.forEach(([r, g, b], i) =>
        pattern.addColorStopRGBA(from + (to - from) * i / (colours.length - 1), r / 255, g / 255, b / 255, alpha));
    return pattern;
}

/** Along the angle, from one edge of the box to the other. */
function along(w, h, angle) {
    const turn = angle * Math.PI / 180, [dx, dy] = [Math.cos(turn), Math.sin(turn)];
    const reach = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    return new Cairo.LinearGradient(w / 2 - dx * reach, h / 2 - dy * reach, w / 2 + dx * reach, h / 2 + dy * reach);
}

function fill(cr, source, w, h) {
    cr.setSource(source);
    cr.rectangle(0, 0, w, h);
    cr.fill();
}

/** Each fills the box from 0, 0 to w, h. */
const STYLES = {
    linear(cr, w, h, {angle, colours}, alpha) {
        fill(cr, addStops(along(w, h, angle), colours, alpha), w, h);
    },
    reflected(cr, w, h, {angle, colours}, alpha) {
        const pattern = addStops(along(w, h, angle), [...colours].reverse(), alpha, 0, 0.5);
        fill(cr, addStops(pattern, colours, alpha, 0.5, 1), w, h);
    },
    bands(cr, w, h, {angle, colours}, alpha) {
        const pattern = along(w, h, angle);
        colours.forEach(([r, g, b], i) => {
            for (const edge of [i, i + 1])
                pattern.addColorStopRGBA(edge / colours.length, r / 255, g / 255, b / 255, alpha);
        });
        fill(cr, pattern, w, h);
    },
    radial(cr, w, h, {colours}, alpha) {
        // An oval the shape of the box, which touches its corners.
        cr.save();
        cr.translate(w / 2, h / 2);
        cr.scale(w / 2, h / 2);
        cr.setSource(addStops(new Cairo.RadialGradient(0, 0, 0, 0, 0, Math.SQRT2), colours, alpha));
        cr.rectangle(-1, -1, 2, 2);
        cr.fill();
        cr.restore();
    },
    diamond(cr, w, h, {colours}, alpha) {
        // In each quarter it is a plain gradient from the middle to the corner.
        cr.save();
        cr.setAntialias(Cairo.Antialias.NONE); // no seams between them
        for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
            const [mx, my] = [w / 2, h / 2], [dx, dy] = [Math.sign(x - mx), Math.sign(y - my)];
            // Square to the line between the middles of this quarter's two edges, as long as to its corner.
            const long = 2 * mx * my / (mx * mx + my * my);
            cr.setSource(addStops(new Cairo.LinearGradient(mx, my, mx + dx * my * long, my + dy * mx * long),
                colours, alpha));
            cr.rectangle(Math.min(x, mx), Math.min(y, my), mx, my);
            cr.fill();
        }
        cr.restore();
    },
    sweep(cr, w, h, {angle, colours}, alpha) {
        const round = [...colours, colours[0]];
        const radius = Math.hypot(w, h);
        const slice = 2 * Math.PI / WEDGES;
        cr.save();
        cr.rectangle(0, 0, w, h);
        cr.clip();
        cr.pushGroup(); // solid, then see-through as one: the slices overlap
        cr.translate(w / 2, h / 2);
        cr.rotate(angle * Math.PI / 180);
        for (let i = 0; i < WEDGES; i++) {
            const [r, g, b] = colourAt(round, i / (WEDGES - 1));
            cr.setSourceRGB(r / 255, g / 255, b / 255);
            cr.moveTo(0, 0);
            cr.arc(0, 0, radius, i * slice, Math.min((i + 2) * slice, 2 * Math.PI));
            cr.fill();
        }
        cr.popGroupToSource();
        cr.paintWithAlpha(alpha);
        cr.restore();
    },
};

/** Fills the box from 0, 0 to w, h with the gradient. */
export function drawGradient(cr, w, h, gradient, alpha = 1) {
    STYLES[gradient.style](cr, w, h, gradient, alpha);
}
