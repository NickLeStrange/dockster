// SPDX-License-Identifier: GPL-2.0-or-later
//
// Putting a widget on the dock from the settings window, which knows only part of what is there: the rest keeps its
// place (arrange() in layout.js).

import GLib from 'gi://GLib';

import {arrange, AREAS, move, setArea, widgetKey} from './layout.js';
import {chooseLook} from './moving.js';
import {lookKeyOf} from './widgetNames.js';

/**
 * widget: as in draggedWidget.js; before: the key it goes before, or null for the end; area: which of the taskbar's;
 * shown: the keys the window knows, in their order
 */
export function putWidget(settings, {key: name, look}, {before, area}, shown) {
    const isTaskbar = settings.get_boolean('taskbar'), orderKey = isTaskbar ? 'taskbar-order' : 'dock-order';
    const key = widgetKey(name), order = settings.get_strv(orderKey);
    const known = arrange([...new Set([...shown, ...order, key])], order);
    settings.set_strv(orderKey, move(known, key, before));
    if (isTaskbar) {
        const usual = {apps: settings.get_string('taskbar-apps'), start: settings.get_string('taskbar-start')};
        const places = settings.get_value('taskbar-places').deepUnpack();
        settings.set_value('taskbar-places', new GLib.Variant('a(ss)', setArea(places, key, AREAS[area], usual)));
    } else {
        settings.set_strv('dock-fly-out', settings.get_strv('dock-fly-out').filter(other => other !== key));
    }
    if (look)
        chooseLook(settings, lookKeyOf(name), look.name, look.isMoving);
    settings.set_boolean(name, true); // last, so that it comes in the right place
}
