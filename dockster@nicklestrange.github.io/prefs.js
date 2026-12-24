// SPDX-License-Identifier: GPL-2.0-or-later
//
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Dockster's settings window; its pages are in prefs/.

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {aboutPage} from './prefs/aboutPage.js';
import {appsPage} from './prefs/appsPage.js';
import {backupPage} from './prefs/backupPage.js';
import {dockPage} from './prefs/dockPage.js';
import {keysPage} from './prefs/keysPage.js';
import {lookPage} from './prefs/lookPage.js';
import {widgetsPage} from './prefs/widgetsPage.js';

export default class DocksterPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.add(dockPage(settings, window));
        window.add(lookPage(settings));
        window.add(widgetsPage(settings, window));
        window.add(keysPage(settings, window));
        window.add(appsPage(settings, window));
        window.add(backupPage(settings, window));
        window.add(aboutPage(this.metadata));
    }
}
