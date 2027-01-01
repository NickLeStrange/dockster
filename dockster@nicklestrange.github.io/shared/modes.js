// SPDX-License-Identifier: GPL-2.0-or-later
//
// A taskbar and a dock each have a setup of their own: widgets, look and behaviour. The settings hold the one in use,
// and `other-mode` keeps the other. The schema's defaults are the taskbar's; the dock's are here.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {WIDGET_NAMES} from './widgetNames.js';

const NO_WIDGETS = Object.fromEntries(Object.keys(WIDGET_NAMES).map(key => [key, 'false']));

/** How a dock starts out, as GVariant text: only the dock, and GNOME's top bar as it always was. */
export const DOCK_DEFAULTS = {
    ...NO_WIDGETS,
    'super-brought': "('', [], [])", // by the theme (dock/superBrings.js)
    'show-apps': 'true', // the only way to all apps there
    'top-bar': "'shown'",
    'hide-mode': "'intellihide'",
    'hide-animation': "'slide'",
    'solid-when': "'never'",
    'solid-distance': '10',
    'fly-out-look': "'chevron'",
    'notifications-at': "'top'",
    'system-popups-at': "'bottom'",
    transparency: '18',
    'separator-style': "'line'",
    'own-separators': '[]',
    'launch-effect': "'bounce'",
    'hover-effect': "'lift'",
    'icon-zoom': 'true',
    'icon-zoom-size': '160',
    displays: "'primary'",
    'isolate-displays': 'false',
    'isolate-workspaces': 'false',
    'preview-size': '100',
    'preview-focused-app': 'false',
    'hover-delay': '350',
    'preview-delay': '900',
    'minimize-effect': "'magic-lamp'",
    'start-menu-size': '(0, 0)',
    'digital-clock-look': "'plain'",
    'analog-clock-look': "'classic'",
    'analog-clock-seconds': 'false',
    'tray-look': "'tile'",
    'workspaces-look': "'dots'",
    'notifications-look': "'line'",
    'background-apps-look': "'icons'",
};

const dockDefault = (schema, key) => GLib.Variant.parse(schema.get_key(key).get_value_type(),
    DOCK_DEFAULTS[key], null, null);

/**
 * Up to version 1.6 names and window previews waited equally long. Who had chosen how long, or has a dock, keeps that
 * for the previews too.
 */
export function splitDelays(settings) {
    if (settings.get_boolean('delays-split'))
        return;
    settings.set_boolean('delays-split', true);
    const [names, previews] = ['hover-delay', 'preview-delay'], own = settings.get_user_value(names);
    if (own && !settings.get_user_value(previews))
        settings.set_value(previews, own);
    const kept = settings.get_value('other-mode').deepUnpack();
    if (kept[names] && !kept[previews])
        settings.set_value('other-mode', new GLib.Variant('a{sv}', {...kept, [previews]: kept[names]}));
}

/** Turns the dock into a taskbar, or back. Each comes back as it was left. */
export function setTaskbar(settings, on) {
    if (settings.get_boolean('taskbar') === on)
        return;
    const schema = settings.settings_schema, all = new Gio.Settings({settings_schema: schema});
    all.delay(); // so that everything changes at once
    const kept = all.get_value('other-mode').deepUnpack(), now = {};
    const firstDock = !on && !Object.keys(kept).length;
    for (const key of Object.keys(DOCK_DEFAULTS)) {
        const own = all.get_user_value(key);
        const next = firstDock ? dockDefault(schema, key) : kept[key];
        if (own)
            now[key] = own;
        if (next)
            all.set_value(key, next);
        else
            all.reset(key);
    }
    all.set_value('other-mode', new GLib.Variant('a{sv}', now));
    all.set_boolean('taskbar', on);
    all.apply();
}
