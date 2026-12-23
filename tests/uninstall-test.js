// SPDX-License-Identifier: GPL-2.0-or-later
//
// uninstall.js with fake flatpak, rpm and rpm-ostree: gjs -m tests/uninstall-test.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const root = GLib.dir_make_tmp('dockster-XXXXXX');
const [home, bin, calls] = [`${root}/home`, `${root}/bin`, `${root}/calls`];
const write = (path, text, mode = 0o644) => {
    GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
    GLib.file_set_contents(path, text);
    GLib.chmod(path, mode);
};
const fake = (name, body) => write(`${bin}/${name}`, `#!/bin/sh\necho "${name} $*" >> ${calls}\n${body}\n`, 0o755);
GLib.setenv('HOME', home, true);
GLib.setenv('XDG_DATA_HOME', `${home}/.local/share`, true);
GLib.setenv('PATH', `${bin}:/usr/bin:/bin`, true);
fake('flatpak', '[ "$5" = org.example.Fails ] && { echo Uninstalling… >&2; echo "error: Not allowed" >&2; exit 1; }; exit 0');
fake('rpm-ostree', `[ "$1" = status ] && echo '{"deployments": [{"booted": true, "requested-packages": ["gimp"]}, ` +
    `{"booted": false, "requested-packages": ["other"]}]}'; exit 0`);
fake('rpm', 'case "$4" in *gimp*) echo gimp;; *editor*) echo gnome-text-editor;; *) exit 1;; esac');

const {check, remove} = await import(
    `file://${Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_path()}/dockster@nicklestrange.github.io/dock/uninstall.js`);

let failed = 0;
const test = async (name, fn) => {
    GLib.file_set_contents(calls, '');
    let ok = false, detail = '';
    try {
        ok = await fn();
    } catch (e) {
        detail = `-- ${e.message}`;
    }
    failed += !ok;
    print(ok ? 'PASS' : 'FAIL', name, detail);
};
const called = text => new TextDecoder().decode(GLib.file_get_contents(calls)[1]).includes(text);
const desktop = (dir, name, extra = '') => {
    write(`${dir}/${name}`, `[Desktop Entry]\nType=Application\nName=X\nExec=x\n${extra}`);
    return [name, `${dir}/${name}`];
};
const thrown = async promise => {
    try {
        await promise;
        return null;
    } catch (e) {
        return e.message;
    }
};
const [system, flatpaks] = [`${root}/usr/share/applications`, `${root}/var/lib/flatpak/exports/share/applications`];

await test('a system Flatpak is removed from the system', async () => {
    const app = desktop(flatpaks, 'org.example.App.desktop', 'X-Flatpak=org.example.App\n');
    const info = await check(...app);
    const said = await remove(...app);
    return info.removable && info.installation === 'system' && said.includes('kept') &&
        called('flatpak uninstall --noninteractive -y --system org.example.App');
});
await test('a user\'s own, by its link too, from theirs', async () => {
    const own = `${home}/.local/share/flatpak`;
    const [id, path] = desktop(`${own}/app`, 'org.example.Own.desktop', 'X-Flatpak=org.example.Own\n');
    GLib.mkdir_with_parents(`${root}/links`, 0o755);
    Gio.File.new_for_path(`${root}/links/${id}`).make_symbolic_link(path, null);
    await remove(id, `${root}/links/${id}`);
    return called('--user org.example.Own');
});
await test('an added package is removed with rpm-ostree', async () => {
    const app = desktop(system, 'gimp.desktop');
    const info = await check(...app);
    return info.package === 'gimp' && (await remove(...app)).includes('Restart') && called('rpm-ostree uninstall gimp');
});
await test('part of the system stays', async () => {
    const app = desktop(system, 'org.gnome.TextEditor-editor.desktop');
    return (await check(...app)).reason === 'part of the system' && (await thrown(remove(...app))).includes('part of the system') &&
        !called('uninstall');
});
await test('a launcher in the home folder stays', async () =>
    (await check(...desktop(`${home}/.local/share/applications`, 'mine.desktop'))).kind === 'user');
await test('what went wrong is said', async () =>
    await thrown(remove(...desktop(flatpaks, 'org.example.Fails.desktop', 'X-Flatpak=org.example.Fails\n'))) === 'error: Not allowed');
await test('bad ids and files are refused', async () => {
    const [, path] = desktop(system, 'gimp.desktop');
    const evil = desktop(flatpaks, 'org.evil.desktop', 'X-Flatpak=--delete-data\n');
    const all = await Promise.all([check('../gimp.desktop', path), check('other.desktop', path), check(...evil)]);
    return all.every(i => !i.removable) && !called('uninstall');
});
Gio.Subprocess.new(['rm', '-r', root], Gio.SubprocessFlags.NONE).wait(null);
System.exit(failed ? 1 : 0);
