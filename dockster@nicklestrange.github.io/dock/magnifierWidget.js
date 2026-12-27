// SPDX-License-Identifier: GPL-2.0-or-later
//
// The magnifying glass on the dock (magnifier.js does the work): a click switches it on or off, and the wheel over it
// zooms.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';

import {_} from '../shared/language.js';
import {zoomText} from './magnifier.js';
import {notches} from './wheel.js';
import {DockWidget} from './widget.js';

const ZOOMS = [1.5, 2, 3, 4, 6, 8];

export const MagnifierWidget = GObject.registerClass(
class MagnifierWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this._stopFollowing = this._magnifier.follow(() => this.syncLabel());
        this.connect('scroll-event', (_actor, event) => {
            const by = notches(event);
            if (by)
                this._magnifier.turn(by);
            return Clutter.EVENT_STOP;
        });
        this.refresh();
    }

    get _magnifier() {
        return this.dock.docks.magnifier;
    }

    get labelText() {
        return this._magnifier.isOn
            ? _('Magnifier: {zoom}', {zoom: zoomText(this._magnifier.zoom)})
            : _('Magnifier');
    }

    get lookKeys() {
        return {dock: 'magnifier-look', desktop: 'desktop-card-look'};
    }

    activate() {
        this.dock.previews.close();
        this._magnifier.toggle();
    }

    addMenuItems(menu) {
        const magnifier = this._magnifier;
        menu.addAction(magnifier.isOn ? _('Switch Off') : _('Switch On'), () => magnifier.toggle());
        for (const zoom of ZOOMS.filter(value => value <= magnifier.most))
            menu.addAction(_('{zoom} as Large', {zoom: zoomText(zoom)}), () => magnifier.setZoom(zoom));
    }

    stop() {
        this._stopFollowing?.();
        this._stopFollowing = null;
    }
});
