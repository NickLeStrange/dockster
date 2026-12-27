// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where notifications and GNOME's own pop-ups appear.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {roundedBox} from '../shared/shapes.js';
import {NOTIFICATION_PLACES, SYSTEM_POPUP_PLACES} from './choices.js';
import {comboRow, switchRow} from './rows.js';

const [WIDTH, HEIGHT] = [84, 54]; // px of the picture

/** A small screen with the message where it will be. size: of that, parts of the screen */
function withPicture(settings, key, row, [w, h]) {
    const area = new Gtk.DrawingArea({
        content_width: WIDTH,
        content_height: HEIGHT,
        valign: Gtk.Align.CENTER,
        margin_top: 6,
        margin_bottom: 6,
    });
    area.set_draw_func((_area, cr, width, height) => {
        roundedBox(cr, 0, 0, width, height, 5);
        cr.clip();
        cr.setSourceRGB(0.55, 0.65, 0.75);
        cr.paint();
        cr.setSourceRGB(0.12, 0.12, 0.12);
        const position = settings.get_string('position');
        const side = position === 'left' || position === 'right';
        const [long, room] = side ? [height, width] : [width, height];
        const bar = settings.get_boolean('taskbar');
        const [along, length] = bar ? [0, long] : [long * 0.25, long * 0.5];
        const across = position === 'left' || position === 'top' ? 1 : room - 8;
        roundedBox(cr, ...side ? [across, along, 7, length] : [along, across, length, 7], bar ? 0 : 3);
        cr.fill();
        const clear = edge => position === edge ? 12 : 3; // px kept from this edge
        const [left, up] = [clear('left'), clear('top')];
        const free = [width - left - clear('right'), height - up - clear('bottom')];
        const place = settings.get_string(key);
        const x = place.endsWith('left') ? 0 : place.endsWith('right') ? 1 : 0.5;
        const y = place.startsWith('top') ? 0 : place === 'centre' ? 0.5 : 1;
        roundedBox(cr, left + (free[0] - width * w) * x, up + (free[1] - height * h) * y, width * w, height * h, 3);
        cr.setSourceRGB(1, 1, 1);
        cr.fill();
        cr.$dispose();
    });
    for (const changed of [key, 'taskbar', 'position'])
        settings.connect(`changed::${changed}`, () => area.queue_draw());
    row.add_prefix(area);
    return row;
}

/** One like any app's. */
function sendOne() {
    Gio.DBus.session.call('org.freedesktop.Notifications', '/org/freedesktop/Notifications',
        'org.freedesktop.Notifications', 'Notify',
        new GLib.Variant('(susssasa{sv}i)',
            ['Dockster', 0, 'preferences-system-notifications', _('This is where they appear'),
                _('Notifications from your apps will pop up here too.'), [],
                {transient: new GLib.Variant('b', true)}, -1]),
        null, Gio.DBusCallFlags.NONE, -1, null, (bus, res) => {
            try {
                bus.call_finish(res);
            } catch (e) {
                console.warn(`dockster: can't show a notification: ${e.message}`);
            }
        });
}

export function popupsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Notifications and pop-ups'),
        description: _('Where messages appear on your screen. They always stay clear of the dock.')});
    group.add(withPicture(settings, 'notifications-at',
        comboRow(settings, 'notifications-at', _('Notifications appear'),
            _('Messages from your apps, such as a new email.'), NOTIFICATION_PLACES), [0.42, 0.24]));
    const test = new Adw.ActionRow({title: _('Try it'),
        subtitle: _('Shows you a notification. If none comes, Do Not Disturb may be on.')});
    const button = new Gtk.Button({label: _('Show One'), valign: Gtk.Align.CENTER});
    button.connect('clicked', sendOne);
    test.add_suffix(button);
    test.activatable_widget = button;
    group.add(test);
    group.add(withPicture(settings, 'system-popups-at',
        comboRow(settings, 'system-popups-at', _('Volume and brightness appear'),
            _('The small bar you see for a moment when you change the volume or the brightness. Press a volume key to try it.'),
            SYSTEM_POPUP_PLACES), [0.3,
            0.12]));
    return group;
}

/** When an app wants something from the user. */
export function attentionGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Apps that need you'),
        description: _('Sometimes an app wants you to look at it, for example because it has a question or has finished something.')});
    group.add(switchRow(settings, 'attention-motion', _('Wiggle the icon'),
        _('The app’s icon wiggles now and then until you go to it. It stands still if animations are switched off in GNOME’s own settings.')));
    group.add(switchRow(settings, 'attention-reveal', _('Show a hidden dock'),
        _('If the dock is out of sight, it comes out for a moment so that you see which app it is.')));
    return group;
}
