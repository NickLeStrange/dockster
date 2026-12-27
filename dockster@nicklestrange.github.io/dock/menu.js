// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's right-click app menu is assembled from *menu providers*, so it can be extended without touching the
// dock: the built-in items below are providers too, and other extensions can add their own through the dock's API
// (see extension.js).
//
// A provider is {id, order, group?, build(ctx)}. build() adds items with ctx.addAction(label, callback) or
// ctx.addItem(popupMenuItem); providers run in `order`, and a separator goes between different `group`s
// (default: the provider's id).

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {hideProvider, iconProvider, launchProvider, pinProvider, placesProvider, recentProvider, uninstallProvider,
    waysProvider} from './menuApp.js';
import {propertiesProvider} from './menuProperties.js';
import {tabsProvider} from './menuTabs.js';
import * as Windows from './menuWindows.js';
import {DockPopup} from './popup.js';

export class AppMenu extends DockPopup {
    /**
     * icon: an app's on the dock, or in an app folder (then source is what the menu points at); within: the menu it was
     * opened in, at: and where; chosen(): something was done with the app, so that one can go too
     */
    constructor(icon, source = icon, {within = null, at = null, chosen = () => {}} = {}) {
        super(icon.dock, source, {within, at, alignment: within ? 0 : 0.5});
        this._icon = icon;
        this._chosen = chosen;
    }

    /** Made anew each time, also when GNOME opens it: the pointer came here from another open menu. */
    open(animate) {
        if (!this.isOpen) {
            this.dock.previews.close();
            this._rebuild();
        }
        super.open(animate);
    }

    _rebuild() {
        this.removeAll();
        const icon = this._icon;
        const providers = icon.dock.menuProviders();
        let lastGroup = null;
        for (const provider of providers) {
            const section = new PopupMenu.PopupMenuSection();
            const ctx = {
                app: icon.app,
                icon,
                dock: icon.dock,
                windows: icon.windows,
                menu: section,
                close: () => {
                    this.close();
                    this._chosen();
                },
                // stays: it only changes what is on the dock
                addAction: (label, callback, {stays = false} = {}) => section.addAction(label, () => {
                    if (!stays)
                        this._chosen();
                    callback();
                }),
                addItem: item => section.addMenuItem(item),
            };
            try {
                provider.build(ctx);
            } catch (e) {
                console.warn(`dockster: menu provider ${provider.id}: ${e.message}`);
                continue;
            }
            if (!section.numMenuItems) { // (not isEmpty(): Uninstall is hidden at first)
                section.destroy();
                continue;
            }
            const group = provider.group ?? provider.id;
            if (lastGroup !== null && group !== lastGroup)
                this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            this.addMenuItem(section);
            lastGroup = group;
        }
    }
}

export const BUILTIN_PROVIDERS = [
    {id: 'windows', order: 10, build: Windows.windowsProvider},
    {id: 'minimize', order: 12, build: Windows.minimizeProvider},
    {id: 'tabs', order: 15, build: tabsProvider},
    {id: 'launch', order: 20, build: launchProvider},
    {id: 'recent', order: 21, group: 'launch', build: recentProvider},
    {id: 'ways', order: 22, group: 'launch', build: waysProvider},
    {id: 'pip', order: 39, group: 'on-top', build: Windows.pipProvider},
    {id: 'on-top', order: 40, build: Windows.onTopProvider},
    {id: 'centre', order: 41, group: 'on-top', build: Windows.centreProvider},
    {id: 'workspace', order: 42, group: 'on-top', build: Windows.workspaceProvider},
    {id: 'pin', order: 50, group: 'app', build: pinProvider},
    {id: 'places', order: 52, group: 'app', build: placesProvider},
    {id: 'hide', order: 53, group: 'app', build: hideProvider},
    {id: 'group', order: 51, group: 'app', build: Windows.groupProvider},
    {id: 'icon', order: 54, group: 'app', build: iconProvider},
    {id: 'properties', order: 55, group: 'app', build: propertiesProvider},
    {id: 'uninstall', order: 60, group: 'app', build: uninstallProvider},
    {id: 'close', order: 89, group: 'quit', build: Windows.closeProvider},
    {id: 'quit', order: 90, build: Windows.quitProvider},
    {id: 'stop', order: 91, group: 'quit', build: Windows.stopProvider},
];
