// SPDX-License-Identifier: GPL-2.0-or-later
//
// The displays that are connected, by the names people know them by.

/** [{index: as GNOME counts them, connector: what the settings keep ("DP-1"), name}] */
export function displays() {
    const all = global.backend.get_monitor_manager().get_logical_monitors().map(logical => {
        const [monitor] = logical.get_monitors();
        return {index: logical.get_number(), connector: monitor.get_connector(), name: monitor.get_display_name()};
    }).sort((a, b) => a.index - b.index);
    // Two of the same model: only the socket they are in tells them apart.
    return all.map(display => all.some(other => other !== display && other.name === display.name)
        ? {...display, name: `${display.name} (${display.connector})`} : display);
}

/** Which displays get a dock, by index; `primary` if the settings name none that is connected, if there is any. */
export function chosenDisplays(settings, connected, primary) {
    const which = settings.get_string('displays');
    if (which === 'all')
        return connected.map(({index}) => index);
    const chosen = which === 'chosen' ? settings.get_strv('chosen-displays') : [];
    const found = connected.filter(({connector}) => chosen.includes(connector)).map(({index}) => index);
    return found.length ? found : [primary].filter(index => index >= 0);
}
