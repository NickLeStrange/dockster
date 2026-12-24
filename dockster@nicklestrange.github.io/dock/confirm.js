// SPDX-License-Identifier: GPL-2.0-or-later
//
// Questions before something is done.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Dialog from 'resource:///org/gnome/shell/ui/dialog.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';

import {splitOptions} from '../shared/perApp.js';
import {paragraph} from './controls.js';

/** Asks first. label: of the button that does it */
export function confirm({title, description, label, action}) {
    const dialog = new ModalDialog.ModalDialog();
    dialog.contentLayout.add_child(new Dialog.MessageDialogContent({title, description}));
    dialog.setButtons([
        {label: 'Cancel', action: () => dialog.close(), key: Clutter.KEY_Escape, default: true},
        {
            label,
            action: () => {
                dialog.close();
                action();
            },
        },
    ]);
    dialog.open();
    return dialog;
}

/** Asks for an app's options. command: what starts it; value: the options so far; done(text) */
export function askOptions({name, command, value, done}) {
    const dialog = new ModalDialog.ModalDialog();
    dialog.contentLayout.add_child(new Dialog.MessageDialogContent({
        title: `Start options for ${name}`,
        description: `Extra words ${name} is given each time Dockster starts it. Many apps have some, such as “--help”. ` +
            'They’re also known as command line arguments. Leave it empty for none.',
    }));
    const entry = new St.Entry({text: value, hint_text: 'For example: --new-window', can_focus: true, x_expand: true,
        style_class: 'dockster-options-entry', accessible_name: 'Start options'});
    const preview = paragraph('', {style_class: 'dockster-options-preview'});
    dialog.contentLayout.add_child(entry);
    dialog.contentLayout.add_child(preview);
    const problem = () => {
        try {
            splitOptions(entry.text);
            return null;
        } catch {
            return 'A quotation mark is missing.';
        }
    };
    const sync = () => (preview.text = problem() ?? `It will start with:  ${command} ${entry.text.trim()}`);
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
        {label: 'Cancel', action: () => dialog.close(), key: Clutter.KEY_Escape},
        {label: 'Save', action: save, default: true},
    ]);
    dialog.setInitialKeyFocus(entry);
    dialog.open();
    dialog.entry = entry;
    dialog.save = save;
    return dialog;
}
