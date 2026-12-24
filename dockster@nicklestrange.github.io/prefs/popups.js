// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Dock: where notifications and GNOME's own pop-ups appear.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {roundedBox} from '../shared/shapes.js';
import {NOTIFICATION_PLACES, SYSTEM_POPUP_PLACES} from './choices.js';
import {comboRow} from './rows.js';

const [WIDTH, HEIGHT] = [84, 54]; // px of the picture

/** A small screen with the message where it will be. size: of that, parts of the screen */
function withPicture(settings, key, row, [w, h]) {
    const area = new Gtk.DrawingArea({content_width: WIDTH, content_height: HEIGHT, valign: Gtk.Align.CENTER, margin_top: 6, margin_bottom: 6});
    area.set_draw_func((_area, cr, width, height) => {
        roundedBox(cr, 0, 0, width, height, 5);
        cr.clip();
        cr.setSourceRGB(0.55, 0.65, 0.75);
        cr.paint();
        cr.setSourceRGB(0.12, 0.12, 0.12);
        if (settings.get_boolean('taskbar'))
            cr.rectangle(0, height - 8, width, 8);
        else
            roundedBox(cr, width * 0.25, height - 9, width * 0.5, 7, 3);
        cr.fill();
        const place = settings.get_string(key), across = place.endsWith('left') ? 0 : place.endsWith('right') ? 1 : 0.5;
        const down = place.startsWith('top') ? 0 : place === 'centre' ? 0.5 : 1;
        roundedBox(cr, 3 + (width - 6 - width * w) * across, 3 + (height - 15 - height * h) * down, width * w, height * h, 3);
        cr.setSourceRGB(1, 1, 1);
        cr.fill();
        cr.$dispose();
    });
    for (const changed of [key, 'taskbar'])
        settings.connect(`changed::${changed}`, () => area.queue_draw());
    row.add_prefix(area);
    return row;
}

/** One like any app's. */
function sendOne() {
    Gio.DBus.session.call('org.freedesktop.Notifications', '/org/freedesktop/Notifications', 'org.freedesktop.Notifications', 'Notify',
        new GLib.Variant('(susssasa{sv}i)', ['Dockster', 0, 'preferences-system-notifications', 'This is where they appear',
            'Notifications from your apps will pop up here too.', [], {transient: new GLib.Variant('b', true)}, -1]),
        null, Gio.DBusCallFlags.NONE, -1, null, (bus, res) => {
            try {
                bus.call_finish(res);
            } catch (e) {
                console.warn(`dockster: can't show a notification: ${e.message}`);
            }
        });
}

export function popupsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Notifications and pop-ups',
        description: 'Where messages appear on your screen. They always stay clear of the dock.'});
    group.add(withPicture(settings, 'notifications-at', comboRow(settings, 'notifications-at', 'Notifications appear',
        'Messages from your apps, such as a new email.', NOTIFICATION_PLACES), [0.42, 0.24]));
    const test = new Adw.ActionRow({title: 'Try it', subtitle: 'Shows you a notification. If none comes, Do Not Disturb may be on.'});
    const button = new Gtk.Button({label: 'Show One', valign: Gtk.Align.CENTER});
    button.connect('clicked', sendOne);
    test.add_suffix(button);
    test.activatable_widget = button;
    group.add(test);
    group.add(withPicture(settings, 'system-popups-at', comboRow(settings, 'system-popups-at', 'Volume and brightness appear',
        'The small bar you see for a moment when you change the volume or the brightness. Press a volume key to try it.', SYSTEM_POPUP_PLACES), [0.3, 0.12]));
    return group;
}
