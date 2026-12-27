// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Dock: the previews of windows, and apps with several of them, as a stack or each window on its own.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {roundedBox} from '../shared/shapes.js';
import {STACK_LOOKS} from '../shared/stackLooks.js';
import {STACK_CHOICES, STACK_SPREADS} from './choices.js';
import {spreadPreview} from './motionPreview.js';
import {withPreview} from './preview.js';
import {comboRow, sliderRow, switchRow} from './rows.js';

const ICON = 56, EDGE = 6; // px of the sample

/** An app with so many windows. */
function sample(settings, count) {
    const area = new Gtk.DrawingArea({
        content_width: ICON + 2 * EDGE,
        content_height: ICON + 2 * EDGE,
        valign: Gtk.Align.CENTER,
        margin_top: 6,
        margin_bottom: 6,
    });
    area.set_draw_func((_area, cr) => {
        const {red, green, blue} = area.get_color();
        cr.translate(EDGE, EDGE);
        for (const layer of STACK_LOOKS[settings.get_string('stack-look')](count)) {
            const width = (layer.width ?? layer.size) * ICON;
            const height = (layer.height ?? layer.size) * ICON;
            cr.save();
            cr.translate(layer.x * ICON, layer.y * ICON);
            cr.rotate((layer.angle ?? 0) * Math.PI / 180);
            roundedBox(cr, -width / 2, -height / 2, width, height, (layer.card ? 0.18 * ICON : 0.22 * width));
            if (layer.card)
                cr.setSourceRGBA(red, green, blue, layer.shade * 0.7);
            else
                cr.setSourceRGBA(0.38, 0.55, 0.78, layer.shade);
            cr.fillPreserve();
            cr.setSourceRGBA(0, 0, 0, 0.25);
            cr.setLineWidth(1);
            cr.stroke();
            cr.restore();
        }
        cr.$dispose();
    });
    settings.connect('changed::stack-look', () => area.queue_draw());
    return area;
}

export function stacksGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Window previews and stacks'),
        description: _('Rest the pointer on an open app to see its windows. If you open an app more than once, its windows can share one icon, ' +
        'like a stack of paper.')});
    group.add(switchRow(settings, 'show-previews', _('Window previews on hover'),
        _('Rest the mouse pointer on an open app, or a folder of apps, to see small pictures of its windows. Click one to go to it.')));
    const wait = sliderRow(settings, 'preview-delay', _('Time before previews appear'),
        _('How long to rest the pointer on an app before the pictures of its windows appear. At 0 they’re there at once.'),
        {lower: 0, upper: 3000, step: 50, format: ms => `${(ms / 1000).toFixed(2)} s`});
    const size = sliderRow(settings, 'preview-size', _('Preview size'),
        _('How big those pictures are. 200% is twice the normal size. If they don’t all fit, they shrink.'),
        {lower: 50, upper: 250, step: 10, marks: [100]});
    const focused = switchRow(settings, 'preview-focused-app', _('Previews for the focused app too'),
        _('Also show those pictures for the app you’re using right now. Off: only for your other open apps, and for stacks of windows.'));
    const peek = switchRow(settings, 'peek', _('Peek at a window'),
        _('Rest the pointer on one of those pictures to see the window at its full size, where it is. Move away and everything is as it was.'));
    const peekDelay = sliderRow(settings, 'peek-delay', _('Time before you peek'),
        _('How long to stay on the picture first.'),
        {lower: 0, upper: 2000, step: 50, format: ms => `${(ms / 1000).toFixed(2)} s`});
    [wait, size, focused, peek, peekDelay].forEach(row => group.add(row));
    [wait, size, focused,
        peek].forEach(row => settings.bind('show-previews', row, 'sensitive', Gio.SettingsBindFlags.GET));
    const syncPeek = () => (peekDelay.sensitive = settings.get_boolean('show-previews') &&
        settings.get_boolean('peek'));
    syncPeek();
    ['show-previews', 'peek'].forEach(key => settings.connect(`changed::${key}`, syncPeek));
    group.add(switchRow(settings, 'stack-windows', _('Stack an app’s windows'),
        _('All windows of an app are under one icon. Off: every window has an icon of its own.')));
    const example = new Adw.ActionRow({title: _('What a stack looks like'),
        subtitle: _('An app with two windows, and one with four.')});
    example.add_suffix(sample(settings, 2));
    example.add_suffix(sample(settings, 4));
    const spread = switchRow(settings, 'stack-spread', _('Spread out when you stay on it'),
        _('Keep the pointer on a stack, and it opens up into an icon for each window. Click the one you want. Move away and it’s a stack again. ' +
        'This works without window previews too.'));
    const names = switchRow(settings, 'stack-spread-names', _('Window names'),
        _('Shows the name of each window with its icon once the stack has spread out.'));
    const delay = sliderRow(settings, 'stack-spread-delay', _('Time before it spreads out'),
        _('How much longer to stay on the stack after the pictures of its windows, or its name, have appeared.'),
        {lower: 0, upper: 3000, step: 100, format: ms => `${(ms / 1000).toFixed(1)} s`});
    const effect = withPreview(comboRow(settings, 'stack-spread-effect', _('How it spreads out'),
        _('How the icons come out of the stack, and go back into it.'),
        STACK_SPREADS), spreadPreview(settings));
    const look = comboRow(settings, 'stack-look', _('Look of a stack'),
        _('How the icon shows that there are several windows.'), STACK_CHOICES);
    [example, look, spread, names, effect, delay].forEach(row => group.add(row));
    const sync = () => {
        const isOn = settings.get_boolean('stack-windows');
        const spreads = isOn && settings.get_boolean('stack-spread');
        [example, look, spread].forEach(row => (row.sensitive = isOn));
        [names, effect, delay].forEach(row => (row.sensitive = spreads));
    };
    sync();
    ['stack-windows', 'stack-spread'].forEach(key => settings.connect(`changed::${key}`, sync));
    return group;
}
