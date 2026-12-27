// SPDX-License-Identifier: GPL-2.0-or-later
//
// The marks of open apps: what they look like.

import Adw from 'gi://Adw';

import {drawnLook} from '../shared/indicatorLooks.js';
import {_} from '../shared/language.js';
import {INDICATOR_COLOURS, INDICATORS, SIDES} from './choices.js';
import {colourRow, gradientRow, presetsRow} from './colours.js';
import {indicatorPreview} from './motionPreview.js';
import {withPreview} from './preview.js';
import {comboRow, switchRow} from './rows.js';

const AROUND = ['outline', 'highlight', 'glow']; // these simple marks have no side

/** The marks that show an app is open. */
export function marksGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Running indicator'),
        description: _('The marks on an icon that show the app is open, or busy with something.')});
    group.add(withPreview(comboRow(settings, 'indicator-style', _('Style'),
        _('What the marks look like. The picture shows an app with two windows, in use and not in use.'), INDICATORS),
        indicatorPreview(settings)));
    const side = comboRow(settings, 'indicator-side', _('Side of the icon'),
        _('Where the marks go. Those that go around the icon, or on it, don’t use this.'), SIDES);
    group.add(side);
    group.add(comboRow(settings, 'indicator-colour', _('Colour'), _('What colour the marks are.'), INDICATOR_COLOURS));
    const own = colourRow(settings, 'indicator-custom-colour', _('Your colour'),
        _('Used when Colour above is set to “Your colour”.'));
    group.add(own);
    const gradient = [
        gradientRow(settings, 'indicator-gradient-colours', _('Marks’ gradient'),
            _('The colours that run along the marks, in order.')),
        presetsRow(settings, 'indicator-gradient-colours'),
    ];
    gradient.forEach(row => group.add(row));
    group.add(switchRow(settings, 'show-progress', _('Progress of tasks'),
        _('A bar under the icon fills up while an app is copying, downloading and so on. If the app doesn’t say how far it is, ' +
        'a light glides back and forth. Not every app reports this. It uses the colour above.')));
    const sync = () => {
        const style = settings.get_string('indicator-style');
        side.sensitive = !AROUND.includes(style) && !drawnLook(style)?.around;
        const colour = settings.get_string('indicator-colour');
        own.sensitive = colour === 'custom';
        gradient.forEach(row => (row.visible = colour === 'gradient'));
    };
    sync();
    settings.connect('changed::indicator-style', sync);
    settings.connect('changed::indicator-colour', sync);
    return group;
}
