// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a toy of the pet moves: it falls, bounces, rolls, and falls off a window's edge. All in px of the screen;
// px: of the screen for one of the drawing. What it can lie on is as in petGround.js.

const FALLS = 620; // px of the drawing a second, each second
const [BOUNCE, SLIDES, SLOWS] = [0.52, 0.8, 85]; // up again after a fall; on along the ground; slower each second
const FASTEST = 620; // px of the drawing a second
const REST = 45; // px of the drawing a second: a slower fall doesn't bounce
const NEAR = 3;
const BESIDE = 18; // px of the drawing: it gets so much nearer than the pet's middle to a wall

const limit = (n, most) => Math.min(most, Math.max(-most, n));

/** The lowest there is, as far as the walls beside it. */
function floorOf(surfaces, x, px) {
    const ground = surfaces.filter(({rect, part}) => !rect && !part), y = Math.max(...ground.map(s => s.y));
    const far = ({left, right}) => Math.max(left - x, x - right);
    const [floor] = ground.filter(s => s.y === y).sort((a, b) => far(a) - far(b));
    return {...floor, left: floor.left - BESIDE * px, right: floor.right + BESIDE * px};
}

const holding = (surfaces, x, y) =>
    surfaces.find(s => x >= s.left && x <= s.right && Math.abs(s.y - y) <= NEAR) ?? null;

/** Whether nothing happens to it until someone moves it. */
export const isStill = ({x, y, vx, vy}, surfaces, px) => {
    const floor = floorOf(surfaces, x, px), on = holding([floor, ...surfaces], x, y);
    return !vx && !vy && on?.y === y;
};

/** toy: {x, y, vx, vy, half, angle}, which this changes; surfaces: of its display; seconds: since the last time */
export function move(toy, seconds, surfaces, display, px) {
    const floor = floorOf(surfaces, toy.x, px), all = [floor, ...surfaces], fromX = toy.x;
    toy.vx = limit(toy.vx, FASTEST * px);
    toy.vy = limit(toy.vy, FASTEST * px);
    const on = toy.vy >= 0 ? holding(all, toy.x, toy.y) : null;
    if (on && toy.vy === 0) {
        toy.y = on.y;
        const slower = SLOWS * px * seconds;
        toy.vx = Math.abs(toy.vx) <= slower ? 0 : toy.vx - Math.sign(toy.vx) * slower;
        toy.x += toy.vx * seconds;
    } else {
        toy.vy += FALLS * px * seconds;
        toy.x += toy.vx * seconds;
        const y = toy.y + toy.vy * seconds;
        const met = toy.vy > 0 ? all.filter(s => toy.x >= s.left && toy.x <= s.right && s.y >= toy.y - NEAR && s.y <= y)
            .sort((a, b) => a.y - b.y)[0] ?? (y >= floor.y ? floor : null) : null;
        toy.y = met ? met.y : y;
        if (met) {
            toy.vy = toy.vy > REST * px ? -toy.vy * BOUNCE : 0;
            toy.vx *= SLIDES;
        }
    }
    const inside = toy.half * px;
    let [left, right] = [display.x + inside, display.x + display.width - inside];
    if (toy.y >= floor.y - NEAR) // the dock is beside it
        [left, right] = [Math.max(left, floor.left + inside), Math.min(right, floor.right - inside)];
    if (toy.x < left || toy.x > right) {
        toy.vx = Math.abs(toy.vx) * BOUNCE * (toy.x < left ? 1 : -1);
        toy.x = Math.min(right, Math.max(left, toy.x));
    }
    toy.angle += (toy.x - fromX) / inside;
}
