// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a super theme draws behind an entry of the start menu that is pointed at or chosen: its <entry>. Each entry gets
// its own the first time it is needed, and has Dockster's plain colour until the picture is there.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {SuperLook} from './superLook.js';
import {scaleFactor, toggleStyleClass} from './util.js';

const SETTLED_MS = 150; // an entry that is being made wider needs no picture for each width on the way
const [CHOSEN, DRAWN] = ['dockster-start-chosen', 'dockster-start-drawn'];

/** A button in the start menu. docks: whose super theme it follows; contents: what is on it */
export const Entry = GObject.registerClass(
class Entry extends St.Button {
    constructor(docks, contents, {style_class: name = '', ...rest}) {
        super({style_class: `dockster-start-row ${name}`, can_focus: true, track_hover: true, x_expand: true, ...rest});
        this._docks = docks;
        this._holder = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true});
        this._holder.add_child(contents);
        this.set_child(this._holder);
        for (const what of ['pseudo-class', 'style-class', 'mapped'])
            this.connect(`notify::${what}`, () => this._syncLook());
        this.connect('notify::allocation', () => this._settle());
        this.connect('destroy', () => this._forgetLook());
    }

    vfunc_allocate(box) {
        super.vfunc_allocate(box);
        this._placeLook();
        if (this._isEarly) // (its size may be what it was: that isn't announced)
            this._settle();
        this._isEarly = false;
    }

    /** It is drawn from the top left of all of the button, not of what is on it. */
    _placeLook() {
        const {_look: look, _holder: holder} = this;
        look?.set_translation(-holder.x - look.x, -holder.y - look.y, 0);
    }

    /** What the theme has for it: {skin, element}, or null. */
    get _theme() {
        const {contrast, superPanels: {skin}} = this._docks, element = skin?.theme.entry;
        return element && !contrast.on ? {skin, element} : null;
    }

    /** Its picture, or null: there is none yet, but there will be. */
    picture() {
        const {skin, element} = this._theme ?? {}, scale = scaleFactor();
        if (!skin)
            return null;
        const [w, h] = [this.width, this.height].map(size => Math.round(size / scale));
        return skin.pictures.get({element: skin.theme.things.indexOf(element), w, h, scale: scale * skin.density,
            layout: 'dock'});
    }

    _syncLook() {
        if (!this.mapped) {
            this._dropLook();
            return;
        }
        const is = name => this.has_style_pseudo_class(name);
        const isPointed = is('hover') || is('focus'), isChosen = this.has_style_class_name(CHOSEN);
        if (isPointed || isChosen)
            this._makeLook();
        this._look?.setState('hover', isPointed);
        this._look?.setState('chosen', isChosen);
    }

    _makeLook() {
        this._isEarly = !this.has_allocation();
        if (this._isEarly)
            return;
        const {skin} = this._theme ?? {}, picture = this.picture();
        if (picture && picture.folder === this._folder)
            return;
        this._dropLook();
        if (picture) {
            this._folder = picture.folder;
            this._look = new SuperLook(picture, skin.density, skin.clock, skin.fields);
            this._holder.insert_child_at_index(this._look, 0);
            toggleStyleClass(this, DRAWN, true);
        } else if (skin) {
            this._stopWaiting = skin.pictures.follow(() => this._syncLook());
        }
    }

    _dropLook() {
        this._stopWaiting?.();
        const look = this._look;
        this._stopWaiting = this._look = this._folder = null;
        if (look) {
            look.destroy();
            toggleStyleClass(this, DRAWN, false);
        }
    }

    /** It has another size: once that stays. */
    _settle() {
        if (this._settleId)
            GLib.source_remove(this._settleId);
        this._settleId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLED_MS, () => {
            this._settleId = 0;
            this._syncLook();
            return GLib.SOURCE_REMOVE;
        });
    }

    _forgetLook() {
        this._stopWaiting?.();
        this._stopWaiting = this._look = null;
        if (this._settleId)
            GLib.source_remove(this._settleId);
        this._settleId = 0;
    }
});
