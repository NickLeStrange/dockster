// SPDX-License-Identifier: GPL-2.0-or-later
//
// All of GNOME in the style of the super theme a dock wears: its menus, notifications, dialogs, the overview. They get
// GNOME's own style sheet in the theme's colours (shared/recolour.js), as a theme of GNOME Shell. The menus of the top
// bar and the dialogs have the theme's frame as well, as fly-outs of the dock do.
//
// Nothing of it is kept: without this, or Dockster, GNOME has its own sheet again, or that of the user's own theme.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {contrast, cssColour, isLight, mix} from '../shared/colours.js';
import {recolour} from '../shared/recolour.js';
import {PanelSkin, setUnblurred} from './panelSkin.js';

const FOLDER = GLib.build_filenamev([GLib.get_user_cache_dir(), 'dockster', 'super-themes']);
const INTO_BAR = 6; // px: so far what stands on a menu's frame may be over the top bar, as the clock must be seen
const THINNEST = 0.6; // opacity of the theme's colour over the wallpaper in the overview
const READABLE = 4.5; // the contrast of what is written there, whatever the wallpaper is
const BLURRED_OVERVIEW = '.blurred-overview #overview'; // (the class is Blur my Shell's)
const CLEAR = 'background-color: transparent; border-color: transparent; box-shadow: none; margin: 0;';

const themeContext = () => St.ThemeContext.get_for_stage(global.stage);

/**
 * Blur my Shell has the wallpaper in the overview, where GNOME has one colour. The theme's colour goes over that, as
 * glass: as clear as its fly-outs, but never so clear that the names of apps can't be read.
 */
function overviewGlass({colour, ink, glass}) {
    const worst = isLight(colour) ? [0, 0, 0] : [255, 255, 255];
    let opacity = Math.max(THINNEST, glass);
    while (opacity < 1 && contrast(ink, mix(worst, colour, opacity)) < READABLE)
        opacity += 0.02;
    return cssColour(colour, Math.min(1, opacity));
}

/** What GNOME's sheet doesn't say: an edge round all that is on top of windows, and the theme's letters. */
function moreOf(style) {
    const {ink, accent, round, font, edge: shown} = style;
    const edge = cssColour(accent, 0.55 * shown), written = cssColour(ink);
    const small = `border: 1px solid ${edge}; border-radius: ${Math.min(round, 24)}px;`;
    return `
.popup-menu, .candidate-popup-boxpointer, .modal-dialog, .notification-banner, .osd-window, .switcher-list,
.workspace-switcher, .resize-popup, #overviewGroup { color: ${written}; }
.popup-menu-content, .candidate-popup-content, .modal-dialog, .notification-banner, .osd-window, .switcher-list,
.workspace-switcher, .resize-popup { ${small} }
.datemenu-today-button, .datemenu-today-button:insensitive { color: ${cssColour(ink, 0.8)}; }
${BLURRED_OVERVIEW} { background-color: ${overviewGlass(style)}; }
.dash-label, .window-caption { border: 1px solid ${edge}; }
${font ? `.message-dialog-title, .datemenu-today-button .date-label, #panel .clock { font-family: ${font}; }` : ''}
`;
}

/** The dark one of GNOME's sheets: its greys say best what is what. */
function darkSheet(sheet) {
    const uri = sheet.get_uri().replace(/(-light|-dark)?\.css$/, '-dark.css'), dark = Gio.File.new_for_uri(uri);
    return dark.query_exists(null) ? dark : sheet;
}

const read = file => new TextDecoder().decode(file.load_contents(null)[1]);

/** Where a picture is that a sheet names, also from elsewhere. */
const addressIn = sheet => url => /^[a-z]+:/i.test(url) ? url : sheet.get_parent().resolve_relative_path(url).get_uri();

/** The theme's frame round something of GNOME's, in whose place it goes, with that in it. */
class Framed {
    constructor(content) {
        const {x_align, y_align, x_expand, y_expand} = content;
        this._content = content;
        this._layers = new St.Widget({layout_manager: new Clutter.BinLayout(), x_align, y_align, x_expand, y_expand});
        Framed._swap(content, this._layers);
        this._skin = new PanelSkin();
        this._layers.add_child(this._skin);
        this._layers.add_child(content);
        setUnblurred(content, true);
        this._layers.connect('destroy', () => (this._layers = null)); // with what it is in
    }

    static _swap(old, other) {
        const parent = old.get_parent();
        if (parent instanceof St.Bin)
            parent.set_child(other);
        else
            parent.replace_child(old, other);
    }

    get isGone() {
        return !this._layers;
    }

    /** hangs: from the top bar */
    setLook(look, hangs) {
        this._skin.setLook(look);
        const {theme} = look.dress.skin, rises = theme.crests.filter(crest => crest.get('at', 'top') === 'top')
            .map(crest => theme.number(crest, 'rise', theme.sizeOf(crest).height / 2));
        const hanging = hangs ? `margin-top: ${Math.max(0, Math.max(0, ...rises) - INTO_BAR)}px;` : null;
        for (const [actor, style] of [[this._layers, hanging],
            [this._content, `${CLEAR} padding: ${look.dress.padding}px;`]]) {
            if (actor.get_style() !== style) // (that has all in it styled anew)
                actor.set_style(style);
        }
    }

    undo() {
        if (!this._layers)
            return;
        const layers = this._layers;
        layers.remove_child(this._content);
        Framed._swap(layers, this._content);
        this._content.set_style(null);
        setUnblurred(this._content, false);
        layers.destroy();
    }
}

export class SuperGnome {
    constructor(docks) {
        this._docks = docks;
        this._framed = new Map(); // GNOME's box -> Framed
        docks.settings.connectObject('changed::super-desktop', () => this.sync(), 'changed::super-gnome',
            () => this.sync(), 'changed::panels-blur', () => this._syncFrames(), this);
    }

    /** SuperTheme.panelStyle() of what a dock wears, or null: GNOME looks as ever. */
    get _style() {
        const {settings, superPanels} = this._docks;
        return settings.get_boolean('super-desktop') && settings.get_boolean('super-gnome') && superPanels.skin
            ? superPanels.style : null;
    }

    /** A dock got dressed or undressed, or a setting has changed. */
    sync() {
        if (!this._style) {
            this._undress();
            return;
        }
        if (!this._on) {
            this._on = true;
            // Light or dark, or another theme of GNOME Shell: that is what is to be coloured then.
            themeContext().connectObject('changed', () => this.queue(), this);
            ['_leftBox', '_centerBox', '_rightBox'].forEach(box =>
                Main.panel[box].connectObject('child-added', () => this.queue(), this));
            Main.layoutManager.modalDialogGroup.connectObject('child-added', () => this.queue(), this);
        }
        this._syncSheet();
        this._syncFrames();
    }

    /** Soon: who adds something isn't done with it yet, and a dock that gets dressed may only just be being made. */
    queue() {
        this._idleId ||= GLib.idle_add(GLib.PRIORITY_HIGH_IDLE, () => {
            this._idleId = 0;
            this.sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    // ---- The style sheet ----

    _syncSheet() {
        const now = Main.getThemeStylesheet()?.get_path() ?? null, isOurs = Boolean(now) && now === this._sheet;
        if (!isOurs)
            this._before = now; // the user's own theme
        const usual = themeContext().get_theme().default_stylesheet, key = JSON.stringify([this._style, this._before,
            usual.get_uri()]);
        if (isOurs && key === this._key)
            return;
        this._key = key;
        const own = this._before ? [Gio.File.new_for_path(this._before)] : [];
        const css = [darkSheet(usual), ...own]
            .map(sheet => recolour(read(sheet), this._style, addressIn(sheet), sheet.equal(usual)))
            .concat(moreOf(this._style)).join('\n');
        const name = GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, css, -1).slice(0, 16);
        const path = GLib.build_filenamev([FOLDER, `gnome-${name}.css`]), old = this._sheet;
        GLib.mkdir_with_parents(FOLDER, 0o700);
        GLib.file_set_contents(path, css);
        this._sheet = path;
        this._load(path);
        if (old && old !== path)
            Gio.File.new_for_path(old).delete_async(GLib.PRIORITY_LOW, null, null);
    }

    _load(path) {
        Main.setThemeStylesheet(path);
        Main.loadTheme();
    }

    _dropSheet() {
        if (!this._sheet)
            return;
        if (Main.getThemeStylesheet()?.get_path() === this._sheet)
            this._load(this._before);
        Gio.File.new_for_path(this._sheet).delete_async(GLib.PRIORITY_LOW, null, null);
        this._sheet = this._key = this._before = null;
    }

    // ---- The frames ----

    /** GNOME's boxes that get one: those of the top bar's menus, and of dialogs. One that is open waits. */
    get _boxes() {
        const menus = Object.values(Main.panel.statusArea).map(button => button?.menu)
            .filter(menu => menu?.box?.has_style_class_name('popup-menu-content'));
        menus.filter(menu => menu.isOpen && !this._framed.has(menu.box)).forEach(menu => {
            menu.disconnectObject(this);
            menu.connectObject('open-state-changed', () => this.queue(), this);
        });
        const dialogs = Main.layoutManager.modalDialogGroup.get_children()
            .flatMap(dialog => dialog.dialogLayout?.get_children() ?? [])
            .filter(box => box.has_style_class_name?.('modal-dialog'));
        return [...menus.filter(menu => !menu.isOpen).map(({box}) => box), ...dialogs];
    }

    _syncFrames() {
        const look = this._on && this._docks.superPanels.look;
        if (!look)
            return;
        for (const [box, framed] of this._framed) {
            if (framed.isGone)
                this._framed.delete(box);
        }
        for (const box of this._boxes) {
            if (!this._framed.has(box) && box.get_parent())
                this._framed.set(box, new Framed(box));
        }
        this._framed.forEach((framed, box) => framed.setLook(look, box.has_style_class_name('popup-menu-content')));
    }

    _undress() {
        if (this._idleId)
            GLib.Source.remove(this._idleId);
        this._idleId = 0;
        if (!this._on)
            return;
        this._on = false;
        themeContext().disconnectObject(this);
        ['_leftBox', '_centerBox', '_rightBox'].forEach(box => Main.panel[box].disconnectObject(this));
        Main.layoutManager.modalDialogGroup.disconnectObject(this);
        Object.values(Main.panel.statusArea).forEach(button => button?.menu?.disconnectObject?.(this));
        this._framed.forEach(framed => framed.undo());
        this._framed.clear();
        this._dropSheet();
    }

    stop() {
        this._docks.settings.disconnectObject(this);
        this._undress();
    }
}
