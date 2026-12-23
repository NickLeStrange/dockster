// SPDX-License-Identifier: GPL-2.0-or-later
//
// A dock for GNOME. See dock.js (layout, pinning, overview), appIcon.js (click behaviour),
// previews.js (hover previews), autohide.js (smart hiding) and menu.js (right-click menu providers).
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

import {Dock} from './dock.js';
import {clearColours} from './iconColour.js';
import {BUILTIN_PROVIDERS, cancelPending} from './menu.js';

export const API_VERSION = 1;

export default class DockExtension extends Extension {
    constructor(metadata) {
        super(metadata);
        this._providers = new Map();
        for (const p of BUILTIN_PROVIDERS)
            this._providers.set(p.id, p);
        const ext = this;
        this.api = Object.freeze({
            version: API_VERSION,
            addMenuProvider: provider => this._addProvider(provider),
            removeMenuProvider: id => this._providers.delete(id),
            menuProviderIds: () => [...this._providers.keys()],
            get dock() {
                return ext._dock ?? null;
            },
        });
    }

    _addProvider(provider) {
        if (!provider?.id || typeof provider.build !== 'function')
            throw new Error('A menu provider needs an id and a build(ctx) function');
        this._providers.set(provider.id, {order: 100, ...provider});
    }

    menuProviders() {
        return [...this._providers.values()].sort((a, b) => a.order - b.order);
    }

    enable() {
        // The dock needs the layout manager's monitors; on login it's enabled before startup completes, which is fine.
        this._dock = new Dock(this);
    }

    disable() {
        this._dock?.destroy();
        this._dock = null;
        cancelPending();
        clearColours();
    }
}

