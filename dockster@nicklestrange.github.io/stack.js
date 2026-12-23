// SPDX-License-Identifier: GPL-2.0-or-later
//
// What fans out above a folder on the dock, of files (folders.js) or of apps (appGroups.js): GNOME's popup bubble, its
// arrow pointing at the icon, with a header and a grid of icons with their names. `folder-items` of them show (10 by
// default: 2 rows of 5; rows of up to 5), the rest a scroll away.

import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

const COLUMNS = 5;
export const ITEM_ICON = 48;

export class Stack extends PopupMenu.PopupMenu {
    /** source: what the arrow points at */
    constructor(dock, source) {
        super(source, 0.5, dock.side);
        this._dock = dock;
        this.actor.add_style_class_name('dockster-stack');
        Main.uiGroup.add_child(this.actor);
        this.actor.hide();
        // GNOME's theme paints menus on their content box and leaves the bubble's arrow without a colour, so it
        // doesn't show. The bubble is drawn whole instead (box and arrow, one shape) in the theme's own menu colours,
        // read from a hidden stand-in each time it opens (the theme can change, light or dark).
        this._themeProbe = new St.Widget({style_class: 'popup-menu-content', visible: false});
        this.actor.add_child(this._themeProbe);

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

    open(animate) {
        this._matchTheme();
        super.open(animate);
    }

    _matchTheme() {
        const node = this._themeProbe.get_theme_node();
        const css = c => `rgba(${c.red}, ${c.green}, ${c.blue}, ${(c.alpha / 255).toFixed(3)})`;
        const radius = node.get_border_radius(St.Corner.TOPLEFT);
        const border = node.get_border_width(St.Side.TOP);
        this.actor.set_style(`-arrow-background-color: ${css(node.get_background_color())}; ` +
            `-arrow-border-color: ${css(node.get_border_color(St.Side.TOP))}; -arrow-border-width: ${border}px; ` +
            `-arrow-border-radius: ${radius}px;`);
        this.box.set_style('background-color: transparent; border-color: transparent; box-shadow: none;');
    }

    // GNOME opens a menu only if it has menu items; the stack's are its own (header, grid).
    isEmpty() {
        return false;
    }

    clear() {
        this._grid.destroy_all_children();
        this.items = [];
    }

    /** Puts the items in the grid, in place of those there. */
    fill(items) {
        this.clear();
        const shown = Math.max(1, this._dock.settings.get_int('folder-items'));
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
