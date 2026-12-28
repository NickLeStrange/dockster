// SPDX-License-Identifier: GPL-2.0-or-later
//
// The window of the mind maps (window/mindWindow.js). It is a program of its own (dock/mindMaps.js starts it): the
// desktop itself has no way to print. Started again, it uses the window there is.
//   gjs -m mindmaps.js [new | the id of a map]

import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import 'gi://Gtk?version=4.0';
import System from 'system';

import {useLanguage} from '../shared/language.js';
import {MindWindow} from '../window/mindWindow.js';
import {ownSettings} from './ownSettings.js';

const APP_ID = 'io.github.nicklestrange.dockster.MindMaps'; // also in dock/appPictures.js

GLib.set_prgname(APP_ID);
const app = new Adw.Application({application_id: APP_ID, flags: Gio.ApplicationFlags.HANDLES_COMMAND_LINE});
let window = null;
app.connect('command-line', (_app, line) => {
    const [, what] = line.get_arguments();
    if (window) {
        window.open(what);
        window.present();
        return 0;
    }
    const settings = ownSettings();
    useLanguage(settings.get_string('language'));
    window = new MindWindow(app, settings);
    window.connect('destroy', () => (window = null));
    window.present();
    window.load(what).catch(e => console.error(e));
    return 0;
});
app.runAsync([APP_ID, ...System.programArgs]);
