// SPDX-License-Identifier: GPL-2.0-or-later
//
// GNOME's top bar as a super theme draws it: its <topbar> behind it all, and a <topbutton> behind each button. They lie
// under what GNOME has there, which goes on working as ever, and come and go with the bar (topBar.js).
//
// A unit is a px here, as on panels. What hangs down from the bar is over the windows, so there are the states "raised"
// and "lowered", as on the dock: lowered is while a window is where that hangs.

import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {SuperLook} from './superLook.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {WindowWatch} from './windowWatch.js';

const CLASS = 'dockster-super-top';
const NAMES = {activities: 'activities', dateMenu: 'clock', quickSettings: 'system'};
const STEP = 8; // px: a button that gets a little wider, such as the clock, needn't have another picture
const HANGS = 20; // px that hang down from it, unless the theme says otherwise (bleed)

const boxes = () => [Main.panel._leftBox, Main.panel._centerBox, Main.panel._rightBox];

export class SuperTopBar {
    constructor(docks) {
        this._docks = docks;
        this._buttons = new Map(); // indicator -> {name, folder, actor}
        docks.settings.connectObject(...['super-desktop', 'super-top-bar', 'super-lower', 'top-bar']
            .flatMap(key => [`changed::${key}`, () => this.sync()]), this);
    }

    /** The dock's whose theme it has, or null: it is as GNOME has it. */
    get _wanted() {
        const {settings, superPanels: {dressed}} = this._docks;
        return settings.get_boolean('super-desktop') && settings.get_boolean('super-top-bar') &&
            settings.get_string('top-bar') !== 'never' && dressed?.theme.topBar ? dressed : null;
    }

    /** A dock got dressed or undressed, or a setting has changed. */
    sync() {
        const skin = this._wanted;
        if (!skin) {
            this._undress();
            return;
        }
        if (!this._layer)
            this._begin();
        if (skin.pictures !== this._pictures) {
            this._stopWaiting?.();
            this._pictures = skin.pictures;
            this._stopWaiting = skin.pictures.follow(() => this._queue());
        }
        this._skin = skin;
        this._place();
    }

    _begin() {
        const {panelBox} = Main.layoutManager;
        // It takes no room, and what is on it may be of any size.
        this._layer = new St.Widget({name: 'docksterSuperTop', layout_manager: new Clutter.FixedLayout(), height: 0,
            reactive: false});
        this._layer.connect('destroy', () => this._forget()); // (GNOME does so at logout)
        panelBox.insert_child_below(this._layer, Main.panel);
        Main.panel.connectObject('notify::allocation', () => this._queue(), 'notify::resource-scale',
            () => this._queue(), this);
        for (const box of boxes()) {
            box.connectObject('notify::allocation', () => this._queue(), 'child-added', () => this._queue(),
                'child-removed', () => this._queue(), this);
        }
        this._style = Main.panel.get_style(); // another extension's
        this._watch = new WindowWatch(() => this._queue());
    }

    /** Once all has its new place, before it is drawn. */
    _queue() {
        if (!this._layer)
            return;
        this._laterId ||= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._laterId = 0;
            this._place();
            return false;
        });
    }

    /** The picture of something, or null: it is being made. */
    _get(element, w) {
        const {theme, pictures} = this._skin, density = Main.panel.get_resource_scale();
        return pictures.get({element: theme.things.indexOf(element), w, h: theme.topBarStyle().height,
            scale: scaleFactor() * density, layout: 'dock'});
    }

    _make(look) {
        return new SuperLook(look, Main.panel.get_resource_scale(), this._skin.clock, this._skin.fields);
    }

    _place() {
        const {theme} = this._skin, {width} = Main.panel, scale = scaleFactor();
        if (!width)
            return;
        const look = this._get(theme.topBar, Math.ceil(width / scale));
        if (look && look.folder !== this._bar?.folder) {
            this._bar?.actor.destroy();
            this._bar = {folder: look.folder, actor: this._make(look)};
            this._layer.insert_child_at_index(this._bar.actor, 0);
        }
        if (!this._bar)
            return; // GNOME's until then
        toggleStyleClass(Main.panel, CLASS, true);
        const style = `${this._style ? `${this._style}; ` : ''}background-color: transparent; height: ${theme.topBarStyle().height}px;`;
        if (Main.panel.get_style() !== style)
            Main.panel.set_style(style);
        this._placeButtons(scale);
        this.syncState();
    }

    _placeButtons(scale) {
        const {theme} = this._skin, {statusArea} = Main.panel, here = boxes(), all = new Map();
        for (const [role, button] of Object.entries(statusArea)) {
            const {container} = button ?? {}, box = container?.get_parent();
            if (here.includes(box) && container.visible && container.width > 0)
                all.set(button, {name: NAMES[role] ?? 'other', x: box.x + container.x, width: container.width});
        }
        for (const [button, {actor}] of this._buttons) {
            if (!all.has(button))
                this._drop(button, actor);
        }
        for (const [button, {name, x, width}] of all) {
            const element = theme.topButton(name), old = this._buttons.get(button);
            if (!element) {
                if (old)
                    this._drop(button, old.actor);
                continue;
            }
            const w = Math.ceil(width / scale / STEP) * STEP, look = this._get(element, w);
            let now = old;
            if (look && look.folder !== old?.folder) {
                old?.actor.destroy();
                now = {folder: look.folder, actor: this._make(look), w};
                this._layer.add_child(now.actor);
                this._buttons.set(button, now);
                if (!old) {
                    button.connectObject('style-changed', () => this._syncButton(button), 'destroy',
                        () => this._drop(button, this._buttons.get(button)?.actor), this);
                }
            }
            now?.actor.set_position(Math.round(x + (width - now.w * scale) / 2), 0);
        }
    }

    _drop(button, actor) {
        button.disconnectObject(this);
        actor?.destroy();
        this._buttons.delete(button);
    }

    /** As GNOME shows it: by the style of the button. */
    _syncButton(button) {
        const look = this._buttons.get(button)?.actor, is = name => button.has_style_pseudo_class(name);
        look?.setState('hover', is('hover') || is('focus'));
        look?.setState('open', is('active') || is('checked'));
    }

    /** Something may be in the way of what hangs from it; or the battery has another charge. */
    syncState() {
        if (!this._bar)
            return;
        const {settings} = this._docks, {primaryIndex, primaryMonitor: m} = Main.layoutManager;
        const {theme, fields} = this._skin;
        const isLow = Boolean(m) && settings.get_boolean('super-lower') && !Main.overview.visible &&
            this._watch.overlaps(primaryIndex, {x: m.x, y: m.y, width: m.width,
                height: Main.panel.height + theme.number(theme.topBar, 'bleed', HANGS) * scaleFactor()});
        for (const {actor} of [this._bar, ...this._buttons.values()]) {
            actor.setFields(fields);
            actor.setState('lowered', isLow);
            actor.setState('raised', !isLow);
        }
        this._buttons.forEach((_look, button) => this._syncButton(button));
    }

    /** What it shows, for the shaders (superLoading.js). */
    get shown() {
        return this._layer ? [this._layer] : [];
    }

    _undress() {
        this._layer?.destroy();
    }

    /** It is gone: nothing follows GNOME's bar any more, and that is as it was. */
    _forget() {
        this._layer = this._bar = this._skin = this._pictures = null;
        this._stopWaiting?.();
        this._stopWaiting = null;
        if (this._laterId)
            global.compositor.get_laters().remove(this._laterId);
        this._laterId = 0;
        this._watch.stop();
        this._watch = null;
        this._buttons.forEach((_look, button) => button.disconnectObject(this));
        this._buttons.clear();
        boxes().forEach(box => box.disconnectObject(this));
        Main.panel.disconnectObject(this);
        toggleStyleClass(Main.panel, CLASS, false);
        Main.panel.set_style(this._style);
    }

    stop() {
        this._docks.settings.disconnectObject(this);
        this._undress();
    }
}
