// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the user's services are called in systemd, which of them the session can't do without, and in which group each
// belongs (dock/userServices.js asks systemd for them).

const SERVICE = '.service';
const ALSO = ['.socket', '.timer', '.path']; // what starts the service of the same name
// The way all programs of the session speak with each other, and the session itself.
const NEEDED = /^(dbus|dbus-broker|gnome-session.*|org\.gnome\.Shell.*|systemd-.*)\.service$/;
// The desktop goes on without these, but not all of it.
const CARE = new RegExp('^(pipewire|wireplumber|pulseaudio|gnome-keyring|xdg-|at-spi|gvfs|dconf|gcr-|ssh-agent|' +
    'gpg-agent|ibus|im-launch|org\\.freedesktop\\.IBus|org\\.gnome\\.SettingsDaemon)');
const SESSION = /^gnome-session.*\.target$/;
const RUNNING = ['running', 'start', 'start-post', 'reload'];
/** What can't be changed comes last. */
const byName = (a, b) => a.isNeeded - b.isNeeded || a.title.localeCompare(b.title);

/** How systemd writes a name in that of a unit. */
const escaped = name => [...new TextEncoder().encode(name)].map((byte, i) => {
    const letter = String.fromCharCode(byte);
    if (letter === '/')
        return '-';
    return /[A-Za-z0-9:_]/.test(letter) || letter === '.' && i ? letter : `\\x${byte.toString(16).padStart(2, '0')}`;
}).join('');

/** The service systemd makes from a launcher in an autostart folder. */
export const unitOfApp = id => `app-${escaped(id.replace(/\.desktop$/, ''))}@autostart${SERVICE}`;

/** One of the services, and no app, which systemd has as one too, nor something started just this once. */
const isService = (name, state) => name.endsWith(SERVICE) && !name.endsWith(`@${SERVICE}`) &&
    !/^(app-|dbus-:)/.test(name) && !['transient', 'generated', 'alias'].includes(state);

const isNeeded = (name, requiredBy = []) => NEEDED.test(name) || requiredBy.some(unit => SESSION.test(unit));
export const needsCare = name => CARE.test(name);

const stem = name => name.slice(0, -SERVICE.length);

/** The service, and those of `all` that would start it again. */
export const withStarters = (name, all) => [name, ...ALSO.map(end => stem(name) + end).filter(unit => all.has(unit))];

/**
 * files: Map of the name of each unit file -> {path, state}; units: Map of the name of each unit systemd knows ->
 * {title, active, sub}; more: the same -> {wantedBy, requiredBy, canStop}; own: the user's folder of units.
 * Returns [{name, title, isRunning, isOn, isOwn, canTurn, isNeeded, needsCare, canStop,
 *   group: 'session', 'other' or 'blocked'}]
 */
export function servicesFrom({files, units, more = new Map(), own}) {
    const isUsers = path => path?.startsWith(`${own}/`), found = [];
    for (const name of new Set([...files.keys(), ...units.keys()])) {
        const file = files.get(name), unit = units.get(name), about = more.get(name) ?? {};
        const state = file?.state ?? about.state ?? '';
        if (!isService(name, state) || !file && unit?.active === 'inactive')
            continue;
        const isMasked = state.startsWith('masked'), isOwnFile = isUsers(file?.path) && !isMasked;
        const isOff = isMasked ? isUsers(file.path) : isOwnFile && state === 'disabled';
        const isEnabled = ['enabled', 'enabled-runtime', 'linked'].includes(state);
        const isUp = ['active', 'activating', 'reloading'].includes(unit?.active);
        if (!isOff && !isEnabled && !isUp)
            continue;
        const starts = isEnabled || [...about.wantedBy ?? [], ...about.requiredBy ?? []].some(by =>
            by.endsWith('.target'));
        const title = unit?.title && unit.title !== name ? unit.title : stem(name);
        found.push({
            name, title, isOwn: isOwnFile, isOn: !isOff,
            canTurn: !isOwnFile || isEnabled || isOff, // (not one of the user's that only others start)
            isRunning: isUp && RUNNING.includes(unit.sub),
            isNeeded: isNeeded(name, about.requiredBy),
            needsCare: needsCare(name),
            canStop: about.canStop ?? true,
            group: isOff ? 'blocked' : starts ? 'session' : 'other',
        });
    }
    return found.sort(byName);
}
