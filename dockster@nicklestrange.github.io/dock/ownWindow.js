// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dockster's programs with a window (tools/): they run on their own, so that the desktop goes on whatever happens
// there.

import Gio from 'gi://Gio';

/** Where the program is. */
export const tool = name => Gio.File.new_for_uri(import.meta.url).resolve_relative_path(`../../tools/${name}.js`).get_path();

/** Starts one, with its window in front. It stays when the dock goes. */
export function openTool(name, ...options) {
    const context = global.create_app_launch_context(global.get_current_time(), -1);
    const launcher = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.NONE});
    launcher.set_environ(context.get_environment());
    const token = context.get_startup_notify_id(null, []);
    if (token)
        launcher.setenv('XDG_ACTIVATION_TOKEN', token, true);
    launcher.spawnv(['gjs', '-m', tool(name), ...options]);
}
