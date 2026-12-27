// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which way things go: from right to left in Arabic and the like, whatever the rest of the PC is in. What is read
// (menus, panels, notes) follows Dockster's language. What has its place on the screen (the dock, the desktop) never
// turns round: there the user says what is on the left.
//
// In Clutter what is added to an actor takes over its direction. So these come after it is added itself.

import Clutter from 'gi://Clutter';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {isRightToLeft} from '../shared/language.js';
import {toggleStyleClass} from './util.js';

const {LTR, RTL} = Clutter.TextDirection;

/** In the direction of Dockster's language. */
export function setReading(actor) {
    toggleStyleClass(actor, 'dockster-read', true);
    actor.set_text_direction(isRightToLeft() ? RTL : LTR);
}

/** Left stays left. */
export const setPlaced = actor => actor.set_text_direction(LTR);

/** The same for one row in what is read, such as hours and minutes. */
export function keepPlaced(row) {
    row.connect('notify::text-direction', () => setPlaced(row));
    setPlaced(row);
}

/** An align that means the left or right of the screen, also in what goes from right to left. */
export function keepSide(actor, x_align) {
    const {START, END} = Clutter.ActorAlign;
    const other = {[START]: END, [END]: START}[x_align] ?? x_align;
    const sync = () => (actor.x_align = actor.text_direction === RTL ? other : x_align);
    actor.connect('notify::text-direction', sync);
    sync();
}

const OPPOSITE = {'go-previous': 'go-next', 'media-seek-backward': 'media-seek-forward', 'pan-start': 'pan-end'};
Object.entries(OPPOSITE).forEach(([a, b]) => (OPPOSITE[b] = a));

/**
 * The icon `name`, an arrow, that points the right way. GNOME turns them round by the language of the PC, not by where
 * they are.
 */
export const arrow = (name, turned = isRightToLeft()) => turned === (Clutter.get_default_text_direction() === RTL)
    ? name : OPPOSITE[name] ?? name;

/** A menu inside a menu. The wheel is for the menu it is in, which is what scrolls (popup.js). */
export function subMenu(label) {
    const item = new PopupMenu.PopupSubMenuMenuItem(label);
    item._triangle.icon_name = `${arrow('pan-end')}-symbolic`;
    item.menu.actor.enable_mouse_scrolling = false;
    return item;
}
