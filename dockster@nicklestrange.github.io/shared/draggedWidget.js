// SPDX-License-Identifier: GPL-2.0-or-later
//
// A widget on its way from the settings window (window/) to the dock (dock/widgetDrops.js), as text: which it is, and
// maybe the look it is to have.

import GLib from 'gi://GLib';

import {ownLook} from './ownLooks.js';
import {lookKeyOf, WIDGET_NAMES} from './widgetNames.js';

export const WIDGET_TYPE = 'application/x-dockster-widget';

/** widget: {key: the setting that shows it, look: {name, isMoving}, or null for the one it has} */
export const writeWidget = widget => JSON.stringify(widget);

/**
 * The widget, or null: any app could offer something as one, so nothing is taken on trust. settings: whose looks they
 * are to be
 */
export function readWidget(text, settings) {
    let read;
    try {
        read = JSON.parse(text);
    } catch {
        return null;
    }
    const {key, look} = read ?? {};
    if (!Object.hasOwn(WIDGET_NAMES, key))
        return null;
    const isKnown = typeof look?.name === 'string' && (ownLook(look.name) ||
        settings.settings_schema.get_key(lookKeyOf(key)).range_check(new GLib.Variant('s', look.name)));
    return {key, look: isKnown ? {name: look.name, isMoving: look.isMoving === true} : null};
}
