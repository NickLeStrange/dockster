// SPDX-License-Identifier: GPL-2.0-or-later
//
// Whether an app can be uninstalled from the dock, and uninstalling it.
//   flatpak: a Flatpak app, the user's or the system's: `flatpak uninstall`. Its data in ~/.var/app is kept.
//   appimage: one the user dropped on the dock: only its launcher (shared/appImage.js).
//   package: a package the user added to an atomic Fedora system: `rpm-ostree uninstall`, done after a restart.
//   system:  part of the system, or of a package manager the dock doesn't know: not removable here.
// The tools run as the user, and ask for a password themselves where the system wants one.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {isOurs, removeAppImage} from '../shared/appImage.js';
import {_} from '../shared/language.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

// None may start with "-": they are passed on as arguments.
const DESKTOP_ID = /^[A-Za-z0-9_][A-Za-z0-9_.-]*\.desktop$/;
const FLATPAK_ID = /^[A-Za-z_][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)+$/;
const PACKAGE = /^[A-Za-z0-9_+][A-Za-z0-9_.+-]*$/;

async function run(argv, cancellable) {
    const proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
    const [stdout, stderr] = await proc.communicate_utf8_async(null, cancellable);
    return {ok: proc.get_successful(), stdout: stdout ?? '', stderr: stderr ?? ''};
}

/** The path with its links followed, all the way. */
export function realPath(path) {
    for (let i = 0; i < 40; i++) {
        let target = null;
        // The first link among the folders on the way, or the file itself.
        const parts = path.split('/').filter(Boolean);
        for (let n = 1; n <= parts.length && !target; n++) {
            const at = `/${parts.slice(0, n).join('/')}`;
            if (GLib.file_test(at, GLib.FileTest.IS_SYMLINK)) {
                target = GLib.canonicalize_filename(
                    [GLib.file_read_link(at), ...parts.slice(n)].join('/'), GLib.path_get_dirname(at));
            }
        }
        if (!target)
            return path;
        path = target;
    }
    return path;
}

const inside = (path, folder) => realPath(path).startsWith(`${realPath(folder)}/`);

/** The app's Flatpak id, or null if it isn't one. */
function flatpakId(path) {
    const file = new GLib.KeyFile();
    try {
        file.load_from_file(path, GLib.KeyFileFlags.NONE);
        return file.get_string('Desktop Entry', 'X-Flatpak').trim() || null;
    } catch {
        return null;
    }
}

/** The packages added to an atomic Fedora system, as it is running. */
async function addedPackages(cancellable) {
    if (!GLib.find_program_in_path('rpm-ostree'))
        return [];
    const {stdout} = await run(['rpm-ostree', 'status', '--json', '--booted'], cancellable);
    const booted = JSON.parse(stdout || '{}').deployments?.find(d => d.booted);
    return [...booted?.['requested-packages'] ?? [], ...booted?.['requested-local-packages'] ?? []];
}

/** {removable, kind, reason?, ...} for the app with this desktop file. */
export async function check(id, path, cancellable = null) {
    const no = (kind, reason) => ({removable: false, kind, reason});
    if (!DESKTOP_ID.test(id))
        return no('unknown', _('not a valid app id'));
    if (GLib.path_get_basename(path) !== id || !GLib.file_test(path, GLib.FileTest.IS_REGULAR))
        return no('unknown', _('app file not found'));
    const app = flatpakId(path);
    if (app) {
        if (!FLATPAK_ID.test(app))
            return no('flatpak', _('unexpected Flatpak id'));
        const own = inside(path, GLib.build_filenamev([GLib.get_user_data_dir(), 'flatpak']));
        return {removable: true, kind: 'flatpak', app, installation: own ? 'user' : 'system'};
    }
    if (isOurs(path))
        return {removable: true, kind: 'appimage'};
    if (inside(path, GLib.get_home_dir()))
        return no('user', _('a launcher in your home folder'));
    if (!GLib.find_program_in_path('rpm'))
        return no('system', _('use your package manager'));
    const {ok, stdout} = await run(['rpm', '-qf', '--qf', '%{NAME}\n', realPath(path)], cancellable);
    const name = stdout.trim().split('\n')[0];
    if (!ok || !name)
        return no('unknown', _('not from a package'));
    if (!PACKAGE.test(name))
        return no('unknown', _('unexpected package name'));
    if ((await addedPackages(cancellable)).includes(name))
        return {removable: true, kind: 'package', package: name};
    return no('system', _('part of the system'));
}

/** Uninstalls it; says what to know afterwards, or throws with what went wrong. */
export async function remove(id, path) {
    const info = await check(id, path);
    if (!info.removable)
        throw new Error(_('Can’t uninstall: {reason}', {reason: info.reason}));
    if (info.kind === 'appimage') {
        await removeAppImage(path);
        return _('The AppImage file is still where it was.');
    }
    const argv = info.kind === 'flatpak'
        ? ['flatpak', 'uninstall', '--noninteractive', '-y', `--${info.installation}`, info.app]
        : ['rpm-ostree', 'uninstall', info.package];
    const {ok, stdout, stderr} = await run(argv, null);
    if (!ok) {
        const lines = (stderr.trim() || stdout.trim()).split('\n').filter(l => l.trim());
        throw new Error(lines.at(-1) ?? _('{program} failed', {program: argv[0]}));
    }
    return info.kind === 'flatpak' ? _('Its files and settings in your home folder were kept.')
        : _('Restart to finish removing it.');
}
