// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is said of an update (updates.js), in GNOME Shell and in the settings window.

import GLib from 'gi://GLib';

import {_} from './language.js';
import {DOWNLOADING, FAILED, FOUND, INSTALLED, INSTALLING, READY} from './updates.js';

export const problemText = kind => ({
    network: _('GitHub couldn’t be reached. Check your internet connection and try again.'),
    missing: _('GitHub answered, but the release couldn’t be found. Try again later.'),
    broken: _('The download was damaged, so it was thrown away. Try again.'),
    gnome: _('This version doesn’t work with your version of GNOME yet.'),
}[kind] ?? _('It couldn’t be installed. The version you have is still there.'));

/** [title, text] for how far it is. */
export function updateTexts(updates) {
    const {found, state, progress, version: running} = updates, version = found?.version;
    switch (state) {
    case FOUND:
        return [_('Dockster {version} is here', {version}),
            _('You have version {version}. Your settings stay as they are.', {version: running})];
    case DOWNLOADING:
        return [_('Downloading Dockster {version}', {version}),
            _('{percent}% of {size}', {percent: progress, size: GLib.format_size(found?.size ?? 0)})];
    case READY:
        return [_('Dockster {version} is ready', {version}),
            _('It’s downloaded and checked. Would you like to install it now?')];
    case INSTALLING:
        return [_('Installing Dockster {version}', {version}), _('This only takes a moment.')];
    case INSTALLED:
        return [_('Dockster {version} is installed', {version}),
            _('Log out and back in to start using it. Save your work first.')];
    case FAILED:
        return [_('The update didn’t work'), problemText(updates.problem)];
    default:
        return [_('Dockster is up to date'), _('You have version {version}.', {version: running})];
    }
}
