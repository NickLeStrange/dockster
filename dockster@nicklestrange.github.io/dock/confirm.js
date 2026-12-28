// SPDX-License-Identifier: GPL-2.0-or-later
//
// Questions before something is done.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Dialog from 'resource:///org/gnome/shell/ui/dialog.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';

import {_} from '../shared/language.js';
import {splitOptions} from '../shared/perApp.js';
import {paragraph} from './controls.js';
import {setReading} from './reading.js';

let open = null; // the one there is

/** With the dock gone, nobody is to answer it any more. */
export const closeQuestion = () => open?.close();

function show(dialog) {
    open?.close();
    open = dialog;
    dialog.connect('closed', () => {
        if (open === dialog)
            open = null;
    });
    if (!dialog.open()) { // something else has all the keys
        open = null;
        dialog.destroy();
    }
    return dialog;
}

/** Asks first. label: of the button that does it */
export function confirm({title, description, label, action}) {
    const dialog = new ModalDialog.ModalDialog();
    setReading(dialog);
    dialog.contentLayout.add_child(new Dialog.MessageDialogContent({title, description}));
    dialog.setButtons([
        {label: _('Cancel'), action: () => dialog.close(), key: Clutter.KEY_Escape, default: true},
        {
            label,
            action: () => {
                dialog.close();
                action();
            },
        },
    ]);
    return show(dialog);
}

/** Asks for an app's options. command: what starts it; value: the options so far; done(text) */
export function askOptions({name, command, value, done}) {
    const dialog = new ModalDialog.ModalDialog();
    setReading(dialog);
    dialog.contentLayout.add_child(new Dialog.MessageDialogContent({
        title: _('Start options for {name}', {name}),
        description: _('Extra words {name} is given each time Dockster starts it. Many apps have some, such as “--help”. ' +
            'They’re also known as command line arguments. Leave it empty for none.', {name}),
    }));
    const entry = new St.Entry({
        text: value,
        hint_text: _('For example: --new-window'),
        can_focus: true,
        x_expand: true,
        style_class: 'dockster-options-entry',
        accessible_name: _('Start options'),
    });
    const preview = paragraph('', {style_class: 'dockster-options-preview'});
    dialog.contentLayout.add_child(entry);
    dialog.contentLayout.add_child(preview);
    const problem = () => {
        try {
            splitOptions(entry.text);
            return null;
        } catch {
            return _('A quotation mark is missing.');
        }
    };
    const sync = () => (preview.text = problem() ??
        _('It will start with:  {command}', {command: `${command} ${entry.text.trim()}`}));
    entry.clutter_text.connect('text-changed', sync);
    sync();
    const save = () => {
        if (problem())
            return;
        const text = entry.text.trim();
        dialog.close();
        done(text);
    };
    entry.clutter_text.connect('activate', save);
    dialog.setButtons([
        {label: _('Cancel'), action: () => dialog.close(), key: Clutter.KEY_Escape},
        {label: _('Save'), action: save, default: true},
    ]);
    dialog.setInitialKeyFocus(entry);
    dialog.entry = entry;
    dialog.save = save;
    return show(dialog);
}
