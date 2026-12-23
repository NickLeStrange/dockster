// SPDX-License-Identifier: GPL-2.0-or-later
//
// Outlines for drawing with Cairo.

/** A box with round corners as the path to fill, clip or stroke, added to what there is of it. radii: one for all, or
 * [top left, top right, bottom right, bottom left] */
export function roundedBox(cr, x, y, w, h, radii) {
    const [tl, tr, br, bl] = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
    cr.newSubPath();
    cr.arc(x + w - tr, y + tr, tr, -Math.PI / 2, 0);
    cr.arc(x + w - br, y + h - br, br, 0, Math.PI / 2);
    cr.arc(x + bl, y + h - bl, bl, Math.PI / 2, Math.PI);
    cr.arc(x + tl, y + tl, tl, Math.PI, Math.PI * 3 / 2);
    cr.closePath();
}
