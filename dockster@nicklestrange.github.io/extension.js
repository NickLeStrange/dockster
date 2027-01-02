// SPDX-License-Identifier: GPL-2.0-or-later
//
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// A dock for GNOME. The modules in dock/ run in GNOME Shell, those in prefs/ in the settings window, and those in
// shared/ in both; dock/docks.js makes a dock for each display that has one, and dock/dock.js puts it together.
//
// Extending the dock from another extension:
//
//   const dock = Main.extensionManager.lookup('dockster@nicklestrange.github.io')?.stateObj?.api;
//   dock?.addMenuProvider({id: 'my-ext', order: 70, build(ctx) {
//       ctx.addAction('Do something', () => doSomething(ctx.app));
//   }});
//   // and in disable(): dock?.removeMenuProvider('my-ext');
//
// The API object stays the same while the dock is enabled; providers registered before a dock restart are kept.

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Docks} from './dock/docks.js';
import {stopChoosing} from './dock/chooseImage.js';
import {closeQuestion} from './dock/confirm.js';
import {forgetUndo} from './dock/contents.js';
import {clearColours} from './dock/iconColour.js';
import {LoginView} from './dock/loginView.js';
import {BUILTIN_PROVIDERS} from './dock/menu.js';
import {cancelPending} from './dock/menuProperties.js';
import {forgetCopied} from './dock/noteEditor.js';
import {forgetFonts} from './dock/noteMenus.js';
import {forgetOwnPictures} from './dock/ownPictures.js';
import {forgetAllUnsaved} from './dock/store.js';
import {Timekeeper} from './dock/timekeeper.js';
import {stopSettling} from './dock/windows.js';
import {forgetLanguage, languageTag, useLanguage} from './shared/language.js';
import {forgetData} from './shared/lookPictures.js';
import {forgetSizes} from './shared/pen.js';
import {forgetCountries} from './shared/region.js';

const API_VERSION = 1;

export default class DocksterExtension extends Extension {
    constructor(metadata) {
        super(metadata);
        this._providers = new Map(BUILTIN_PROVIDERS.map(provider => [provider.id, provider]));
        this.api = Object.freeze({
            version: API_VERSION,
            addMenuProvider: provider => this._addProvider(provider),
            removeMenuProvider: id => this._providers.delete(id),
            menuProviderIds: () => [...this._providers.keys()],
        });
    }

    enable() {
        this._settings = this.getSettings();
        useLanguage(this._settings.get_string('language'));
        this._settings.connectObject('changed::language', () => this._changeLanguage(), this);
        this._loginView = new LoginView(this._settings);
        this._time = new Timekeeper(this._settings);
        Main.sessionMode.connectObject('updated', () => this._sync(), this);
        this._sync();
    }

    /** The session mode "unlock-dialog" is only for the alarms and the stopwatch, which must ring while the screen is
     * locked. All else is gone then, as it would be without that mode. */
    disable() {
        Main.sessionMode.disconnectObject(this);
        this._settings.disconnectObject(this);
        this._stopDocks();
        this._loginView.stop();
        this._time.stop();
        this._loginView = this._time = this._settings = null;
        for (const forget of [forgetCopied, forgetFonts, forgetData, forgetSizes, forgetCountries, forgetLanguage])
            forget();
        this._saving?.then(() => this._settings || forgetAllUnsaved());
    }

    get time() {
        return this._time;
    }

    /** All that has words in it is made anew. */
    _changeLanguage() {
        const before = languageTag();
        useLanguage(this._settings.get_string('language'));
        if (languageTag() === before)
            return; // (as when all settings are put back)
        this._stopDocks();
        this._sync();
    }

    /** Not before the last docks have saved what they had: these read it. */
    _sync() {
        if (this._saving)
            this._saving.then(() => this._settings && this._sync());
        else if (Main.sessionMode.isLocked)
            this._stopDocks();
        else
            this._startDocks();
    }

    _startDocks() {
        if (this._docks)
            return;
        this._docks = new Docks(this);
        this._watchUpdates().catch(e => console.error(e));
    }

    /** Not if it is from extensions.gnome.org, which updates it itself. */
    async _watchUpdates() {
        const docks = this._docks;
        if (!this.metadata.releases)
            return;
        const {UpdateWatch} = await import('./dock/updateWatch.js');
        if (this._docks === docks)
            this._updates = new UpdateWatch(this, this._settings);
    }

    _stopDocks() {
        if (!this._docks)
            return;
        this._updates?.stop();
        this._updates = null;
        this._docks.destroy();
        this._saving = this._docks.saved.catch(e => console.error(e)).then(() => (this._saving = null));
        this._docks = null;
        cancelPending();
        stopChoosing();
        closeQuestion();
        forgetUndo();
        stopSettling();
        clearColours();
        forgetOwnPictures();
    }

    menuProviders() {
        return [...this._providers.values()].sort((a, b) => a.order - b.order);
    }

    _addProvider(provider) {
        if (!provider.id || !(provider.build instanceof Function))
            throw new Error('A menu provider needs an id and a build(ctx) function');
        this._providers.set(provider.id, {order: 100, ...provider});
    }
}
