// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dialog to make a look of one's own for a widget: a picture that may move, a background, texts, hands or a level,
// and how they move, with a picture of it all at the top. Somebody else's look can be opened from its folder.

import Adw from 'gi://Adw';
import Cairo from 'cairo';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import {_, N_} from '../shared/language.js';
import {lookFolder, ownLook, ownName, PART_MOVES, readLook, readyLook} from '../shared/ownLooks.js';
import {colourButton} from './colours.js';
import {exportLook, importLook, newId, removeFolder, saveLook} from './lookFiles.js';
import {drawReady, sampleData} from '../shared/lookPictures.js';
import {FIELD_NAMES, fieldsOf, lookOf, startOf, STATE_NAMES, statesOf} from './lookRecipe.js';
import {makePicture} from './ownPictures.js';
import {drawOnDock, pictureTime, whileShown} from './preview.js';
import {iconButton} from './rows.js';

const MOVE_NAMES = {
    none: N_('Stands still'), sway: N_('Swings'), float: N_('Floats'), slide: N_('Slides'), breathe: N_('Breathes'),
    shake: N_('Shakes'), spin: N_('Spins'),
    blink: N_('Blinks'),
};
const LEVEL_NAMES = {none: N_('None'), bar: N_('Bar'), column: N_('Column'), ring: N_('Ring')};
const PREVIEW_HEIGHT = 120; // px
const EACH_STATE_S = 2.5;

const copyOf = made => JSON.parse(JSON.stringify(made));

/** names: {value: English name} */
function choiceRow(title, subtitle, names, value, chosen) {
    const row = new Adw.ActionRow({title, subtitle}), values = Object.keys(names);
    const menu = new Gtk.DropDown({
        model: Gtk.StringList.new(Object.values(names).map(name => _(name))),
        valign: Gtk.Align.CENTER,
        selected: Math.max(0, values.indexOf(value)),
    });
    menu.connect('notify::selected', () => chosen(values[menu.selected]));
    row.add_suffix(menu);
    row.activatable_widget = menu;
    return row;
}

function numberRow(title, subtitle, {lower, upper, step = 1, digits = 0}, value, chosen) {
    const adjustment = new Gtk.Adjustment({lower, upper, step_increment: step, page_increment: step * 5, value});
    const row = new Adw.SpinRow({title, subtitle, adjustment, digits});
    adjustment.connect('value-changed', () => chosen(adjustment.value));
    return row;
}

function colourRow(title, subtitle, value, chosen) {
    const row = new Adw.ActionRow({title, subtitle}), button = colourButton(title, value, chosen);
    row.add_suffix(button);
    row.activatable_widget = button;
    return row;
}

function pickFiles(parent, title, picked) {
    const images = new Gtk.FileFilter({name: _('Images')});
    const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
    images.add_mime_type('image/*');
    filters.append(images);
    const dialog = new Gtk.FileDialog({title, modal: true, filters});
    dialog.open_multiple(parent, null, (_d, result) => {
        try {
            picked([...dialog.open_multiple_finish(result)]);
        } catch {
            // cancelled
        }
    });
}

function pickFolder(parent, title, picked) {
    const dialog = new Gtk.FileDialog({title, modal: true});
    dialog.select_folder(parent, null, (_d, result) => {
        try {
            picked(dialog.select_folder_finish(result));
        } catch {
            // cancelled
        }
    });
}

class LookMaker {
    /** key: the setting of the look; id: of the one to change, or null for a new one; done(id): it was kept */
    constructor(settings, key, made, done) {
        this._settings = settings;
        this._key = key;
        this._made = made;
        this._done = done;
        this._id = newId(); // also for one that is changed: whoever shows the old one goes on until this is ready
        this._folder = lookFolder(this._id);
        this._surfaces = new Map();
        this._pictures = 0;
        this._samples = sampleData(settings, key);
    }

    present(parent) {
        this._window = parent.get_root();
        this._area = new Gtk.DrawingArea({
            content_height: PREVIEW_HEIGHT,
            halign: Gtk.Align.CENTER,
            margin_top: 6,
            margin_bottom: 12,
        });
        this._area.set_draw_func(drawOnDock((cr, w, h) => {
            if (this._look)
                drawReady(cr, w, h, this._settings, this._key, this._look, pictureTime(), this._sample);
        }));
        whileShown(this._area, () => this._area.queue_draw());
        this._page = new Adw.PreferencesPage();
        this._toasts = new Adw.ToastOverlay({child: this._page});
        const cancel = new Gtk.Button({label: _('Cancel')});
        const save = new Gtk.Button({label: _('Save'), css_classes: ['suggested-action']});
        const header = new Adw.HeaderBar({show_start_title_buttons: false, show_end_title_buttons: false});
        header.pack_start(cancel);
        header.pack_end(save);
        const view = new Adw.ToolbarView({content: this._toasts});
        view.add_top_bar(header);
        view.add_top_bar(this._area);
        this._dialog = new Adw.Dialog({
            title: _('Your own look'),
            child: view,
            content_width: 620,
            content_height: 720,
        });
        cancel.connect('clicked', () => this._dialog.close());
        save.connect('clicked', () => this._save());
        this._dialog.connect('closed', () => !this._isKept && removeFolder(this._folder));
        this._fill();
        this.changed();
        this._dialog.present(parent);
    }

    /** What the picture at the top shows: each state for a while. */
    get _sample() {
        return this._samples[Math.floor(GLib.get_monotonic_time() / 1e6 / EACH_STATE_S) % this._samples.length];
    }

    _tell(problem) {
        this._toasts.add_toast(new Adw.Toast({title: GLib.markup_escape_text(problem, -1), timeout: 8}));
    }

    _surface(name) {
        if (!this._surfaces.has(name))
            this._surfaces.set(name, Cairo.ImageSurface.createFromPNG(this._folder.get_child(name).get_path()));
        return this._surfaces.get(name);
    }

    changed() {
        try {
            const told = lookOf(this._made);
            this._look = told.parts.length ? readyLook(told, name => this._surface(name)) : null;
        } catch (e) {
            this._look = null;
            this._tell(e.message);
        }
        this._area.content_width = Math.round(Math.min(560, PREVIEW_HEIGHT * (this._look?.aspect ?? 1)));
        this._area.queue_draw();
    }

    _set(what, value) {
        this._made[what] = value;
        this.changed();
    }

    _fill() {
        const groups = [this._general(), this._pictureGroup(), this._backgroundGroup(), ...this._textGroups(),
            this._handsGroup(), this._levelGroup(),
            this._iconGroup()];
        groups.filter(Boolean).forEach(group => this._page.add(group));
    }

    _general() {
        const made = this._made, group = new Adw.PreferencesGroup();
        const name = new Adw.EntryRow({title: _('Name of the look'), text: made.name});
        name.connect('changed', () => (made.name = name.text));
        group.add(name);
        this._width = numberRow(_('Width'), _('For its height: 1 is square, 2 is twice as wide as high.'), {
            lower: 0.5,
            upper: 4,
            step: 0.05,
            digits: 2,
        },
            made.width, value => this._set('width', value));
        group.add(this._width);
        if (this._key.startsWith('desktop-')) {
            group.add(numberRow(_('Height on the desktop'), _('As a number of icons, one above the other.'), {
                lower: 1,
                upper: 8,
                step: 0.1,
                digits: 1,
            },
                made.height, value => this._set('height', value)));
        }
        return group;
    }

    _pictureGroup() {
        const group = new Adw.PreferencesGroup({title: _('Pictures'),
            description: _('PNG, JPEG, SVG or WebP, or a GIF that moves. Choose several at once to ' +
                'show them one after the other, by their names. Square and see-through ones of 256 by 256 pixels look best.')});
        const states = statesOf(this._made.kind);
        this._pictureRows(group, 'main', _('Picture'),
            states.length ? _('Shows whenever none of those below does.') : '');
        states.forEach(state => this._pictureRows(group, state, _(STATE_NAMES[state]), ''));
        return group;
    }

    _pictureRows(group, state, title, subtitle) {
        const {pictures} = this._made, row = new Adw.ActionRow({title, subtitle});
        const choose = new Gtk.Button({label: _('Choose…'), valign: Gtk.Align.CENTER});
        const remove = iconButton('user-trash-symbolic', _('Remove the picture'), () => {
            delete pictures[state];
            sync();
            this.changed();
        });
        const names = Object.fromEntries(['none', ...Object.keys(PART_MOVES)].map(name => [name, MOVE_NAMES[name]]));
        const move = choiceRow(_('How it moves'), '', names, pictures[state]?.move ?? 'none', value => {
            pictures[state].move = value;
            this.changed();
        });
        const pace = numberRow(_('Seconds for all pictures'), _('How long it takes until they begin again.'), {
            lower: 0.1,
            upper: 60,
            step: 0.1,
            digits: 1,
        },
            pictures[state]?.seconds ?? 1, value => {
                if (pictures[state])
                    pictures[state].seconds = value;
                this.changed();
            });
        const sync = () => {
            const picture = pictures[state];
            remove.visible = move.visible = Boolean(picture);
            pace.visible = picture?.frames > 1;
        };
        choose.connect('clicked', () => pickFiles(this._window, title, files => {
            try {
                const sorted = files.sort((a, b) =>
                    a.get_basename().localeCompare(b.get_basename(), undefined, {numeric: true}));
                const {aspect, ...picture} = makePicture(sorted, this._folder, `picture-${this._pictures++}.png`);
                const isFirst = !Object.keys(pictures).length;
                pictures[state] = {move: pictures[state]?.move ?? 'none', ...picture};
                if (isFirst && aspect > this._made.width)
                    this._width.adjustment.value = Math.min(4, Math.round(aspect * 20) / 20);
                pace.adjustment.value = picture.seconds;
                sync();
                this.changed();
            } catch (e) {
                this._tell(e.message);
            }
        }));
        row.add_suffix(remove);
        row.add_suffix(choose);
        row.activatable_widget = choose;
        [row, move, pace].forEach(added => group.add(added));
        sync();
    }

    _backgroundGroup() {
        const made = this._made, group = new Adw.PreferencesGroup({title: _('Background')});
        const toggle = new Adw.SwitchRow({
            title: _('Tile'),
            subtitle: _('A tile in one colour, behind everything.'),
            active: Boolean(made.background),
        });
        const colour = colourRow(_('Colour of the tile'), '', made.background || '#26262b',
            value => this._set('background', value));
        const round = numberRow(_('Rounded corners'), _('0 is square, 100 is round.'),
            {lower: 0, upper: 100, step: 5}, made.round,
            value => this._set('round', value));
        const sync = () => [colour, round].forEach(row => (row.visible = toggle.active));
        toggle.connect('notify::active', () => {
            this._set('background', toggle.active ? '#26262b' : '');
            sync();
        });
        [toggle, colour, round].forEach(row => group.add(row));
        sync();
        return group;
    }

    _textGroups() {
        const fields = fieldsOf(this._made.kind);
        const names = {'': N_('Nothing'), ...Object.fromEntries(fields.map(field => [field, FIELD_NAMES[field]]))};
        return !fields.length ? [] : this._made.texts.map((text, i) => {
            const group = new Adw.PreferencesGroup({title: i ? _('Second text') : _('Text')});
            const set = what => value => {
                text[what] = value;
                this.changed();
            };
            const font = new Adw.ActionRow({title: _('Font')});
            const button = new Gtk.FontDialogButton({
                dialog: new Gtk.FontDialog(),
                level: Gtk.FontLevel.FAMILY,
                valign: Gtk.Align.CENTER,
            });
            if (text.font)
                button.font_desc = Pango.FontDescription.from_string(text.font);
            button.connect('notify::font-desc', () => set('font')(button.font_desc.get_family()));
            font.add_suffix(button);
            const rows = [
                colourRow(_('Colour of the text'), '', text.colour, set('colour')), font,
                numberRow(_('Size'), _('Of the whole height, in %. It gets smaller if it doesn’t fit.'),
                    {lower: 5, upper: 100, step: 5}, text.size,
                    set('size')),
                numberRow(_('How far down'), _('0 is at the top, 100 at the bottom.'), {lower: 0, upper: 100, step: 5},
                    text.at, set('at')),
                choiceRow(_('How it moves'), '', MOVE_NAMES, text.move, set('move')),
            ];
            const sync = () => rows.forEach(row => (row.visible = Boolean(text.field)));
            group.add(choiceRow(_('What it says'), '', names, text.field, value => {
                set('field')(value);
                sync();
            }));
            rows.forEach(row => group.add(row));
            sync();
            return group;
        });
    }

    _handsGroup() {
        const made = this._made;
        if (made.kind !== 'clock')
            return null;
        const group = new Adw.PreferencesGroup({title: _('Hands')});
        const toggle = new Adw.SwitchRow({
            title: _('Hands of a clock'),
            subtitle: _('A second hand is there as well while the clock with hands shows seconds.'),
            active: made.hands,
        });
        const colour = colourRow(_('Colour of the hands'), '', made.handColour,
            value => this._set('handColour', value));
        toggle.connect('notify::active', () => {
            this._set('hands', toggle.active);
            colour.visible = toggle.active;
        });
        colour.visible = made.hands;
        [toggle, colour].forEach(row => group.add(row));
        return group;
    }

    _levelGroup() {
        const made = this._made;
        if (made.kind !== 'meter')
            return null;
        const group = new Adw.PreferencesGroup({title: _('Level')});
        const colour = colourRow(_('Colour of the level'), '', made.levelColour,
            value => this._set('levelColour', value));
        const sync = () => (colour.visible = made.level !== 'none');
        group.add(choiceRow(_('Shape'), _('Shows how full it is.'), LEVEL_NAMES, made.level, value => {
            this._set('level', value);
            sync();
        }));
        group.add(colour);
        sync();
        return group;
    }

    _iconGroup() {
        const made = this._made;
        if (!made.iconSize)
            return null;
        const group = new Adw.PreferencesGroup({title: _('Icon')});
        group.add(numberRow(_('Size of the icon'),
            _('The widget puts its own icon on your look. In % of the height.'), {
                lower: 10,
                upper: 100,
                step: 5,
            },
            made.iconSize, value => this._set('iconSize', value)));
        return group;
    }

    async _save() {
        const told = lookOf(this._made);
        if (!told.parts.length) {
            this._tell(_('There is nothing in this look yet: choose a picture, a tile or a text.'));
            return;
        }
        try {
            await saveLook(this._id, told);
        } catch (e) {
            this._tell(e.message);
            return;
        }
        this._isKept = true;
        this._dialog.close();
        this._done(this._id);
    }

    /** The pictures of the look that is changed. */
    takePictures(from) {
        GLib.mkdir_with_parents(this._folder.get_path(), 0o700);
        for (const picture of Object.values(this._made.pictures)) {
            const name = `picture-${this._pictures++}.png`;
            from.get_child(picture.picture).copy(this._folder.get_child(name), Gio.FileCopyFlags.NONE, null, null);
            picture.picture = name;
        }
    }
}

/** done(id): it was made */
export function makeLook(settings, key, parent, done) {
    new LookMaker(settings, key, startOf(key), done).present(parent);
}

/** Whether it was made here; others can only be changed in their files. */
export const canChange = async id => Boolean((await readLook(lookFolder(id)))?.made);

/** done(id): the changed one, which takes the place of the other */
export async function changeLook(settings, key, id, parent, done) {
    const {made} = await readLook(lookFolder(id));
    const maker = new LookMaker(settings, key, {...startOf(key), ...copyOf(made)}, done);
    maker.takePictures(lookFolder(id));
    maker.present(parent);
}

/** done(id): it is there; failed(problem) */
export function openLook(key, parent, done, failed) {
    pickFolder(parent.get_root(), _('Open a look: choose its folder'),
        folder => importLook(folder, key).then(done, e => failed(e.message)));
}

export function giveLook(id, parent, done, failed) {
    pickFolder(parent.get_root(), _('Save “{name}” in a folder', {name: ownLook(ownName(id)).name}), folder => {
        try {
            done(exportLook(id, folder).get_basename());
        } catch (e) {
            failed(e.message);
        }
    });
}
