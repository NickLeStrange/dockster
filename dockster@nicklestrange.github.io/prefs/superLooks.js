// SPDX-License-Identifier: GPL-2.0-or-later
//
// The looks that super themes have for a widget, on a page of their own beside its ordinary ones; and what all widgets
// do when the dock wears a super theme.

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import {_, N_} from '../shared/language.js';
import {themeNames, themeTitle} from '../shared/superThemes.js';
import {ALL, choiceFor, choiceIn, choiceOf, choose, inContrast, isWorn, OWN, partsOf, shapeOf, superLookOf,
    wornTheme} from '../shared/superWidgets.js';
import {LOOK_NAMES} from './lookNames.js';
import {drawOnDock} from './preview.js';
import {aspectOf, hasLookFor, paintWidget, shapesFor, showsSound, stylesOf} from './superPicture.js';

const AUTO = 'auto', USUAL = '';
const [WIDTH, HEIGHT] = [118, 86];
export const SUPER_KEYS = ['super-widgets', 'super-themes', 'super-theme', 'position', 'dock-free', 'taskbar',
    'contrast'];

/** Those of Dockster's own themes, which are in its languages too */
const STYLES = [N_('Fine lines'), N_('Soft tiles'), N_('Colour tiles')];
const styleTitle = name => STYLES.includes(name) ? _(name) : name;

/** What another look of a widget is called. own: by its theme */
const shapeTitle = (lookKey, look, own) =>
    own ? styleTitle(own) : (LOOK_NAMES[lookKey]?.[look] ? _(LOOK_NAMES[lookKey][look]) : look);

/** Its look in a theme, as a tile. themeOf(): the theme's name, or null: none; shapeNow(): which of its looks */
function tile(lookKey, id, title, themeOf, shapeNow) {
    const picture = new Gtk.DrawingArea({content_width: WIDTH, content_height: HEIGHT});
    picture.set_draw_func(drawOnDock((cr, w, h) => {
        const name = themeOf();
        if (name)
            paintWidget(cr, w, h, name, lookKey, shapeNow(), () => picture.queue_draw());
    }));
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6, margin_top: 6, margin_bottom: 6,
        margin_start: 6, margin_end: 6, css_classes: ['look']});
    box.append(picture);
    box.append(new Gtk.Label({label: title, ellipsize: Pango.EllipsizeMode.END, max_width_chars: 16,
        css_classes: ['caption']}));
    const child = new Gtk.FlowBoxChild({child: box, name: id});
    child.picture = picture;
    return child;
}

function tiles(chosen, mark) {
    const grid = new Gtk.FlowBox({min_children_per_line: 1, max_children_per_line: 5, valign: Gtk.Align.START,
        activate_on_single_click: true, margin_start: 12, margin_end: 12, margin_bottom: 18, row_spacing: 6,
        column_spacing: 6});
    grid.connect('selected-children-changed', mark);
    grid.connect('child-activated', (_g, {name}) => chosen(name));
    return grid;
}

function select(grid, all, id) {
    const now = all.find(({name}) => name === id);
    if (now && !now.is_selected())
        grid.select_child(now);
    else if (!now && grid.get_selected_children().length)
        grid.unselect_all();
    return now ?? null;
}

const heading = label =>
    new Gtk.Label({label, xalign: 0, margin_start: 18, margin_bottom: 6, css_classes: ['heading']});

/** {page, mark()}: the chosen ones are marked: a theme, and one of its looks. changed(): another was chosen */
export function superPage(settings, lookKey, changed) {
    const now = () => partsOf(choiceOf(settings, lookKey)), isOwn = () => choiceOf(settings, lookKey) === OWN;
    const worn = () => superLookOf(settings, lookKey);
    let looks = [], shown = null;
    const take = (theme, look) => {
        choose(settings, lookKey, choiceIn(settings, theme, look));
        mark();
        themes.forEach(({picture}) => picture.queue_draw());
        changed();
    };
    const themeGrid = tiles(name => take(name === AUTO ? null : name, isOwn() ? null : now().look), () => mark());
    const lookGrid = tiles(look => take(worn() ? now().theme : isWorn(settings) ? null : shown, look), () => mark());
    const themes = [
        tile(lookKey, AUTO, _('Automatic'), () => isWorn(settings) ? wornTheme(settings) : null, () => now().look),
        ...themeNames().filter(name => hasLookFor(name, lookKey))
            .map(name => tile(lookKey, name, themeTitle(name), () => name, () => now().look))];
    themes.forEach(child => themeGrid.append(child));
    /** Those in the theme it has, or would have. */
    const fill = () => {
        const theme = worn() ?? wornTheme(settings);
        if (theme === shown)
            return;
        shown = theme;
        lookGrid.remove_all();
        looks = [[USUAL, _('The usual one')],
            ...shapesFor(theme, lookKey).map(([look, own]) => [look, shapeTitle(lookKey, look, own)])]
            .map(([look, title]) => tile(lookKey, look, title, () => theme, () => look));
        looks.forEach(child => lookGrid.append(child));
    };
    const mark = () => {
        fill();
        const {look} = now();
        select(lookGrid, looks, worn() ? looks.some(({name}) => name === look) ? look : USUAL : null);
        return select(themeGrid, themes, isOwn() ? null : now().theme ?? (isWorn(settings) ? AUTO : null));
    };
    const help = new Gtk.Label({wrap: true, xalign: 0, margin_start: 18, margin_end: 18, margin_top: 6,
        margin_bottom: 12, css_classes: ['dim-label'],
        label: _('Automatic: the widget goes along with the super theme your dock wears. Or choose one, and it keeps that look whatever the dock wears.')});
    const page = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
    [help, heading(_('Themes')), themeGrid, heading(_('Look')), lookGrid].forEach(part => page.append(part));
    mark();
    return {page, mark};
}

/** The super theme whose look a widget on the dock has now, or null: it has an ordinary one. */
export function wornLook(settings, lookKey) {
    const isPlain = inContrast(settings, Adw.StyleManager.get_default().high_contrast);
    const name = isPlain || lookKey.startsWith('desktop-') ? null : superLookOf(settings, lookKey);
    return name && hasLookFor(name, lookKey) ? name : null;
}

/** Paints that, for a picture in the settings. */
export const paintWorn = (cr, w, h, settings, lookKey, ready) =>
    paintWidget(cr, w, h, wornLook(settings, lookKey), lookKey, shapeOf(settings, lookKey), ready);

export const wornAspect = (settings, lookKey) =>
    aspectOf(wornLook(settings, lookKey), lookKey, shapeOf(settings, lookKey));

export const wornShowsSound = (settings, lookKey) =>
    showsSound(wornLook(settings, lookKey), lookKey, shapeOf(settings, lookKey));

/** What that is called. */
export function superTitle(settings, lookKey) {
    const name = wornLook(settings, lookKey), look = shapeOf(settings, lookKey);
    const found = shapesFor(name, lookKey).find(([other]) => other === look);
    const title = found ? `${themeTitle(name)}, ${shapeTitle(lookKey, ...found)}` : themeTitle(name);
    return _('{look} (super theme)', {look: title});
}

/** The ways a theme has to draw all its widgets, such as on tiles. It isn't there for one with a single way. */
function styleRow(settings) {
    const row = new Adw.ActionRow({title: _('Widget style'),
        subtitle: _('How this theme draws its widgets. This one is for all of them at once.')});
    const menu = new Gtk.DropDown({valign: Gtk.Align.CENTER});
    let looks = null, shown = null;
    const sync = () => {
        const theme = superLookOf(settings, ALL), styles = theme ? stylesOf(theme) : [];
        row.visible = styles.length > 0;
        looks = null; // (what the list says meanwhile is no choice of the user's)
        if (row.visible && shown !== theme) {
            menu.model = Gtk.StringList.new(styles.map(([, name]) => styleTitle(name)));
            shown = theme;
        }
        const all = styles.map(([look]) => look);
        menu.selected = Math.max(0, all.indexOf(shapeOf(settings, ALL)));
        looks = all;
    };
    sync();
    menu.connect('notify::selected', () => {
        const look = looks?.[menu.selected];
        if (look !== undefined && look !== shapeOf(settings, ALL))
            choose(settings, ALL, choiceFor(partsOf(choiceOf(settings, ALL)).theme, look));
    });
    // Later: GTK crashes if the list is replaced while it still deals with the click on it.
    SUPER_KEYS.forEach(key => settings.connect(`changed::${key}`, () => GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
        sync();
        return GLib.SOURCE_REMOVE;
    })));
    row.add_suffix(menu);
    row.activatable_widget = menu;
    return row;
}

/** For all widgets at once. */
export function superWidgetsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Super themes for widgets'),
        description: _('A super theme has a look for each widget too, and they wear it by themselves. To choose for one widget, click it above.')});
    const row = new Adw.ActionRow({title: _('Widgets wear')});
    const names = themeNames(), choices = [[null, _('The super theme of the dock')], [OWN, _('Their ordinary looks')],
        ...names.map(name => [name, themeTitle(name)])];
    const menu = new Gtk.DropDown({model: Gtk.StringList.new(choices.map(([, title]) => title)),
        valign: Gtk.Align.CENTER});
    const sync = () => {
        menu.selected = Math.max(0, choices.findIndex(([choice]) => choice === partsOf(choiceOf(settings, ALL)).theme));
        row.subtitle = menu.selected ? _('Whatever the dock wears.')
            : isWorn(settings) ? _('Now: {what}', {what: themeTitle(wornTheme(settings))})
                : _('Turn on a super theme under Colours and themes to see it.');
    };
    sync();
    menu.connect('notify::selected', () => {
        const [choice] = choices[menu.selected];
        if (choice !== partsOf(choiceOf(settings, ALL)).theme)
            choose(settings, ALL, choice);
    });
    SUPER_KEYS.forEach(key => settings.connect(`changed::${key}`, sync));
    row.add_suffix(menu);
    row.activatable_widget = menu;
    group.add(row);
    group.add(styleRow(settings));
    return group;
}
