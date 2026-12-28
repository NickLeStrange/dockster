// SPDX-License-Identifier: GPL-2.0-or-later
//
// The tools to draw with, on a screenshot (tools/editor.js) and on the screen (dock/recordingTools.js): what each is
// called, and how its button shows it, in a square of ICON px.

import {draw} from './drawings.js';
import {N_} from './language.js';

const ICON = 40;

const ACROSS = [[4, 34], [36, 6]], BOX = [[4, 8], [36, 32]], FLAT = [[2, 20], [38, 20]];
const POINTER = [[11, 5], [11, 32], [17.5, 26], [22, 36], [26.5, 34], [22, 24.5], [31, 24]];

/** [kind, name, name of a layer of it, what its button draws] */
export const KINDS = [
    ['select', N_('Select: click a drawing to move or change it'), '', null],
    ['pen', N_('Pen: draw by hand'), N_('Pen'),
        {points: [[4, 28], [6, 12], [12, 6], [16, 14], [16, 24], [22, 26], [28, 18], [36, 8]]}],
    ['highlighter', N_('Highlighter: see-through, to mark text'), N_('Highlighter'), {points: [[6, 20], [34, 20]]}],
    ['line', N_('Straight line'), N_('Line'), {points: ACROSS}],
    ['arrow', N_('Arrow'), N_('Arrow'), {points: ACROSS}],
    ['rectangle', N_('Rectangle'), N_('Rectangle'), {points: BOX}],
    ['rounded', N_('Rounded rectangle'), N_('Rounded rectangle'), {points: BOX}],
    ['oval', N_('Oval'), N_('Oval'), {points: BOX}],
    ['triangle', N_('Triangle'), N_('Triangle'), {points: [[4, 6], [36, 34]]}],
    ['star', N_('Star'), N_('Star'), {points: [[2, 2], [38, 38]]}],
    ['text', N_('Text: click where you want it'), N_('Text'), {points: [[9, 34]], text: 'T', width: 6}],
    ['emoji', N_('Emoji: choose one, then put it where you want it'), N_('Emoji'), null],
    ['eraser', N_('Eraser: drag over a drawing to remove it'), '', null],
];
export const ARROWS = [
    ['open', N_('Open head')],
    ['solid', N_('Solid head')],
    ['both', N_('A head at both ends')],
    ['dot', N_('Starts with a dot')],
    ['curved', N_('Curved')],
    ['tapered', N_('Starts thin')],
    ['block', N_('Wide arrow')],
].map(([style, name]) => [style, name, {kind: 'arrow', style, points: style === 'block' ? FLAT : ACROSS}]);
export const DASHES = [
    ['solid', N_('Solid line')],
    ['dashed', N_('Dashed line')],
    ['dotted', N_('Dotted line')],
].map(([dash, name]) => [dash, name, {kind: 'line', dash, points: FLAT}]);
export const FILLS = [
    ['none', N_('Outline only')],
    ['tint', N_('Filled, see-through')],
    ['full', N_('Filled')],
].map(([fill, name]) => [fill, name, {kind: 'rectangle', fill, points: BOX}]);
export const COLOURS = [[N_('Red'), '#e01b24'], [N_('Orange'), '#ff7800'], [N_('Yellow'), '#f6d32d'],
    [N_('Green'), '#2ec27e'], [N_('Blue'), '#1c71d8'], [N_('Purple'), '#9141ac'], [N_('Black'), '#000000'],
    [N_('White'), '#ffffff']];
export const THICKEST = 40;

/** On a button; without a drawing it is the pointer. cr: in a square of `size` px */
export function drawIcon(cr, size, drawing, colour) {
    cr.scale(size / ICON, size / ICON);
    if (drawing) {
        draw(cr, {width: 4, ...drawing, colour});
        return;
    }
    cr.setSourceRGB(...colour);
    POINTER.forEach(point => cr.lineTo(...point));
    cr.closePath();
    cr.fill();
}

export const partsOfColour = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
