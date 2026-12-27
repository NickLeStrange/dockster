// SPDX-License-Identifier: GPL-2.0-or-later
//
// What opens from the music widget (musicWidget.js). It can be pinned: then it is over all windows (pinnedMusic.js).

import {MusicPanel} from './musicPanel.js';
import {DockBubble} from './popup.js';

export class MusicBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource);
        this._pinned = widget.dock.docks.pinnedMusic;
    }

    open(animate) {
        if (!this.isOpen) {
            this.empty();
            this.panel = new MusicPanel(this.dock.docks, {pin: () => {
                this.close();
                this._pinned.open();
            }});
            this.box.add_child(this.panel);
        }
        super.open(animate);
    }

    sync() {
        if (this.isOpen)
            this.panel.sync();
    }
}
