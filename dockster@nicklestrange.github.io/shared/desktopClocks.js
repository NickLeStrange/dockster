// SPDX-License-Identifier: GPL-2.0-or-later
//
// Large looks for a digital clock on the desktop, where there is room. size: how high it is, in icons of the desktop.
// Each draws {hours, minutes, half, weekday, day: such as '25 December', now: a Date}.

import {mix} from './colours.js';
import {colon, flipCard, turningCard} from './digitalLooks.js';
import {_, N_} from './language.js';
import {Looks} from './pen.js';

const WHITE = '#ffffff';

function time(p, {hours, minutes, half}, x, y, w, h, colour, options) {
    const side = half ? w * 0.18 : 0;
    p.text(`${hours}:${minutes}`, x, y, w - side, h, colour, {like: '08:08', colon: colon(p), ...options});
    if (half)
        p.text(half, x + w - side * 0.9, y + h * 0.6, side * 0.9, h * 0.35, colour,
            {...options, like: 'PM', alpha: 0.8});
}

/** The colours of the sky by the hour, from its top to its bottom. */
function skyAt(now) {
    const hour = now.getHours() + now.getMinutes() / 60;
    const skies = [[0, [[10, 14, 44], [40, 44, 96]]], [5, [[24, 30, 80], [120, 90, 140]]],
        [7, [[90, 130, 210], [255, 190, 140]]], [10, [[60, 140,
            230], [170, 220, 250]]],
        [16, [[70, 140, 220], [200, 220, 235]]], [19, [[80, 60, 140], [255, 140, 90]]],
        [21, [[24, 24, 72], [90, 60, 120]]], [24, [[10, 14, 44], [40,
            44, 96]]]];
    const next = skies.findIndex(([at]) => at > hour);
    const [[from, a], [to, b]] = [skies[next - 1], skies[next]];
    return a.map((c, i) => mix(c, b[i], (hour - from) / (to - from)));
}
const isDark = now => now.getHours() < 7 || now.getHours() >= 19;

const SMALL = [N_('twelve'), N_('one'), N_('two'), N_('three'), N_('four'), N_('five'), N_('six'), N_('seven'),
    N_('eight'), N_('nine'), N_('ten'),
    N_('eleven')];
/** For each five minutes, line by line; a language may go by the hour there is or by the next. */
const PARTS = [N_("{hour}\no'clock"), N_('five\npast\n{hour}'), N_('ten\npast\n{hour}'), N_('a quarter\npast\n{hour}'),
    N_('twenty\npast\n{hour}'),
    N_('twenty-five\npast\n{hour}'), N_('half\npast\n{hour}'), N_('twenty-five\nto\n{next}'), N_('twenty\nto\n{next}'),
    N_('a quarter\nto\n{next}'),
    N_('ten\nto\n{next}'), N_('five\nto\n{next}')];

/** The lines, those with the hour in them marked: [text, isHour]. */
function inWords(now) {
    const step = Math.round(now.getMinutes() / 5), hours = now.getHours() + (step === 12 ? 1 : 0);
    const [hour, next] = [hours, hours + 1].map(h => _(SMALL[h % 12]));
    return _(PARTS[step % 12]).split('\n')
        .map(line => [line.replace('{hour}', hour).replace('{next}', next), /\{(hour|next)\}/.test(line)]);
}

/** What one may be up to at this time. */
function activity(now) {
    const hour = now.getHours();
    return _([[5, N_('SLEEP')], [9, N_('BREAKFAST')], [12, N_('COFFEE')], [14, N_('LUNCH')], [17, N_('TEA TIME')],
        [20, N_('DINNER')], [23, N_('SOFA')], [24,
            N_('SLEEP')]].find(([until]) => hour < until)[1]);
}

export const DESKTOP_CLOCKS = new Looks({
    headline: {
        aspect: 2.5, size: 2,
        draw(p, now, ink) {
            p.glint(() => time(p, now, 0.1, 0.05, 2.3, 0.6, ink, {weight: 200}),
                {colour: '#5aa7ff', alpha: 0.9, wide: 0.4, seconds: 5});
            if (p.time)
                p.line([[1.25 - 1.05 * p.pulse(6), 0.7], [1.25 + 1.05 * p.pulse(6), 0.7]], 0.008, ink, {alpha: 0.5});
            p.text(`${now.weekday}, ${now.day}`, 0.1, 0.76, 2.3, 0.17, ink,
                {weight: 500, alpha: 0.9, like: 'Wednesday, 28 September'});
        },
    },
    poster: {
        aspect: 0.8, size: 3.2,
        draw(p, now, ink) {
            p.text(now.hours, 0.04, 0.02, 0.72, 0.4, ink, {weight: 900, like: '08'});
            p.glint(() => p.text(now.minutes, 0.04, 0.46, 0.72, 0.4,
                p.time ? mix([255, 138, 92], [255, 90, 160], 0.5 + 0.5 * p.sway(6)) : '#ff8a5c',
                {weight: 900, like: '08'}), {alpha: 0.8});
            p.text(`${now.weekday}  ${now.half}`.trim(), 0.06, 0.9, 0.68, 0.08, ink, {weight: 600, like: 'Wednesday'});
        },
    },
    flipboard: {
        aspect: 2.05, size: 2.3,
        draw(p, now) {
            p.box(0.02, 0.02, 2.01, 0.96, 0.09, ['#5a4636', '#33271d']);
            flipCard(p, now.hours, 0.1, 0.09, 0.9, 0.6);
            flipCard(p, now.minutes, 1.05, 0.09, 0.9, 0.6);
            const at = p.goes(4) * 4 / 0.45; // the cards turn, one after the other
            for (const [x, text, down] of [[0.1, now.hours, at], [1.05, now.minutes, at - 0.6]]) {
                if (p.time && down > 0 && down < 1)
                    turningCard(p, text, x, 0.09, 0.9, 0.6, down);
            }
            flipCard(p, `${now.weekday}`, 0.1, 0.75, 0.9, 0.16, 'Wednesday');
            flipCard(p, `${now.day} ${now.half}`.trim(), 1.05, 0.75, 0.9, 0.16, '28 September');
        },
    },
    /** Its sky goes with the time, and its lights go on in the evening. */
    city: {
        aspect: 2, size: 2.5,
        draw(p, now) {
            const dark = isDark(now.now);
            p.within(0.02, 0.02, 1.96, 0.96, 0.12, () => {
                p.box(0, 0, 2, 1, 0, skyAt(now.now));
                if (dark) {
                    for (let i = 0; i < 26; i++)
                        p.disc(2 * (i * 0.618 % 1), 0.6 * (i * 0.377 % 1), 0.006 + i % 3 * 0.003, WHITE,
                            {alpha: 0.8 * p.pulse(2.4, i * 0.29, 0.2)});
                    p.disc(1.72, 0.2, 0.1, '#fff3c4');
                    p.disc(1.68, 0.17, 0.09, skyAt(now.now)[0]);
                } else {
                    p.glow(1.72, 0.22, 0.32, '#fff3a8', 0.8);
                    p.disc(1.72, 0.22, 0.11, '#ffe27a');
                    p.stream(3, 14,
                        (at, strong, i) =>
                            p.oval(at * 2.4 - 0.2, 0.08 + i * 0.2, 0.16, 0.03, WHITE, {alpha: strong * 0.35}));
                }
                p.stream(1, 9, (at, strong) => { // a plane
                    p.line([[at * 2, 0.4 - at * 0.32], [at * 2 - 0.12, 0.42 - at * 0.32]], 0.008, WHITE,
                        {alpha: strong * 0.5});
                    p.disc(at * 2, 0.4 - at * 0.32, 0.011, p.now(1, 0.5) ? '#ff5a5f' : WHITE, {alpha: strong});
                });
                [[0, 0.62, 0.2], [0.18, 0.72, 0.18], [0.34, 0.56, 0.2], [0.52, 0.7, 0.24], [0.74, 0.63, 0.17],
                    [0.9, 0.74, 0.22], [1.1, 0.58, 0.18],
                    [1.27, 0.68, 0.22], [1.47, 0.6, 0.2], [1.65, 0.72, 0.18],
                    [1.81, 0.64, 0.2]].forEach(([x, y, w], b) => {
                    p.box(x, y, w, 0.5, 0.01, b % 2 ? '#2b2f52' : '#1e2140');
                    if (b % 3 === 0)
                        p.line([[x + w / 2, y], [x + w / 2, y - 0.07]], 0.01, '#1e2140');
                    for (let i = 0; i < Math.floor(w / 0.055) * 6; i++) {
                        const across = Math.floor(w / 0.055);
                        const wx = x + 0.02 + i % across * 0.05;
                        const wy = y + 0.035 + Math.floor(i / across) * 0.06;
                        p.box(wx, wy, 0.024, 0.032, 0,
                            dark && (i * 7 + b * 5) % 9 < 5 && !p.now(7, 2, (i * 5 + b * 3) % 13 / 13)
                                ? '#ffd76b'
                                : '#4a5080',
                            {alpha: 0.95});
                    }
                });
                p.stream(4, 5, (at, strong, i) => { // on the road
                    const x = i % 2 ? 2 - at * 2 : at * 2;
                    p.box(x - 0.03, 0.945, 0.06, 0.022, 0.01, i % 2 ? '#ff5a5f' : '#fff3b0', {alpha: strong});
                });
                time(p, now, 0.16, 0.11, 1.32, 0.34, WHITE, {left: true});
                p.text(now.weekday, 0.17, 0.485, 0.6, 0.075, WHITE, {left: true, weight: 500, like: 'Wednesday'});
            });
        },
    },
    /** On the wall of a bar. */
    neonsign: {
        aspect: 2.1, size: 2.2,
        draw(p, now) {
            p.within(0.02, 0.02, 2.06, 0.96, 0.08, () => {
                p.box(0, 0, 2.1, 1, 0, '#2a1a22');
                for (let row = 0; row < 11; row++) {
                    for (let c = -1; c < 11; c++)
                        p.box(c * 0.21 + row % 2 * 0.105 + 0.006, row * 0.092 + 0.006, 0.198, 0.08, 0.008,
                            ['#4a2a34', '#53303a',
                                '#452630'][(row * 5 + c * 3 + 9) % 3]);
                }
                p.glow(1.05, 0.45, 1, '#ff3fa4', 0.5);
            });
            for (const [line, alpha, c] of [[0.075, 0.3, '#39e6ff'], [0.022, 1, '#d5fbff']])
                p.box(0.15, 0.14, 1.8, 0.72, 0.2, c, {line, alpha: alpha * p.flicker(0.4)});
            for (const [dx, alpha] of [[0.014, 0.35], [-0.014, 0.35], [0, 1]])
                time(p, now, 0.32 + dx, 0.24, 1.46, 0.36, alpha < 1 ? '#ff3fa4' : '#ffd6ec',
                    {weight: 300, alpha: alpha * p.flicker()});
            p.text(now.weekday, 0.5, 0.665, 1.1, 0.12, '#ffe08a', {weight: 400, like: 'Wednesday'});
        },
    },
    /** Now showing. */
    cinema: {
        aspect: 1.7, size: 2.4,
        draw(p, now) {
            p.box(0.03, 0.2, 1.64, 0.7, 0.05, ['#d9314a', '#8f1b33']);
            p.box(0.13, 0.29, 1.44, 0.52, 0.02, ['#fffaf0', '#f5e8cc']);
            p.path('M0.42 0.24 C0.42 0 1.28 0 1.28 0.24 Z', ['#ffd968', '#e8a51e']);
            p.text(_('NOW SHOWING'), 0.55, 0.1, 0.6, 0.09, '#8f1b33');
            for (let i = 0; i < 16; i++) {
                for (const y of [0.245, 0.855]) {
                    const alpha = p.time ? 1 - 0.8 * p.turnOf((y < 0.5 ? i : 30 - i) % 3, 3, 1.2) : 1; // they run round
                    p.glow(0.1 + i * 0.1, y, 0.045, '#ffe58a', 0.7 * alpha);
                    p.disc(0.1 + i * 0.1, y, 0.02, i % 2 ? '#fff6c9' : '#ffd15c',
                        {alpha: p.time ? 0.3 + 0.7 * alpha : 1});
                }
            }
            time(p, now, 0.24, 0.33, 1.22, 0.29, '#23262e', {weight: 800});
            p.line([[0.2, 0.655], [1.5, 0.655]], 0.008, '#c9b48a');
            p.text(`${now.weekday}, ${now.day}`, 0.22, 0.68, 1.26, 0.1, '#b0223c', {like: 'Wednesday, 28 September'});
        },
    },
    aquarium: {
        aspect: 1.9, size: 2.3,
        draw(p, now) {
            p.within(0.04, 0.06, 1.82, 0.82, 0.07, () => {
                p.box(0, 0, 1.9, 1, 0, ['#8fe0ff', '#2f8fe0', '#1c57a8']);
                for (const x of [0.4, 0.9, 1.4])
                    p.shape([[x, 0], [x + 0.16, 0], [x - 0.05 + 0.12 * p.sway(5, x), 0.9],
                        [x - 0.35 + 0.12 * p.sway(5, x), 0.9]], WHITE, {alpha: 0.1});
                p.path('M0 0.8 Q0.4 0.74 0.9 0.8 Q1.4 0.86 1.9 0.79 L1.9 1 L0 1 Z', '#ffe2a8');
                for (const [x, h, c] of [[0.17, 0.4, '#3fb56b'], [0.25, 0.28, '#5cd08a'], [1.66, 0.45, '#3fb56b'],
                    [1.75, 0.3, '#ff8fb0']])
                    p.path(`M${x} 0.84 Q${x - 0.06} ${0.84 - h * 0.35} ${x + 0.025 * p.sway(2.6, x)} ${0.84 - h * 0.6} ` +
                        `Q${x + 0.05} ${0.84 - h * 0.8} ${x + 0.06 * p.sway(2.6, x - 0.1)} ${0.84 - h}`, c,
                        {line: 0.03});
                time(p, now, 0.38, 0.24, 1.14, 0.32, WHITE);
                const swim = p.time ? p.goes(16) : now.now.getMinutes() / 60;
                for (const [from, y, s, c, way] of [[0, 0.68, 0.075, '#ff8a2b', 1], [0.55, 0.16, 0.05, '#ffd93d', -1],
                    [0.8, 0.62, 0.045, '#ff6b9a', 1]]) {
                    const part = (from + swim) % 1;
                    const at = way > 0 ? part : 1 - part;
                    const x = p.time ? 2.3 * at - 0.2 : 0.2 + 1.5 * at;
                    const tail = s * 0.4 * p.sway(0.5, from);
                    p.shape([[x - way * s, y], [x - way * s * 2, y - s * 0.7 + tail],
                        [x - way * s * 2, y + s * 0.7 + tail]], c);
                    p.oval(x, y, s * 1.4, s * 0.85, c);
                    p.disc(x + way * s * 0.8, y - s * 0.15, s * 0.17, '#23262e');
                }
                for (const [x, y, r] of [[1.5, 0.3, 0.02], [1.54, 0.2, 0.014], [1.48, 0.42, 0.012], [0.36, 0.5, 0.015]])
                    p.disc(x, y, r, WHITE, {alpha: 0.6});
                p.stream(8, 3.4,
                    (at, strong, i) => p.disc((i % 2 ? 1.5 : 0.34) + i * 0.02 + 0.02 * p.sway(1.4, i / 5),
                        0.8 - at * 0.66, 0.01 + i % 3 * 0.005,
                        WHITE, {alpha: strong * 0.7}));
            });
            p.box(0.04, 0.06, 1.82, 0.82, 0.07, WHITE, {line: 0.022, alpha: 0.7});
            p.box(0, 0.02, 1.9, 0.09, 0.03, ['#7e8a9d', '#4d596d']);
            p.box(0, 0.86, 1.9, 0.11, 0.03, ['#7e8a9d', '#4d596d']);
        },
    },
    /** The next one to leave is always what the time is for. */
    airport: {
        aspect: 2.2, size: 2.1,
        draw(p, now) {
            p.box(0.02, 0.04, 2.16, 0.92, 0.06, ['#2b2f38', '#15181e']);
            p.box(0.02, 0.04, 2.16, 0.2, [0.06, 0.06, 0, 0], '#ffcf3f');
            p.text(_('DEPARTURES'), 0.12, 0.085, 0.9, 0.11, '#15181e', {left: true, weight: 800});
            p.at(p.time ? 1.05 + 1.05 * p.goes(4) : 1.98, 0.14,
                {size: 0.17 * (p.time ? Math.min(1, 6 * p.goes(4), 6 - 6 * p.goes(4)) || 0.01 : 1),
                    turn: p.time ? 0.25 : 0.125}, () =>
                p.path('M0 -0.5 Q0.09 -0.4 0.08 -0.14 L0.5 0.14 L0.5 0.24 L0.08 0.1 L0.06 0.34 L0.18 0.44 L0.18 0.5 L0 0.45 L-0.18 0.5 L-0.18 0.44 ' +
                    'L-0.06 0.34 L-0.08 0.1 L-0.5 0.24 L-0.5 0.14 L-0.08 -0.14 Q-0.09 -0.4 0 -0.5 Z', '#15181e'));
            const rows = [[`${now.hours}:${now.minutes}`, activity(now.now), _('BOARDING')],
                [now.half || '—', now.weekday.toUpperCase(), _('ON TIME')],
                ['', now.day.toUpperCase(), _('GATE 1')]];
            rows.forEach(([a, b, c], i) => {
                const y = 0.31 + i * 0.215;
                p.box(0.08, y, 2.04, 0.17, 0.02, '#0c0e12');
                if (p.now(6, 0.16, -i / 40)) { // the board turns over
                    p.box(0.08, y + 0.05, 2.04, 0.07, 0.01, '#2b2f38');
                    return;
                }
                p.text(a, 0.12, y + 0.035, 0.42, 0.1, '#ffcf3f', {left: true, font: 'Monospace', like: '08:08'});
                p.text(b, 0.6, y + 0.035, 0.86, 0.1, WHITE, {left: true, font: 'Monospace', like: 'WEDNESDAY'});
                p.text(c, 1.56, y + 0.04, 0.52, 0.09, i ? '#7f8796' : '#5dff92',
                    {left: true, font: 'Monospace', like: 'BOARDING',
                        alpha: i || !p.now(1.2, 0.45) ? 1 : 0.2});
            });
        },
    },
    /** In words, to the nearest five minutes. */
    words: {
        aspect: 1.25, size: 2.5,
        draw(p, now, ink) {
            const words = inWords(now.now), high = 0.68 / words.length;
            p.text(_("It's"), 0.06, 0.03, 1.1, 0.13, ink, {left: true, weight: 300, alpha: 0.85});
            words.forEach(([word, isHour], i) =>
                p.moving(0.06, 0.2 + i * high, {over: 0.012, seconds: 3, phase: -i * 0.15}, () => p.glint(() =>
                    p.text(word, 0.06, 0.2 + i * high, 1.13, high * 0.84, isHour ? '#ffb35c' : ink,
                        {left: true, weight: 800,
                            like: words.length > 2 ? 'twentylp' : "o'clock"}),
                {colour: isHour ? WHITE : '#ffb35c', alpha: 0.9, seconds: 4.5, wide: 0.3})));
            p.text(`${now.weekday}, ${now.day}`, 0.06, 0.9, 1.1, 0.075, ink, {left: true, weight: 500, alpha: 0.85});
        },
    },
    radio: {
        aspect: 1.9, size: 1.9,
        draw(p, now) {
            p.line([[1.6, 0.16], [1.84, 0.01]], 0.018, '#d5dce6');
            for (const x of [0.24, 1.56])
                p.box(x, 0.92, 0.12, 0.07, 0.02, '#3a2415');
            p.box(0.03, 0.13, 1.84, 0.82, 0.17, ['#c98a4c', '#8a5226']);
            p.box(0.09, 0.19, 1.72, 0.7, 0.13, '#5e3a1c');
            p.within(0.13, 0.23, 0.5, 0.62, 0.1, () => {
                p.box(0.13, 0.23, 0.5, 0.62, 0, '#e8cfa0');
                for (let i = 0; i < 11; i++)
                    p.line([[0.13, 0.26 + i * 0.056], [0.63, 0.26 + i * 0.056]], 0.018, '#b8935a');
                p.stream(2, 1,
                    (at, strong) => p.disc(0.38, 0.54, 0.05 + at * 0.24, '#8a6530', {line: 0.02, alpha: strong * 0.5}));
            });
            p.stream(3, 3,
                (at, strong, i) => p.text('♪', 0.26 + i * 0.16 + 0.03 * p.sway(1.4, i / 3), 0.16 - at * 0.16, 0.07, 0.1,
                    '#ffcf6b',
                    {alpha: strong}));
            p.box(0.69, 0.23, 1.06, 0.4, 0.07, '#17100c');
            time(p, now, 0.79, 0.29, 0.88, 0.28, '#ff7a3d', {font: 'Monospace'});
            for (const [x, r] of [[0.79, 0.075], [1.65, 0.075]]) {
                p.disc(x, 0.755, r, ['#ffe9c4', '#c9a05c']);
                p.at(x, 0.755, {turn: 0.12 * p.sway(5, x)}, () => p.line([[0, 0], [0.04, -0.045]], 0.014, '#5e3a1c'));
            }
            p.text(now.weekday, 0.95, 0.7, 0.54, 0.1, '#ffe0ad', {weight: 500, like: 'Wednesday'});
        },
    },
});
