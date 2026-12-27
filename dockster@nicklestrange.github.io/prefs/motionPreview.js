// SPDX-License-Identifier: GPL-2.0-or-later
//
// Moving pictures beside the settings for how icons move and how running apps are marked: the dock's own effects and
// marks (shared/iconEffects.js, shared/indicatorLooks.js), on a made-up icon. They only move while they are on screen.

import Cairo from 'cairo';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {parseColour} from '../shared/colours.js';
import {hoverEffect, launchEffect, poseOf} from '../shared/iconEffects.js';
import {ARRIVAL_S, arrivalPose, iconPose, markPose, STILL} from '../shared/iconMotions.js';
import {drawnLook, drawSimple} from '../shared/indicatorLooks.js';
import {drawGradient} from '../shared/gradients.js';
import {chosenFor, EASES, HERE, panelMotion} from '../shared/panelMotions.js';
import {roundedBox} from '../shared/shapes.js';
import {poseAt, spreadNamed} from '../shared/stackSpread.js';

const WIDTH = 96, HEIGHT = 84, ICON = 36; // px
const BLUE = [53, 132, 228], WHITE = [255, 255, 255];
const PAUSE_S = 0.7, ROUNDS = 2; // of a start
const ON_S = 1.7, HOVER_S = 2.7; // the pointer is on it for so long, in each round
const STACK_ICON = 24, STACK_REST_S = 0.9;
const LIT_S = 2; // in use, and as long not
const {PI, sin, cos, min, max} = Math;

/** One wide, its middle at 0, 0. */
function drawIcon(cr, isGrey = false) {
    const fill = new Cairo.LinearGradient(0, -0.5, 0, 0.5);
    const [top, bottom] = isGrey ? [[0.72, 0.72, 0.74], [0.45, 0.45, 0.47]] : [[0.45, 0.72, 1], [0.13, 0.4, 0.85]];
    fill.addColorStopRGBA(0, ...top, 1);
    fill.addColorStopRGBA(1, ...bottom, 1);
    roundedBox(cr, -0.46, -0.46, 0.92, 0.92, 0.2);
    cr.setSource(fill);
    cr.fill();
    roundedBox(cr, -0.24, -0.22, 0.48, 0.44, 0.07);
    cr.setSourceRGBA(1, 1, 1, 0.95);
    cr.fill();
    cr.rectangle(-0.24, -0.1, 0.48, 0.045);
    cr.setSourceRGBA(...bottom, 1);
    cr.fill();
}

const only = (cr, x, y, w, h, draw) => {
    cr.save();
    cr.rectangle(x, y, w, h);
    cr.clip();
    draw();
    cr.restore();
};

function drawPosed(cr, pose) {
    const pivot = {base: 0.5, top: -0.5, middle: 0}[pose.from];
    const [back, sideways] = pose.tilt ?? [0, 0];
    cr.save();
    cr.translate(pose.along + pose.x, pose.y - pose.out + pivot);
    cr.rotate(pose.turn * PI / 180);
    const lean = angle => cos(2 * angle * PI / 180); // (twice as much: here it can't come nearer on one side)
    cr.scale(pose.wide * lean(sideways), pose.tall * lean(back));
    cr.translate(0, -pivot);
    if (pose.spread) {
        for (const [x, y] of [[-0.5, -0.5], [0, -0.5], [-0.5, 0], [0, 0]]) {
            const angle = Math.atan2(y + 0.25, x + 0.25) + pose.spread * 1.3;
            cr.save();
            cr.translate(cos(angle) * pose.spread * 0.5, sin(angle) * pose.spread * 0.5);
            only(cr, x, y, 0.5, 0.5, () => drawIcon(cr));
            cr.restore();
        }
    } else {
        cr.pushGroup();
        drawIcon(cr);
        if (pose.grey)
            only(cr, -0.5, -0.5, 1, 1 - pose.fill, () => drawIcon(cr, true));
        const light = (alpha, x, w) => {
            roundedBox(cr, -0.46, -0.46, 0.92, 0.92, 0.2);
            cr.clip();
            cr.rectangle(x, -0.5, w, 1);
            cr.setSourceRGBA(1, 1, 1, alpha);
            cr.fill();
        };
        if (pose.bright)
            light(pose.bright, -0.5, 1);
        if (pose.glint !== null)
            light(0.6, pose.glint - 0.62, 0.24);
        cr.popGroupToSource();
        cr.paintWithAlpha(pose.alpha);
    }
    cr.restore();
    if (pose.mirror) {
        only(cr, -0.5, 0.5 - pose.out, 1, 0.3, () => {
            cr.translate(0, 1 - 2 * pose.out);
            cr.scale(pose.wide, -pose.tall);
            cr.pushGroup();
            drawIcon(cr);
            cr.popGroupToSource();
            cr.paintWithAlpha(0.35 * pose.mirror);
        });
    }
}

/** An icon with an effect, its middle at x, y. */
function drawEffect(cr, effect, now, x, y) {
    const button = ICON + 12;
    if (effect?.ground) {
        cr.save();
        cr.translate(x - button / 2 - (now.glide ?? 0) * button, y - button / 2);
        effect.ground(cr, button, button, now);
        cr.restore();
    }
    cr.save();
    cr.translate(x, y);
    cr.scale(ICON, ICON);
    if (!effect) {
        drawIcon(cr);
    } else {
        effect.under?.(cr, now);
        drawPosed(cr, poseOf(effect, now));
        effect.over?.(cr, now);
    }
    cr.restore();
}

const smooth = v => min(1, max(0, v)) ** 2 * (3 - 2 * min(1, max(0, v)));
const NOW = {at: [0, 0], colour: BLUE, ink: WHITE, round: 0, p: 0, on: 1};

function drawLaunch(cr, name, t) {
    const effect = launchEffect(name);
    if (!effect) {
        drawEffect(cr, null, NOW, WIDTH / 2, HEIGHT * 0.6);
        return;
    }
    const busy = effect.period * ROUNDS;
    const last = effect.finale ?? 0;
    const since = t % (busy + last + PAUSE_S);
    const isBusy = since < busy;
    const on = effect.rests ? 1 : smooth(min(since, busy - since) / 0.2);
    const now = {...NOW, t: since, p: since / effect.period % 1, round: Math.floor(t / effect.period), on};
    if (isBusy)
        drawEffect(cr, effect, now, WIDTH / 2, HEIGHT * 0.6);
    else if (since < busy + last)
        drawEffect(cr, effect, {...now, p: 0, f: (since - busy) / last}, WIDTH / 2, HEIGHT * 0.6);
    else
        drawEffect(cr, null, NOW, WIDTH / 2, HEIGHT * 0.6);
}

function drawHover(cr, name, t) {
    const effect = hoverEffect(name);
    const since = t % HOVER_S;
    const comes = effect?.comes ?? 0.16;
    const on = smooth(min(since / comes, (ON_S - since) / comes));
    const now = {
        ...NOW,
        t: since,
        on,
        at: [0.42 * sin(since * 4.5 - 1.2), 0.3 * cos(since * 3.1)],
        glide: effect?.glides ? 1 - smooth(since / 0.35) : 0,
    };
    if (!effect) {
        roundedBox(cr, WIDTH / 2 - 24, HEIGHT / 2 - 24, 48, 48, 6);
        cr.setSourceRGBA(1, 1, 1, since < ON_S ? 0.13 : 0);
        cr.fill();
    }
    if (effect?.dims) { // what it does is to the others
        for (const x of [-0.2, 1.2]) {
            cr.pushGroup();
            drawEffect(cr, null, NOW, WIDTH * x + (x < 0 ? 20 : -20), HEIGHT / 2);
            cr.popGroupToSource();
            cr.paintWithAlpha(1 - effect.dims * on);
        }
    }
    drawEffect(cr, on > 0 ? effect : null, now, WIDTH / 2, HEIGHT / 2);
}

function drawIndicator(cr, name, t, colours) {
    const look = drawnLook(name);
    const since = t % (2 * LIT_S);
    const lit = smooth(min(since, LIT_S - since) / 0.22);
    const now = {
        count: 2,
        on: since < LIT_S ? 0 : -1,
        lit,
        colours,
        t,
        at: [60 * sin(t * 1.7), 40 * cos(t * 1.1)],
        ink: WHITE,
    };
    const size = 44;
    const x = (WIDTH - size) / 2;
    const y = 14;
    const icon = () => {
        cr.save();
        cr.translate(WIDTH / 2, y + size / 2);
        cr.scale(size, size);
        drawIcon(cr);
        cr.restore();
    };
    const mark = () => {
        cr.save();
        cr.translate(x, y + size);
        if (!look) {
            drawSimple(cr, name, size, now);
        } else if (look.around) {
            cr.translate(-4, -size - 4);
            look.draw(cr, size + 8, size + 8, now);
        } else {
            cr.translate(0, 4);
            look.draw(cr, size, look.high, now);
        }
        cr.restore();
    };
    const isBehind = look ? look.around && !look.over : ['highlight', 'glow', 'outline'].includes(name);
    (isBehind ? [mark, icon] : [icon, mark]).forEach(draw => draw());
}

/** draw(cr, t): t in seconds; keys: of the settings it shows; still: the moment that says most, if nothing moves. */
function moving(settings, keys, draw, still) {
    const area = new Gtk.DrawingArea({
        content_width: WIDTH,
        content_height: HEIGHT,
        valign: Gtk.Align.CENTER,
        margin_top: 6,
        margin_bottom: 6,
    });
    const gtk = Gtk.Settings.get_default(), now = () => GLib.get_monotonic_time() / 1e6;
    let since = now(), id = 0;
    area.set_draw_func((_a, cr, w, h) => {
        roundedBox(cr, 0, 0, w, h, 10);
        cr.clip();
        cr.setSourceRGB(0.12, 0.12, 0.13);
        cr.paint();
        draw(cr, id ? now() - since : still);
        cr.$dispose();
    });
    const start = () => {
        if (!id && gtk.gtk_enable_animations) {
            id = area.add_tick_callback(() => {
                area.queue_draw();
                return GLib.SOURCE_CONTINUE;
            });
        }
    };
    area.connect('map', start);
    area.connect('unmap', () => {
        if (id)
            area.remove_tick_callback(id);
        id = 0;
    });
    keys.forEach(key => settings.connect(`changed::${key}`, () => {
        since = now();
        area.queue_draw();
    }));
    return area;
}

export const launchPreview = settings =>
    moving(settings, ['launch-effect'], (cr, t) => drawLaunch(cr, settings.get_string('launch-effect'), t), 0.4);

/** A stack of three: it splits into a row, and becomes a stack again. */
function drawSpread(cr, name, t) {
    const spread = spreadNamed(name), way = spread.ms / 1000, since = t % (2 * (way + STACK_REST_S));
    const p = since < way + STACK_REST_S ? min(1, since / way) : max(0, 1 - (since - way - STACK_REST_S) / way);
    const step = STACK_ICON + 3, bottom = HEIGHT * 0.74, above = HEIGHT * 0.28;
    const icon = (x, y, {out = 0, turn = 0, size = 1, wide = 1, alpha = 1} = {}) => {
        cr.save();
        cr.translate(x, y - out * STACK_ICON);
        cr.rotate(turn * 2 * PI);
        cr.scale(STACK_ICON * size * wide || 0.01, STACK_ICON * size || 0.01);
        cr.pushGroup();
        drawIcon(cr);
        cr.popGroupToSource();
        cr.paintWithAlpha(alpha);
        cr.restore();
    };
    icon(WIDTH / 2 + 5, bottom, {out: 0.22, size: 0.9, alpha: 0.5});
    icon(WIDTH / 2 + 2.5, bottom, {out: 0.11, size: 0.95, alpha: 0.75});
    icon(WIDTH / 2, bottom);
    for (const i of [0, 1, 2]) {
        const pose = poseAt(spread, p, i, 3);
        icon(WIDTH / 2 + (i - 1) * step * (1 - pose.back), above + (bottom - above) * pose.back, pose);
    }
}

export const spreadPreview = settings =>
    moving(settings, ['stack-spread-effect'],
        (cr, t) => drawSpread(cr, settings.get_string('stack-spread-effect'), t), 1);

const MARK = 8, ARRIVAL_REST_S = 1.6; // px; seconds

function posed(cr, x, y, size, {out, along, wide, tall, turn, alpha}, draw) {
    cr.save();
    cr.translate(x + along * size, y + out * size);
    cr.rotate(turn * PI / 180);
    cr.scale(size * wide || 0.01, size * tall || 0.01);
    cr.pushGroup();
    draw();
    cr.popGroupToSource();
    cr.paintWithAlpha(max(0, min(1, alpha)));
    cr.restore();
}

/** Two apps side by side, as some go one after the other. */
export const iconMotionPreview = settings => moving(settings, ['icon-motion'], (cr, t) => {
    for (const i of [0, 1])
        posed(cr, WIDTH * (0.28 + i * 0.44), HEIGHT / 2, ICON * 0.9,
            iconPose(settings.get_string('icon-motion'), t, i / 30) ?? STILL, () => drawIcon(cr));
}, 0);

/** An app with three windows. pose(t, i): of each of its marks */
const marksMoving = (settings, key, pose, still) => moving(settings, [key], (cr, t) => {
    posed(cr, WIDTH / 2, HEIGHT * 0.4, ICON, STILL, () => drawIcon(cr));
    for (const i of [0, 1, 2]) {
        posed(cr, WIDTH / 2 + (i - 1) * MARK * 1.6, HEIGHT * 0.8, MARK,
            pose(settings.get_string(key), t, i) ?? STILL, () => {
                cr.arc(0, 0, 0.5, 0, 2 * PI);
                cr.setSourceRGB(1, 1, 1);
                cr.fill();
            });
    }
}, still);

export const markMotionPreview = settings =>
    marksMoving(settings, 'indicator-motion', (name, t, i) => markPose(name, t, i * 0.12), 0);

export const arrivalPreview = settings => marksMoving(settings, 'indicator-arrival', (name, t, i) =>
    arrivalPose(name, (t % (ARRIVAL_S + ARRIVAL_REST_S) - i * 0.1) / ARRIVAL_S), ARRIVAL_S * 2);

const PANEL = [58, 44], PANEL_BASE = 66, PANEL_PART = 0.14; // px; what a panel's distances are here
const THEIRS = [54, 54, 58], STAYS_S = 1.3, AWAY_S = 0.6;
const USUAL = {...HERE, out: -20, alpha: 0, ms: 150, ease: 'quad', from: 'edge'}; // much as GNOME does it

/** How panels are painted: {gradient, alpha}. */
function panelPaint(settings) {
    const own = settings.get_string('panels-style');
    const text = (mine, docks) => settings.get_string(own === 'own' ? mine : docks);
    const dockLevel = settings.get_boolean('transparent') ? settings.get_int('transparency') : 0;
    const alpha = 1 - (own === 'dock' ? dockLevel : settings.get_int('panels-transparency')) / 100;
    const style = own === 'theme' ? 'solid' : text('panels-fill', 'dock-fill');
    if (style === 'solid') {
        const colour = own === 'theme' ? THEIRS : parseColour(text('panels-colour', 'dock-colour')) ?? THEIRS;
        return {alpha, gradient: {style: 'linear', angle: 0, colours: [colour, colour]}};
    }
    const colours = settings.get_strv(own === 'own' ? 'panels-gradient-colours' : 'gradient-colours').map(parseColour);
    return {alpha, gradient: {
        style,
        angle: settings.get_int(own === 'own' ? 'panels-gradient-angle' : 'gradient-angle'),
        colours,
    }};
}

/** A panel that comes out of a dock, stays a while and goes. */
function drawPanel(cr, kind, t, settings) {
    const {name, speed} = chosenFor(settings, kind);
    const motion = panelMotion(name) ?? (name === 'gnome' ? USUAL : {
        ...HERE,
        alpha: 0,
        ms: 1,
        ease: 'quad',
        from: 'edge',
    });
    const way = motion.ms / 1000 * 100 / speed, since = t % (way * 1.7 + STAYS_S + AWAY_S);
    const back = (since - way - STAYS_S) / (way * 0.7);
    const p = since < way ? EASES[motion.ease](since / way) : 1 - max(0, min(1, back)) ** 2;
    const at = key => motion[key] + (HERE[key] - motion[key]) * p;
    const [w, h] = PANEL;
    const up = motion.from === 'middle' ? h / 2 : 0;
    cr.save();
    cr.rectangle(0, 0, WIDTH, PANEL_BASE);
    cr.clip();
    cr.translate(WIDTH / 2 + at('along') * PANEL_PART, PANEL_BASE - 4 - at('out') * PANEL_PART - up);
    cr.rotate(at('turn') * PI / 180);
    cr.scale(max(0.01, at('wide')), max(0.01, at('tall') * cos(at('lean') * PI / 180)));
    cr.pushGroup();
    cr.translate(-w / 2, up - h);
    roundedBox(cr, 0, 0, w, h, 6);
    cr.clip();
    const {gradient, alpha} = panelPaint(settings);
    drawGradient(cr, w, h, gradient, alpha);
    cr.setSourceRGBA(1, 1, 1, 0.75);
    for (const [y, long] of [[9, 26], [19, 34], [29, 20]]) {
        cr.arc(10, y, 3, 0, 2 * PI);
        cr.fill();
        cr.rectangle(17, y - 1.5, long, 3);
        cr.fill();
    }
    cr.popGroupToSource();
    cr.paintWithAlpha(max(0, min(1, at('alpha'))));
    cr.restore();
    roundedBox(cr, 16, PANEL_BASE + 2, WIDTH - 32, 12, 4);
    cr.setSourceRGBA(1, 1, 1, 0.25);
    cr.fill();
}

/** kind: 'start-menu', 'panels' or 'menus' */
export const panelPreview = (settings, kind) =>
    moving(settings, [`${kind}-animation`, 'panels-animation', 'panels-speed', 'menus-speed',
        'panels-style', 'panels-colour', 'panels-fill', 'panels-gradient-colours', 'panels-gradient-angle',
        'panels-transparency'], (cr, t) => drawPanel(cr, kind, t, settings), 1);

export const hoverPreview = settings => moving(settings, ['hover-effect'],
    (cr, t) => drawHover(cr, settings.get_string('hover-effect'), t), 0.6);

export function indicatorPreview(settings) {
    const keys = ['indicator-style', 'indicator-colour', 'indicator-custom-colour', 'indicator-gradient-colours'];
    const colours = () => {
        switch (settings.get_string('indicator-colour')) {
        case 'custom':
            return [parseColour(settings.get_string('indicator-custom-colour')) ?? WHITE];
        case 'gradient':
            return settings.get_strv('indicator-gradient-colours').map(parseColour).filter(Boolean);
        case 'app':
        case 'accent':
            return [BLUE];
        default:
            return [WHITE];
        }
    };
    return moving(settings, keys, (cr, t) => drawIndicator(cr, settings.get_string('indicator-style'), t, colours()),
        0.6);
}
