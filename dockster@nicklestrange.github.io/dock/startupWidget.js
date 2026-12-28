// SPDX-License-Identifier: GPL-2.0-or-later
//
// The widget for what starts with the session: a click shows it all (startupPanel.js).

import GObject from 'gi://GObject';

import {_} from '../shared/language.js';
import {StartupBubble} from './startupPanel.js';
import {DockWidget} from './widget.js';

export const StartupWidget = GObject.registerClass(
class StartupWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.refresh();
    }

    get labelText() {
        return _('Startup Apps');
    }

    get lookKeys() {
        return {dock: 'startup-look', desktop: 'desktop-card-look'};
    }

    get cardText() {
        return {name: _('Startup Apps'), detail: _('What starts by itself')};
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new StartupBubble(this);
        this._bubble.toggle();
    }

    _show(view) {
        if (!this._bubble?.isOpen)
            this.activate();
        this._bubble.show(view);
    }

    addMenuItems(menu) {
        menu.addAction(_('Add App'), () => this._show('add'));
        menu.addAction(_('Services'), () => this._show('services'));
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
