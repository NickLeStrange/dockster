// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pages of Dockster's own settings window. Each is {page, title, mark}; the last two for one
// widget: what it is called, and the settings of what to point out.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {languageGroup} from '../prefs/general.js';
import {drawFitting, lookAspect, lookMoves} from '../shared/lookPictures.js';
import {LookChooser, lookTitle} from '../prefs/lookRow.js';
import {iconSizeRow, lockRow} from '../prefs/place.js';
import {pictureTime, whileShown} from '../prefs/preview.js';
import {unlessLocked} from '../prefs/rows.js';
import {themesGroup} from '../prefs/themes.js';
import {paintWorn, SUPER_KEYS, superWidgetsGroup, wornLook} from '../prefs/superLooks.js';
import {TOPICS, WIDGETS} from '../prefs/topics.js';
import {alarmsGroup} from '../prefs/widgets.js';
import {_} from '../shared/language.js';
import {setTaskbar} from '../shared/modes.js';
import {lookName} from '../shared/ownLooks.js';
import {roundedBox} from '../shared/shapes.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';
import {letDrag} from './dragOut.js';

export const WIDEST = 900; // px, of what is on a page
const FEW = 6; // themes on the first page
const METERS = ['show-cpu', 'show-memory', 'show-disk', 'show-gpu', 'show-network'];
const APPS = [[0.91, 0.34, 0.3], [0.25, 0.5, 0.85], [0.22, 0.64, 0.33], [0.54, 0.35, 0.82], [1, 0.78, 0.42]];
const [STAGE_HEIGHT, LOOK_HEIGHT] = [116, 60]; // px, of the picture on a widget's card and of its look

export const words = (label, classes, props = {}) => new Gtk.Label({label, css_classes: classes, xalign: 0, wrap: true,
    ...props});

export const column = (spacing, children = [], props = {}) => {
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing, ...props});
    children.forEach(child => box.append(child));
    return box;
};

/** Everything below each other, on a page that scrolls. */
function scrolling(title, about, children) {
    const heading = column(4, [words(title, ['page-title'], {accessible_role: Gtk.AccessibleRole.HEADING}),
        ...about ? [words(about, ['dim-label'])] : []]);
    const inside = new Adw.Clamp({child: column(28, [heading, ...children]), maximum_size: WIDEST,
        tightening_threshold: WIDEST, margin_top: 24, margin_bottom: 36, margin_start: 24, margin_end: 24});
    return new Gtk.ScrolledWindow({
        child: inside,
        vexpand: true, // (and sideways, if the window is very narrow)
    });
}

/** A grid of buttons and the like, as many beside each other as fit. */
function grid(children, most) {
    const box = new Gtk.FlowBox({min_children_per_line: 1, max_children_per_line: most, homogeneous: true,
        selection_mode: Gtk.SelectionMode.NONE, row_spacing: 10, column_spacing: 10});
    for (const child of children) // (the keyboard goes to what is in it)
        box.append(new Gtk.FlowBoxChild({child, focusable: false}));
    return box;
}

// ---- Home ----

/** A small screen with a dock, or a taskbar. */
function drawBar(cr, w, h, isTaskbar) {
    roundedBox(cr, 0, 0, w, h, 12);
    cr.clip();
    cr.setSourceRGB(0.29, 0.23, 0.53);
    cr.paint();
    const high = 26, long = isTaskbar ? w : 150, x = (w - long) / 2, y = isTaskbar ? h - high : h - high - 8;
    roundedBox(cr, x, y, long, high, isTaskbar ? 0 : 10);
    cr.setSourceRGBA(0.08, 0.06, 0.15, 0.85);
    cr.fill();
    APPS.forEach((colour, i) => {
        roundedBox(cr, x + 12 + i * 27, y + 5, 16, 16, 5);
        cr.setSourceRGB(...colour);
        cr.fill();
    });
    if (isTaskbar) {
        roundedBox(cr, w - 58, y + 9, 46, 8, 4);
        cr.setSourceRGBA(1, 1, 1, 0.8);
        cr.fill();
    }
}

function modeChoice(settings) {
    const make = ([isTaskbar, title, about]) => {
        const picture = new Gtk.DrawingArea({content_height: 96, content_width: 220});
        picture.set_draw_func((_area, cr, w, h) => {
            drawBar(cr, w, h, isTaskbar);
            cr.$dispose();
        });
        const button = new Gtk.ToggleButton({css_classes: ['choice'], hexpand: true,
            child: column(8, [picture, words(title, ['heading']), words(about, ['dim-label'], {max_width_chars: 30})])});
        const sync = () => (button.active = settings.get_boolean('taskbar') === isTaskbar);
        sync();
        settings.connect('changed::taskbar', sync);
        button.connect('clicked', () => {
            setTaskbar(settings, isTaskbar);
            sync(); // (one of them is always chosen)
        });
        return button;
    };
    const choices = grid([
        [false, _('Dock'), _('Floats in the middle, with your apps.')],
        [true, _('Taskbar'), _('Fills the whole edge, with a start menu and a clock.')],
    ].map(make), 2);
    return column(12, [words(_('Make it yours'), ['kind']), unlessLocked(settings, choices)]);
}

function homePage({settings, updates}, show) {
    const themes = themesGroup(settings, FEW), all = new Gtk.Button({label: _('All themes'), css_classes: ['pill'],
        halign: Gtk.Align.CENTER, margin_top: 12});
    all.connect('clicked', () => show('colours'));
    themes.add(all);
    const used = new Adw.PreferencesGroup({title: _('Used most')});
    [iconSizeRow(settings), lockRow(settings)].forEach(row => used.add(row));
    return {page: scrolling(_('page|Home'), '', [...updates ? [updates.news] : [], modeChoice(settings), themes, used,
        languageGroup(settings)])};
}

// ---- Widgets ----

const nameOf = key => key ? _(WIDGET_NAMES[key]) : _('System performance');

function lookPicture(settings, look) {
    const area = new Gtk.DrawingArea({content_height: STAGE_HEIGHT, css_classes: ['stage']});
    const name = () => lookName(settings, look), moves = () => lookMoves(settings, look, name());
    area.set_draw_func((_area, cr, w, h) => {
        if (wornLook(settings, look)) {
            cr.translate(16, (h - LOOK_HEIGHT) / 2);
            paintWorn(cr, w - 32, LOOK_HEIGHT, settings, look, () => area.queue_draw());
            cr.$dispose();
            return;
        }
        const room = Math.min(w - 32, LOOK_HEIGHT * lookAspect(settings, look, name()));
        cr.translate((w - room) / 2, (h - LOOK_HEIGHT) / 2);
        drawFitting(cr, room, LOOK_HEIGHT, settings, look, name(), moves() ? pictureTime() : 0);
        cr.$dispose();
    });
    settings.connect('changed', () => area.queue_draw());
    whileShown(area, () => moves() && area.queue_draw());
    return area;
}

/** A widget: its picture, name and look, which open its page, and its switch. */
function widgetCard({settings, picture}, [key, look], show) {
    const about = words('', ['dim-label', 'caption'], {wrap: false, ellipsize: 3});
    const sync = () => (about.label = lookTitle(settings, look));
    sync();
    [look, 'own-looks', ...SUPER_KEYS].forEach(changed => settings.connect(`changed::${changed}`, sync));
    const texts = column(2, [words(nameOf(key), ['heading'], {wrap: false, ellipsize: 3}), about],
        {margin_top: 12, margin_bottom: 14, margin_start: 16, margin_end: key ? 76 : 16});
    const button = new Gtk.Button({child: column(0, [lookPicture(settings, look), texts])});
    button.connect('clicked', () => show(`widget:${key ?? 'meters'}`));
    const card = new Gtk.Overlay({child: button, css_classes: ['widget-card'], width_request: 200});
    if (key) {
        letDrag(button, settings, {key, look: null}, picture);
        const onOff = new Gtk.Switch({halign: Gtk.Align.END, valign: Gtk.Align.END, margin_end: 14, margin_bottom: 20});
        onOff.update_property([Gtk.AccessibleProperty.LABEL], [nameOf(key)]);
        settings.bind(key, onOff, 'active', 0);
        card.add_overlay(unlessLocked(settings, onOff));
    }
    return card;
}

function widgetsPage(context, {title, about}, show) {
    return {page: scrolling(_(title), _(about), [
        ...WIDGETS.map(([kind, widgets]) => column(12, [words(_(kind), ['kind']),
            grid(widgets.map(widget => widgetCard(context, widget, show)), 4)])),
        superWidgetsGroup(context.settings),
        alarmsGroup(context.settings),
    ])};
}

/** The rows in a group of settings. */
export function rowsIn(widget) {
    if (widget instanceof Adw.PreferencesRow)
        return [widget];
    const rows = [];
    for (let child = widget.get_first_child(); child; child = child.get_next_sibling())
        rows.push(...rowsIn(child));
    return rows;
}

/** All about one widget, with its looks to choose from below its other settings. */
function widgetPage({settings, window, picture}, [key, look, make], show) {
    const group = make(settings, window), {title, description} = group;
    group.set({title: '', description: ''});
    rowsIn(group).filter(row => row.lookKey === look).forEach(row => (row.visible = false));
    const back = new Gtk.Button({halign: Gtk.Align.START, css_classes: ['flat'],
        child: new Adw.ButtonContent({icon_name: 'go-previous-symbolic', label: _('All widgets')})});
    back.connect('clicked', () => show('widgets'));
    if (!key)
        METERS.forEach((meter, i) => letDrag(rowsIn(group)[i], settings, {key: meter, look: null}, picture));
    const chooser = new LookChooser(settings, look, (tile, name, isMoving) =>
        key && letDrag(tile, settings, {key, look: {name, isMoving}}, picture));
    const tools = new Adw.WrapBox({child_spacing: 6, line_spacing: 6});
    [chooser.switcher, ...chooser.buttons].forEach(widget => tools.append(widget));
    const looks = column(12, [words(_('Look'), ['kind']), tools, chooser.stack]);
    return {page: scrolling(title, description, [back, group, looks]), title, mark: key ? [key] : METERS};
}

/** id: 'home', a topic's (prefs/topics.js), or 'widget:' and the setting that shows it. show(id): goes to another. */
export function makePage(id, context, show) {
    if (id === 'home')
        return homePage(context, show);
    const widget = WIDGETS.flatMap(([, widgets]) => widgets).find(([key]) => id === `widget:${key ?? 'meters'}`);
    if (widget)
        return widgetPage(context, widget, show);
    const topic = TOPICS.find(one => one.id === id);
    return id === 'widgets' ? widgetsPage(context, topic, show)
        : {page: scrolling(_(topic.title), _(topic.about), topic.groups(context))};
}

/** All of them, but for the first. */
export const PAGE_IDS = [...TOPICS.map(({id}) => id),
    ...WIDGETS.flatMap(([, widgets]) => widgets.map(([key]) => `widget:${key ?? 'meters'}`))];

/** The page that is meant; any other is Home. */
export const pageFor = id => METERS.some(key => id === `widget:${key}`) ? 'widget:meters'
    : PAGE_IDS.includes(id) ? id : 'home';
