// SPDX-License-Identifier: GPL-2.0-or-later
//
// The open tabs of a browser's windows, and going to one, through what browsers tell assistive tools (assistive.js):
// a list of tabs is among it, and each tab can be activated.

import GLib from 'gi://GLib';

const TAB = 37, TAB_LIST = 38; // roles
const SELECTED = 23; // of a state
const TRIES = 4, RETRY_MS = 150;

export function isBrowser(app) {
    return (app.get_app_info()?.get_categories() ?? '').split(';').includes('WebBrowser');
}

/** Chromium adds how much memory a tab takes to its name, in the user's language. */
function tabTitle(name) {
    return name.replace(/ - [^-]{3,40} - [\d.,]+\s?\p{L}{1,3}$/u, '');
}

export class BrowserTabs {
    constructor(assistive) {
        this._assistive = assistive;
    }

    /** For each of the windows whose tabs can be read: {window, tabs: [{title, selected, activate()}]};
     * activate is null in a browser that doesn't let others do that (GNOME Web). */
    async of(windows) {
        const known = await this._assistive.framesOf(windows);
        return Promise.all(known.map(async ({window, frame}) => ({window, tabs: await this._tabsIn(frame)})));
    }

    _all(object, wanted) {
        return this._assistive.find(object, (_child, role) => role === wanted);
    }

    async _tabsIn(frame) {
        // (more than one list where pinned tabs have their own)
        const lists = await this._assistive.retry(() => this._all(frame, TAB_LIST), TRIES, RETRY_MS);
        const tabs = await Promise.all(lists.map(async list =>
            Promise.all((await this._all(list, TAB)).map((tab, i) => this._describe(tab, list, i)))));
        return tabs.flat();
    }

    async _describe(tab, list, index) {
        const bus = this._assistive;
        const [name, selected, actions, [listDoes]] = await Promise.all([
            bus.nameOf(tab),
            bus.hasState(tab, SELECTED),
            bus.property(tab, 'Action', 'NActions'),
            bus.call(list, 'Accessible', 'GetInterfaces'),
        ]);
        // Most take a click on the tab; GTK's own tabs are chosen in their list.
        const go = actions > 0 ? () => bus.press(tab)
            : listDoes.includes('org.a11y.atspi.Selection')
                ? () => bus.call(list, 'Selection', 'SelectChild', new GLib.Variant('(i)', [index]))
                : null;
        return {
            title: tabTitle(name),
            selected,
            activate: go && (() => go().catch(e => console.warn(`dockster: can't go to the tab: ${e.message}`))),
        };
    }
}
