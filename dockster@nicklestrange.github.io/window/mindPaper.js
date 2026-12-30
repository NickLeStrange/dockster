// SPDX-License-Identifier: GPL-2.0-or-later
//
// A mind map on paper, or kept as a PDF or a picture: always dark on white, whatever the window looks like.

import Cairo from 'cairo';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {MindPainter} from '../shared/mindDraw.js';
import {writePng} from '../shared/pngFile.js';

Gio._promisify(Gtk.FileDialog.prototype, 'save', 'save_finish');

const MARGIN = 24; // px
const SHARP = 2; // px of a picture for each of the map
const LARGEST = 8000; // px a picture is wide or high at most

const sizeOf = (painter, map) => {
    const cr = new Cairo.Context(new Cairo.ImageSurface(Cairo.Format.A8, 1, 1)), {box} = painter.layOut(cr, map);
    cr.$dispose();
    return [Math.ceil(box.w) + 2 * MARGIN, Math.ceil(box.h) + 2 * MARGIN];
};

/** On one page, turned whichever way there is more room. file: writes it there, as a PDF, without asking */
export function printMap(window, map, notes, file = null) {
    const painter = new MindPainter({notes}), [w, h] = sizeOf(painter, map);
    const page = new Gtk.PageSetup();
    page.set_orientation(w > h ? Gtk.PageOrientation.LANDSCAPE : Gtk.PageOrientation.PORTRAIT);
    const job = new Gtk.PrintOperation({n_pages: 1, job_name: painter.titleOf(map), default_page_setup: page,
        embed_page_setup: true, unit: Gtk.Unit.POINTS});
    job.connect('draw-page', (_j, context) => {
        const cr = context.get_cairo_context();
        painter.drawFitted(cr, map, context.get_width(), context.get_height(), {most: 1});
        cr.$dispose();
    });
    if (file)
        job.export_filename = file.get_path();
    return job.run(file ? Gtk.PrintOperationAction.EXPORT : Gtk.PrintOperationAction.PRINT_DIALOG, window);
}

function draw(surface, painter, map, w, h) {
    const cr = new Cairo.Context(surface);
    cr.setSourceRGB(1, 1, 1);
    cr.paint();
    painter.drawFitted(cr, map, w, h, {margin: MARGIN * w / sizeOf(painter, map)[0]});
    cr.$dispose();
}

export function writePdf(file, map, notes) {
    const painter = new MindPainter({notes}), size = sizeOf(painter, map);
    const surface = new Cairo.PDFSurface(file.get_path(), ...size);
    draw(surface, painter, map, ...size);
    surface.finish();
}

export function writePicture(file, map, notes) {
    const painter = new MindPainter({notes}), size = sizeOf(painter, map);
    const sharp = Math.min(SHARP, LARGEST / Math.max(...size)), [w, h] = size.map(length => Math.round(length * sharp));
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, w, h);
    draw(surface, painter, map, w, h);
    writePng(surface, file.get_path());
}

/** Asks where to; null if the user would rather not. */
export async function askFile(window, name, ending) {
    const dialog = new Gtk.FileDialog({title: ending === 'pdf' ? _('Save as PDF') : _('Save as Picture'),
        initial_name: `${name.replace(/[/\\\0]/g, ' ').trim().slice(0, 80)}.${ending}`});
    try {
        return await dialog.save(window, null);
    } catch (e) {
        if (e.matches(Gtk.DialogError, Gtk.DialogError.DISMISSED) ||
            e.matches(Gtk.DialogError, Gtk.DialogError.CANCELLED))
            return null;
        throw e;
    }
}
