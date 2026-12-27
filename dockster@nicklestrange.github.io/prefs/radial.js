// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Dock: the radial dock.

import Adw from 'gi://Adw';

import {_} from '../shared/language.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';
import {RADIAL_ANIMATIONS, RADIAL_DOCKS, RADIAL_HOLDS} from './choices.js';
import {blurSubtitle} from './blur.js';
import {comboRow, sliderRow, switchRow, withNow} from './rows.js';
import {hotkeyRow} from './shortcuts.js';

/** A switch for each widget; the start menu has its own. */
function widgetsRow(settings) {
    const key = 'radial-widgets', row = new Adw.ExpanderRow({title: _('Widgets in the circle')});
    const syncs = Object.entries(WIDGET_NAMES).filter(([name]) => name !== 'show-start-menu').map(([name, title]) => {
        const line = new Adw.SwitchRow({title: _(title)});
        const isOn = () => settings.get_strv(key).includes(name);
        line.connect('notify::active', () => {
            if (line.active !== isOn())
                settings.set_strv(key,
                    line.active
                        ? [...settings.get_strv(key), name]
                        : settings.get_strv(key).filter(other => other !== name));
        });
        row.add_row(line);
        return () => (line.active = isOn());
    });
    const sync = () => {
        syncs.forEach(each => each());
        row.subtitle = withNow(_('Turn on the ones you want there. They needn’t be on your dock.'),
            settings.get_strv(key).length || _('none'));
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    return row;
}

export function radialGroup(settings, window, hotkeys) {
    const group = new Adw.PreferencesGroup({title: _('Radial dock'),
        description: _('A second dock, in a circle. It’s out of sight until you press its hotkey, then it opens in the middle of the screen, ' +
            'over everything. ' +
            'Use the arrows beside it to go from your pinned apps to other open apps and your widgets.')});
    const [key, title, help] = hotkeys.find(([name]) => name === 'key-radial');
    const time = sliderRow(settings, 'radial-time', _('Animation time'),
        _('How long the radial dock takes to open and to close. Shorter is faster.'),
        {lower: 50, upper: 2000, step: 50, marks: [500], format: ms => `${(ms / 1000).toFixed(2)} s`});
    for (const row of [
        hotkeyRow(settings, window, key, title, help, hotkeys),
        comboRow(settings, 'radial-hold', _('How the hotkey works'),
            _('When the radial dock closes again. Escape closes it too.'), RADIAL_HOLDS),
        comboRow(settings, 'radial-animation', _('Animation'), _('How it opens. It closes the same way, backwards.'),
            RADIAL_ANIMATIONS),
        time,
        sliderRow(settings, 'radial-items', _('Icons in the circle'),
            _('How many you see at once. The rest are one page further.'),
            {lower: 4, upper: 16, step: 1, format: n => `${Math.round(n)}`}),
        sliderRow(settings, 'radial-icon-size', _('Icon size in the circle'),
            _('How big its icons are. They get smaller if the circle doesn’t fit on your screen.'),
            {lower: 32, upper: 128, step: 4, marks: [64], format: px => `${Math.round(px)}`}),
        switchRow(settings, 'radial-start-menu', _('Start menu in the circle'),
            _('It’s there even if the start menu isn’t on your dock.')),
        switchRow(settings, 'radial-show-apps', _('Show Apps in the circle'),
            _('The button for all your apps, even if it isn’t on your dock.')),
        widgetsRow(settings),
        switchRow(settings, 'radial-blur', _('Blur my Shell in the circle'), blurSubtitle(_('the circle'))),
        comboRow(settings, 'radial-dock', _('The normal dock'),
            _('What your dock or taskbar does while you have the radial dock.'), RADIAL_DOCKS),
    ])
        group.add(row);
    return group;
}
