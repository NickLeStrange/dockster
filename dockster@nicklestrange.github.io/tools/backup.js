#!@GJS@ -m
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Makes a backup for the dock (dock/backups.js), outside GNOME Shell: all there is to keep goes through memory. Says
// what is wrong if it can't.
//   gjs -m backup.js

import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import System from 'system';

import {backUp} from '../shared/backup.js';
import {useLanguage} from '../shared/language.js';
import {ownSettings} from './ownSettings.js';

const settings = ownSettings(), loop = new GLib.MainLoop(null, false);
useLanguage(settings.get_string('language'));
let failed = 0;
backUp(settings).catch(e => {
    print(e.message);
    failed = 1;
}).finally(() => loop.quit());
loop.run();
Gio.Settings.sync();
System.exit(failed);
