// SPDX-License-Identifier: GPL-2.0-or-later
//
// The app that shows how busy the computer is: the one the user chose, else the one that is installed. Which that is
// differs from one system to the next.

/** Those known, the ones made for GNOME first. Not each says in its desktop file what it is. */
const KNOWN = [
    'org.gnome.SystemMonitor.desktop',
    'gnome-system-monitor_gnome-system-monitor.desktop',
    'net.nokyan.Resources.desktop',
    'io.missioncenter.MissionCenter.desktop',
    'org.gnome.Usage.desktop',
    'org.kde.plasma-systemmonitor.desktop',
    'org.kde.ksysguard.desktop',
    'mate-system-monitor.desktop',
    'xfce4-taskmanager.desktop',
    'lxtask.desktop',
];

/** app: a Gio.AppInfo */
export const isSystemMonitor = app => KNOWN.includes(app.get_id()) ||
    (app.get_categories() ?? '').split(';').includes('Monitor');

const rankOf = app => {
    const at = KNOWN.indexOf(app.get_id());
    if (at >= 0)
        return at;
    return KNOWN.length + (app.get_boolean('Terminal') ? 1 : 0);
};

/** apps: all that are installed (Gio.AppInfo); chosen: the id in the settings, or ''. Null: there is none. */
export function systemMonitor(apps, chosen = '') {
    return apps.find(app => chosen && app.get_id() === chosen) ??
        apps.filter(app => app.should_show() && isSystemMonitor(app)).sort((a, b) => rankOf(a) - rankOf(b))[0] ?? null;
}
