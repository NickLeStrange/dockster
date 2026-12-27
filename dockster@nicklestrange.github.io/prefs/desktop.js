// SPDX-License-Identifier: GPL-2.0-or-later
//
// The desktop, with the widgets on it, and GNOME's top bar.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {_} from '../shared/language.js';
import {blurSubtitle} from './blur.js';
import {DRAG_OFF, TOP_BAR_MODES} from './choices.js';
import {colourRow} from './colours.js';
import {lookRow} from './lookRow.js';
import {comboRow, distanceRow, sliderRow, switchRow, unlessLocked} from './rows.js';

/** The larger looks: there is more room there. */
export function onDesktopGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Widgets on your desktop'),
        description: _('Drag a widget off the dock and let go of it on your desktop to put it there. It can have a larger look there than on the dock.')});
    const formats = ['digital-clock-format', 'calendar-region'];
    for (const [key, title, help, also] of [
        ['desktop-digital-look', _('Digital clock on the desktop'), _('What the digital clock looks like there.'),
            ['digital-clock-look', ...formats]],
        ['desktop-analog-look', _('Analogue clock on the desktop'), _('What the clock with hands looks like there.'),
            ['analog-clock-look',
                'analog-clock-seconds']],
        ['desktop-calendar-look', _('Calendar on the desktop'),
            _('Shows today, this week, the month or the whole year.'), ['calendar-look',
                'calendar-region']],
        ['desktop-weather-look', _('Weather on the desktop'), _('Some also show the hours or days to come.'),
            ['weather-look', 'weather-unit']],
        ['desktop-meter-look', _('Meters on the desktop'), _('What the meters of your computer look like there.'),
            ['meter-look']],
        ['desktop-card-look', _('Buttons on the desktop'),
            _('The card behind the other widgets, such as the start menu, notes, notifications and trash, ' +
                'with their name.'), ['notifications-look']],
    ])
        group.add(lookRow(settings, key, title, help, also));
    return group;
}

/** What those widgets lie on. */
export function desktopPanelGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Panel behind widgets'),
        description: _('For the widgets on your desktop.')});
    group.add(sliderRow(settings, 'desktop-widget-transparency', _('Transparency of widgets'),
        _('How see-through the widgets on your desktop are. At 0% they’re solid.'), {lower: 0, upper: 90, step: 5}));
    group.add(switchRow(settings, 'desktop-panel', _('Panel behind widgets'),
        _('Puts each widget on your desktop on a rounded panel, so it’s easy to read on any wallpaper.')));
    const panel = [
        colourRow(settings, 'desktop-panel-colour', _('Panel colour'), _('The colour of that panel.')),
        sliderRow(settings, 'desktop-panel-transparency', _('Transparency of the panel'),
            _('How see-through the panel is. With a blur, this is how much of its colour lies over it: at 100% you see only the blur.'),
            {lower: 0, upper: 100, step: 5}),
        switchRow(settings, 'desktop-blur', _('Blur my Shell'), blurSubtitle(_('the panel'), 'popups')),
    ];
    for (const row of panel) {
        settings.bind('desktop-panel', row, 'sensitive', Gio.SettingsBindFlags.GET);
        group.add(row);
    }
    return group;
}

/** Dragging things off the dock, and what is on the desktop. */
export function desktopGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Desktop'),
        description: _('Drag an app, folder or widget off the dock to put it on your desktop, behind your windows. ' +
            'To take it away again, right-click it there or drag it back.')});
    group.add(unlessLocked(settings, comboRow(settings, 'drag-off', _('Dragging off the dock'),
        _('What happens when you drag something away from the dock and let go.'), DRAG_OFF)));
    group.add(sliderRow(settings, 'desktop-icon-size', _('Size on the desktop'),
        _('How big the icons and widgets on your desktop are.'), {
            lower: 32,
            upper: 256,
            step: 8,
            marks: [64],
            format: px => `${Math.round(px)}`,
        }));
    group.add(switchRow(settings, 'skip-overview', _('Go straight to the desktop'),
        _('When you log in, you see your desktop at once. Off: Dockster leaves it to GNOME, which may show all your windows and a search box first.')));
    return group;
}

/** GNOME's own bar. */
export function topBarGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Top bar'),
        description: _('The bar at the top of the screen, with the clock. It belongs to GNOME, but the dock can do its work: ' +
            'see the clocks, system tray and notifications under Widgets.')});
    const distance = distanceRow(settings, 'top-bar-distance', _('Top bar dodge distance'),
        _('How near a window may come before the top bar goes, in pixels. ' +
        '0: only when it touches the bar.'));
    group.add(comboRow(settings, 'top-bar', _('Show the top bar'),
        _('While it’s hidden, push the mouse against the top of the screen to see it for a moment. ' +
        '“Never shown” leaves that out.'), TOP_BAR_MODES));
    group.add(distance);
    const sync = () => (distance.visible = settings.get_string('top-bar') === 'dodge');
    sync();
    settings.connect('changed::top-bar', sync);
    return group;
}
