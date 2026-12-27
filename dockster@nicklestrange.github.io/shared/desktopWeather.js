// SPDX-License-Identifier: GPL-2.0-or-later
//
// Large looks for the weather on the desktop (see desktopClocks.js). Each draws a view (weather.js viewOf).

import {_} from './language.js';
import {degrees} from './weather.js';
import {Looks} from './pen.js';
import {drawSign, palette} from './weatherSigns.js';
import {drawScene, warmth} from './weatherSky.js';

const WHITE = '#ffffff', INK = '#2b3040', LIKE = {like: '28°'};

const sign = (p, view, x, y, size, light = false) =>
    drawSign(p.cr, {...view, time: p.time}, x, y, size, palette(light));
const sky = (p, view, x, y, w, h, r) => p.at(x, y, {}, () => drawScene(p.cr, w, h, {...view, time: p.time}, r));
const isWet = ({kind}) => ['rain', 'showers', 'storm'].includes(kind);
/** At most so many of the hours to come, a few hours apart. */
const later = ({hours}, count, step) => hours.filter((_h, i) => i % step === 0).slice(0, count);
export const highLow = ({high, low}) => `↑${degrees(high)}  ↓${degrees(low)}`;

export function hoursRow(p, view, x, y, w, h, count, step, ink = WHITE, light = false) {
    later(view, count, step).forEach((hour, i) => {
        const at = x + i * w / count, each = w / count;
        p.text(hour.name, at + each * 0.1, y, each * 0.8, h * 0.17, ink, {like: '08:00', weight: 500, alpha: 0.85});
        sign(p, hour, at + each / 2 - h * 0.23, y + h * 0.24, h * 0.46, light);
        p.text(degrees(hour.value), at + each * 0.14, y + h * 0.77, each * 0.72, h * 0.21, ink, LIKE);
    });
}

export const DESKTOP_WEATHER = new Looks({
    /** The sky as it is now, with the hours to come. */
    panorama: {
        aspect: 1.75, size: 2.8,
        draw(p, view) {
            sky(p, view, 0.02, 0.02, 1.71, 0.96, 0.09);
            p.text(view.place, 0.11, 0.08, 0.9, 0.085, WHITE, {left: true, weight: 600, like: 'Londong'});
            p.text(view.temp, 0.1, 0.2, 0.75, 0.24, WHITE, {left: true, weight: 300, ...LIKE});
            p.text(highLow(view), 0.11, 0.48, 0.6, 0.07, WHITE, {left: true, weight: 600, like: '↑28°  ↓28°'});
            p.box(0.07, 0.6, 1.61, 0.34, 0.06, '#0f1c3a', {alpha: 0.35});
            hoursRow(p, view, 0.1, 0.635, 1.55, 0.28, 6, 2);
        },
    },
    /** The days to come, with how warm and how cold each gets. */
    week: {
        aspect: 1.15, size: 3.2,
        draw(p, view, ink) {
            const days = view.days.slice(0, 6);
            const low = Math.min(...days.map(d => d.low));
            const high = Math.max(...days.map(d => d.high), low + 1);
            const row = 0.7 / Math.max(3, days.length);
            p.box(0.02, 0.02, 1.11, 0.96, 0.08, '#0f1220', {alpha: 0.45});
            sign(p, view, 0.07, 0.04, 0.2);
            p.text(view.temp, 0.3, 0.075, 0.3, 0.13, ink, {left: true, ...LIKE});
            p.text(view.place, 0.62, 0.105, 0.44, 0.07, ink, {weight: 500, alpha: 0.85, like: 'Londong'});
            days.forEach((day, i) => {
                const y = 0.25 + i * row;
                const h = Math.min(row, 0.16);
                const to = v => 0.55 + (v - low) / (high - low) * 0.32;
                p.text(day.short, 0.08, y + row / 2 - 0.03, 0.2, 0.06, ink, {left: true, weight: 600, like: 'Wed'});
                sign(p, {...day, day: true}, 0.27, y + row / 2 - h * 0.45, h * 0.9);
                p.text(degrees(day.low), 0.42, y + row / 2 - 0.026, 0.1, 0.052, ink, {alpha: 0.65, ...LIKE});
                p.box(0.54, y + row / 2 - 0.014, 0.34, 0.028, 0.014, ink, {alpha: 0.15});
                const [a, b] = [to(day.low), Math.max(to(day.low) + 0.03, to(day.high))];
                p.line([[a, y + row / 2], [(a + b) / 2, y + row / 2]], 0.028, warmth(day.coldest));
                p.line([[(a + b) / 2, y + row / 2], [b, y + row / 2]], 0.028, warmth(day.warmest));
                p.text(degrees(day.high), 0.94, y + row / 2 - 0.026, 0.12, 0.052, ink, LIKE);
            });
        },
    },
    hours: {
        aspect: 3.6, size: 1.35,
        draw(p, view, ink) {
            p.box(0.02, 0.03, 3.56, 0.94, 0.2, '#0f1220', {alpha: 0.42});
            sign(p, view, 0.1, 0.12, 0.72);
            p.text(view.temp, 0.86, 0.29, 0.52, 0.4, ink, LIKE);
            p.box(1.47, 0.18, 0.012, 0.64, 0, ink, {alpha: 0.3});
            hoursRow(p, view, 1.53, 0.14, 1.98, 0.72, 5, 3, ink);
        },
    },
    /** A little land of its own, that has this weather. */
    island: {
        aspect: 1.1, size: 3,
        draw(p, view) {
            p.path('M0.12 0.64 L0.98 0.64 Q0.88 0.82 0.72 0.86 Q0.66 0.98 0.55 0.97 Q0.46 0.97 0.4 0.85 Q0.2 0.8 0.12 0.64 Z',
                ['#a8743f', '#5e3a1c']);
            p.oval(0.55, 0.64, 0.44, 0.1, view.kind === 'snow' ? ['#ffffff', '#d3e2f5'] : ['#9be27a', '#5cb84a']);
            p.oval(0.74, 0.66, 0.13, 0.032, '#5cbcf0');
            p.line([[0.7 + 0.03 * p.sway(3), 0.66], [0.78 + 0.03 * p.sway(3), 0.66]], 0.007, WHITE,
                {alpha: 0.6 * Math.abs(p.sway(6))});
            p.stream(4, 3.4,
                (at, strong, i) => p.disc(0.5 + 0.02 * p.sway(2, i) + at * 0.05, 0.42 - at * 0.16, 0.012 + at * 0.022,
                    WHITE,
                    {alpha: strong * 0.5}));
            p.box(0.36, 0.5, 0.17, 0.14, 0.01, '#fff0d6');
            p.shape([[0.33, 0.51], [0.445, 0.4], [0.56, 0.51]], '#e8574c');
            p.box(0.42, 0.56, 0.05, 0.08, [0.025, 0.025, 0, 0], '#8a5a34');
            p.box(0.485, 0.53, 0.03, 0.03, 0.004, view.day ? '#8fd3ff' : '#ffd84a');
            p.line([[0.24, 0.63], [0.24, 0.52]], 0.022, '#7a4f2a');
            for (const [x, y] of [[0.2, 0.5], [0.28, 0.5], [0.24, 0.45]])
                p.disc(x + 0.008 * p.sway(3, x), y, 0.05, view.kind === 'snow' ? WHITE : '#3fa85c');
            sign(p, view, 0.52, 0.02, 0.46);
            p.text(view.temp, 0.06, 0.12, 0.4, 0.18, WHITE, {weight: 800, ...LIKE});
            p.box(0.86, 0.5, 0.012, 0.15, 0, '#8a5a34');
            p.box(0.78, 0.5, 0.17, 0.075, 0.01, '#d9a868');
            p.text(view.place, 0.79, 0.515, 0.15, 0.045, '#5e3a1c', {like: 'Londong'});
        },
    },
    /** Someone watches it with you. */
    catwindow: {
        aspect: 1.1, size: 3,
        draw(p, view) {
            sky(p, view, 0.12, 0.05, 0.86, 0.77, 0.02);
            p.box(0.12, 0.05, 0.86, 0.77, 0.02, WHITE, {line: 0.045});
            p.line([[0.55, 0.06], [0.55, 0.81]], 0.022, WHITE);
            for (const [x, way] of [[0.03, 1], [1.07, -1]]) {
                p.path(`M${x} 0.01 L${x + way * 0.22} 0.01 Q${x + way * 0.2} 0.4 ${x + way * 0.05} 0.52 L${x + way * 0.1} 0.86 L${x} 0.86 Z`,
                    ['#ff8fa3', '#d9546f']);
                p.box(way > 0 ? x : x - 0.12, 0.5, 0.12, 0.035, 0.012, '#ffd98a');
            }
            p.box(0.02, 0, 1.06, 0.035, 0.017, '#8a5a34');
            p.text(view.temp, 0.22, 0.13, 0.31, 0.15, WHITE, {weight: 800, ...LIKE});
            p.box(0.04, 0.83, 1.02, 0.07, 0.015, ['#ffffff', '#cfd6e2']);
            p.path(`M0.82 0.83 Q0.99 0.8 ${0.94 + 0.05 * p.sway(2.2)} 0.94`, '#4a4f6b', {line: 0.035});
            p.path('M0.62 0.84 C0.58 0.62 0.66 0.55 0.73 0.55 C0.8 0.55 0.88 0.62 0.86 0.84 Z', '#4a4f6b');
            p.oval(0.73, 0.5, 0.095, 0.08, '#4a4f6b');
            for (const s of [-1, 1])
                p.shape([[0.73 + s * 0.085, 0.38 + (p.now(3.1, 0.25, s / 4) ? 0.025 : 0)], [0.73 + s * 0.09, 0.48],
                    [0.73 + s * 0.02, 0.43]], '#4a4f6b');
            p.shape([[0.2, 0.7], [0.33, 0.7], [0.31, 0.84], [0.22, 0.84]], '#e88a5a');
            for (const [x, turn] of [[0.22, -0.1], [0.265, 0], [0.31, 0.1]])
                p.oval(x, 0.64, 0.024, 0.075, '#4fae64', {turn});
        },
    },
    newspaper: {
        aspect: 0.82, size: 3.4,
        draw(p, view) {
            const lines = (x, y, w, count) => {
                for (let i = 0; i < count; i++)
                    p.line([[x, y + i * 0.022], [x + w * (i === count - 1 ? 0.6 : 1), y + i * 0.022]], 0.006,
                        '#8f8a7c');
            };
            p.box(0.05, 0.03, 0.75, 0.95, 0.01, '#cfc8b4', {turn: 0.006});
            p.box(0.03, 0.02, 0.76, 0.95, 0.01, ['#fbf7ea', '#efe8d3']);
            p.text(_('THE DAILY SKY'), 0.08, 0.055, 0.66, 0.075, INK, {font: 'Serif', weight: 900});
            for (const y of [0.15, 0.2])
                p.line([[0.07, y], [0.75, y]], 0.004, INK);
            p.text(`${view.place}  ·  ${highLow(view)}`, 0.09, 0.161, 0.64, 0.027, INK, {font: 'Serif', weight: 500});
            const headline = view.celsius < 2
                ? _('BRR!')
                : view.celsius > 27 ? _('PHEW!') : isWet(view) ? _('UMBRELLAS OUT')
                    : view.kind === 'clear' ? _('SUNSHINE!') : _('SO THIS IS THE SKY');
            p.text(headline, 0.08, 0.225, 0.66, 0.085, INK, {font: 'Serif', weight: 900});
            sky(p, view, 0.07, 0.335, 0.42, 0.3, 0);
            p.text(view.temp, 0.52, 0.36, 0.23, 0.12, '#b0223c', {font: 'Serif', weight: 900, ...LIKE});
            lines(0.53, 0.51, 0.21, 6);
            view.days.slice(0, 3).forEach((day, i) => {
                const x = 0.07 + i * 0.23;
                p.text(day.short, x + 0.03, 0.665, 0.16, 0.04, INK, {font: 'Serif', like: 'Wed'});
                sign(p, {...day, day: true}, x + 0.045, 0.71, 0.13, true);
                p.text(degrees(day.high), x + 0.05, 0.85, 0.12, 0.04, INK, {font: 'Serif', ...LIKE});
            });
            lines(0.07, 0.92, 0.3, 2);
            lines(0.42, 0.92, 0.32, 2);
        },
    },
    /** Of brass, as in a hall. */
    barometer: {
        size: 2.8,
        draw(p, view) {
            p.disc(0.5, 0.5, 0.485, ['#ffe9ae', '#a8701a']);
            p.disc(0.5, 0.5, 0.425, ['#fffdf3', '#f0e4c6']);
            const turnOf = celsius => -0.36 + 0.72 * Math.min(1, Math.max(0, (celsius + 20) / 60));
            for (let c = -20; c < 40; c += 2)
                p.arc(0.5, 0.5, 0.375, turnOf(c), turnOf(c + 2), 0.035, warmth(c + 1));
            for (let c = -20; c <= 40; c += 10)
                p.at(0.5, 0.5, {turn: turnOf(c)}, () => p.box(-0.004, -0.34, 0.008, 0.035, 0, INK));
            sign(p, view, 0.38, 0.17, 0.24, true);
            p.text(view.temp, 0.36, 0.64, 0.28, 0.13, INK, {...LIKE, font: 'Serif'});
            p.text(view.place, 0.36, 0.805, 0.28, 0.045, INK, {font: 'Serif', weight: 500, like: 'Londong'});
            if (Number.isFinite(view.celsius))
                p.at(0.5, 0.5, {turn: turnOf(view.celsius) + 0.012 * p.sway(2.3) + 0.005 * p.sway(0.7)},
                    () => p.shape([[-0.014, 0.08], [0, -0.33], [0.014, 0.08]], '#b0223c'));
            p.disc(0.5, 0.5, 0.03, ['#ffe9ae', '#a8701a']);
        },
    },
    /** And now, the forecast. */
    studio: {
        aspect: 1.6, size: 2.8,
        draw(p, view) {
            p.box(0.02, 0.02, 1.56, 0.96, 0.06, ['#3a3f58', '#1f2235']);
            p.box(0.06, 0.07, 1.48, 0.86, 0.03, ['#5a6cc9', '#3a2f7a']);
            sky(p, view, 0.55, 0.14, 0.92, 0.54, 0.03);
            p.box(0.55, 0.14, 0.92, 0.54, 0.03, WHITE, {line: 0.014});
            p.text(view.temp, 0.62, 0.36, 0.42, 0.23, WHITE, {weight: 800, ...LIKE});
            p.text(view.place, 0.63, 0.19, 0.4, 0.07, WHITE, {left: true, like: 'Londong'});
            for (const s of [-1, 1]) {
                p.shape([[0.3 + s * 0.13, 0.24], [0.3 + s * 0.14, 0.4], [0.3 + s * 0.03, 0.31]], '#f0a04b');
                p.shape([[0.3 + s * 0.115, 0.28], [0.3 + s * 0.12, 0.36], [0.3 + s * 0.06, 0.32]], '#ffc9cf');
            }
            p.path('M0.12 0.93 C0.12 0.64 0.48 0.64 0.48 0.93 Z', ['#3f4f9a', '#2b356e']);
            const wave = 0.05 * p.sway(1.7);
            p.path(`M0.42 0.72 Q0.5 0.68 ${0.56 + wave} 0.56`, '#3f4f9a', {line: 0.07});
            p.disc(0.57 + wave, 0.545, 0.04, '#f0a04b');
            p.shape([[0.25, 0.68], [0.35, 0.68], [0.3, 0.8]], WHITE);
            p.shape([[0.285, 0.69], [0.315, 0.69], [0.32, 0.83], [0.3, 0.86], [0.28, 0.83]], '#ff5a6b');
            p.oval(0.3, 0.47, 0.17, 0.14, ['#f7b264', '#ee9a42']);
            p.face(0.3, 0.46, 0.24);
            p.box(0.06, 0.79, 1.48, 0.14, 0.02, '#e8464f');
            p.box(0.06, 0.79, 0.26, 0.14, 0.02, WHITE);
            p.text(_('LIVE'), 0.09, 0.83, 0.2, 0.06, '#e8464f', {weight: 900, alpha: p.pulse(1.6, 0, 0.3)});
            p.text(view.days.slice(1, 4).map(d => `${d.short} ${degrees(d.high)}`).join('   ') || view.text, 0.37, 0.83,
                1.12, 0.065, WHITE,
                {like: 'Wed 28°   Wed 28°   Wed 28°'});
        },
    },
    /** The temperature all through the next day. */
    curve: {
        aspect: 2.6, size: 2,
        draw(p, view, ink) {
            p.box(0.02, 0.02, 2.56, 0.96, 0.1, '#0f1220', {alpha: 0.45});
            sign(p, view, 0.09, 0.05, 0.3);
            p.text(view.temp, 0.43, 0.11, 0.4, 0.2, ink, {left: true, ...LIKE});
            p.text(view.place, 1.6, 0.13, 0.88, 0.1, ink, {weight: 500, alpha: 0.85, like: 'Londongdongdo'});
            const hours = view.hours.slice(0, 25);
            if (hours.length < 2)
                return;
            const values = hours.map(({value}) => value);
            const low = Math.min(...values);
            const room = Math.max(3, Math.max(...values) - low);
            const at = i => [0.12 + i / (hours.length - 1) * 2.36, 0.74 - (values[i] - low) / room * 0.24];
            hours.slice(1).forEach((hour, i) => {
                const [a, b] = [at(i), at(i + 1)], c = warmth(hour.celsius);
                p.shape([a, b, [b[0], 0.8], [a[0], 0.8]], c, {alpha: 0.28});
                p.line([a, b], 0.028, c);
            });
            for (let i = 2; i < hours.length; i += 4) {
                const [x, y] = at(i);
                p.disc(x, y, 0.024 + 0.008 * p.sway(2.4, -i / 24), WHITE);
                p.text(degrees(values[i]), x - 0.12, y - 0.125, 0.24, 0.075, ink, LIKE);
                p.text(hours[i].name, x - 0.13, 0.85, 0.26, 0.06, ink, {alpha: 0.75, weight: 500, like: '08:00'});
            }
        },
    },
    /** It knows what to wear. */
    outfit: {
        aspect: 0.85, size: 3.2,
        draw(p, view) {
            const cold = view.celsius < 10, hot = view.celsius > 24;
            p.oval(0.425, 0.94, 0.38, 0.04, cold ? '#e6effb' : '#7cc45c');
            if (cold) {
                p.disc(0.425, 0.74, 0.21, [WHITE, '#cfdcf0']);
                p.disc(0.425, 0.46, 0.155, [WHITE, '#d9e4f5']);
                for (const y of [0.66, 0.74, 0.82])
                    p.disc(0.425, y, 0.014, '#33363f');
                for (const s of [-1, 1])
                    p.moving(0.425 + s * 0.17, 0.65, {turn: 0.03, seconds: 1.8, phase: s / 4}, () =>
                        p.line([[0.425 + s * 0.17, 0.65], [0.425 + s * 0.33, 0.52], [0.425 + s * 0.37, 0.46]], 0.016,
                            '#7a4f2a'));
                p.face(0.425, 0.44, 0.22);
                p.shape([[0.42, 0.455], [0.42, 0.485], [0.3, 0.48]], '#ff8a2b');
                p.path('M0.3 0.58 Q0.425 0.64 0.55 0.58', '#e8464f', {line: 0.045});
                p.line([[0.5, 0.61], [0.53, 0.72]], 0.045, '#d9314a');
                p.box(0.28, 0.32, 0.29, 0.025, 0.012, '#2b303a');
                p.box(0.33, 0.18, 0.19, 0.15, 0.012, '#2b303a');
                p.box(0.33, 0.275, 0.19, 0.035, 0, '#e8464f');
            } else {
                for (const x of [0.34, 0.51])
                    p.line([[x, 0.8], [x, 0.93]], 0.05, '#6b4a34');
                p.box(0.28, 0.58, 0.29, 0.26, 0.07, hot ? ['#ffd15c', '#ff9a3d'] : ['#5aa7ff', '#3a6fd0']);
                for (const s of [-1, 1])
                    p.moving(0.425 + s * 0.13, 0.63, {turn: 0.05, seconds: 1.8, phase: s / 4}, () =>
                        p.line([[0.425 + s * 0.13, 0.63], [0.425 + s * 0.24, 0.76]], 0.05,
                            hot ? '#ffdcb8' : '#4a8ae0'));
                p.disc(0.425, 0.45, 0.155, ['#ffe3c4', '#ffcfa3']);
                p.face(0.425, 0.46, 0.24, {mouth: hot ? 'open' : 'smile'});
                p.path('M0.27 0.42 C0.28 0.26 0.57 0.26 0.58 0.42 Q0.425 0.34 0.27 0.42 Z', '#8a5a34');
                if (hot) {
                    p.oval(0.425, 0.355, 0.24, 0.04, '#ffe3a0');
                    p.path('M0.31 0.35 C0.31 0.23 0.54 0.23 0.54 0.35 Z', '#f5cf7a');
                }
            }
            if (isWet(view)) {
                p.line([[0.72, 0.8], [0.72, 0.3]], 0.014, '#7a4f2a');
                p.path('M0.05 0.27 C0.1 -0.02 0.77 -0.02 0.82 0.27 Q0.72 0.21 0.63 0.27 Q0.53 0.21 0.435 0.27 Q0.34 0.21 0.24 0.27 Q0.14 0.21 0.05 ' +
                    '0.27 Z', ['#ff7d92', '#d9435c']);
                p.text(view.temp, 0.25, 0.075, 0.37, 0.12, WHITE, {weight: 800, ...LIKE});
            } else {
                p.text(view.temp, 0.22, 0.02, 0.41, 0.13, WHITE, {weight: 800, ...LIKE});
                sign(p, view, 0.62, 0.1, 0.21);
            }
        },
    },
});
