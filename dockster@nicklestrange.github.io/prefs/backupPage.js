// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for backups: where, when and with which password, and putting one back.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {backUp, COPIES, hasPassword, listBackups, readBackup, restore, setPassword,
    writeBackup} from '../shared/backup.js';
import {_, dateText} from '../shared/language.js';
import {canEncrypt} from '../shared/openssl.js';
import {WrongPassword} from '../shared/vault.js';
import {BACKUP_TIMES} from './choices.js';
import {comboRow} from './rows.js';

for (const method of ['select_folder', 'save', 'open'])
    Gio._promisify(Gtk.FileDialog.prototype, method);

const SHORTEST = 8;

/** A button at the end of a row. */
function buttonRow(title, subtitle, label, clicked) {
    const row = new Adw.ActionRow({title, subtitle});
    const button = new Gtk.Button({label, valign: Gtk.Align.CENTER});
    button.connect('clicked', () => clicked(button));
    row.add_suffix(button);
    row.activatable_widget = button;
    row.button = button;
    return row;
}

/** Asks for a password (twice for a new one); try_(password) says what is wrong, or nothing. */
function askPassword(window, {heading, body, repeat = false, action, destructive = false, tryIt}) {
    const dialog = new Adw.AlertDialog({heading, body, close_response: 'cancel', default_response: 'go'});
    const list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list']});
    const entry = new Adw.PasswordEntryRow({title: repeat ? _('New backup password') : _('Backup password'),
        activates_default: true});
    const second = new Adw.PasswordEntryRow({title: _('The same again'), activates_default: true});
    list.append(entry);
    if (repeat)
        list.append(second);
    const problem = new Gtk.Label({css_classes: ['error'], wrap: true, visible: false});
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 12});
    box.append(list);
    box.append(problem);
    dialog.extra_child = box;
    dialog.add_response('cancel', _('Cancel'));
    dialog.add_response('go', action);
    dialog.set_response_appearance('go',
        destructive ? Adw.ResponseAppearance.DESTRUCTIVE : Adw.ResponseAppearance.SUGGESTED);
    const sync = () => {
        const short = repeat && [...entry.text].length < SHORTEST;
        const differs = repeat && entry.text !== second.text;
        dialog.set_response_enabled('go', entry.text.length > 0 && !short && !differs);
        problem.label = short
            ? _('Use at least {count} characters.', {count: SHORTEST})
            : _('The two aren’t the same.');
        problem.visible = repeat && entry.text.length > 0 && (short || (differs && second.text.length > 0));
    };
    entry.connect('changed', sync);
    second.connect('changed', sync);
    sync();
    dialog.connect('response', (_d, response) => {
        if (response === 'go')
            tryIt(entry.text);
    });
    dialog.present(window);
    entry.grab_focus();
}

const readable = file => {
    const [, y, m, d, h, min] = file.get_basename().match(/(\d+)-(\d+)-(\d+) (\d+)\.(\d+)/).map(Number);
    return dateText(new Date(y, m - 1, d, h, min), {dateStyle: 'long', timeStyle: 'short'});
};

export function backupPage(settings, window) {
    const page = new Adw.PreferencesPage({title: _('Backup'), icon_name: 'document-save-symbolic', name: 'backup'});
    const say = title => window.add_toast(new Adw.Toast({title}));
    const failed = e => {
        if (!(e instanceof GLib.Error && e.matches(Gtk.DialogError, Gtk.DialogError.DISMISSED)))
            say(e.message);
    };
    /** Runs it with the button off meanwhile. */
    const busy = async (button, run) => {
        button.sensitive = false;
        try {
            await run();
        } catch (e) {
            failed(e);
        } finally {
            button.sensitive = true;
        }
    };

    const group = new Adw.PreferencesGroup({
        title: _('Keep a backup'),
        description: _('Saves your whole dock in one encrypted file: its settings, folders, pinned apps, sticky notes, clipboard history, ' +
            'passwords and the looks you made. Use it if you ever reinstall your system, or move to another PC.'),
    });
    page.add(group);

    const place = buttonRow(_('Where to keep it'), '', _('Choose…'), button => busy(button, async () => {
        const folder = await new Gtk.FileDialog({title: _('Where to Keep Backups'), modal: true}).select_folder(window,
            null);
        settings.set_string('backup-folder', folder.get_uri());
    }));
    const password = buttonRow(_('Backup password'), '', _('Set…'), () => choosePassword());
    const when = comboRow(settings, 'backup-when', _('When your dock changes'),
        _('What Dockster does about a minute after you change something.'),
        BACKUP_TIMES);
    const now = buttonRow(_('Back up now'),
        _('The newest {count} backups are kept; then the oldest makes room.', {count: COPIES}), _('Back Up'),
        button => busy(button, async () => {
        await backUp(settings);
        say(_('Your dock is backed up'));
        sync();
    }));
    [place, password, when, now].forEach(row => group.add(row));

    const copies = new Adw.PreferencesGroup({title: _('Your backups'),
        description: _('The newest first. Choose one to bring your dock back to how it was then.')});
    page.add(copies);
    let rows = [];

    const move = new Adw.PreferencesGroup({title: _('Export and import'),
        description: _('For a single file, to take with you or put on another PC.')});
    const exportRow = buttonRow(_('Export'),
        _('Saves a backup wherever you like. It’s protected with your backup password.'), _('Export…'),
        button => busy(button, async () => {
        const file = await new Gtk.FileDialog({title: _('Export Your Dock'), initial_name: _('My dock.dockster'),
            modal: true}).save(window, null);
        await writeBackup(settings, file);
        say(_('Your dock is exported'));
    }));
    const importRow = buttonRow(_('Import'), _('Brings a dock back from a file.'), _('Import…'),
        button => busy(button, async () => {
            const filter = new Gtk.FileFilter({name: _('Dockster backups')});
            filter.add_pattern('*.dockster');
            const file = await new Gtk.FileDialog({title: _('Import a Dock'), default_filter: filter,
                modal: true}).open(window, null);
            bringBack(file);
        }));
    move.add(exportRow);
    move.add(importRow);
    page.add(move);

    function choosePassword() {
        askPassword(window, {
            heading: _('Set a Backup Password'),
            repeat: true,
            action: _('Set Password'),
            body: _('You’ll need it to bring a backup back. Nobody can recover it, so write it down somewhere safe. ' +
                'Backups you already have keep the password they were made with.'),
            tryIt: async text => {
                try {
                    await setPassword(text);
                    say(_('Your backup password is set'));
                } catch (e) {
                    failed(e);
                }
                sync();
            },
        });
    }

    function bringBack(file, problem = '') {
        askPassword(window, {
            heading: _('Bring This Dock Back?'),
            action: _('Bring Back'),
            destructive: true,
            body: problem + _('Your dock, notes, clipboard history and passwords are replaced by those in the backup.'),
            tryIt: async text => {
                try {
                    const backup = await readBackup(file, text);
                    await restore(settings, backup);
                    say(_('Your dock is back'));
                } catch (e) {
                    if (e instanceof WrongPassword)
                        bringBack(file, `${_('That isn’t the password this backup was made with.')}\n\n`);
                    else
                        failed(e);
                }
                sync();
            },
        });
    }

    async function look() {
        const folder = settings.get_string('backup-folder');
        const [set, backups] = await Promise.all([hasPassword(), listBackups(settings)]);
        const able = canEncrypt();
        place.subtitle = folder ? _('A folder called “Dockster Backups” in {folder}',
            {folder: Gio.File.new_for_uri(folder).get_parse_name()})
            : _('Pick a folder, best on another drive or one that’s synced to the cloud.');
        password.subtitle = !able ? _('This needs the program OpenSSL. Install the package “openssl” first.')
            : set ? _('Set. Without it, nobody can read your backups.') : _('Protects your backups. You need one before the first backup.');
        password.button.label = set ? _('Change…') : _('Set…');
        password.sensitive = importRow.sensitive = able;
        now.sensitive = Boolean(folder) && set && able;
        exportRow.sensitive = set && able;
        rows.forEach(row => copies.remove(row));
        rows = backups.map(file => buttonRow(readable(file), _('Your whole dock, as it was at that moment.'),
            _('Bring Back…'), () => bringBack(file)));
        copies.visible = rows.length > 0;
        rows.forEach(row => copies.add(row));
    }
    const sync = () => look().catch(failed);
    sync();
    settings.connect('changed::backup-folder', sync);
    window.connect('notify::is-active', () => {
        if (window.is_active)
            sync(); // the dock may have made one
    });
    return page;
}
