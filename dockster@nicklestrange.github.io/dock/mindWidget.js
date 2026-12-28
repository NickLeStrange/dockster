// SPDX-License-Identifier: GPL-2.0-or-later
//
// The mind maps' widget: a click shows all there are (mindPanel.js).

import GObject from 'gi://GObject';

import {_, n_} from '../shared/language.js';
import {MindMapsBubble} from './mindPanel.js';
import {DockWidget} from './widget.js';

const RECENT = 5; // in its menu

export const MindMapsWidget = GObject.registerClass(
class MindMapsWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this._unlisten = this.maps.listen(() => {
            this.refresh();
            this._bubble?.sync();
        });
        this.refresh();
    }

    get maps() {
        return this.dock.docks.mindMaps;
    }

    get labelText() {
        const {length} = this.maps.items;
        return `${_('Mind Maps')}${length ? ` (${length})` : ''}`;
    }

    get lookKeys() {
        return {dock: 'mindmaps-look', desktop: 'desktop-card-look'};
    }

    get cardText() {
        const {length} = this.maps.items;
        return {name: _('Mind Maps'), detail: length ? n_('1 mind map', '{count} mind maps', length) : _('None yet')};
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new MindMapsBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        const {maps} = this, painter = maps.painter();
        menu.addAction(_('New Mind Map'), () => maps.open('new'));
        for (const map of maps.items.slice(0, RECENT))
            menu.addAction(_('Open “{name}”', {name: painter.titleOf(map)}), () => maps.open(map));
    }

    stop() {
        this._unlisten?.();
        this._unlisten = null;
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
