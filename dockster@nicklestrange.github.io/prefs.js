// SPDX-License-Identifier: GPL-2.0-or-later
//
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Dockster's settings in GNOME's own window, which its Extensions app and others open. They are in prefs/, for this
// window and for Dockster's own (window/).

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {PACKAGE_VERSION} from 'resource:///org/gnome/Shell/Extensions/js/misc/config.js';

import {languageGroup} from './prefs/general.js';
import {loadLooks} from './prefs/lookFiles.js';
import {lockedBanner} from './prefs/rows.js';
import {PAGES, TOPICS} from './prefs/topics.js';
import {_, isRightToLeft, languageTag, useLanguage} from './shared/language.js';

let usual = null; // GTK's direction, which is one for all windows

/**
 * The window goes from right to left in Arabic and the like, whatever the PC is in; until it closes, as others may use
 * GTK after it.
 */
function setDirection(window) {
    if (usual === null) {
        usual = Gtk.Widget.get_default_direction();
        window.connect('close-request', () => {
            Gtk.Widget.set_default_direction(usual);
            usual = null;
            return false;
        });
    }
    Gtk.Widget.set_default_direction(isRightToLeft() ? Gtk.TextDirection.RTL : Gtk.TextDirection.LTR);
}

export default class DocksterPreferences extends ExtensionPreferences {
    async fillPreferencesWindow(window) {
        const settings = this.getSettings();
        useLanguage(settings.get_string('language'));
        window.search_enabled = true; // GNOME has it off for extensions
        window.modal = false; // or it can't be minimised, and the show desktop button leaves it
        setDirection(window);
        await loadLooks();
        let updates = null;
        if (this.metadata.releases) { // (not from extensions.gnome.org, which updates it itself)
            const {updateGroups} = await import('./prefs/updates.js');
            updates = updateGroups(this, settings, window, PACKAGE_VERSION);
        }
        const context = {settings, window, metadata: this.metadata, updates};
        const pages = PAGES.map(([title, icon, topics]) => {
            const page = new Adw.PreferencesPage({title: _(title), icon_name: icon, banner: lockedBanner(settings)});
            topics.flatMap(wanted => TOPICS.find(({id}) => id === wanted).groups(context))
                .forEach(group => page.add(group));
            return page;
        });
        // First of all: a newer version, and the way out of a language that one can't read.
        [updates?.news, languageGroup(settings)].filter(Boolean).forEach((group, i) => pages[0].insert(group, i));
        pages.forEach(page => window.add(page));
        // In another language all of it is made anew, with settings of its own, once the list it was chosen from has
        // closed.
        const shown = languageTag();
        const changed = settings.connect('changed::language', () => {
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
