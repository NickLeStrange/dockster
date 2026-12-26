// SPDX-License-Identifier: GPL-2.0-or-later
//
// The start menu by keyboard. Up and Down go along a pane (Home, End and the page keys further), Left and Right or Tab
// to the next one; with the apps in several columns, Left and Right go through these first. Enter opens what is chosen,
// the menu key opens an app's menu, and anything typed goes to the search.

import Clutter from 'gi://Clutter';

import {ensureActorVisibleInScrollView} from 'resource:///org/gnome/shell/misc/animationUtils.js';

import {isRightToLeft} from '../shared/language.js';

const PAGE = 8;

/** The arrows to the column before and the next: from right to left it is the other way round. */
const backAndOn = () => isRightToLeft() ? [Clutter.KEY_Right, Clutter.KEY_Left] : [Clutter.KEY_Left, Clutter.KEY_Right];

function focus(bubble, column, row) {
    row.grab_key_focus();
    ensureActorVisibleInScrollView(column.scroll, row);
    if (!column.apps)
        bubble.showCategory(row);
}

/** To the next column that has anything, by its row nearest in height. */
function sideways(bubble, columns, at, by, from) {
    const next = columns[at + by];
    if (!next?.rows.length)
        return;
    const [, y] = from.get_transformed_position();
    const distance = row => Math.abs(row.get_transformed_position()[1] - y);
    focus(bubble, next, next.apps ? next.rows[0] : next.rows.reduce((a, b) => distance(b) < distance(a) ? b : a));
}

/** What a key does in the search, whose column is `at`. The arrows move in the text first. */
function fromSearch(bubble, columns, at, key) {
    const {search} = bubble, text = search.clutter_text, cursor = text.cursor_position;
    const [back, on] = backAndOn();
    switch (key) {
    case Clutter.KEY_Down:
        if (columns[at].rows.length)
            focus(bubble, columns[at], columns[at].rows[0]);
        return true;
    case back:
    case Clutter.KEY_ISO_Left_Tab:
        if (key === back && search.text && cursor !== 0)
            return false;
        sideways(bubble, columns, at, -1, search);
        return true;
    case on:
    case Clutter.KEY_Tab:
        if (key === on && search.text && cursor !== -1 && cursor !== search.text.length)
            return false;
        sideways(bubble, columns, at, 1, search);
        return true;
    default:
        return false;
    }
}

/** For every event of the menu, before anything in it gets it. */
export function moveFocus(bubble, event) {
    if (event.type() !== Clutter.EventType.KEY_PRESS)
        return Clutter.EVENT_PROPAGATE;
    const key = event.get_key_symbol(), current = global.stage.key_focus, {search} = bubble;
    const columns = bubble.columns, apps = columns.findIndex(column => column.apps);
    if (!current || search.contains(current))
        return fromSearch(bubble, columns, apps, key) ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
    const at = columns.findIndex(({rows}) => rows.includes(current));
    if (at < 0)
        return Clutter.EVENT_PROPAGATE;
    const column = columns[at], {rows, across} = column, i = rows.indexOf(current);
    const [back, on] = backAndOn();
    const go = to => focus(bubble, column, rows[Math.max(0, Math.min(rows.length - 1, to))]);
    switch (key) {
    case Clutter.KEY_Down:
        if (i + across < rows.length || across === 1)
            go(i + across);
        else if (Math.floor(i / across) < Math.floor((rows.length - 1) / across))
            go(rows.length - 1); // the last row is not full
        break;
    case Clutter.KEY_Up:
        if (i < across && column.apps)
            search.grab_key_focus();
        else
            go(i - across);
        break;
    case Clutter.KEY_Home:
        go(0);
        break;
    case Clutter.KEY_End:
        go(rows.length - 1);
        break;
    case Clutter.KEY_Page_Down:
        go(i + PAGE * across);
        break;
    case Clutter.KEY_Page_Up:
        go(i - PAGE * across);
        break;
    case back:
    case Clutter.KEY_ISO_Left_Tab:
        if (key === back && i % across > 0)
            go(i - 1);
        else
            sideways(bubble, columns, at, -1, current);
        break;
    case on:
    case Clutter.KEY_Tab:
        if (key === on && i % across < across - 1 && i + 1 < rows.length)
            go(i + 1);
        else
            sideways(bubble, columns, at, 1, current);
        break;
    default: {
        // Typing: the search goes on from there.
        const symbol = event.get_key_unicode(), {CONTROL_MASK, MOD1_MASK} = Clutter.ModifierType;
        if (key === Clutter.KEY_BackSpace) {
            search.grab_key_focus();
            return Clutter.EVENT_STOP;
        }
        if (!symbol || symbol <= ' ' || symbol === '\x7f' || event.get_state() & (CONTROL_MASK | MOD1_MASK))
            return Clutter.EVENT_PROPAGATE;
        search.grab_key_focus();
        search.clutter_text.set_selection(-1, -1);
        search.clutter_text.insert_unichar(symbol);
        return Clutter.EVENT_STOP;
    }
    }
    return Clutter.EVENT_STOP;
}
