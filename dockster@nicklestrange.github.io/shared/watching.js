// SPDX-License-Identifier: GPL-2.0-or-later
//
// Following what others change in files. Linux lets a user's programs do so only so many times at once. When that is
// used up, all still works: changes just don't show by themselves.

import Gio from 'gi://Gio';

function follow(file, method, changed) {
    try {
        const monitor = file[method](Gio.FileMonitorFlags.WATCH_MOVES, null);
        monitor.connect('changed', (_monitor, ...what) => changed(...what));
        return () => monitor.cancel();
    } catch (e) {
        console.log(`dockster: can't follow ${file.get_path()}: ${e.message}`);
        return () => {};
    }
}

/** Both call changed(file, the other file, event) at each change, and return what stops that. */
export const watchFile = (file, changed) => follow(file, 'monitor_file', changed);
export const watchFolder = (folder, changed) => follow(folder, 'monitor_directory', changed);
