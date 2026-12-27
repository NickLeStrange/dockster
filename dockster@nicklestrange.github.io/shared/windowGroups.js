// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which apps' windows go with another app's icon, as the settings have it (`window-groups`: who -> the app it goes
// with). An app goes by its id. A window without an app of its own goes by its class: "class:…".

import GLib from 'gi://GLib';

export const GROUPS = 'window-groups';
export const OPENERS = 'group-openers';
const CLASS = 'class:';

export const whoIs = (id, windowClass = null) => windowClass ? `${CLASS}${windowClass}` : id;
/** The class, for a window without an app. */
export const classOf = who => who.startsWith(CLASS) ? who.slice(CLASS.length) : null;

export const readRules = settings => settings.get_value(GROUPS).deepUnpack();
const write = (settings, rules) => settings.set_value(GROUPS, new GLib.Variant('a{ss}', rules));

/** With who going with the host. Nothing goes with something that itself goes with another: all go with the last. */
export function withRule(rules, who, host) {
    const last = rules[host] && rules[host] !== who ? rules[host] : host;
    const {[last]: _host, ...others} = rules;
    const moved = Object.fromEntries(Object.entries(others).map(([member, to]) => [member, to === who ? last : to]));
    return who === last ? moved : {...moved, [who]: last};
}

export const group = (settings, who, host) => write(settings, withRule(readRules(settings), who, host));

export function ungroup(settings, who) {
    const {[who]: _gone, ...rest} = readRules(settings);
    write(settings, rest);
}

/** Whether what this app opens goes with it by itself. */
export function setOpener(settings, id, on) {
    const others = settings.get_strv(OPENERS).filter(other => other !== id);
    settings.set_strv(OPENERS, on ? [...others, id] : others);
}
