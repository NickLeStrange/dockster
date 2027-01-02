// SPDX-License-Identifier: GPL-2.0-or-later
//
// Parse-only check of GNOME Shell extension modules: strips import/export keywords and compiles the rest.
// The shell's own modules can't be loaded outside a running shell (tests/shell.sh runs them in a real one).
// Run: just lint
let failed = false;
for (const path of ARGV) {
    const src = new TextDecoder().decode(imports.gi.GLib.file_get_contents(path)[1]);
    const name = path.split('/').slice(-2).join('/');
    try {
        new Function(src.replace(/^#!.*/, '').replace(/^import [^;]*;/mg, '').replace(/^export default /mg, '').replace(/^export /mg, '')
            .replace(/\bimport\.meta\b/g, '({})'));
        print(`${name}: syntax OK`);
    } catch (e) {
        print(`${name}: SYNTAX ERROR: ${e}`);
        failed = true;
    }
}
if (failed)
    imports.system.exit(1);
