// SPDX-License-Identifier: GPL-2.0-or-later
//
// Large looks for an analogue clock on the desktop (see desktopClocks.js). Each draws {time: a Date, seconds: with a
// hand for them}.

import {drawHands} from './analogLooks.js';
import {Looks} from './pen.js';

const WHITE = '#ffffff', TURN = 2 * Math.PI;
const way = (turn, far) => [Math.sin(turn * TURN) * far, -Math.cos(turn * TURN) * far];

/** A dial of radius 1 with its hands, round (x, y). numbers: every so many hours; more: is drawn under the hands */
function dial(p, now, x, y, r, {face, ink, hands = ink, numbers = 0, font, more}) {
    p.at(x, y, {size: r}, () => {
        p.disc(0, 0, 1, face);
        more?.();
        for (let i = 1; i <= 12; i++) {
            if (numbers && i % numbers === 0) {
                const [dx, dy] = way(i / 12, 0.78);
                p.text(i, dx - 0.15, dy - 0.11, 0.3, 0.22, ink, {like: '8', font});
            } else {
                p.line([way(i / 12, 0.84), way(i / 12, 0.92)], 0.035, ink);
            }
        }
        drawHands(p, hands, now, ink);
    });
}

const hourTurn = time => (time.getHours() % 12 + time.getMinutes() / 60) / 12;
const minuteTurn = time => time.getMinutes() / 60;
/** To and fro, a little further each time it is drawn. */
const sway = (p, time) => p.time ? 0.03 * p.sway(2) : (time.getSeconds() + time.getMinutes()) % 2 ? 0.02 : -0.02;

export const DESKTOP_DIALS = new Looks({
    /** Rays of brass, as over a fireplace in the fifties. */
    sunburst: {
        size: 3,
        draw(p, now) {
            for (let i = 0; i < 24; i++) {
                p.at(0.5, 0.5, {turn: i / 24}, () => {
                    const far = (i % 2 ? 0.4 : 0.48) - (p.time && 0.03 * (1 + p.sway(3, -i / 12))); // a wave goes round
                    p.shape([[-0.012, -0.2], [0.012, -0.2], [0.004, -far], [-0.004, -far]],
                        i % 2 ? '#c9914a' : '#f0c878');
                    p.disc(0, -far, i % 2 ? 0.012 : 0.02, i % 2 ? '#7a4a22' : '#ffe2a0');
                });
            }
            dial(p, now, 0.5, 0.5, 0.25, {face: ['#fffaf0', '#f0e2c4'], ink: '#4a3018', numbers: 3});
            p.disc(0.5, 0.5, 0.25, '#b5792f', {line: 0.018});
        },
    },
    cuckoo: {
        aspect: 0.8, size: 3.4,
        draw(p, now) {
            for (const [x, y] of [[0.3, 0.88], [0.5, 0.8]]) {
                p.line([[x, 0.6], [x, y]], 0.008, '#c9a05c');
                p.oval(x, y + 0.045, 0.026, 0.055, ['#8a5a2b', '#5e3a1c']);
            }
            p.at(0.4, 0.62, {turn: sway(p, now.time)}, () => {
                p.line([[0, 0], [0, 0.24]], 0.01, '#c9a05c');
                p.disc(0, 0.27, 0.045, ['#ffe08a', '#c98a1a']);
            });
            p.box(0.12, 0.27, 0.56, 0.38, 0.02, ['#a8692f', '#6f411a']);
            p.shape([[0.02, 0.32], [0.4, 0.04], [0.78, 0.32], [0.72, 0.36], [0.4, 0.12], [0.08, 0.36]], '#4f8f4a');
            p.shape([[0.13, 0.31], [0.4, 0.12], [0.67, 0.31]], '#8f5626');
            for (const [x, y, turn] of [[0.08, 0.3, -0.1], [0.72, 0.3, 0.1], [0.4, 0.06, 0], [0.24, 0.17, -0.09],
                [0.56, 0.17, 0.09]])
                p.oval(x, y, 0.028, 0.05, '#6fbf5c', {turn});
            p.box(0.34, 0.18, 0.12, 0.12, [0.06, 0.06, 0, 0], '#2b1808');
            if (p.time ? p.now(8, 2.4) : now.time.getMinutes() < 5) { // cuckoo!
                p.cr.save();
                p.cr.translate(0, -0.012 * Math.abs(p.sway(0.8)));
                p.disc(0.4, 0.245, 0.035, '#5cb8ff');
                p.shape([[0.43, 0.235], [0.475, 0.25], [0.43, 0.262]], '#ffb52e');
                p.disc(0.412, 0.237, 0.007, '#23262e');
                p.cr.restore();
            } else {
                p.line([[0.4, 0.19], [0.4, 0.3]], 0.006, '#a8692f');
                p.heart(0.4, 0.245, 0.05, '#c9543a');
            }
            dial(p, now, 0.4, 0.47, 0.15, {face: '#fff3d9', ink: '#5e3a1c', numbers: 3});
            for (const x of [0.17, 0.63])
                p.round(5, 0.02).forEach(([dx, dy]) => p.disc(x + dx, 0.58 + dy, 0.014, '#ff8fa3'));
        },
    },
    grandfather: {
        aspect: 0.4, size: 4.8,
        draw(p, now) {
            p.path('M0.04 0.09 Q0.1 0.09 0.13 0.03 Q0.2 0 0.27 0.03 Q0.3 0.09 0.36 0.09 L0.36 0.13 L0.04 0.13 Z',
                ['#a8652a', '#7a4216']);
            p.disc(0.2, 0.035, 0.02, '#ffd98a');
            p.box(0.05, 0.12, 0.3, 0.26, 0.01, ['#9a5a24', '#74400f']);
            p.box(0.08, 0.38, 0.24, 0.42, 0, ['#8a4f1c', '#6b3a10']);
            p.box(0.03, 0.79, 0.34, 0.17, 0.01, ['#9a5a24', '#6b3a10']);
            p.box(0.015, 0.95, 0.37, 0.04, 0.01, '#5e3210');
            p.box(0.08, 0.83, 0.24, 0.09, 0.008, '#b87634', {line: 0.006});
            p.box(0.11, 0.41, 0.18, 0.36, [0.09, 0.09, 0.01, 0.01], '#24140a');
            p.at(0.2, 0.42, {turn: sway(p, now.time) * 0.8}, () => {
                p.line([[0, 0], [0, 0.26]], 0.006, '#ffd98a');
                p.disc(0, 0.28, 0.036, ['#fff0b0', '#d9982b']);
            });
            p.box(0.11, 0.41, 0.18, 0.36, [0.09, 0.09, 0.01, 0.01], '#d9a05c', {line: 0.006});
            dial(p, now, 0.2, 0.25, 0.115, {face: ['#fffaf0', '#efe0bd'], ink: '#4a2a10', numbers: 3});
            p.disc(0.2, 0.25, 0.117, '#e8b85c', {line: 0.01});
        },
    },
    tower: {
        aspect: 0.44, size: 4.8,
        draw(p, now) {
            p.stream(4, 6, (at, strong, i) => { // birds round the tower
                const x = i % 2 ? 0.44 - at * 0.44 : at * 0.44;
                const y = 0.07 + i * 0.035 + 0.012 * p.sway(1.3, i / 4);
                const up = 0.008 * p.sway(0.5, i / 3);
                p.line([[x - 0.018, y - up], [x, y], [x + 0.018, y - up]], 0.006, '#e8ecf5', {alpha: strong});
            });
            p.shape([[0.22, 0], [0.34, 0.2], [0.1, 0.2]], ['#5a7a8f', '#38546a']);
            p.line([[0.22, 0.03], [0.22, 0.01]], 0.012, '#ffd15c');
            p.box(0.1, 0.19, 0.24, 0.05, 0, '#d9b878');
            for (let i = 0; i < 4; i++)
                p.box(0.125 + i * 0.052, 0.2, 0.026, 0.04, [0.013, 0.013, 0, 0], '#5e4a2a');
            p.box(0.05, 0.24, 0.34, 0.31, 0.005, ['#ecd09a', '#c9a566']);
            for (const x of [0.05, 0.36])
                p.shape([[x, 0.24], [x + 0.03, 0.24], [x + 0.015, 0.17]], '#c9a566');
            p.box(0.08, 0.55, 0.28, 0.45, 0, ['#dcbc80', '#b08c50']);
            for (let row = 0; row < 4; row++) {
                for (let i = 0; i < 4; i++)
                    p.box(0.11 + i * 0.062, 0.58 + row * 0.105, 0.034, 0.075, [0.017, 0.017, 0, 0],
                        (row + i + (p.time && Math.floor(p.time / 2.5 + (row * 4 + i) * 0.31))) % 3
                            ? '#6b5630'
                            : '#ffd76b');
            }
            p.box(0.04, 0.545, 0.36, 0.02, 0, '#8f6f3a');
            dial(p, now, 0.22, 0.395, 0.13, {face: ['#fffdf2', '#ffeec0'], ink: '#2b2f3a', numbers: 3});
            p.disc(0.22, 0.395, 0.133, '#3f5c74', {line: 0.012});
        },
    },
    /** Its eyes and its tail tell that it runs. */
    tomcat: {
        aspect: 0.56, size: 4,
        draw(p, now) {
            const side = p.time ? p.sway(2) : sway(p, now.time) > 0 ? 1 : -1;
            p.path(`M0.28 0.7 C${0.28 + side * 0.02} 0.82 ${0.28 + side * 0.17} 0.8 ${0.28 + side * 0.14} 0.94`,
                '#454a6b', {line: 0.045});
            for (const s of [-1, 1])
                p.shape([[0.28 + s * 0.16, 0.02], [0.28 + s * 0.17, 0.17], [0.28 + s * 0.04, 0.09]], '#454a6b');
            p.oval(0.28, 0.17, 0.18, 0.13, ['#5a6088', '#454a6b']);
            p.path('M0.16 0.32 C-0.02 0.44 0.02 0.74 0.28 0.74 C0.54 0.74 0.58 0.44 0.4 0.32 Z',
                ['#5a6088', '#343852']);
            for (const x of [0.2, 0.36]) {
                p.oval(x, 0.16, 0.055, 0.045, WHITE);
                p.oval(x + side * 0.025, 0.16, 0.015, 0.036, '#1f2230');
            }
            p.shape([[0.262, 0.205], [0.298, 0.205], [0.28, 0.222]], '#ff8fa3');
            p.path('M0.2 0.22 Q0.24 0.26 0.28 0.225 Q0.32 0.26 0.36 0.22', WHITE, {line: 0.01});
            for (const s of [-1, 1])
                p.shape([[0.28, 0.325], [0.28 + s * 0.09, 0.29], [0.28 + s * 0.09, 0.36]], '#ff5a6b');
            p.disc(0.28, 0.325, 0.02, '#d9314a');
            dial(p, now, 0.28, 0.54, 0.165, {face: WHITE, ink: '#1f2230', hands: '#d9314a', numbers: 3});
        },
    },
    pocketwatch: {
        aspect: 0.8, size: 2.9,
        draw(p, now) {
            for (let i = 0; i < 7; i++)
                p.oval(0.43 + i * 0.05, 0.05 - Math.sin(i / 6 * Math.PI) * 0.025, 0.028, 0.016, '#e8b85c',
                    {line: 0.01, turn: i % 2 ? 0.1 : -0.05});
            p.disc(0.4, 0.11, 0.055, '#e8b85c', {line: 0.02});
            p.box(0.365, 0.14, 0.07, 0.07, 0.015, ['#ffe9ae', '#c98a1a']);
            p.disc(0.4, 0.59, 0.39, ['#ffe9ae', '#b87a1a']);
            p.disc(0.4, 0.59, 0.36, '#d9a13f', {line: 0.012});
            if (p.time)
                p.arc(0.4, 0.59, 0.372, p.goes(4), p.goes(4) + 0.12, 0.03, '#fffbe6', {alpha: 0.85});
            dial(p, now, 0.4, 0.59, 0.335,
                {face: ['#fffdf5', '#f3e8cf'], ink: '#3a2a18', numbers: 1, font: 'Serif', more: () => {
                    p.disc(0, 0.4, 0.2, '#e8d9b4');
                    p.disc(0, 0.4, 0.2, '#a87a3a', {line: 0.015});
                    const [dx, dy] = way(p.time ? p.goes(60) : now.time.getSeconds() / 60, 0.15);
                    p.line([[0, 0.4], [dx, 0.4 + dy]], 0.02, '#3a2a18');
                }});
        },
    },
    alarm: {
        aspect: 0.95, size: 2.7,
        draw(p, now) {
            for (const side of [-1, 1]) {
                p.line([[0.475 + side * 0.22, 0.84], [0.475 + side * 0.3, 0.97]], 0.05, '#3a3f4b');
                p.at(0.475 + side * 0.24, 0.17, {turn: side * 0.1 + (p.now(5, 1.1) && 0.02 * Math.sin(p.time * 50))},
                    () => {
                        p.path('M-0.15 0.07 C-0.15 -0.13 0.15 -0.13 0.15 0.07 Z', ['#fff0b0', '#d9982b']);
                        p.line([[0, 0.06], [0, 0.13]], 0.03, '#8d99ab');
                    });
            }
            p.box(0.455 + (p.now(5, 1.1) && 0.07 * Math.sin(p.time * 40)), 0.1, 0.04, 0.12, 0.01, '#8d99ab');
            p.box(0.41, 0.05, 0.13, 0.07, 0.02, '#c9d0dc');
            p.disc(0.475, 0.57, 0.38, ['#ff7d7a', '#d63d4a']);
            dial(p, now, 0.475, 0.57, 0.31,
                {face: ['#ffffff', '#f3ecdf'], ink: '#33363f', numbers: 1, more: () => p.face(0, 0.42, 0.5)});
        },
    },
    /** It goes round once in an hour, and the hours are lights. */
    ferriswheel: {
        size: 3.4,
        draw(p, now) {
            const [x, y, r] = [0.5, 0.45, 0.33];
            const minute = minuteTurn(now.time) + p.goes(24);
            const hour = now.time.getHours() % 12;
            for (const side of [-1, 1])
                p.line([[x, y], [x + side * 0.24, 0.96]], 0.03, ['#e8ecf5', '#8d99ab']);
            p.box(0.16, 0.94, 0.68, 0.045, 0.02, '#5d6a7e');
            for (const far of [r, r * 0.9])
                p.disc(x, y, far, '#ff7d92', {line: 0.012});
            for (let i = 0; i < 12; i++) {
                const [dx, dy] = way(i / 12 + minute, r);
                p.line([[x, y], [x + dx, y + dy]], 0.006, '#e8ecf5', {alpha: 0.8});
            }
            for (let i = 0; i < 12; i++) {
                const [dx, dy] = way(i / 12, r * 0.72);
                const lit = i === hour;
                const runs = p.time && Math.floor(p.goes(3) * 12) === i;
                if (lit)
                    p.glow(x + dx, y + dy, 0.09, '#ffe066', 0.9);
                p.disc(x + dx, y + dy, lit ? 0.026 : runs ? 0.02 : 0.012, lit || runs ? '#ffe066' : WHITE);
            }
            for (let i = 0; i < 12; i++) {
                const [dx, dy] = way(i / 12 + minute, r);
                const c = ['#ffb52e', '#4a9dff', '#4fc97f', '#a06bff'][i % 4];
                p.path(`M${x + dx - 0.045} ${y + dy + 0.03} Q${x + dx} ${y + dy - 0.03} ${x + dx + 0.045} ${y + dy + 0.03} Z`,
                    i
                        ? c
                        : WHITE);
                p.box(x + dx - 0.04, y + dy + 0.045, 0.08, 0.035, [0, 0, 0.018, 0.018], i ? c : '#ff3f5f');
            }
            p.disc(x, y, 0.115, ['#fff6e2', '#ffdfae']);
            const minutes = `${now.time.getMinutes()}`.padStart(2, '0');
            p.text(`${hour || 12}:${minutes}`, x - 0.09, y - 0.035, 0.18, 0.07, '#8f1b33', {like: '12:08'});
        },
    },
    /** The hour is the inner planet, the minute the outer one. */
    orrery: {
        size: 3,
        draw(p, now) {
            p.disc(0.5, 0.5, 0.49, ['#0f1338', '#2b1c56']);
            for (let i = 0; i < 40; i++) {
                const [dx, dy] = way(i * 0.382, 0.46 * Math.sqrt((i * 0.618) % 1));
                p.disc(0.5 + dx, 0.5 + dy, 0.003 + i % 3 * 0.0015, WHITE, {alpha: 0.75 * p.pulse(2.4, i * 0.29, 0.2)});
            }
            for (const r of [0.22, 0.375])
                p.disc(0.5, 0.5, r, '#a9b4ff', {line: 0.004, alpha: 0.6});
            for (let i = 0; i < 12; i++) {
                const [dx, dy] = way(i / 12, 0.45);
                p.star(0.5 + dx, 0.5 + dy, i % 3 ? 0.012 : 0.026, '#ffe9a8');
            }
            p.glow(0.5, 0.5, 0.24, '#ffb52e', 0.75);
            p.disc(0.5, 0.5, 0.085, ['#fff0a0', '#ff9f2b']);
            p.face(0.5, 0.5, 0.11);
            const [hx, hy] = way(hourTurn(now.time), 0.22);
            const [mx, my] = way(minuteTurn(now.time), 0.375);
            p.disc(0.5 + hx, 0.5 + hy, 0.052, ['#ff9a7a', '#c9432f']);
            p.oval(0.5 + hx, 0.5 + hy, 0.08, 0.02 + 0.006 * p.sway(3), '#ffd9a0',
                {line: 0.009, turn: -0.05 + 0.02 * p.sway(4)});
            if (p.time) { // its moon
                const [ax, ay] = way(p.goes(3), 0.062);
                p.disc(0.5 + mx + ax, 0.5 + my + ay, 0.011, '#e8ecf5');
            }
            p.disc(0.5 + mx, 0.5 + my, 0.04, ['#7fdcff', '#2f6fd9']);
            p.oval(0.5 + mx + 0.006, 0.5 + my - 0.01, 0.02, 0.011, '#6fd98f');
            if (now.seconds) {
                const [sx, sy] = way(now.time.getSeconds() / 60, 0.3);
                p.disc(0.5 + sx, 0.5 + sy, 0.014, WHITE);
            }
        },
    },
    /** A whole day in one turn: the sun is where the day is. */
    daydial: {
        size: 2.9,
        draw(p, now) {
            const day = (now.time.getHours() * 60 + now.time.getMinutes()) / 1440;
            const dark = day < 0.27 || day > 0.8;
            p.disc(0.5, 0.5, 0.48, ['#2c3e74', '#141b3f']);
            p.slice(0.5, 0.5, 0.48, -0.25, 0.25, ['#8fd3ff', '#ffe0a8']);
            for (const [x, y] of [[0.3, 0.7], [0.42, 0.86], [0.62, 0.8], [0.74, 0.66], [0.55, 0.66]])
                p.star(x, y, (p.time ? 0.022 : 0.014) * p.pulse(1.9, x * 3, 0.3), '#ffe9a8');
            for (const [x, y, r] of [[0.28, 0.3, 0.035], [0.33, 0.28, 0.045], [0.38, 0.3, 0.033], [0.68, 0.36, 0.03],
                [0.72, 0.345, 0.036]])
                p.disc(x + 0.035 * p.sway(7), y, r, WHITE, {alpha: 0.9});
            for (let i = 0; i < 24; i += 3) {
                const [dx, dy] = way(i / 24 + 0.5, 0.425);
                p.text(i, 0.46 + dx, 0.478 + dy, 0.08, 0.045, i > 6 && i < 18 ? '#274b78' : '#dfe6ff', {like: '18'});
            }
            const [dx, dy] = way(day + 0.5, 0.32), colour = dark ? '#dfe6ff' : '#ffc93d';
            p.line([[0.5, 0.5], [0.5 + dx * 0.78, 0.5 + dy * 0.78]], 0.012, WHITE);
            p.glow(0.5 + dx, 0.5 + dy, 0.13, colour, 0.7);
            p.disc(0.5 + dx, 0.5 + dy, 0.06, colour);
            p.face(0.5 + dx, 0.5 + dy, 0.075, {asleep: dark, blush: null});
            p.disc(0.5, 0.5, 0.15, WHITE);
            const minutes = `${now.time.getMinutes()}`.padStart(2, '0');
            p.text(`${now.time.getHours()}:${minutes}`, 0.38, 0.455, 0.24, 0.09, '#274b78', {like: '18:08'});
            p.disc(0.5, 0.5, 0.48, '#e8b85c', {line: 0.02});
        },
    },
}).rocking({alarm: {turn: 0.005, seconds: 1}});
