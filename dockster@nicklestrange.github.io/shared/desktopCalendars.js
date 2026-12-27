// SPDX-License-Identifier: GPL-2.0-or-later
//
// Large looks for a calendar on the desktop (see desktopClocks.js). Each draws dates.js monthPage().

import {Looks} from './pen.js';

const WHITE = '#ffffff', RED = '#e01b24';

/**
 * The days of the month in a box. mark: draws round today, and may give its colour; past: draws on a day that has gone
 */
export function grid(p, {names, weeks, day}, [x, y, w, h], ink, {mark, past, today = WHITE, options, head = ink} = {}) {
    const [cw, ch] = [w / 7, h / (weeks.length + 1)], size = Math.min(cw * 0.62, ch * 0.62);
    names.forEach((name, i) => p.text(name.slice(0, 3), x + i * cw + cw * 0.1, y + ch * 0.25, cw * 0.8, size * 0.62,
        head, {weight: 600, alpha: 0.7,
            like: 'Wed', ...options}));
    weeks.forEach((week, row) => week.forEach((n, i) => {
        if (!n)
            return;
        const [cx, cy] = [x + (i + 0.5) * cw, y + (row + 1.5) * ch];
        if (n === day)
            mark(cx, cy, Math.min(cw, ch) * (0.46 + 0.045 * p.sway(1.8)));
        if (n < day)
            past?.(cx, cy, Math.min(cw, ch) * 0.46);
        p.text(n, cx - cw * 0.4, cy - size * 0.38, cw * 0.8, size * 0.76, n === day ? today : ink,
            {like: '28', weight: n === day ? 800 : 500, ...options});
    }));
}

/** The time of the year out of doors. */
function season(p, month, x, y, w, h) {
    const kind = Math.floor((month + 1) % 12 / 3); // winter, spring, summer, autumn
    const [sky, hill, near] = [[['#8fb8e8', '#e8f2ff'], '#f4f8ff', '#dbe7f7'],
        [['#8fd3ff', '#e8f7ff'], '#a5dc7a', '#7cc45c'], [['#4fb4ff',
            '#c9ecff'], '#ffe08f', '#38a9d9'],
        [['#ffc98a', '#fff0d2'], '#d9883f', '#b5632a']][kind];
    const at = (dx, dy) => `${x + dx * w} ${y + dy * h}`;
    p.box(x, y, w, h, 0, sky);
    p.disc(x + w * 0.8, y + h * 0.27, h * (0.13 + 0.012 * p.sway(3)), kind === 0 ? WHITE : '#ffe27a');
    p.stream(2, 9,
        (at, strong, i) => p.oval(x + w * at, y + h * (0.16 + i * 0.13), h * 0.13, h * 0.035, WHITE,
            {alpha: strong * 0.85}));
    for (const [far, at] of [[0.9, 0], [0.955, 0.4]]) // waves
        kind === 2 && p.time &&
            p.line([[x + w * (0.1 + 0.03 * p.sway(3, at)), y + h * far],
                [x + w * (0.4 + 0.03 * p.sway(3, at)), y + h * far]], h * 0.012,
                WHITE, {alpha: 0.7});
    p.path(`M${at(0, 0.7)} Q${at(0.25, 0.42)} ${at(0.55, 0.66)} Q${at(0.8, 0.5)} ${at(1, 0.66)} L${at(1, 1)} L${at(0, 1)} Z`,
        hill);
    p.path(`M${at(0, 0.86)} Q${at(0.3, 0.7)} ${at(0.6, 0.85)} Q${at(0.85, 0.94)} ${at(1, 0.8)} L${at(1, 1)} L${at(0, 1)} Z`,
        near);
    for (const [dx, dy, s] of [[0.2, 0.72, 0.2], [0.34, 0.76, 0.15], [0.68, 0.8, 0.18]]) {
        const [tx, ty, r] = [x + dx * w, y + dy * h, s * h];
        if (kind === 0) {
            for (const [up, wide] of [[0.2, 0.62], [0.65, 0.5], [1.1, 0.36]])
                p.shape([[tx - r * wide, ty - r * up], [tx + r * wide, ty - r * up], [tx, ty - r * (up + 0.95)]],
                    up > 1 ? WHITE : '#3f8f6b');
        } else if (kind === 2) {
            p.path(`M${tx} ${ty} Q${tx + r * 0.1} ${ty - r} ${tx + r * 0.35} ${ty - r * 1.7}`, '#a8703a',
                {line: r * 0.16});
            for (const turn of [-0.2, -0.05, 0.1, 0.25])
                p.at(tx + r * 0.35, ty - r * 1.7, {turn}, () => p.oval(r * 0.45, 0, r * 0.5, r * 0.13, '#3fa85c'));
        } else {
            p.line([[tx, ty], [tx, ty - r]], r * 0.2, '#7a4f2a');
            const c = kind === 1 ? ['#ffc2d9', '#ff9bbf'] : ['#ff9a3d', '#e0562a'];
            for (const [a, b] of [[-0.35, -1.1], [0.35, -1.1], [0, -1.5]])
                p.disc(tx + a * r, ty + b * r, r * 0.48, c);
        }
    }
    for (let i = 0; i < 16 && kind !== 2; i++)
        p.disc(x + w * (i * 0.618 % 1 + 0.02 * p.sway(2.7, i / 7)), y + h * ((i * 0.377 + p.goes(6) * 0.95) % 0.95),
            h * 0.013, [WHITE, '#ffc2d9', WHITE,
                '#e8742f'][kind]);
}

const title = ({month, year}) => `${month} ${year}`;

export const DESKTOP_CALENDARS = new Looks({
    month: {
        aspect: 1.05, size: 3,
        draw(p, page) {
            p.box(0.02, 0.02, 1.01, 0.96, 0.08, WHITE);
            p.within(0.02, 0.02, 1.01, 0.96, 0.08, () => p.glint(() => p.box(0, 0, 1.05, 0.2, 0, RED)));
            p.text(title(page), 0.1, 0.07, 0.85, 0.09, WHITE, {like: 'September 2028'});
            grid(p, page, [0.06, 0.21, 0.93, 0.74], '#33363f', {mark: (x, y, r) => p.disc(x, y, r, RED)});
        },
    },
    glass: {
        aspect: 1.05, size: 3,
        draw(p, page, ink) {
            p.box(0.02, 0.02, 1.01, 0.96, 0.09, '#0f1220', {alpha: 0.42});
            p.box(0.024, 0.024, 1.002, 0.952, 0.087, ink, {alpha: 0.35, line: 0.007});
            p.within(0.02, 0.02, 1.01, 0.96, 0.09,
                () => p.time && p.box(p.goes(4.5) * 2.4 - 0.7, -0.2, 0.2, 1.4, 0, ink, {turn: 0.06, alpha: 0.12}));
            p.text(page.month, 0.09, 0.07, 0.6, 0.1, ink, {left: true, weight: 300, like: 'September'});
            p.text(page.year, 0.72, 0.085, 0.24, 0.07, ink, {weight: 300, alpha: 0.75});
            grid(p, page, [0.06, 0.2, 0.93, 0.75], ink, {mark: (x, y, r) => p.disc(x, y, r, '#5aa7ff')});
        },
    },
    /** With a picture that goes with the season. */
    picture: {
        aspect: 0.72, size: 4.2,
        draw(p, page) {
            p.disc(0.36, 0.025, 0.018, '#8d99ab', {line: 0.008});
            p.box(0.02, 0.045, 0.68, 0.935, 0.015, ['#ffffff', '#f3f1ec']);
            p.within(0.045, 0.07, 0.63, 0.38, 0.01, () => season(p, page.monthIndex, 0.045, 0.07, 0.63, 0.38));
            p.text(title(page), 0.07, 0.475, 0.58, 0.06, '#33363f', {like: 'September 2028', font: 'Serif'});
            grid(p, page, [0.05, 0.54, 0.62, 0.42], '#33363f',
                {mark: (x, y, r) => p.disc(x, y, r, '#e8574c'), options: {font: 'Serif'}});
        },
    },
    /** This week only, in a row. */
    week: {
        aspect: 3.4, size: 1.35,
        draw(p, page, ink) {
            const week = page.weeks.find(days => days.includes(page.day));
            p.box(0.02, 0.03, 3.36, 0.94, 0.2, '#0f1220', {alpha: 0.42});
            week.forEach((n, i) => {
                const x = 0.1 + i * 0.46, today = n === page.day;
                if (today)
                    p.box(x, 0.1 - 0.025 * p.sway(1.8), 0.43, 0.8, 0.14, ['#ff8a5c', '#e8464f']);
                else if (p.time) // a light goes along the days
                    p.box(x, 0.1, 0.43, 0.8, 0.14, ink, {alpha: 0.14 * Math.max(0, p.sway(3.5, -i / 7))});
                p.text(page.names[i], x + 0.06, 0.2, 0.31, 0.15, today ? WHITE : ink,
                    {like: 'Wed', alpha: today ? 1 : 0.65, weight: 600});
                p.text(n ?? '·', x + 0.06, 0.44, 0.31, 0.34, today ? WHITE : ink,
                    {like: '28', weight: today ? 800 : 400});
            });
        },
    },
    today: {
        aspect: 1.15, size: 2.6,
        draw(p, page, ink) {
            p.text(page.weekday, 0.05, 0.02, 1.05, 0.17, '#ffb35c', {like: 'Wednesday', weight: 800});
            p.moving(0.575, 0.5, {size: 0.03, seconds: 2.6},
                () => p.glint(() => p.text(page.day, 0.05, 0.25, 1.05, 0.5, ink, {like: '28', weight: 900}),
                    {colour: '#ff8a5c', alpha: 0.9, wide: 0.35}));
            p.text(title(page), 0.05, 0.83, 1.05, 0.14, ink, {like: 'September 2028', weight: 300});
        },
    },
    neon: {
        aspect: 1.05, size: 3,
        draw(p, page) {
            p.box(0.02, 0.02, 1.01, 0.96, 0.1, '#140e24');
            p.within(0.02, 0.02, 1.01, 0.96, 0.1, () => {
                p.glow(0.1, 0.1, 0.7, '#ff3fa4', 0.4);
                p.glow(0.95, 0.9, 0.7, '#2f8fff', 0.4);
            });
            for (const [line, alpha, c] of [[0.035, 0.35, '#ff3fa4'], [0.009, 1, '#ffc2e2']])
                p.box(0.055, 0.055, 0.94, 0.89, 0.075, c, {line, alpha: alpha * p.flicker()});
            p.text(page.month, 0.16, 0.1, 0.73, 0.1, '#ffb3dc', {like: 'September', weight: 300});
            grid(p, page, [0.1, 0.21, 0.85, 0.7], '#c9f6ff', {today: '#fff3b0', options: {weight: 400}, mark(x, y, r) {
                p.glow(x, y, r * 1.7, '#ffd15c', 0.6);
                p.disc(x, y, r, '#ffd15c', {line: 0.01});
            }});
        },
    },
    chalkboard: {
        aspect: 1.2, size: 3,
        draw(p, page) {
            p.box(0.02, 0.02, 1.16, 0.94, 0.03, ['#c08a4f', '#8f5f30']);
            p.box(0.065, 0.065, 1.07, 0.85, 0.012, ['#2f5646', '#234236']);
            p.oval(0.8, 0.5, 0.3, 0.1, WHITE, {alpha: 0.05, turn: 0.04});
            p.stream(9, 4,
                (at, strong, i) => p.disc(0.12 + i * 0.618 % 1 * 0.95 + 0.02 * p.sway(2, i / 4), 0.1 + at * 0.78, 0.006,
                    '#f4f4ea',
                    {alpha: strong * 0.7}));
            p.text(title(page), 0.25, 0.1, 0.7, 0.09, '#ffe08a', {like: 'September 2028', weight: 400});
            grid(p, page, [0.11, 0.2, 0.98, 0.7], '#f4f4ea',
                {today: '#ff9fb8', options: {weight: 400}, past: (x, y, r) => p.line([[x - r * 0.7,
                    y + r * 0.6], [x + r * 0.7, y - r * 0.6]], 0.005, '#f4f4ea', {alpha: 0.6}),
                    mark: (x, y, r) => p.oval(x, y, r * 1.15, r * 0.95, '#ff9fb8', {line: 0.009, turn: -0.03})});
            for (const [x, c] of [[0.75, WHITE], [0.9, '#ff9fb8'], [1.0, '#8fe0ff']])
                p.box(x, 0.925, 0.09, 0.022, 0.01, c);
        },
    },
    /** One for each day; those that have gone are eaten. */
    chocolates: {
        aspect: 1.15, size: 3,
        draw(p, page) {
            p.box(0.02, 0.02, 1.11, 0.96, 0.05, ['#d9314a', '#8f1b33']);
            p.box(0.06, 0.2, 1.03, 0.74, 0.03, '#f7e3c4');
            p.text(title(page), 0.2, 0.065, 0.75, 0.095, '#ffe3a8', {like: 'September 2028', font: 'Serif'});
            p.twinkle([[0.1, 0.11], [1.04, 0.1], [0.32, 0.5], [0.8, 0.64], [0.6, 0.36]], 0.05, '#ffe3a8');
            const count = page.weeks.flat().filter(Boolean).length, [cw, ch] = [0.99 / 7, 0.7 / 5];
            for (let n = 1; n <= count; n++) {
                const x = 0.08 + ((n - 1) % 7 + 0.5) * cw;
                const y = 0.22 + (Math.floor((n - 1) / 7) + 0.5) * ch;
                const r = 0.052;
                const kind = n % 4;
                p.disc(x, y, r * 1.18, n < page.day ? '#e3c69a' : '#8f5f30', {alpha: 0.7});
                if (n < page.day) {
                    p.disc(x, y, r * 0.8, '#d1b080');
                    continue;
                }
                const c = [['#8a5230', '#54290f'], ['#fff3dc', '#e8cfa0'], ['#b5733f', '#7a4520'],
                    ['#6b3a1f', '#3f1d0b']][kind];
                if (n === page.day)
                    p.glow(x, y, r * 2, '#ffd15c', 0.9);
                if (kind === 2)
                    p.heart(x, y, r * 2, c);
                else if (kind === 3)
                    p.box(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.4, c);
                else
                    p.disc(x, y, r, c);
                p.text(n, x - r * 0.62, y - r * 0.42, r * 1.24, r * 0.84,
                    n === page.day ? '#ff6b4a' : kind === 1 ? '#8a5230' : '#ffe3c0',
                    {like: '28', weight: n === page.day ? 900 : 600});
            }
        },
    },
    corkboard: {
        aspect: 1.25, size: 3,
        draw(p, page) {
            p.box(0.02, 0.02, 1.21, 0.96, 0.035, ['#a8692f', '#7e4b1f']);
            p.box(0.06, 0.06, 1.13, 0.88, 0.015, ['#dfae6d', '#cf9850']);
            for (let i = 0; i < 60; i++)
                p.disc(0.07 + 1.11 * (i * 0.618 % 1), 0.07 + 0.86 * (i * 0.377 % 1), 0.006, '#a8692f', {alpha: 0.4});
            p.at(0.42, 0.5, {turn: -0.008}, () => p.moving(0, -0.36, {turn: 0.004, seconds: 3.4}, () => {
                p.box(-0.3, -0.37, 0.62, 0.76, 0.01, '#fffdf5');
                p.text(title(page), -0.24, -0.33, 0.5, 0.065, '#c9432f', {like: 'September 2028'});
                grid(p, page, [-0.28, -0.26, 0.58, 0.62], '#3a3f4b', {mark: (x, y, r) => p.disc(x, y, r, '#c9432f')});
            }));
            p.at(0.96, 0.3, {turn: 0.014}, () => p.moving(0, -0.13, {turn: 0.02, seconds: 2.4}, () => {
                p.box(-0.17, -0.15, 0.34, 0.32, 0.008, '#ffe97a');
                p.text(page.weekday, -0.14, -0.1, 0.28, 0.07, '#7a5a0c', {like: 'Wednesday'});
                p.text(page.day, -0.12, -0.01, 0.24, 0.14, '#7a5a0c', {like: '28', weight: 900});
            }));
            p.at(0.97, 0.7, {turn: -0.02}, () => p.moving(0, -0.13, {turn: 0.02, seconds: 2.8, phase: 0.3}, () => {
                p.box(-0.14, -0.15, 0.28, 0.32, 0.008, WHITE);
                p.within(-0.12, -0.13, 0.24, 0.22, 0, () => season(p, page.monthIndex, -0.12, -0.13, 0.24, 0.22));
            }));
            for (const [x, y, c] of [[0.42, 0.14, '#3f8fe8'], [0.96, 0.17, '#e8464f'], [0.97, 0.57, '#3fb56b']]) {
                p.disc(x + 0.006, y + 0.008, 0.02, '#000000', {alpha: 0.25});
                p.disc(x, y, 0.02, c);
                p.disc(x - 0.006, y - 0.006, 0.006, WHITE, {alpha: 0.8});
            }
        },
    },
    /** A dot for each day of the year. */
    year: {
        aspect: 2.3, size: 1.9,
        draw(p, page, ink) {
            const {year} = page;
            const at = new Date(year, page.monthIndex, page.day);
            const start = new Date(year, 0, 1);
            const dayOf = date => Math.round((date - start) / 86400000);
            const days = dayOf(new Date(year + 1, 0, 1));
            const today = dayOf(at);
            p.box(0.02, 0.02, 2.26, 0.96, 0.1, '#0f1220', {alpha: 0.45});
            for (let i = 0; i < days; i++) {
                const x = 0.115 + Math.floor(i / 7) * 0.0397, y = 0.13 + i % 7 * 0.079;
                // runs up to today
                const wave = p.time && i < today ? 0.007 * Math.max(0, p.sway(4, -i / days * 1.5)) : 0;
                p.disc(x, y, (i === today ? 0.031 + 0.006 * p.sway(1.6) : 0.0145) + wave,
                    i === today ? '#ff7a4d' : i < today ? '#ffc56b' : ink,
                    {alpha: i <= today ? 1 : 0.28});
            }
            p.text(`${page.weekday}, ${page.day} ${page.month}`, 0.11, 0.775, 1.4, 0.12, ink,
                {left: true, like: 'Wednesday, 28 September', weight: 600});
            p.text(`${Math.floor(today / days * 100)}% of ${year}`, 1.6, 0.785, 0.58, 0.095, '#ffc56b',
                {like: '88% of 2028'});
        },
    },
});
