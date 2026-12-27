// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Look: the badges on icons for notifications, sound and media, and the volume sliders.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {badgeAspect, badgeHeight, badgesFor, badgeSpot, drawBadge} from '../shared/badges.js';
import {_} from '../shared/language.js';
import {roundedBox} from '../shared/shapes.js';
import {BADGE_CONTENTS, BADGE_PLACES, BADGE_SHAPES} from './choices.js';
import {colourRow} from './colours.js';
import {comboRow, sliderRow, switchRow} from './rows.js';

const ICON = 64, EDGE = 8; // px of the sample
const LOOKS = /^(show-)?(badges?|sound|media)-?/;

/** An icon with these badges on it. */
function sample(settings, state) {
    const area = new Gtk.DrawingArea({
        content_width: ICON + 2 * EDGE,
        content_height: ICON + 2 * EDGE,
        valign: Gtk.Align.CENTER,
        margin_top: 6,
        margin_bottom: 6,
    });
    area.set_draw_func((_area, cr) => {
        cr.translate(EDGE, EDGE);
        roundedBox(cr, 0, 0, ICON, ICON, ICON * 0.22);
        cr.setSourceRGB(0.38, 0.55, 0.78);
        cr.fill();
        const shown = {
            count: settings.get_boolean('show-badges') ? state.count : 0,
            sound: settings.get_boolean('show-sound') ? state.sound : null,
            media: settings.get_boolean('show-media') ? state.media : null,
        };
        for (const [place, badges] of badgesFor(settings, shown)) {
            const height = badgeHeight(settings, ICON, badges);
            const widths = badges.map(({shape, what}) =>
                height * badgeAspect(shape, typeof what === 'string' ? what : ''));
            const [x, y] = badgeSpot(place, ICON, widths.reduce((a, b) => a + b), height);
            cr.save();
            cr.translate(x, y);
            badges.forEach((badge, i) => {
                drawBadge(cr, widths[i], height, badge);
                cr.translate(widths[i], 0);
            });
            cr.restore();
        }
        cr.$dispose();
    });
    settings.connect('changed', (_settings, key) => LOOKS.test(key) && area.queue_draw());
    return area;
}

function whileOn(settings, key, rows, group) {
    for (const row of rows) {
        settings.bind(key, row, 'sensitive', Gio.SettingsBindFlags.GET);
        group.add(row);
    }
}

export function badgesGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Notification badges'),
        description: _('A small mark on an app’s icon when it has notifications for you.')});
    group.add(switchRow(settings, 'show-badges', _('Show notification badges'),
        _('Counts what’s waiting in the list under the clock. It goes away when you clear them there, or when the app does.')));
    const example = new Adw.ActionRow({title: _('What it looks like'),
        subtitle: _('An app with three notifications that’s playing a video, and the same app muted and paused.')});
    example.add_suffix(sample(settings, {count: 3, sound: 'on', media: 'playing'}));
    example.add_suffix(sample(settings, {count: 3, sound: 'silent', media: 'paused'}));
    group.add(example);
    whileOn(settings, 'show-badges', [
        comboRow(settings, 'badge-content', _('What’s in it'), _('What the badge tells you.'), BADGE_CONTENTS),
        comboRow(settings, 'badge-place', _('Place on the icon'), _('Where the badge goes.'), BADGE_PLACES),
        comboRow(settings, 'badge-shape', _('Shape'), _('What the badge looks like.'), BADGE_SHAPES),
        colourRow(settings, 'badge-colour', _('Badge colour'),
            _('The badge’s colour. The number turns dark or light by itself, so you can read it.')),
    ], group);
    group.add(switchRow(settings, 'show-notices', _('List them when you point at the app'),
        _('Rest the pointer on an app to read its notifications. Click one to open it, or its cross to clear it.')));
    group.add(sliderRow(settings, 'badge-size', _('Badge size'),
        _('How big badges are next to the icon. This also counts for the speaker and the play button below.'), {
            lower: 25,
            upper: 60,
            step: 1,
        }));
    return group;
}

export function soundGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('App sound'),
        description: _('See which app is making sound, and turn it down or off from the dock.')});
    group.add(switchRow(settings, 'show-sound', _('Show a speaker on apps that play sound'),
        _('Click the speaker to mute the app: it gets a cross through it. Click it again to hear the app.')));
    whileOn(settings, 'show-sound', [
        comboRow(settings, 'sound-place', _('Speaker’s place on the icon'),
            _('Where the speaker goes. In the same place as the notification badge, they sit side by side, the badge first.'),
            BADGE_PLACES),
        comboRow(settings, 'sound-shape', _('Speaker’s shape'), _('What’s behind the speaker.'), BADGE_SHAPES),
        colourRow(settings, 'sound-colour', _('Speaker’s colour'), _('The colour behind the speaker.')),
    ], group);
    group.add(switchRow(settings, 'show-volume', _('Volume slider'),
        _('Rest the pointer on an app that’s playing sound to turn it up or down. If it plays several sounds, each has its own slider.')));
    whileOn(settings, 'show-volume', [switchRow(settings, 'volume-boost', _('Allow louder than 100%'),
        _('The slider goes on to 150% and turns orange there. Good for quiet videos, but it can sound distorted ' +
        'and be hard on your ears and speakers.'))], group);
    return group;
}

export function mediaGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Play and pause'),
        description: _('Pause music or a video from the dock, and let it go on again.')});
    group.add(switchRow(settings, 'show-media', _('Show a play button on apps with music or video'),
        _('Click it to pause, and click it again to go on. It’s also on the app’s window previews. It works with browsers and most players.')));
    whileOn(settings, 'show-media', [
        comboRow(settings, 'media-place', _('Play button’s place on the icon'),
            _('Where the button goes. In the same place as another badge, they sit side by side.'), BADGE_PLACES),
        comboRow(settings, 'media-shape', _('Play button’s shape'), _('What’s behind the play or pause sign.'),
            BADGE_SHAPES),
        colourRow(settings, 'media-colour', _('Play button’s colour'), _('The colour behind the sign.')),
    ], group);
    return group;
}
