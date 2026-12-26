// SPDX-License-Identifier: GPL-2.0-or-later
//
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Dockster's settings window; its pages are in prefs/.

import GLib from 'gi://GLib';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {aboutPage} from './prefs/aboutPage.js';
import {appsPage} from './prefs/appsPage.js';
import {backupPage} from './prefs/backupPage.js';
import {dockPage} from './prefs/dockPage.js';
import {keysPage} from './prefs/keysPage.js';
import {lookPage} from './prefs/lookPage.js';
import {widgetsPage} from './prefs/widgetsPage.js';
import {languageTag, useLanguage} from './shared/language.js';

export default class DocksterPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        useLanguage(settings.get_string('language'));
        const pages = [dockPage(settings, window), lookPage(settings), widgetsPage(settings, window), keysPage(settings, window),
            appsPage(settings, window), backupPage(settings, window), aboutPage(this.metadata)];
        pages.forEach(page => window.add(page));
        // In another language all of it is made anew, with settings of its own, once the list it was chosen from has closed.
        const shown = languageTag(), changed = settings.connect('changed::language', () => {
            useLanguage(settings.get_string('language'));
            if (languageTag() === shown)
                return;
            settings.disconnect(changed);
            GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                pages.forEach(page => window.remove(page));
                this.fillPreferencesWindow(window);
                return GLib.SOURCE_REMOVE;
            });
        });
    }
}
