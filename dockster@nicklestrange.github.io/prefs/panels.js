// SPDX-License-Identifier: GPL-2.0-or-later
//
// The settings for all that opens from the dock: how it comes and goes, and its colours.

import Adw from 'gi://Adw';

import {_} from '../shared/language.js';
import {blurSubtitle} from './blur.js';
import {FILLS, MENU_MOTIONS, PANEL_MOTIONS, PANEL_STYLES} from './choices.js';
import {colourRow, gradientRows} from './colours.js';
import {panelPreview} from './motionPreview.js';
import {withPreview} from './preview.js';
import {comboRow, distanceRow, sliderRow, switchRow} from './rows.js';

const SPEED = () => _('How fast they play. 100% is normal, 200% is twice as fast, 50% is half as fast.');
const RANGE = {lower: 25, upper: 300, step: 5, marks: [100]};

export function panelsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Start menu and fly-outs'),
        description: _('Everything that opens from the dock: the start menu, folders, the calendar, window previews, menus and so on.')});
    group.add(withPreview(comboRow(settings, 'start-menu-animation', _('Start menu animation'),
        _('How the start menu appears and hides.'), PANEL_MOTIONS),
        panelPreview(settings, 'start-menu')));
    group.add(withPreview(comboRow(settings, 'panels-animation', _('Fly-out animation'),
        _('How folders, the calendar, window previews and other panels appear and hide.'),
        PANEL_MOTIONS), panelPreview(settings, 'panels')));
    group.add(sliderRow(settings, 'panels-speed', _('Speed of the start menu and fly-outs'), SPEED(), RANGE));
    group.add(withPreview(comboRow(settings, 'menus-animation', _('Dock menu animation'),
        _('How the menus that open with a right-click appear and hide.'),
        MENU_MOTIONS), panelPreview(settings, 'menus')));
    const menuSpeed = sliderRow(settings, 'menus-speed', _('Speed of the dock menus'), SPEED(), RANGE);
    group.add(menuSpeed);
    group.add(distanceRow(settings, 'panels-distance', _('Distance from the dock or taskbar'),
        _('How far away everything opens, in pixels.'), 100));
    group.add(comboRow(settings, 'panels-style', _('Colours of the start menu and fly-outs'),
        _('What they’re painted with. Their text turns dark or light to suit.'), PANEL_STYLES));
    const style = () => settings.get_string('panels-style');
    const own = [
        colourRow(settings, 'panels-colour', _('Colour of the start menu and fly-outs'),
            _('The colour of their background.')),
        comboRow(settings, 'panels-fill', _('Gradient of the start menu and fly-outs'),
            _('Several colours that run into each other, instead of one.'), FILLS),
    ];
    const gradient = gradientRows(settings,
        {fill: 'panels-fill', colours: 'panels-gradient-colours', angle: 'panels-gradient-angle'},
        () => style() === 'own');
    const level = sliderRow(settings, 'panels-transparency', _('Transparency of the start menu and fly-outs'),
        _('How see-through they are. At 0% they’re solid.'), {lower: 0, upper: 100, step: 5});
    [...own, ...gradient.rows, level].forEach(row => group.add(row));
    group.add(switchRow(settings, 'panels-blur', _('Blur my Shell'),
        blurSubtitle(_('all that opens from the dock'), 'popups')));
    const sync = () => {
        own.forEach(row => (row.visible = style() === 'own'));
        gradient.sync();
        level.visible = style() !== 'dock';
        menuSpeed.visible = settings.get_string('menus-animation') !== 'same';
    };
    sync();
    ['panels-style', 'menus-animation'].forEach(key => settings.connect(`changed::${key}`, sync));
    return group;
}
