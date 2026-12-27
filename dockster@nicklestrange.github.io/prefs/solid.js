// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Look: the background that turns solid near windows.

import Adw from 'gi://Adw';

import {_} from '../shared/language.js';
import {SOLID_FILLS, SOLID_WHEN} from './choices.js';
import {colourRow} from './colours.js';
import {comboRow, distanceRow, sliderRow} from './rows.js';

export function solidGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Background near windows'),
        description: _('A see-through dock is pretty over your wallpaper, but icons can be hard to make out over a window. ' +
            'Let the dock or taskbar fade to a more solid background there. It fades back when the window goes.')});
    const near = distanceRow(settings, 'solid-distance', _('Distance that counts as near'),
        _('How near a window may come, in pixels (the tiny dots your screen is made of). 0: only when it touches the dock.'));
    const colour = colourRow(settings, 'solid-colour', _('Solid colour'), _('The colour the dock turns into.'));
    const rows = [
        near,
        comboRow(settings, 'solid-fill', _('What it turns into'), _('The colours of the dock near a window.'),
            SOLID_FILLS),
        colour,
        sliderRow(settings, 'solid-opacity', _('How solid'),
            _('At 100% nothing shows through. Lower lets a little of the window through.'),
            {lower: 0, upper: 100, step: 5}),
        sliderRow(settings, 'solid-time', _('Time to change'),
            _('How long the dock takes to fade from one look to the other. Shorter is faster.'),
            {lower: 0, upper: 2000, step: 50, marks: [300], format: ms => `${(ms / 1000).toFixed(2)} s`}),
    ];
    group.add(comboRow(settings, 'solid-when', _('Turn solid when'),
        _('What makes the dock change. This works whatever you choose for Auto-hide.'), SOLID_WHEN));
    rows.forEach(row => group.add(row));
    const sync = () => {
        const when = settings.get_string('solid-when');
        rows.forEach(row => (row.visible = when !== 'never'));
        near.visible = when === 'near';
        colour.visible = when !== 'never' && settings.get_string('solid-fill') === 'other';
    };
    sync();
    settings.connect('changed::solid-when', sync);
    settings.connect('changed::solid-fill', sync);
    return group;
}
