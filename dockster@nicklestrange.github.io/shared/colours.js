// SPDX-License-Identifier: GPL-2.0-or-later
//
// Colours as [r, g, b], 0 to 255 each, and how the settings and CSS write them.

/** [r, g, b] of a setting's "#rrggbb", or null. */
export function parseColour(hex) {
    return /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : null;
}

export function cssColour([r, g, b], alpha = 1) {
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

/** t of the way from one to another. */
export const mix = (from, to, t) => from.map((c, i) => Math.round(c + (to[i] - c) * t));

/** Light enough for dark things to show better on it than light ones. */
export function isLight([r, g, b]) {
    return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

/** CSS that fills with one colour, or from the first of them to the last. */
export function cssFill(colours, alpha = 1, direction = 'horizontal') {
    if (colours.length === 1)
        return `background-color: ${cssColour(colours[0], alpha)};`;
    return `background-gradient-direction: ${direction}; background-gradient-start: ${cssColour(colours[0], alpha)}; ` +
        `background-gradient-end: ${cssColour(colours.at(-1), alpha)};`;
}
