#!@GJS@ -m
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Opens a screenshot to be drawn on (editorWindow.js). It is a program of its own (dock/screenshot.js starts it), so
// that the desktop goes on whatever happens here.
//   gjs -m editor.js FILE.png [language]

import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {useLanguage} from '../shared/language.js';
import {Editor} from './editorWindow.js';

const APP_ID = 'io.github.nicklestrange.dockster.Screenshot'; // also in dock/appPictures.js

useLanguage(ARGV[1] ?? '');
GLib.set_prgname(APP_ID);
const app = new Adw.Application({application_id: APP_ID,
    flags: Gio.ApplicationFlags.NON_UNIQUE | Gio.ApplicationFlags.HANDLES_OPEN});
app.connect('open', (_a, [file]) => new Editor(app, file).present());
app.connect('activate', () => printerr('Which picture? editor.js FILE.png'));
app.run(['editor', ARGV[0]]);
