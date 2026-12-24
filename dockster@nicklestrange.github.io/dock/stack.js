// SPDX-License-Identifier: GPL-2.0-or-later
//
// What fans out above a folder on the dock, of files (folders.js) or of apps (appGroups.js): GNOME's popup bubble, its
// arrow pointing at the icon, with a header and a grid of icons with their names. `folder-items` of them show (10 by
// default: 2 rows of 5; rows of up to 5), the rest a scroll away.

import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {DockBubble} from './popup.js';

const COLUMNS = 5;
export const ITEM_ICON = 48;

export class Stack extends DockBubble {
    /** source: what the arrow points at */
    constructor(dock, source) {
        super(dock, source);
        this.header = new St.BoxLayout({style_class: 'dockster-stack-header'});
        this.box.add_child(this.header);
        this._grid = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL,
            style_class: 'dockster-stack-grid'});
        this.scroll = new St.ScrollView({
            style_class: 'dockster-stack-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: false,
            child: this._grid,
        });
        this.box.add_child(this.scroll);
        this.items = [];
    }

    clear() {
        this._grid.destroy_all_children();
        this.items = [];
    }

    /** Puts the items in the grid, in place of those there. */
    fill(items) {
        this.clear();
        const shown = Math.max(1, this.dock.settings.get_int('folder-items'));
        // As few rows as rows of up to five allow, each as wide as needed: 10 is 2 rows of 5, 6 is 2 of 3.
        const columns = Math.ceil(shown / Math.ceil(shown / COLUMNS));
        let row = null;
        items.forEach((item, i) => {
            if (i % columns === 0) {
                row = new St.BoxLayout({style_class: 'dockster-stack-row'});
                this._grid.add_child(row);
            }
            row.add_child(item);
        });
        this.items = items;
        this.columns = columns;
        this.rowsShown = Math.ceil(shown / columns);
        this._fitHeight();
    }

    /** Tall enough for `folder-items` of them (whole rows); the rest a scroll away. */
    _fitHeight() {
        const rows = this._grid.get_children();
        if (!rows.length) {
            this.scroll.set_height(-1);
            return;
        }
        const [, rowHeight] = rows[0].get_preferred_height(-1);
        const spacing = this._grid.get_theme_node().get_length('spacing');
        const n = Math.min(this.rowsShown, rows.length);
        this.scroll.set_height(Math.ceil(n * rowHeight + (n - 1) * spacing));
    }
}

/** A name under an icon in the grid. */
export function itemLabel(text) {
    const label = new St.Label({text, style_class: 'dockster-stack-label', x_align: Clutter.ActorAlign.CENTER});
    label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return label;
}
