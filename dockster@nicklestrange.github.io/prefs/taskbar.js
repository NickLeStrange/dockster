// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Dock: the dock as a taskbar, with a picture of what it will look like, and where each widget goes on it.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_, N_} from '../shared/language.js';
import {areaOf, AREAS, FLY_OUT, IN_FLY_OUT, setArea, SHOW_APPS, SHOW_DESKTOP, taskbarKeys,
    widgetKey} from '../shared/layout.js';
import {setTaskbar} from '../shared/modes.js';
import {roundedBox} from '../shared/shapes.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';
import {SHOW_DESKTOP_OPENS, TASKBAR_APPS, TASKBAR_START, TILE_LOOKS} from './choices.js';
import {comboRow, sliderRow, switchRow, unlessLocked} from './rows.js';

const PLACES = 'taskbar-places', ORDER = 'taskbar-order', START = 'show-start-menu';
const PLACE_NAMES = [[AREAS[0], N_('Left')], [AREAS[1], N_('Middle')], [AREAS[2], N_('Right')],
    [IN_FLY_OUT, N_('In the fly-out')]];
const [WIDTH, HEIGHT, BAR, DOT, GAP] = [420, 96, 24, 14, 5]; // px of the picture
const APPS = [[0.38, 0.55, 0.78], [0.35, 0.68, 0.47], [0.86, 0.6, 0.3], [0.66, 0.44, 0.72]];

const read = settings => settings.get_value(PLACES).deepUnpack();
const write = (settings, places) => settings.set_value(PLACES, new GLib.Variant('a(ss)', places));
const usual = settings => ({apps: settings.get_string('taskbar-apps'), start: settings.get_string('taskbar-start')});
const widgetsOn = settings => Object.keys(WIDGET_NAMES).filter(key => settings.get_boolean(key));

/** A small screen with the taskbar on it: the start menu in blue, apps in colours, widgets in grey. */
function picture(settings) {
    const area = new Gtk.DrawingArea({
        content_width: WIDTH,
        content_height: HEIGHT,
        halign: Gtk.Align.CENTER,
        margin_top: 12,
        margin_bottom: 12,
    });
    area.set_draw_func((_area, cr, width, height) => {
        roundedBox(cr, 0, 0, width, height, 8);
        cr.clip();
        cr.setSourceRGB(0.55, 0.65, 0.75);
        cr.paint();
        const top = settings.get_string('position') === 'top' ? 0 : height - BAR;
        cr.rectangle(0, top, width, BAR);
        cr.setSourceRGBA(0.12, 0.12, 0.12, 0.92);
        cr.fill();
        const places = read(settings);
        const start = settings.get_boolean(START) || settings.get_boolean('show-apps') ? [SHOW_APPS] : [];
        const things = taskbarKeys([...start, ...APPS.map((_c, i) => `${i}`),
            ...widgetsOn(settings).filter(key => key !== START).map(widgetKey)])
            .filter(key => key !== SHOW_DESKTOP && (key !== FLY_OUT || places.some(([, at]) => at === IN_FLY_OUT)));
        const lists = AREAS.map(at => things.filter(key => areaOf(key, places, usual(settings)) === at));
        const longs = lists.map(list => list.length * (DOT + GAP) - GAP);
        const desktop = settings.get_boolean('taskbar-show-desktop') ? GAP : 0; // the thin button at the end
        if (desktop) {
            cr.rectangle(width - desktop, top, 1, BAR);
            cr.setSourceRGBA(1, 1, 1, 0.45);
            cr.fill();
        }
        [GAP, (width - longs[1]) / 2,
            width - GAP - desktop - longs[2]].forEach((from, i) => lists[i].forEach((key, n) => {
            roundedBox(cr, from + n * (DOT + GAP), top + (BAR - DOT) / 2, DOT, DOT, 3);
            cr.setSourceRGB(...key === SHOW_APPS ? [0.21, 0.52, 0.89] : APPS[key] ?? [0.72, 0.72, 0.72]);
            cr.fill();
        }));
        cr.$dispose();
    });
    settings.connect('changed', () => area.queue_draw());
    return new Adw.PreferencesRow({child: area, activatable: false, focusable: false});
}

/** Where a widget goes. */
function placeRow(settings, key) {
    const row = new Adw.ActionRow({title: _(WIDGET_NAMES[key])}), keyOf = widgetKey(key);
    const menu = new Gtk.DropDown({model: Gtk.StringList.new(PLACE_NAMES.map(([, name]) => _(name))),
        valign: Gtk.Align.CENTER});
    const sync = () => (menu.selected = PLACE_NAMES.findIndex(([at]) =>
        at === areaOf(keyOf, read(settings), usual(settings))));
    sync();
    menu.connect('notify::selected', () => {
        const [at] = PLACE_NAMES[menu.selected];
        if (at !== areaOf(keyOf, read(settings), usual(settings)))
            write(settings, setArea(read(settings), keyOf, at, usual(settings)));
    });
    row.add_suffix(menu);
    row.activatable_widget = menu;
    return {row, sync};
}

function widgetsRow(settings) {
    const row = new Adw.ExpanderRow({title: _('Where your widgets go')});
    let rows = [];
    const syncRows = () => rows.forEach(({sync}) => sync());
    const make = () => {
        rows.forEach(made => row.remove(made.row));
        rows = widgetsOn(settings).filter(key => key !== START).map(key => placeRow(settings, key));
        rows.forEach(made => row.add_row(made.row));
        row.subtitle = _('Left, middle or right; or in the fly-out: a small arrow that opens to show the widgets you don’t need ' +
            'all the time.') +
            (rows.length ? '' : `\n${_('You have no widgets on the dock yet. Switch them on on the Widgets page.')}`);
    };
    make();
    Object.keys(WIDGET_NAMES).forEach(key => settings.connect(`changed::${key}`, make));
    settings.connect(`changed::${PLACES}`, syncRows);
    return row;
}

function usualRow(settings) {
    const row = new Adw.ActionRow({title: _('Arrangement'),
        subtitle: _('Drag anything along the taskbar to where you want it. This button puts everything back where it was ' +
            'at first, with the notes, clipboard and camera in the fly-out.')});
    const button = new Gtk.Button({label: _('Usual Places'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => [PLACES, ORDER].forEach(key => settings.reset(key)));
    row.add_suffix(button);
    const sync = () => (button.sensitive = [PLACES, ORDER].some(key => settings.get_user_value(key)));
    sync();
    [PLACES, ORDER].forEach(key => settings.connect(`changed::${key}`, sync));
    return row;
}

function modeRow(settings) {
    const row = new Adw.SwitchRow({title: _('Turn the dock into a taskbar'),
        subtitle: _('The dock and the taskbar each have their own widgets, look and top bar. Each comes back the way you left it.')});
    settings.bind('taskbar', row, 'active', Gio.SettingsBindFlags.GET);
    row.connect('notify::active', () => setTaskbar(settings, row.active));
    return row;
}

export function taskbarGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Taskbar'),
        description: _('A bar along the whole edge of the screen, with your apps on the left and the clock on the right. ' +
            'Everything on it works just as it does on the dock.')});
    group.add(unlessLocked(settings, modeRow(settings)));
    const tiles = switchRow(settings, 'taskbar-tiles', _('Highlight open apps'),
        _('Puts a tile behind the icon of each app that’s open. ' +
            'The one you’re using has the brightest. Off: no tiles, only the small marks.'));
    const tileLook = comboRow(settings, 'taskbar-tile-look', _('Highlight look'),
        _('What those tiles look like.'), TILE_LOOKS);
    settings.bind('taskbar-tiles', tileLook, 'sensitive', Gio.SettingsBindFlags.GET);
    const titleWidth = sliderRow(settings, 'taskbar-title-width', _('Width of the titles'),
        _('How much room each title gets, in pixels. They get narrower by themselves when the taskbar is full.'),
        {lower: 60, upper: 300, step: 10, marks: [140], format: px => `${Math.round(px)}`});
    settings.bind('taskbar-titles', titleWidth, 'sensitive', Gio.SettingsBindFlags.GET);
    const opens = comboRow(settings, 'show-desktop-opens', _('Clicking that button'),
        _('What happens to your windows.'), SHOW_DESKTOP_OPENS);
    settings.bind('taskbar-show-desktop', opens, 'sensitive', Gio.SettingsBindFlags.GET);
    const rows = [
        picture(settings),
        comboRow(settings, 'taskbar-apps', _('Apps on the taskbar'), _('Where your apps are.'), TASKBAR_APPS),
        comboRow(settings, 'taskbar-start', _('Start menu on the taskbar'),
            _('Where the start menu and Show Apps are.'), TASKBAR_START),
        switchRow(settings, 'skinny-taskbar', _('Skinny taskbar'),
            _('Makes the taskbar as thin as it can be, hardly thicker than its icons, all at once. ' +
                'For a thinner one still, make the icons smaller with Icon size above.')),
        tiles,
        tileLook,
        switchRow(settings, 'taskbar-titles', _('Window titles'),
            _('Shows the name of an app’s window beside its icon. ' +
                'Not on a taskbar at the side of the screen. Icons don’t zoom while this is on.')),
        titleWidth,
        unlessLocked(settings, switchRow(settings, 'taskbar-show-desktop', _('Show desktop button'),
            _('A thin button at the far end of the taskbar. ' +
                'Throw the mouse pointer into the corner and click. You choose below what it does.'))),
        opens,
        widgetsRow(settings),
        usualRow(settings),
    ];
    const sync = () => rows.forEach(row => (row.visible = settings.get_boolean('taskbar')));
    sync();
    settings.connect('changed::taskbar', sync);
    rows.slice(-2)
        .forEach(row => settings.bind('locked', row, 'sensitive',
            Gio.SettingsBindFlags.GET | Gio.SettingsBindFlags.INVERT_BOOLEAN));
    rows.forEach(row => group.add(row));
    return group;
}
