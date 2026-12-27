// SPDX-License-Identifier: GPL-2.0-or-later
//
// How windows, icons and marks move.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {_} from '../shared/language.js';
import {HOVER_EFFECTS, ICON_MOTIONS, INDICATOR_ARRIVALS, INDICATOR_MOTIONS, LAUNCH_EFFECTS, MINIMIZE_EFFECTS,
    WINDOW_EFFECTS} from './choices.js';
import {arrivalPreview, hoverPreview, iconMotionPreview, launchPreview, markMotionPreview} from './motionPreview.js';
import {withPreview} from './preview.js';
import {comboRow, sliderRow, switchRow} from './rows.js';

/** The minimise effect, and its speed and scale (which GNOME's own animation doesn't have). */
export function effectsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Window animations'),
        description: _('How windows come and go. Minimising puts a window away without closing it.')});
    group.add(comboRow(settings, 'open-effect', _('Opening a window'),
        _('What a window does when it first appears: this in reverse.'), WINDOW_EFFECTS));
    group.add(comboRow(settings, 'close-effect', _('Closing a window'), _('What a window does when you close it.'),
        WINDOW_EFFECTS));
    group.add(comboRow(settings, 'minimize-effect', _('Minimising a window'),
        _('What a window does on its way to the dock. Coming back, it does the same in reverse.'), MINIMIZE_EFFECTS));
    const rows = [
        sliderRow(settings, 'effect-speed', _('Animation speed'),
            _('How fast it plays. 100% is normal, 200% is twice as fast, 50% is half as fast.'),
            {lower: 25, upper: 300, step: 5, marks: [100]}),
        sliderRow(settings, 'effect-scale', _('Animation scale'),
            _('How big and showy the movement is. 100% is normal; lower is calmer, higher is wilder.'),
            {lower: 50, upper: 200, step: 5, marks: [100]}),
    ];
    const keys = ['open-effect', 'close-effect', 'minimize-effect'];
    const sync = () => rows.forEach(row => (row.sensitive = keys.some(key => settings.get_string(key) !== 'gnome')));
    keys.forEach(key => settings.connect(`changed::${key}`, sync));
    sync();
    rows.forEach(row => group.add(row));
    return group;
}

/** What icons do under the pointer, and while their app starts. */
export function movingGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Moving icons'),
        description: _('What an icon does when you point at it, while its app is starting, and all the time. ' +
            'Icons stand still if animations are switched off in GNOME’s own settings.')});
    group.add(withPreview(comboRow(settings, 'launch-effect', _('When an app starts'),
        _('It goes on until the app’s window is there.'), LAUNCH_EFFECTS), launchPreview(settings)));
    const hover = withPreview(comboRow(settings, 'hover-effect', _('When you point at an icon'),
        _('Not used while Zoom icons, below, is on.'), HOVER_EFFECTS), hoverPreview(settings));
    group.add(hover);
    group.add(switchRow(settings, 'icon-zoom', _('Zoom icons'),
        _('Icons get bigger as you move the mouse pointer over them, like under a magnifying glass. It suits a dock better than a taskbar.')));
    const zoom = sliderRow(settings, 'icon-zoom-size', _('Zoom size'),
        _('How big an icon gets when you point at it. 200% is twice its normal size.'), {
            lower: 110,
            upper: 250,
            step: 10,
        });
    settings.bind('icon-zoom', zoom, 'sensitive', Gio.SettingsBindFlags.GET);
    settings.bind('icon-zoom', hover, 'sensitive', Gio.SettingsBindFlags.GET | Gio.SettingsBindFlags.INVERT_BOOLEAN);
    group.add(zoom);
    group.add(withPreview(comboRow(settings, 'icon-motion', _('All the time'),
        _('What the icons of your apps and folders do by themselves, to go with widgets that move.'), ICON_MOTIONS),
        iconMotionPreview(settings)));
    return group;
}

/** The marks of open apps (marks.js). */
export function movingMarksGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Moving marks'),
        description: _('What the marks of open apps do.')});
    group.add(withPreview(comboRow(settings, 'indicator-arrival', _('When an app opens'), _('How its marks appear.'),
        INDICATOR_ARRIVALS),
        arrivalPreview(settings)));
    group.add(withPreview(comboRow(settings, 'indicator-motion', _('While an app is running'),
        _('What the marks do by themselves.'), INDICATOR_MOTIONS),
        markMotionPreview(settings)));
    return group;
}

/** When what moves by itself doesn't. */
export function stillGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('When to hold still')});
    group.add(switchRow(settings, 'looks-pause', _('Pause while you point at something'),
        _('Everything that moves by itself, such as animated widgets, waits while the mouse pointer is on the dock or on something on your desktop.')));
    group.add(switchRow(settings, 'looks-save-battery', _('Battery saving'),
        _('On battery, everything that moves by itself is drawn less often. It looks a little less smooth, and your battery lasts longer.')));
    return group;
}
