// SPDX-License-Identifier: GPL-2.0-or-later
//
// Choosing an image file.

import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';

/** Calls picked(uri), unless it is cancelled. */
export function chooseImage(window, title, picked) {
    const images = new Gtk.FileFilter({name: _('Images')});
    images.add_mime_type('image/*');
    const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
    filters.append(images);
    const dialog = new Gtk.FileDialog({title, modal: true, filters});
    dialog.open(window, null, (_d, result) => {
        try {
            const file = dialog.open_finish(result);
            if (file)
                picked(file.get_uri());
        } catch {
            // cancelled
        }
    });
}
