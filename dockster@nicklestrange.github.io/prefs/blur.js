// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the switches for Blur my Shell say.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_} from '../shared/language.js';

const ID = 'blur-my-shell@aunetx';

/** Whether it is there and on. what: it blurs behind; as: what Blur my Shell takes that for, 'dock' or 'popups' */
export function blurSubtitle(what, as = 'dock') {
    const help = _('Blur my Shell is a separate extension that gives things a frosted-glass look. ' +
        'Its newer versions can also bend the light like liquid glass.');
    const installed = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()].some(dir =>
        GLib.file_test(GLib.build_filenamev([dir, 'gnome-shell', 'extensions', ID]), GLib.FileTest.IS_DIR));
    if (!installed)
        return `${help} ${_('You don’t have it installed, so this does nothing for now.')}`;
    const on = new Gio.Settings({schema_id: 'org.gnome.shell'}).get_strv('enabled-extensions').includes(ID);
    if (on && as === 'popups') {
        return `${help} ${_('On: {what} gets the look you chose for popups in Blur my Shell, once it’s see-through: ' +
            'turn up the transparency above.', {what})}`;
    }
    return on ? `${help} ${_('On: {what} gets the look you chose for docks in Blur my Shell. ' +
        'Transparency then only counts if you’ve picked a dock colour, which goes over the blur.', {what})}`
        : `${help} ${_('You have it, but it’s turned off, so this does nothing for now.')}`;
}
