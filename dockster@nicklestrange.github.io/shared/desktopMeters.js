// SPDX-License-Identifier: GPL-2.0-or-later
//
// Large looks for the meters on the desktop (see desktopClocks.js). Each draws what meterLooks.js does.

import {mix} from './colours.js';
import {GAME_METERS} from './gameMeters.js';
import {graph, name, own, wavy} from './meterLooks.js';
import {Looks} from './pen.js';
import {TECH_METERS} from './techMeters.js';

const WHITE = '#ffffff', PLATE = '#0f1220';
const value = (p, {text}, x, y, w, h, colour = WHITE, options) =>
    p.text(text, x, y, w, h, colour, {like: '88%', ...options});
const part = ({fraction}) => Math.min(1, Math.max(0, fraction ?? 0));

export const DESKTOP_METERS = new Looks({
    dashboard: {
        size: 2.3,
        draw(p, meter) {
            const f = part(meter), colour = own(meter);
            p.disc(0.5, 0.5, 0.485, ['#c9d0dc', '#5d6a7e']);
            p.disc(0.5, 0.5, 0.455, ['#23273a', '#10121c']);
            p.arc(0.5, 0.5, 0.37, 0.27, 0.36, 0.045, '#ff4f5a', {alpha: p.pulse(1.4, 0, 0.4)});
            if (p.time)
                p.arc(0.5, 0.5, 0.43, -0.36, -0.36 + 0.72 * f, 0.02, colour, {alpha: p.pulse(2.4, 0, 0.35)});
            for (let i = 0; i <= 20; i++)
                p.at(0.5, 0.5, {turn: -0.36 + i * 0.036},
                    () => p.box(-0.005, -0.41, 0.01, i % 2 ? 0.035 : 0.065, 0, WHITE, {alpha: i % 2 ? 0.6 : 1}));
            for (let i = 0; i <= 10; i += 2) {
                const turn = (-0.36 + i * 0.072) * 2 * Math.PI;
                p.text(i * 10, 0.44 + Math.sin(turn) * 0.285, 0.475 - Math.cos(turn) * 0.285, 0.12, 0.05, WHITE,
                    {like: '80'});
            }
            name(p, meter, 0.38, 0.28, 0.24, 0.075, colour);
            value(p, meter, 0.33, 0.7, 0.34, 0.13);
            p.glow(0.5, 0.5, 0.2, colour, 0.4);
            p.at(0.5, 0.5, {turn: -0.36 + 0.72 * f + 0.008 * p.sway(0.5) + 0.012 * p.sway(1.9)},
                () => p.shape([[-0.018, 0.09], [0, -0.36], [0.018, 0.09]],
                    colour));
            p.disc(0.5, 0.5, 0.045, ['#eef2f7', '#8d99ab']);
        },
    },
    chart: {
        aspect: 2.3, size: 1.7,
        draw(p, meter, ink) {
            p.box(0.02, 0.02, 2.26, 0.96, 0.1, PLATE, {alpha: 0.5});
            for (let i = 0; i < 5; i++)
                p.line([[0.1, 0.36 + i * 0.13], [2.2, 0.36 + i * 0.13]], 0.005, ink, {alpha: 0.18});
            p.within(0.1, 0.34, 2.1, 0.55, 0.03, () => {
                p.glint(() => graph(p, wavy(p, meter.history), 0.1, 0.36, 2.1, 0.53, own(meter), {alpha: 0.75}),
                    {wide: 0.35, alpha: 0.7});
                p.stream(1, 4,
                    (at, strong) => p.line([[0.1 + at * 2.1, 0.34], [0.1 + at * 2.1, 0.89]], 0.01, ink,
                        {alpha: strong * 0.6}));
            });
            name(p, meter, 0.12, 0.11, 0.7, 0.14, ink, {left: true});
            value(p, meter, 1.6, 0.09, 0.58, 0.18, ink);
        },
    },
    equaliser: {
        aspect: 2, size: 1.7,
        draw(p, meter) {
            p.box(0.02, 0.02, 1.96, 0.96, 0.09, ['#2b2f42', '#14161f']);
            const last = meter.history.slice(-16);
            for (let i = 0; i < 16; i++) {
                const f = (last[last.length - 16 + i] ??
                    0) + (p.time && 0.13 * p.sway(0.7, i * 0.37) + 0.1 * p.sway(1.1, i * 0.61));
                for (let row = 0; row < 10; row++)
                    p.box(0.1 + i * 0.114, 0.7 - row * 0.066, 0.092, 0.048, 0.01,
                        row < 6 ? '#3fe08a' : row < 8 ? '#ffd15c' : '#ff5a5f',
                        {alpha: f > row / 10 + 0.01 ? 1 : 0.13});
            }
            name(p, meter, 0.11, 0.8, 0.5, 0.11, WHITE, {left: true, weight: 500});
            value(p, meter, 1.45, 0.8, 0.42, 0.11, '#3fe08a');
        },
    },
    /** One window for each part that is busy. */
    tower: {
        aspect: 0.62, size: 3.2,
        draw(p, meter) {
            const lit = Math.round(part(meter) * 50);
            p.line([[0.31, 0.12], [0.31, 0.01]], 0.012, '#8d99ab');
            p.glow(0.31, 0.015, 0.05, '#ff5a5f', 0.8);
            p.disc(0.31, 0.015, 0.012, '#ff5a5f', {alpha: p.pulse(1.4, 0, 0.2)});
            p.box(0.13, 0.07, 0.36, 0.08, 0.01, '#4a5272');
            p.box(0.07, 0.12, 0.48, 0.86, 0.015, ['#3f4668', '#262b45']);
            p.box(0.11, 0.15, 0.4, 0.1, 0.01, '#14172a');
            p.text(`${meter.name} ${meter.text}`, 0.13, 0.17, 0.36, 0.06, own(meter), {like: 'DISK 88%'});
            for (let i = 0; i < 50; i++) {
                const x = 0.115 + i % 5 * 0.08, y = 0.875 - Math.floor(i / 5) * 0.066;
                p.box(x, y, 0.055, 0.045, 0.005,
                    (p.time ? (i < lit) !== p.now(5, 0.9, i * 0.29) && (i < lit || i % 7 === 0) : i < lit) ? '#ffd76b'
                        : '#1a1e33');
            }
        },
    },
    /** The busier, the hotter. */
    lavalamp: {
        aspect: 0.48, size: 3.4,
        draw(p, meter) {
            const f = part(meter);
            const colour = own(meter);
            const glass = 'M0.15 0.13 L0.33 0.13 L0.42 0.6 L0.34 0.76 L0.14 0.76 L0.06 0.6 Z';
            p.path(glass, [mix(colour, [255, 255, 255], 0.5), mix(colour, [30, 10, 50], 0.45)], {alpha: 0.75});
            const hot = mix(colour, [255, 240, 200], 0.55);
            p.oval(0.24, 0.735, 0.11, 0.03, hot);
            for (const [x, base, r, way] of [[0.2, 0.68, 0.045, 1], [0.29, 0.6, 0.038, 0.85], [0.21, 0.55, 0.032, 0.7],
                [0.27, 0.72, 0.05, 0.35]]) {
                const y = base - way * f * 0.42 - (p.time && 0.07 * (0.5 + f) * p.sway(6 - 3 * f + way, base));
                p.oval(x, y, r * (0.75 + f * 0.25), r * (1 + f * 0.35), hot);
            }
            p.line([[0.13, 0.25], [0.095, 0.55]], 0.014, WHITE, {alpha: 0.5});
            p.path('M0.17 0.03 L0.31 0.03 L0.33 0.14 L0.15 0.14 Z', ['#e8ecf5', '#8d99ab']);
            p.path('M0.13 0.75 L0.35 0.75 L0.28 0.84 L0.4 0.98 L0.08 0.98 L0.2 0.84 Z', ['#e8ecf5', '#7e8a9d']);
            name(p, meter, 0.14, 0.9, 0.2, 0.04, PLATE, {tight: true});
            value(p, meter, 0.12, 0.38, 0.24, 0.08);
        },
    },
    oscilloscope: {
        aspect: 1.45, size: 2.1,
        draw(p, meter) {
            p.box(0.02, 0.05, 1.41, 0.88, 0.08, ['#e8e2cf', '#b5ad94']);
            for (const x of [0.2, 1.17])
                p.box(x, 0.92, 0.12, 0.06, 0.02, '#4d4a3f');
            p.box(0.08, 0.12, 0.92, 0.73, 0.08, '#0b2117');
            for (let i = 1; i < 8; i++)
                p.line([[0.08 + i * 0.115, 0.13], [0.08 + i * 0.115, 0.84]], 0.004, '#3f9a6b', {alpha: 0.5});
            for (let i = 1; i < 6; i++)
                p.line([[0.09, 0.12 + i * 0.122], [0.99, 0.12 + i * 0.122]], 0.004, '#3f9a6b', {alpha: 0.5});
            const f = part(meter);
            const wave = Array.from({length: 81}, (_v, i) => [0.1 + i * 0.011,
                0.48 + Math.sin(i / 80 * Math.PI * (4 + f * 12) + p.time * 5) * (0.04 + f * 0.25)]);
            p.line(wave, 0.04, '#5dff9a', {alpha: 0.25});
            p.line(wave, 0.013, '#c2ffd9');
            name(p, meter, 1.05, 0.13, 0.32, 0.09, '#4d4a3f', {tight: true});
            p.box(1.06, 0.26, 0.3, 0.13, 0.02, '#0b2117');
            value(p, meter, 1.09, 0.29, 0.24, 0.07, '#5dff9a', {font: 'Monospace'});
            for (const [x, y] of [[1.13, 0.52], [1.29, 0.52], [1.13, 0.7], [1.29, 0.7]]) {
                p.disc(x, y, 0.055, ['#6b675a', '#3a382f']);
                p.at(x, y, {turn: -0.3 + f * 0.6}, () => p.line([[0, -0.015], [0, -0.042]], 0.01, WHITE));
            }
        },
    },
    /** The chimneys tell how hard it works. */
    factory: {
        aspect: 1.5, size: 2.1,
        draw(p, meter) {
            const f = part(meter), colour = own(meter);
            for (let c = 0; c < 2; c++) {
                const x = 0.92 + c * 0.24;
                p.stream(Math.ceil(f * 8), 2.4,
                    (at, strong) => p.disc(x + 0.05 + at * 0.24, 0.27 - at * 0.24, 0.035 + at * 0.05, '#e8ecf5',
                        {alpha: strong * 0.8}));
                for (let i = 0; i < (p.time ? 0 : Math.ceil(f * 5)); i++)
                    p.disc(x + 0.05 + i * 0.045, 0.27 - i * 0.045, 0.04 + i * 0.011, '#e8ecf5',
                        {alpha: 0.85 - i * 0.13});
                p.box(x, 0.3, 0.1, 0.4, 0.01, ['#d9785c', '#a84a38']);
                p.box(x - 0.012, 0.29, 0.124, 0.04, 0.008, '#fff0e0');
            }
            p.shape([[0.05, 0.95], [0.05, 0.6], [0.27, 0.47], [0.27, 0.6], [0.49, 0.47], [0.49, 0.6], [0.71, 0.47],
                [0.71, 0.62], [1.45, 0.62], [1.45,
                    0.95]], ['#8593b0', '#566080']);
            for (let i = 0; i < 4; i++)
                p.box(0.12 + i * 0.14, 0.74, 0.09, 0.11, 0.01, f > i / 4 ? '#ffd76b' : '#333a55',
                    {alpha: f > i / 4 ? p.pulse(1.6, i * 0.3, 0.55) : 1});
            p.at(0.38, 0.62, {turn: p.goes(4)},
                () => p.time && p.star(0, 0, 0.075, '#c9d2df', {points: 9, inner: 0.78}));
            p.box(0.74, 0.69, 0.65, 0.19, 0.03, PLATE);
            p.text(`${meter.name} ${meter.text}`, 0.79, 0.735, 0.55, 0.1, colour, {like: 'DISK 88%'});
            p.box(0.02, 0.94, 1.46, 0.035, 0.015, '#4d596d');
        },
    },
    /** Its breath reaches as far as it is busy. */
    dragon: {
        aspect: 2.3, size: 1.7,
        draw(p, meter, ink) {
            const f = part(meter), far = 0.78 + f * 1.4 * (1 + 0.1 * p.sway(0.5) + 0.05 * p.sway(0.31));
            if (f > 0.02) {
                p.glow((0.78 + far) / 2, 0.52, 0.25 + f * 0.3, '#ff8a2b', 0.45);
                for (const [k, c] of [[1, ['#ff8a3d', '#e8342f']], [0.72, ['#ffd15c', '#ff8a2b']],
                    [0.42, ['#fff6c9', '#ffd15c']]]) {
                    const end = 0.78 + (far - 0.78) * (0.55 + k * 0.45), high = (0.08 +
                        f * 0.17) * k * (1 + 0.14 * p.sway(0.37, k));
                    p.path(`M0.78 0.5 Q${0.78 + (end - 0.78) * 0.4} ${0.52 - high * 1.3} ${0.78 + (end - 0.78) * 0.75} ${0.52 - high} Q${end - 0.02} ` +
                        `${0.52 - high * 0.7} ${end} 0.5 ` +
                        `Q${end - 0.05} ${0.52 + high * 0.8} ${0.78 + (end - 0.78) * 0.7} ${0.52 + high} Q${0.78 + (end - 0.78) * 0.35} ` +
                            `${0.54 + high} 0.78 0.56 Z`, c);
                }
            }
            p.path('M0.06 0.95 C0.02 0.66 0.14 0.6 0.24 0.5 L0.5 0.72 C0.42 0.78 0.42 0.88 0.44 0.95 Z',
                ['#4fc97f', '#2f8f5a']);
            p.path('M0.18 0.42 C0.18 0.2 0.44 0.18 0.54 0.28 L0.76 0.36 Q0.84 0.42 0.78 0.5 L0.5 0.5 Q0.62 0.6 0.76 0.58 Q0.72 0.68 0.5 0.68 C0.28 ' +
                '0.7 0.18 0.6 0.18 0.42 Z', ['#63d48a', '#38a066']);
            for (const [x, y] of [[0.17, 0.34], [0.12, 0.5], [0.08, 0.66]])
                p.shape([[x, y], [x - 0.1, y - 0.02], [x - 0.02, y + 0.12]], '#ffcf5c');
            for (const x of [0.28, 0.4])
                p.path(`M${x} 0.27 Q${x - 0.02} 0.12 ${x - 0.12} 0.08 Q${x - 0.13} 0.2 ${x - 0.06} 0.3 Z`, '#ffe9b8');
            p.disc(0.44, 0.35, 0.055, WHITE);
            p.disc(0.46, 0.35, p.now(3.4, 0.17) ? 0.008 : 0.028, PLATE);
            p.disc(0.74, 0.41, 0.014, '#1f6b3e');
            for (const x of [0.62, 0.7])
                p.shape([[x, 0.5], [x + 0.05, 0.5], [x + 0.025, 0.55]], WHITE);
            p.text(`${meter.name} ${meter.text}`, 0.62, 0.8, 1.2, 0.15, ink, {left: true, like: 'DISK 88%'});
        },
    },
    race: {
        aspect: 2.6, size: 1.35,
        draw(p, meter) {
            const f = part(meter), x = 0.35 + f * 1.72 + 0.03 * p.sway(2.4);
            p.box(0.02, 0.05, 2.56, 0.9, 0.12, ['#7cc45c', '#4f9a3f']);
            p.box(0.02, 0.34, 2.56, 0.44, 0, '#4a4f5c');
            for (let i = 0; i < 10; i++)
                p.box(0.1 + (i - p.goes(1.1 - 0.8 * f)) * 0.24, 0.55, 0.13, 0.022, 0.01, WHITE,
                    {alpha: p.time && i === 0 ? 0 : 0.8});
            for (let i = 0; i < 12; i++)
                p.box(2.3 + i % 2 * 0.055, 0.34 + Math.floor(i / 2) * 0.0735, 0.055, 0.0735, 0,
                    (i % 2 + Math.floor(i / 2)) % 2 ? '#15181e' : WHITE);
            for (let i = 0; i < Math.ceil(f * 4); i++)
                p.line([[x - 0.32 - i * 0.07, 0.46 + i % 2 * 0.17], [x - 0.42 - i * 0.09, 0.46 + i % 2 * 0.17]], 0.02,
                    WHITE,
                    {alpha: (0.7 - i * 0.12) * p.pulse(0.5, i * 0.3, 0.1)});
            p.path(`M${x - 0.25} 0.6 L${x - 0.24} 0.47 L${x - 0.12} 0.46 Q${x - 0.07} 0.35 ${x + 0.02} 0.36 Q${x + 0.1} 0.38 ${x + 0.12} 0.47 ` +
                `Q${x + 0.25} 0.5 ${x + 0.26} 0.61 Z`, own(meter));
            p.box(x - 0.28, 0.4, 0.09, 0.035, 0.01, own(meter));
            p.path(`M${x - 0.05} 0.46 Q${x - 0.03} 0.39 ${x + 0.02} 0.4 Q${x + 0.07} 0.41 ${x + 0.08} 0.46 Z`,
                '#d9f2ff');
            for (const dx of [-0.15, 0.15]) {
                p.disc(x + dx, 0.62, 0.065, '#15181e');
                p.disc(x + dx, 0.62, 0.028, '#d5dce6');
                p.at(x + dx, 0.62, {turn: p.goes(0.8)},
                    () => p.time && p.line([[-0.05, 0], [0.05, 0]], 0.014, '#8d99ab'));
            }
            name(p, meter, 0.12, 0.13, 0.6, 0.14, WHITE, {left: true});
            value(p, meter, 1.98, 0.13, 0.48, 0.14);
        },
    },
    /** Up it goes; from there one sees far. */
    balloon: {
        aspect: 1.1, size: 2.8,
        draw(p, meter) {
            const f = part(meter), y = 0.62 - f * 0.4 - 0.015 * p.sway(3), colour = own(meter);
            p.within(0.02, 0.02, 1.06, 0.96, 0.09, () => {
                p.box(0, 0, 1.1, 1, 0, ['#3f8fe0', '#bfe6ff']);
                for (const [x, cy, s] of [[0.2, 0.25, 1], [0.86, 0.45, 0.8], [0.3, 0.62, 0.7]]) {
                    for (const [dx, dy, r] of [[-0.07, 0, 0.045], [0, -0.025, 0.06], [0.075, 0, 0.045]])
                        p.disc((p.time ? (x + p.goes(26) * 1.4 + 0.15) % 1.4 - 0.15 : x) + dx * s, cy + dy * s, r * s,
                            WHITE, {alpha: 0.85});
                }
                p.path('M0 0.88 Q0.25 0.74 0.5 0.86 Q0.8 0.98 1.1 0.82 L1.1 1 L0 1 Z', ['#8fd66b', '#4f9a3f']);
                p.path(`M0.55 ${y + 0.2} C0.33 ${y + 0.08} 0.36 ${y - 0.18} 0.55 ${y - 0.18} C0.74 ${y - 0.18} 0.77 ${y + 0.08} 0.55 ${y + 0.2} Z`,
                    colour);
                p.path(`M0.55 ${y + 0.2} C0.46 ${y + 0.08} 0.46 ${y - 0.18} 0.55 ${y - 0.18} C0.64 ${y - 0.18} 0.64 ${y + 0.08} 0.55 ${y + 0.2} Z`,
                    WHITE, {alpha: 0.4});
                for (const x of [0.525, 0.575])
                    p.line([[x, y + 0.18], [x, y + 0.24]], 0.005, '#7a4f2a');
                if (p.now(1.7, 0.6))
                    p.path(`M0.53 ${y + 0.23} Q0.535 ${y + 0.18} 0.55 ${y + 0.165} Q0.565 ${y + 0.18} 0.57 ${y + 0.23} Z`,
                        ['#ffe066', '#ff7a3d']);
                p.box(0.515, y + 0.235, 0.07, 0.055, 0.01, '#a8743f');
                for (let i = 0; i <= 10; i++)
                    p.line([[0.99, 0.82 - i * 0.07], [i % 5 ? 1.02 : 1.04, 0.82 - i * 0.07]], 0.006, WHITE);
            });
            p.text(meter.text, 0.4, y - 0.09, 0.3, 0.1, WHITE, {like: '88%', weight: 800});
            name(p, meter, 0.08, 0.875, 0.3, 0.07, WHITE, {left: true});
        },
    },
    ...TECH_METERS,
    ...GAME_METERS,
});
