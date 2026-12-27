// SPDX-License-Identifier: GPL-2.0-or-later
//
// One look for all widgets at once: a theme (shared/themes.js).

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {THEMES} from '../shared/themes.js';
import {drawFitting} from '../shared/lookPictures.js';
import {LOOK_NAMES} from './lookNames.js';
import {drawOnDock} from './preview.js';

const SAMPLES = ['digital-clock-look', 'calendar-look', 'trash-look']; // on the picture of a theme
const [WIDTH, HEIGHT, GAP] = [168, 56, 6]; // px
const OWN = 'own-looks'; // these come before the look that is set
const FIRST = Object.keys(THEMES)[0];
/** The settings of all looks that can have a theme. */
const KEYS = Object.keys(LOOK_NAMES).filter(key => FIRST in LOOK_NAMES[key]);

const isUsed = (settings, theme) =>
    !Object.keys(settings.get_value(OWN).deepUnpack()).length && KEYS.every(key => settings.get_string(key) === theme);

/** Calls change(settings), and all it does happens at once. */
function together(settings, change) {
    const all = new Gio.Settings({settings_schema: settings.settings_schema});
    all.delay();
    change(all);
    all.apply();
}

function useTheme(settings, theme) {
    together(settings, all => {
        KEYS.forEach(key => all.set_string(key, theme));
        all.reset(OWN);
    });
}

const looksNow = settings => [...KEYS, OWN].map(key => [key, settings.get_user_value(key)]);

function putBack(settings, looks) {
    together(settings, all => looks.forEach(([key, value]) => value ? all.set_value(key, value) : all.reset(key)));
}

function themeTile(settings, theme) {
    const picture = new Gtk.DrawingArea({content_width: WIDTH, content_height: HEIGHT});
    picture.set_draw_func(drawOnDock((cr, w, h) => {
        const each = (w - (SAMPLES.length - 1) * GAP) / SAMPLES.length;
        SAMPLES.forEach((key, i) => {
            cr.save();
            cr.translate(i * (each + GAP), 0);
            drawFitting(cr, each, h, settings, key, theme, 0);
            cr.restore();
        });
    }));
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6, css_classes: ['look']});
    box.append(picture);
    box.append(new Gtk.Label({label: _(LOOK_NAMES[KEYS[0]][theme]), css_classes: ['caption']}));
    return new Gtk.FlowBoxChild({child: box, name: theme});
}

/** count: only the first few */
export function themesGroup(settings, count = Infinity) {
    const group = new Adw.PreferencesGroup({title: _('Themes'),
        description: _('One click gives all your widgets the same look. You can still change each one afterwards.')});
    const undo = new Gtk.Button({label: _('Undo'), valign: Gtk.Align.CENTER, visible: false});
    const grid = new Gtk.FlowBox({min_children_per_line: 1, max_children_per_line: 6, row_spacing: 6,
        column_spacing: 6, homogeneous: true});
    const tiles = Object.keys(THEMES).slice(0, count).map(theme => themeTile(settings, theme));
    tiles.forEach(tile => grid.append(tile));
    let before = null; // the looks there were
    grid.connect('child-activated', (_g, {name}) => {
        before ??= looksNow(settings);
        useTheme(settings, name);
        undo.visible = true;
    });
    undo.connect('clicked', () => {
        putBack(settings, before);
        before = null;
        undo.visible = false;
    });
    // Only the one that is used is marked: going to one with the keyboard would mark that.
    const mark = () => {
        const used = tiles.find(({name}) => isUsed(settings, name));
        if (used && !used.is_selected())
            grid.select_child(used);
        else if (!used && grid.get_selected_children().length)
            grid.unselect_all();
    };
    mark();
    grid.connect('selected-children-changed', mark);
    [...KEYS, OWN].forEach(key => settings.connect(`changed::${key}`, mark));
    group.header_suffix = undo;
    group.add(grid);
    return group;
}
