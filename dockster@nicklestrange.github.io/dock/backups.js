// SPDX-License-Identifier: GPL-2.0-or-later
//
// Offers a backup, or makes one, a minute after the dock was last changed (shared/backup.js makes it).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {hasPassword, NO_REASON, NOT_BACKED_UP} from '../shared/backup.js';
import {_} from '../shared/language.js';
import {tool} from './ownWindow.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

const WAIT_S = 60;

export class Backups {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this.wait = WAIT_S; // the tests don't
        this._settings.connectObject('changed', (_s, key) => {
            if (!NOT_BACKED_UP.includes(key) && !NO_REASON.includes(key))
                this.changed();
        }, this);
        if (this._settings.get_boolean('backup-due')) // logged out before it was made
            this._queue();
    }

    /** Something of the dock changed. */
    changed() {
        if (!this._settings || this._settings.get_string('backup-when') === 'off')
            return;
        this._settings.set_boolean('backup-due', true);
        this._queue();
    }

    _queue() {
        this._stopWaiting();
        this._id = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, this.wait, () => {
            this._id = 0;
            this._due().catch(e => console.error(`dockster: no backup: ${e.message}`));
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopWaiting() {
        if (this._id)
            GLib.Source.remove(this._id);
        this._id = 0;
    }

    async _due() {
        const isSetUp = this._settings.get_string('backup-folder') && await hasPassword();
        if (!this._settings)
            return; // the dock went meanwhile
        const when = this._settings.get_string('backup-when');
        if (when === 'off' || !this._settings.get_boolean('backup-due'))
            return;
        if (!isSetUp) {
            if (!this._settings.get_boolean('backup-offered')) // once: whoever wants it finds it in the settings
                this._offer(_('Keep your dock safe?'),
                    _('Dockster can keep encrypted backups of your dock, notes and passwords.'),
                    [_('Set Up…'), () => this._docks.openSettings('backup')]);
            this._settings.set_boolean('backup-offered', true);
        } else if (when === 'auto') {
            this.make();
        } else {
            this._offer(_('Your dock has changed'), _('Would you like to back it up?'),
                [_('Back Up'), () => this.make(true)]);
        }
    }

    /** By a program of its own (tools/backup.js), which goes on by itself: it can be a lot to read and encrypt. */
    async make(tell = false) {
        const isDue = this._settings.get_boolean('backup-due');
        try {
            const process = Gio.Subprocess.new(['gjs', '-m', tool('backup')],
                Gio.SubprocessFlags.STDOUT_PIPE);
            const [problem] = await process.communicate_utf8_async(null, null);
            if (!process.get_successful())
                throw new Error(problem.trim());
            if (tell && this._settings)
                this._offer(_('Your dock is backed up'), _('The five newest backups are kept.'));
        } catch (e) {
            if (isDue) // the program may have ended before it could say so
                this._settings?.set_boolean('backup-due', true);
            if (this._settings)
                Main.notifyError(_('Couldn’t back up your dock'), e.message);
        }
    }

    /** In place of the last one. */
    _offer(title, body, action = null) {
        this._source?.destroy();
        const source = this._source = new MessageTray.Source({title: 'Dockster', iconName: 'document-save-symbolic'});
        source.connect('destroy', () => {
            if (this._source === source)
                this._source = null;
        });
        Main.messageTray.add(source);
        this.notification = new MessageTray.Notification({source, title, body});
        if (action)
            this.notification.addAction(...action);
        source.addNotification(this.notification);
    }

    stop() {
        this._stopWaiting();
        this._settings.disconnectObject(this);
        this._settings = null;
    }

    /** What it said goes too, as with the screenshots. */
    destroy() {
        this._source?.destroy();
        this.notification = null;
    }
}
