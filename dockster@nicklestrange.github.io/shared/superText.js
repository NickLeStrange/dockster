// SPDX-License-Identifier: GPL-2.0-or-later
//
// The writing in super themes, for the dock and the settings window.

import Cairo from 'cairo';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {Pen} from './pen.js';
import {ALL_SOUNDS} from './soundLooks.js';

const FONT = 'Cinzel, Cormorant SC, Libertinus Serif, P052, Palatino Linotype, Noto Serif, Serif';
const CLEAR_FONT = 'Adwaita Sans, Cantarell, Noto Sans, Sans'; // for small writing, where a theme names none
const SMALL = 1.3; // times the least that can be read
const PICTOGRAPH = /\p{Extended_Pictographic}/u; // it has colours of its own, so its outline won't do
const SHADOWS = 3; // a text's shadow, in so many steps

export const rgb = colour => colour.map(v => v / 255);

/**
 * One line, smaller if it wouldn't fit. The rest: what superForge.js says of a <text>
 * room: px left round its box for shadow and outline
 * least: px that can still be read. What is smaller gets as large as its box is high, and what is too long for that is
 * cut short.
 */
export function write(cr, text, {w, h, size: wanted, weight, align, spacing, shadow, outline = 0, outlineColour,
    room = shadow, font, colours, least = 0}) {
    const size = Math.max(wanted, Math.min(least, h)), isSmall = size < least * SMALL;
    const layout = PangoCairo.create_layout(cr);
    const description = Pango.FontDescription.from_string(font || (isSmall ? CLEAR_FONT : FONT));
    description.set_weight(isSmall ? Math.max(weight, 600) : weight);
    description.set_absolute_size(size * Pango.SCALE);
    layout.set_font_description(description);
    if (spacing && !isSmall) {
        const all = new Pango.AttrList();
        all.insert(Pango.attr_letter_spacing_new(Math.round(spacing * Pango.SCALE)));
        layout.set_attributes(all);
    }
    layout.set_text(text, -1);
    const smallest = Math.min(1, least / size);
    if (layout.get_pixel_size()[0] * smallest > w && least) {
        layout.set_ellipsize(Pango.EllipsizeMode.END);
        layout.set_width(Math.floor(w / smallest * Pango.SCALE));
    }
    const [ink, {width, height}] = layout.get_pixel_extents();
    const fit = Math.min(1, w / Math.max(1, width));
    const isDigits = /^[\d:%.,\s]+$/.test(text);
    const top = isDigits ? h / 2 - (ink.y + ink.height / 2) * fit : (h - height * fit) / 2; // (digits have no tails)
    cr.translate(room + (align === 'middle' ? (w - width * fit) / 2 : align === 'end' ? w - width * fit : 0),
        room + top);
    cr.scale(fit, fit);
    for (let i = SHADOWS; shadow && i; i--) {
        cr.save();
        cr.translate(0, shadow * 0.3);
        PangoCairo.layout_path(cr, layout);
        cr.setSourceRGBA(0, 0, 0, 0.34);
        cr.setLineJoin(Cairo.LineJoin.ROUND);
        cr.setLineWidth(Math.max(shadow, isSmall ? least / 4 : 0) * i / SHADOWS);
        cr.strokePreserve();
        cr.fill();
        cr.restore();
    }
    if (outline && !PICTOGRAPH.test(text)) {
        PangoCairo.layout_path(cr, layout);
        cr.setSourceRGBA(...rgb(outlineColour), 1);
        cr.setLineJoin(Cairo.LineJoin.ROUND);
        cr.setLineWidth(2 * outline);
        cr.stroke();
    }
    const shades = new Cairo.LinearGradient(0, ink.y, 0, ink.y + ink.height);
    colours.forEach((colour, i) => shades.addColorStopRGBA(i / Math.max(1, colours.length - 1), ...rgb(colour), 1));
    cr.setSource(shades);
    if (PICTOGRAPH.test(text)) {
        PangoCairo.show_layout(cr, layout);
    } else { // (without the coloured edges that letters have on some screens)
        PangoCairo.layout_path(cr, layout);
        cr.fill();
    }
}

/** The sound of the music as a <sound> has it, in its box. usual: how, if it doesn't say */
export function paintSound(cr, {w, h, like, colours, opacity = 1}, levels, usual = 'bars') {
    cr.pushGroup();
    const draw = ALL_SOUNDS[like] ?? ALL_SOUNDS[usual] ?? ALL_SOUNDS.bars;
    draw(new Pen(cr, w, h, w / h), levels, [0, 0, w / h, 1], '#ffffff', {});
    const shape = cr.popGroup(), shades = new Cairo.LinearGradient(0, 0, 0, h);
    colours.forEach((colour, i) =>
        shades.addColorStopRGBA(i / Math.max(1, colours.length - 1), ...rgb(colour), Math.min(1, opacity)));
    cr.save();
    cr.translate(0, h * 0.025);
    cr.setSourceRGBA(0, 0, 0, 0.5 * opacity); // so that it stands out from anything
    cr.mask(shape);
    cr.restore();
    cr.setSource(shades);
    cr.mask(shape);
}

/** Where so many apps go in a box, four at most: [[x, y, size]] */
export function placesIn(count, {x, y, w, h}) {
    const across = count > 1 ? 2 : 1, down = count > 2 ? 2 : 1, cell = Math.min(w / across, h / down);
    const size = cell * (count > 1 ? 0.9 : 1), left = x + (w - across * cell) / 2, top = y + (h - down * cell) / 2;
    return Array.from({length: Math.min(4, count)}, (_v, i) =>
        [left + (i % 2 + 0.5) * cell - size / 2, top + (Math.floor(i / 2) + 0.5) * cell - size / 2, size]);
}

/** [x, y, w, h] of as much of a box as something is full, 0..1, from this side */
export function partOf(part, from, w, h) {
    const wide = w * part, high = h * part;
    return {top: [0, 0, w, high], left: [0, 0, wide, h], right: [w - wide, 0, wide, h]}[from] ?? [0, h - high, w, high];
}
