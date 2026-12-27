// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which windows belong to an app's icon on a dock: those the settings want there, and those of apps that go with it
// (windowGroups.js).

import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';

export class DockWindows {
    constructor(dock) {
        this._dock = dock;
        this._appSystem = Shell.AppSystem.get_default();
        this._favourites = AppFavorites.getAppFavorites();
    }

    /** An app's windows that belong on this dock, most recently used first, with those of apps that go with it
     * (windowGroups.js). */
    of(app) {
        const members = this._dock.docks.windowGroups.membersOf(app)
            .filter(other => this.hostOf(other) === app.get_id());
        if (!members.length)
            return this.own(app);
        const rank = window => [window.located_on_workspace(global.workspace_manager.get_active_workspace()),
            !window.minimized, window.get_user_time()];
        return [app, ...members].flatMap(one => this.own(one)).sort((a, b) => {
            const [ranks, others] = [rank(a), rank(b)];
            const i = ranks.findIndex((value, n) => value !== others[n]);
            return i < 0 ? 0 : others[i] - ranks[i];
        });
    }

    /** Whose icon has this app's windows, by its id, or null: its own. The other one has to be there. */
    hostOf(app) {
        const id = this._dock.docks.windowGroups.hostOf(app);
        const host = id && this._appSystem.lookup_app(id);
        if (!host)
            return null;
        const pinned = this._dock.arrangement.pinned.find(entry => entry.key === id || entry.group?.apps.includes(id));
        if (pinned && this._favourites.isFavorite(id))
            return this._dock.arrangement.showsHere(pinned.key) ? id : null;
        return this.own(host).length && this._dock.arrangement.showsHere(id) ? id : null;
    }

    /** Only its own: no skip-taskbar windows, nor, if the settings say so, those of other displays or workspaces. */
    own(app) {
        const ownDisplay = this._dock.settings.get_boolean('isolate-displays');
        const ownWorkspace = this._dock.settings.get_boolean('isolate-workspaces') &&
            global.workspace_manager.get_active_workspace();
        return app.get_windows()
            .filter(window => !window.skip_taskbar &&
                (!ownDisplay || window.get_monitor() === this._dock.monitorIndex) &&
                (!ownWorkspace || window.located_on_workspace(ownWorkspace)));
    }
}
