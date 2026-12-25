// SPDX-License-Identifier: GPL-2.0-or-later
//
// The looks of the fly-out's button, drawn with Cairo: on the dock, and in the settings window. Each is drawn round (0, 0)
// in a box one unit high, in one colour.

import Cairo from 'cairo';

import {roundedBox} from './shapes.js';

const {PI} = Math;

function stroke(cr, thick) {
    cr.setLineWidth(thick);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    cr.stroke();
}

/** What is drawn cuts a hole into what is there. */
function cut(cr, draw) {
    cr.save();
    cr.setOperator(Cairo.Operator.DEST_OUT);
    draw();
    cr.restore();
}

function dot(cr, x, y, r) {
    cr.newSubPath();
    cr.arc(x, y, r, 0, 2 * PI);
}

/** Pointing up. */
function chevron(cr, half, thick) {
    cr.moveTo(-half, half * 0.5);
    cr.lineTo(0, -half * 0.5);
    cr.lineTo(half, half * 0.5);
    stroke(cr, thick);
}

const ARROWS = {
    chevron: cr => chevron(cr, 0.13, 0.045),
    triangle(cr) {
        cr.moveTo(-0.12, 0.065);
        cr.lineTo(0, -0.075);
        cr.lineTo(0.12, 0.065);
        cr.closePath();
        cr.fillPreserve();
        stroke(cr, 0.05);
    },
    disc(cr) {
        dot(cr, 0, 0, 0.21);
        cr.fill();
        cut(cr, () => {
            cr.translate(0, -0.012);
            chevron(cr, 0.095, 0.05);
        });
    },
    dot(cr) {
        dot(cr, 0, 0, 0.085);
        cr.fill();
    },
    dots(cr) {
        for (const x of [-0.13, 0, 0.13])
            dot(cr, x, 0, 0.042);
        cr.fill();
    },
    squares(cr) {
        for (const [x, y] of [[-0.14, -0.14], [0.025, -0.14], [-0.14, 0.025], [0.025, 0.025]])
            roundedBox(cr, x, y, 0.115, 0.115, 0.035);
        cr.fill();
    },
    bar(cr) {
        roundedBox(cr, -0.15, -0.032, 0.3, 0.064, 0.032);
        cr.fill();
    },
};

function draw(cr, width, height, ink, turn, paint) {
    cr.save();
    cr.pushGroup();
    cr.translate(width / 2, height / 2);
    cr.rotate(turn);
    cr.scale(height, height);
    cr.setSourceRGB(...ink.map(c => c / 255));
    paint();
    cr.popGroupToSource();
    cr.paint();
    cr.restore();
}

const TURNS = {bottom: 0, left: PI / 2, top: PI, right: -PI / 2};

/** edge: the screen's edge it is at, which it points away from; ink: [r, g, b] */
export function drawArrow(cr, width, height, look, ink, edge = 'bottom') {
    draw(cr, width, height, ink, TURNS[edge], () => (ARROWS[look] ?? ARROWS.chevron)(cr));
}
