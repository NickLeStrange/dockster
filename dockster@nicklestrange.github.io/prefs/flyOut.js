// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Widgets: which widgets are in the fly-out, of the dock or of the taskbar, whichever it is now.

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';

import {areaOf, canFlyOut, IN_FLY_OUT, setArea, widgetKey} from '../shared/layout.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';
import {drawArrow} from '../shared/arrowLooks.js';
import {_} from '../shared/language.js';
import {FLY_OUT_LOOKS} from './choices.js';
import {preview, withPreview} from './preview.js';
import {comboRow, unlessLocked, withNow} from './rows.js';

const PLACES = 'taskbar-places', INSIDE = 'dock-fly-out', BAR = 'taskbar';
const usual = settings => ({apps: settings.get_string('taskbar-apps'), start: settings.get_string('taskbar-start')});

function isInside(settings, key) {
    return settings.get_boolean(BAR) ? areaOf(key, settings.get_value(PLACES).deepUnpack(),
        usual(settings)) === IN_FLY_OUT
        : settings.get_strv(INSIDE).includes(key);
}

function put(settings, key, inside) {
    if (settings.get_boolean(BAR)) {
        const places = setArea(settings.get_value(PLACES).deepUnpack(), key, inside ? IN_FLY_OUT : 'right',
            usual(settings));
        settings.set_value(PLACES, new GLib.Variant('a(ss)', places));
    } else {
        const others = settings.get_strv(INSIDE).filter(k => k !== key);
        settings.set_strv(INSIDE, inside ? [...others, key] : others);
    }
}

function drawPreview(cr, w, h, settings) {
    const look = settings.get_string('fly-out-look');
    drawArrow(cr, w, h, look === 'arrow' ? 'chevron' : look, [255, 255, 255], settings.get_string('position'));
}

export function flyOutGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Widget fly-out'),
        description: _('Saves room: the widgets you don’t need all the time go behind one small arrow on the dock or taskbar. Click the arrow to see them. ' +
            'The quickest way is to drag one widget onto another on the dock. Drag one out again to have it back.')});
    const row = new Adw.ExpanderRow({title: _('Widgets in the fly-out')});
    let rows = [];
    const sync = () => {
        rows.forEach(({key, made}) => (made.active = isInside(settings, key)));
        const count = rows.filter(({made}) => made.active).length;
        row.subtitle = rows.length ? withNow('', count || _('none')).trim() +
            `. ${_('When only one is left in it, that one goes back by itself and the arrow is gone.')}`
            : _('You have no widgets on the dock yet. Switch them on further down.');
    };
    const make = () => {
        rows.forEach(({made}) => row.remove(made));
        rows = Object.keys(WIDGET_NAMES).filter(name => settings.get_boolean(name) && canFlyOut(widgetKey(name)))
            .map(name => {
                const key = widgetKey(name);
                const made = new Adw.SwitchRow({title: _(WIDGET_NAMES[name]), active: isInside(settings, key)});
                made.connect('notify::active',
                    () => made.active !== isInside(settings, key) && put(settings, key, made.active));
                row.add_row(made);
                return {key, made};
            });
        sync();
    };
    make();
    Object.keys(WIDGET_NAMES).forEach(name => settings.connect(`changed::${name}`, make));
    [PLACES, INSIDE, BAR].forEach(key => settings.connect(`changed::${key}`, sync));
    group.add(unlessLocked(settings, row));
    group.add(withPreview(comboRow(settings, 'fly-out-look', _('Fly-out look'),
        _('What the arrow looks like.'), FLY_OUT_LOOKS),
        preview(settings, ['fly-out-look', 'position'], (cr, w, h) => drawPreview(cr, w, h, settings))));
    return group;
}
