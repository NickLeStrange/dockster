#!@GJS@ -m
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Makes a picture see-through outside a line drawn by hand (dock/screenshot.js).
//   gjs -m cut.js FILE.png [[x,y],…]

import Cairo from 'cairo';

import {writePng} from '../shared/pngFile.js';

const [path, points] = ARGV;
const picture = Cairo.ImageSurface.createFromPNG(path);
const cut = new Cairo.ImageSurface(Cairo.Format.ARGB32, picture.getWidth(), picture.getHeight());
const cr = new Cairo.Context(cut);
JSON.parse(points).forEach(([x, y]) => cr.lineTo(x, y));
cr.closePath();
cr.setSourceSurface(picture, 0, 0);
cr.fill();
cr.$dispose();
writePng(cut, path);
