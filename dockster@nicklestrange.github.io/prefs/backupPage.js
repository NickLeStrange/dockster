// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for backups: where, when and with which password, and putting one back.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {backUp, COPIES, hasPassword, listBackups, readBackup, restore, setPassword, writeBackup} from '../shared/backup.js';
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
    const entry = new Adw.PasswordEntryRow({title: repeat ? 'New backup password' : 'Backup password', activates_default: true});
    const second = new Adw.PasswordEntryRow({title: 'The same again', activates_default: true});
    list.append(entry);
    if (repeat)
        list.append(second);
    const problem = new Gtk.Label({css_classes: ['error'], wrap: true, visible: false});
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 12});
    box.append(list);
    box.append(problem);
    dialog.extra_child = box;
    dialog.add_response('cancel', 'Cancel');
    dialog.add_response('go', action);
    dialog.set_response_appearance('go', destructive ? Adw.ResponseAppearance.DESTRUCTIVE : Adw.ResponseAppearance.SUGGESTED);
    const sync = () => {
        const short = repeat && [...entry.text].length < SHORTEST, differs = repeat && entry.text !== second.text;
        dialog.set_response_enabled('go', entry.text.length > 0 && !short && !differs);
        problem.label = short ? `Use at least ${SHORTEST} characters.` : 'The two aren’t the same.';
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
    return GLib.DateTime.new_local(y, m, d, h, min, 0).format('%-d %B %Y, %H:%M');
};

export function backupPage(settings, window) {
    const page = new Adw.PreferencesPage({title: 'Backup', icon_name: 'document-save-symbolic', name: 'backup'});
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
        title: 'Keep a backup',
        description: 'Saves your whole dock in one encrypted file: its settings, folders, pinned apps, sticky notes, clipboard history and passwords. ' +
            'Use it if you ever reinstall your system, or move to another PC.',
    });
    page.add(group);

    const place = buttonRow('Where to keep it', '', 'Choose…', button => busy(button, async () => {
        const folder = await new Gtk.FileDialog({title: 'Where to Keep Backups', modal: true}).select_folder(window, null);
        settings.set_string('backup-folder', folder.get_uri());
    }));
    const password = buttonRow('Backup password', '', 'Set…', () => choosePassword());
    const when = comboRow(settings, 'backup-when', 'When your dock changes', 'What Dockster does about a minute after you change something.', BACKUP_TIMES);
    const now = buttonRow('Back up now', `The newest ${COPIES} backups are kept; then the oldest makes room.`, 'Back Up', button => busy(button, async () => {
        await backUp(settings);
        say('Your dock is backed up');
        sync();
    }));
    [place, password, when, now].forEach(row => group.add(row));

    const copies = new Adw.PreferencesGroup({title: 'Your backups', description: 'The newest first. Choose one to bring your dock back to how it was then.'});
    page.add(copies);
    let rows = [];

    const move = new Adw.PreferencesGroup({title: 'Export and import', description: 'For a single file, to take with you or put on another PC.'});
    const exportRow = buttonRow('Export', 'Saves a backup wherever you like. It’s protected with your backup password.', 'Export…',
        button => busy(button, async () => {
        const file = await new Gtk.FileDialog({title: 'Export Your Dock', initial_name: 'My dock.dockster', modal: true}).save(window, null);
        await writeBackup(settings, file);
        say('Your dock is exported');
    }));
    const importRow = buttonRow('Import', 'Brings a dock back from a file.', 'Import…', button => busy(button, async () => {
        const filter = new Gtk.FileFilter({name: 'Dockster backups'});
        filter.add_pattern('*.dockster');
        const file = await new Gtk.FileDialog({title: 'Import a Dock', default_filter: filter, modal: true}).open(window, null);
        bringBack(file);
    }));
    move.add(exportRow);
    move.add(importRow);
    page.add(move);

    function choosePassword() {
        askPassword(window, {
            heading: 'Set a Backup Password', repeat: true, action: 'Set Password',
            body: 'You’ll need it to bring a backup back. Nobody can recover it, so write it down somewhere safe. ' +
                'Backups you already have keep the password they were made with.',
            tryIt: async text => {
                try {
                    await setPassword(text);
                    say('Your backup password is set');
                } catch (e) {
                    failed(e);
                }
                sync();
            },
        });
    }

    function bringBack(file, problem = '') {
        askPassword(window, {
            heading: 'Bring This Dock Back?', action: 'Bring Back', destructive: true,
            body: `${problem}Your dock, notes, clipboard history and passwords are replaced by those in the backup.`,
            tryIt: async text => {
                try {
                    const backup = await readBackup(file, text);
                    await restore(settings, backup);
                    say('Your dock is back');
                } catch (e) {
                    if (e instanceof WrongPassword)
                        bringBack(file, 'That isn’t the password this backup was made with.\n\n');
                    else
                        failed(e);
                }
                sync();
            },
        });
    }

    function sync() {
        const folder = settings.get_string('backup-folder'), set = hasPassword(), able = canEncrypt();
        place.subtitle = folder ? `A folder called “Dockster Backups” in ${Gio.File.new_for_uri(folder).get_parse_name()}`
            : 'Pick a folder, best on another drive or one that’s synced to the cloud.';
        password.subtitle = !able ? 'This needs the program OpenSSL. Install the package “openssl” first.'
            : set ? 'Set. Without it, nobody can read your backups.' : 'Protects your backups. You need one before the first backup.';
        password.button.label = set ? 'Change…' : 'Set…';
        password.sensitive = importRow.sensitive = able;
        now.sensitive = Boolean(folder) && set && able;
        exportRow.sensitive = set && able;
        rows.forEach(row => copies.remove(row));
        rows = listBackups(settings).map(file => buttonRow(readable(file), 'Your whole dock, as it was at that moment.', 'Bring Back…', () => bringBack(file)));
        copies.visible = rows.length > 0;
        rows.forEach(row => copies.add(row));
    }
    sync();
    settings.connect('changed::backup-folder', sync);
    window.connect('notify::is-active', () => {
        if (window.is_active)
            sync(); // the dock may have made one
    });
    return page;
}
