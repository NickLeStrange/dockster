// SPDX-License-Identifier: GPL-2.0-or-later
//
// The looks of the fly-out's button and of the bell, drawn with Cairo: on the dock, and in the settings window. Each is
// drawn round (0, 0) in a box one unit high, in one colour.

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

function bellPath(cr, k = 1) {
    cr.moveTo(-0.23 * k, 0.15 * k);
    cr.curveTo(-0.17 * k, 0.09 * k, -0.165 * k, 0.03 * k, -0.165 * k, -0.05 * k);
    cr.curveTo(-0.165 * k, -0.17 * k, -0.09 * k, -0.235 * k, 0, -0.235 * k);
    cr.curveTo(0.09 * k, -0.235 * k, 0.165 * k, -0.17 * k, 0.165 * k, -0.05 * k);
    cr.curveTo(0.165 * k, 0.03 * k, 0.17 * k, 0.09 * k, 0.23 * k, 0.15 * k);
    cr.closePath();
}

function solidBell(cr, k = 1) {
    bellPath(cr, k);
    cr.fillPreserve();
    stroke(cr, 0.035 * k);
    cr.newSubPath();
    cr.arc(0, 0.215 * k, 0.065 * k, 0, PI);
    cr.closePath();
    cr.fill();
}

const BELLS = {
    line(cr) {
        bellPath(cr);
        stroke(cr, 0.042);
        cr.newSubPath();
        cr.arc(0, 0.205, 0.06, 0.15 * PI, 0.85 * PI);
        stroke(cr, 0.042);
    },
    solid: cr => solidBell(cr),
    tile(cr) {
        roundedBox(cr, -0.36, -0.36, 0.72, 0.72, 0.18);
        cr.fill();
        cut(cr, () => solidBell(cr, 0.88));
    },
    bubble(cr) {
        roundedBox(cr, -0.27, -0.24, 0.54, 0.38, 0.11);
        cr.fill();
        cr.moveTo(-0.13, 0.1);
        cr.lineTo(-0.13, 0.27);
        cr.lineTo(0.05, 0.12);
        cr.closePath();
        cr.fill();
        cut(cr, () => {
            for (const x of [-0.12, 0, 0.12])
                dot(cr, x, -0.05, 0.034);
            cr.fill();
        });
    },
    dot(cr, {waiting}) {
        dot(cr, 0, 0, 0.12);
        if (waiting)
            cr.fill();
        else
            stroke(cr, 0.042);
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

/** state: {waiting, quiet}: there are some; they don't pop up */
export function drawBell(cr, width, height, look, ink, {waiting = false, quiet = false} = {}) {
    draw(cr, width, height, ink, 0, () => {
        (BELLS[look] ?? BELLS.line)(cr, {waiting});
        if (!quiet)
            return;
        const slash = thick => {
            cr.moveTo(-0.24, -0.24);
            cr.lineTo(0.24, 0.24);
            stroke(cr, thick);
        };
        cut(cr, () => slash(0.15));
        if (look !== 'tile')
            slash(0.045);
    });
}
