// SPDX-License-Identifier: GPL-2.0-or-later
//
// Colours: of an app's running marks, the most used colour of its icon; and those of the settings.
//
// The icon is rendered small (32 px) and its opaque pixels counted by colour (each channel rounded to 16 levels, so
// shading of one colour counts as one). Greys, whites and blacks count only when the icon has hardly any colour: a
// white bag with coloured shapes on it gets the shapes' colour, an all-grey icon its grey. The winning colour is the
// average of its pixels, made lighter or darker if needed so it shows on the dock. Worked out once per icon.

import GdkPixbuf from 'gi://GdkPixbuf';
import St from 'gi://St';

const SAMPLE_PX = 32;
const OPAQUE = 128; // alpha
const LEVELS = 16;
const MIN_SATURATION = 0.25;
const MIN_COLOURFUL_SHARE = 0.1; // of the opaque pixels, for colour to win over greys
const MIN_LIGHTNESS = 0.55; // on a dark dock
const MAX_LIGHTNESS = 0.45; // on a light one
const FALLBACK = [255, 255, 255];

const cache = new Map(); // icon (string) -> [r, g, b]
let iconTheme = null;

/** Forget them (the dock is going). */
export function clearColours() {
    cache.clear();
    iconTheme = null;
}

/** [r, g, b] (0..255) for the app's marks, on a light or dark dock. */
export function appColour(app, light) {
    return iconColour(app.get_app_info()?.get_icon() ?? null, light);
}

/** The same for any icon (a Gio.Icon). */
export function iconColour(gicon, light) {
    const key = gicon?.to_string() ?? '';
    if (!cache.has(key))
        cache.set(key, gicon ? fromIcon(gicon) : FALLBACK);
    return light ? darken(cache.get(key)) : lighten(cache.get(key));
}

export function cssColour([r, g, b], alpha = 1) {
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

/** [r, g, b] of a setting's "#rrggbb", or null. */
export function parseColour(hex) {
    return /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : null;
}

/** Light enough for dark things to show better on it than light ones. */
export function isLight([r, g, b]) {
    return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

function fromIcon(gicon) {
    try {
        iconTheme ??= new St.IconTheme();
        const file = iconTheme.lookup_by_gicon(gicon, SAMPLE_PX, 0)?.get_filename();
        if (!file)
            return FALLBACK;
        return dominant(GdkPixbuf.Pixbuf.new_from_file_at_size(file, SAMPLE_PX, SAMPLE_PX));
    } catch (e) {
        console.debug(`dockster: no icon colour for ${gicon.to_string()}: ${e.message}`);
        return FALLBACK;
    }
}

/** The most used colour of the image's opaque pixels, as described at the top. Exported for tests. */
export function dominant(pixbuf) {
    const px = pixbuf.get_pixels();
    const stride = pixbuf.get_rowstride();
    const n = pixbuf.get_n_channels();
    const alpha = pixbuf.get_has_alpha();
    const colourful = new Map();
    const neutral = new Map();
    let opaque = 0, colourfulCount = 0;
    for (let y = 0; y < pixbuf.get_height(); y++) {
        for (let x = 0; x < pixbuf.get_width(); x++) {
            const i = y * stride + x * n;
            if (alpha && px[i + 3] < OPAQUE)
                continue;
            const rgb = [px[i], px[i + 1], px[i + 2]];
            opaque++;
            const isColourful = saturation(rgb) >= MIN_SATURATION;
            if (isColourful)
                colourfulCount++;
            const bucket = rgb.map(c => Math.floor(c * LEVELS / 256)).join(',');
            const map = isColourful ? colourful : neutral;
            const entry = map.get(bucket) ?? {count: 0, sum: [0, 0, 0]};
            entry.count++;
            rgb.forEach((c, k) => (entry.sum[k] += c));
            map.set(bucket, entry);
        }
    }
    if (!opaque)
        return FALLBACK;
    const pool = colourfulCount >= opaque * MIN_COLOURFUL_SHARE ? colourful : neutral;
    let best = null;
    for (const entry of pool.values()) {
        if (!best || entry.count > best.count)
            best = entry;
    }
    return best.sum.map(s => Math.round(s / best.count));
}

function saturation([r, g, b]) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    return max === 0 ? 0 : (max - min) / max;
}

/** Raise the colour's lightness (HSL) to at least MIN_LIGHTNESS, keeping its hue. */
function lighten(rgb) {
    const [r, g, b] = rgb.map(c => c / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (l >= MIN_LIGHTNESS)
        return rgb;
    // Mix towards white just enough to reach the lightness wanted.
    const t = (MIN_LIGHTNESS - l) / (1 - l);
    return rgb.map(c => Math.round(c + (255 - c) * t));
}

/** And to at most MAX_LIGHTNESS. */
function darken(rgb) {
    const l = (Math.max(...rgb) + Math.min(...rgb)) / 2 / 255;
    return l <= MAX_LIGHTNESS ? rgb : rgb.map(c => Math.round(c * MAX_LIGHTNESS / l));
}
