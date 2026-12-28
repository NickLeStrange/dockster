// SPDX-License-Identifier: GPL-2.0-or-later
//
// The window of the mind maps: all there are at the side, and the open one to work on. It is saved by itself.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import {_, dateText, isRightToLeft, n_} from '../shared/language.js';
import {readMapOf, readMaps, removeMap, watchMaps, writeMap} from '../shared/mindFiles.js';
import {copyMap, copyName, isSameButTicks, newMap, newTopic, takeTicks, topicsOf} from '../shared/mindMap.js';
import {isPinned, setPinned} from '../shared/mindPins.js';
import {INTERFACE, PATH} from '../shared/shellLink.js';
import {dataFile, readFile} from '../shared/storage.js';
import {iconButton} from '../prefs/rows.js';
import {LineIcon} from './icons.js';
import {MindCanvas} from './mindCanvas.js';
import {askFile, printMap, writePdf, writePicture} from './mindPaper.js';
import {captioned, layoutChoices, LookPopover, NotesPopover, toolButton} from './mindTools.js';
import {dress} from './style.js';

Gio._promisify(Gio.DBusConnection.prototype, 'call');

const SIDE = 240; // px
const NARROW = 'max-width: 820px';
const SAVE_MS = 400; // after the last change
const AGAIN_MS = 10000; // after it couldn't be saved
const UNDO_S = 8;

export const MindWindow = GObject.registerClass(
class DocksterMindWindow extends Adw.ApplicationWindow {
    constructor(app, settings) {
        super({application: app, title: _('Mind Maps'), default_width: 1160, default_height: 780,
            width_request: 360, height_request: 320, icon_name: 'x-office-drawing'});
        Gtk.Widget.set_default_direction(isRightToLeft() ? Gtk.TextDirection.RTL : Gtk.TextDirection.LTR);
        this._settings = settings;
        this._maps = [];
        this._known = new Map(); // id: how that map was last read or written, as text
        this._unsaved = new Map(); // id: the map, with changes that aren't in its file yet
        this._notes = [];
        this._watching = [];
        dress(this);
        this._makeActions();
        this._build();
        this.connect('close-request', () => {
            this._close().catch(e => console.error(e));
            return true;
        });
    }

    /** what: 'new', the id of a map, or nothing for the last one */
    async load(what) {
        this._watching.push(await watchMaps(() => this._readSoon()));
        const file = dataFile('notes.json'), monitor = file.monitor_file(Gio.FileMonitorFlags.WATCH_MOVES, null);
        monitor.connect('changed', () => this._readNotes().catch(e => console.warn(`dockster: ${e.message}`)));
        this._watching.push(() => monitor.cancel());
        this._maps = await readMaps();
        this._maps.forEach(map => this._known.set(map.id, JSON.stringify(map)));
        await this._readNotes().catch(e => console.warn(`dockster: can't read the notes: ${e.message}`));
        this.open(what);
    }

    open(what) {
        if (what === 'new')
            this._make();
        else
            this._show(this._maps.find(({id}) => id === what) ?? this._canvas.map ?? this._maps[0] ?? null);
    }

    async _close() {
        if (this._isClosing)
            return;
        this._isClosing = true;
        this._canvas.stopEditing(true);
        await this._save();
        if (this._unsaved.size && !await this._mayLose()) {
            this._isClosing = false;
            return;
        }
        this._watching.forEach(stop => stop());
        [this._readId, this._saveId].filter(Boolean).forEach(id => GLib.Source.remove(id));
        this._readId = this._saveId = 0;
        this.destroy();
    }

    /** It can't be saved: asks whether it is to close all the same. */
    _mayLose() {
        const dialog = new Adw.AlertDialog({heading: _('Close without saving?'),
            body: _('The mind map couldn’t be saved: {error}', {error: this._problem})});
        dialog.add_response('stay', _('Keep It Open'));
        dialog.add_response('close', _('Close Without Saving'));
        dialog.set_response_appearance('close', Adw.ResponseAppearance.DESTRUCTIVE);
        dialog.close_response = dialog.default_response = 'stay';
        return new Promise(resolve => {
            dialog.connect('response', (_d, response) => resolve(response === 'close'));
            dialog.present(this);
        });
    }

    // ---- What is in it ----

    _build() {
        this._canvas = new MindCanvas();
        this._canvas.connect('changed', () => this._changed());
        this._canvas.connect('chosen', () => this._sync());
        this._canvas.connect('zoomed', () => this._sync());
        this._canvas.connect('full', () => this._say(_('There’s no room for more there')));
        this._canvas.connect('note-clicked', (_c, id) => this._openNote(id));
        this._canvas.painter.notes = this._notes;

        const header = new Adw.HeaderBar(), menu = new Gio.Menu();
        this._layouts = layoutChoices(layout => layout !== this._canvas.map.layout &&
            this._canvas.change(map => void (map.layout = layout)));
        header.title_widget = this._layouts.box;
        header.pack_start(iconButton('sidebar-show-symbolic', _('All mind maps'),
            () => (this._split.show_sidebar = !this._split.show_sidebar)));
        header.pack_start(toolButton('edit-undo-symbolic', _('Undo (Ctrl+Z)'), 'win.undo'));
        header.pack_start(toolButton('edit-redo-symbolic', _('Redo (Ctrl+Shift+Z)'), 'win.redo'));
        const add = (...items) => {
            const section = new Gio.Menu();
            items.forEach(([label, action]) => section.append(label, action));
            menu.append_section(null, section);
        };
        add([_('Print…'), 'win.print'], [_('Save as PDF…'), 'win.pdf'], [_('Save as Picture…'), 'win.picture']);
        add([_('Show on the Desktop'), 'win.pin'], [_('Make a Copy'), 'win.copy']);
        add([_('Delete Mind Map'), 'win.delete-map']);
        header.pack_end(new Gtk.MenuButton({icon_name: 'open-menu-symbolic', tooltip_text: _('Menu'), menu_model: menu,
            primary: true}));
        header.pack_end(toolButton('printer-symbolic', _('Print (Ctrl+P)'), 'win.print'));

        this._empty = new Adw.StatusPage({title: _('No mind maps yet'),
            description: _('Start with one idea, and add to it whatever comes to mind.'), vexpand: true});
        this._empty.child = new Gtk.Button({label: _('New Mind Map'), action_name: 'win.new', halign: Gtk.Align.CENTER,
            css_classes: ['pill', 'suggested-action']});
        this._stack = new Gtk.Stack();
        this._stack.add_named(this._empty, 'empty');
        this._stack.add_named(this._canvas, 'map');
        this._bar = this._makeTools();
        const content = new Adw.ToolbarView({content: this._stack});
        content.add_top_bar(header);
        content.add_bottom_bar(this._bar);
        this._split = new Adw.OverlaySplitView({sidebar: this._makeSide(), content, min_sidebar_width: SIDE,
            max_sidebar_width: SIDE});
        this._toasts = new Adw.ToastOverlay({child: this._split});
        this.content = this._toasts;
        const point = new Adw.Breakpoint({condition: Adw.BreakpointCondition.parse(NARROW)});
        point.add_setter(this._split, 'collapsed', true);
        [this._zoomBox, ...this._captions].forEach(widget => point.add_setter(widget, 'visible', false));
        this.add_breakpoint(point);
    }

    _makeSide() {
        const side = new Adw.ToolbarView(), header = new Adw.HeaderBar({
            title_widget: new Adw.WindowTitle({title: _('Mind Maps')})});
        header.pack_start(toolButton('list-add-symbolic', _('New mind map (Ctrl+N)'), 'win.new'));
        this._list = new Gtk.ListBox({css_classes: ['maps']});
        this._list.connect('row-activated', (_l, {map}) => {
            this._show(map);
            if (this._split.collapsed)
                this._split.show_sidebar = false;
        });
        side.add_top_bar(header);
        side.content = new Gtk.ScrolledWindow({child: this._list, hscrollbar_policy: Gtk.PolicyType.NEVER});
        return side;
    }

    _makeTools() {
        const tools = new Gtk.Box({spacing: 2}), look = new LookPopover(this, this._canvas);
        const notes = new NotesPopover(() => this._notes,
            (note, isOwn) => this._putNote(note, isOwn).catch(e => this._sayNoNotes(e)),
            () => Boolean(this._canvas.topic.note && this._canvas.topic.text),
            () => this._canvas.set('note', undefined));
        this._captions = [];
        const child = (icon, text) => {
            const box = captioned(icon, text);
            this._captions.push(box.caption);
            return box;
        };
        const tool = (icon, text, tooltip, action) => new Gtk.Button({child: child(icon, text), tooltip_text: tooltip,
            action_name: action, css_classes: ['flat']});
        const popping = (icon, text, tooltip, {popover}) =>
            new Gtk.MenuButton({child: child(icon, text), tooltip_text: tooltip, popover, css_classes: ['flat']});
        this._link = new Gtk.ToggleButton({child: child(new LineIcon('link'), _('mind map|Link')),
            css_classes: ['flat'], tooltip_text: _('Link it with another topic, or take that link away: then click the other one')});
        this._link.connect('clicked', () => this._canvas.setLinking(this._link.active));
        [
            tool(new LineIcon('under'), _('Add under'), _('Add a topic under it (Tab)'), 'win.add'),
            tool(new LineIcon('beside'), _('Add next to'), _('Add one next to it (Enter)'), 'win.add-beside'),
            tool('document-edit-symbolic', _('mind map|Write'), _('Write in it (F2)'), 'win.edit'),
            popping('color-select-symbolic', _('mind map|Look'), _('Colour, shape and sign'), look),
            tool('checkbox-checked-symbolic', _('Checkbox'), _('With a checkbox, or without'), 'win.checkbox'),
            popping(new LineIcon('note'), _('Sticky note'), _('Put a sticky note in the map'), notes),
            this._link,
            tool('user-trash-symbolic', _('Delete'), _('Delete it, with all under it (Delete)'), 'win.delete'),
        ].forEach(child => tools.append(child));
        this._zoomBox = new Gtk.Box({spacing: 2});
        this._percent = new Gtk.Button({tooltip_text: _('Show all of it (Ctrl+0)'), action_name: 'win.fit',
            css_classes: ['flat', 'numeric'], width_request: 68});
        [toolButton('zoom-out-symbolic', _('Smaller (Ctrl+−)'), 'win.smaller'), this._percent,
            toolButton('zoom-in-symbolic', _('Larger (Ctrl++)'), 'win.larger')]
            .forEach(child => this._zoomBox.append(child));
        const bar = new Gtk.CenterBox({center_widget: tools, end_widget: this._zoomBox, margin_top: 6, margin_bottom: 6,
            margin_start: 8, margin_end: 8});
        return bar;
    }

    _makeActions() {
        const {ZOOM} = MindWindow, actions = {
            'new': [() => this._make(), '<Control>n'],
            'undo': [() => this._canvas.undo(), '<Control>z'],
            'redo': [() => this._canvas.redo(), '<Control><Shift>z', '<Control>y'],
            'add': [() => this._canvas.add()],
            'add-beside': [() => this._canvas.add({beside: true})],
            'edit': [() => this._canvas.edit()],
            'checkbox': [() => this._canvas.set('done', this._canvas.topic.done === undefined ? false : undefined)],
            'delete': [() => this._canvas.remove()],
            'larger': [() => this._canvas.zoom(ZOOM), '<Control>plus', '<Control>equal', '<Control>KP_Add'],
            'smaller': [() => this._canvas.zoom(1 / ZOOM), '<Control>minus', '<Control>KP_Subtract'],
            'fit': [() => this._canvas.fit(), '<Control>0'],
            'print': [() => this._print(), '<Control>p'],
            'pdf': [() => this._keepAs('pdf', writePdf)],
            'picture': [() => this._keepAs('png', writePicture)],
            'copy': [() => this._copy()],
            'delete-map': [() => this._delete()],
        };
        this._actions = {};
        for (const [name, [run, ...keys]] of Object.entries(actions)) {
            const action = new Gio.SimpleAction({name});
            action.connect('activate', () => run());
            this.add_action(action);
            this.application.set_accels_for_action(`win.${name}`, keys);
            this._actions[name] = action;
        }
        const pin = Gio.SimpleAction.new_stateful('pin', null, GLib.Variant.new_boolean(false));
        pin.connect('activate', () => this._pin(!pin.state.unpack()));
        this.add_action(pin);
        this._actions.pin = pin;
        this._settings.connect('changed::mindmaps-pinned', () => this._sync());
    }

    static ZOOM = 1.2;

    /** What can be done now, and what the tools show. */
    _sync() {
        const {_canvas: canvas, _actions: actions} = this, {map, topic} = canvas, isRoot = topic === map?.root;
        this._stack.visible_child_name = map ? 'map' : 'empty';
        this._bar.visible = this._layouts.box.visible = Boolean(map);
        this.title = map ? canvas.painter.titleOf(map) : _('Mind Maps');
        for (const [name, action] of Object.entries(actions))
            action.enabled = name === 'new' || Boolean(map);
        if (!map)
            return;
        actions.undo.enabled = canvas.canUndo;
        actions.redo.enabled = canvas.canRedo;
        actions.delete.enabled = actions['add-beside'].enabled = !isRoot;
        actions.pin.set_state(GLib.Variant.new_boolean(isPinned(this._settings, map.id)));
        this._layouts.set(map.layout);
        this._link.active = canvas.isLinking;
        this._percent.label = `${Math.round(canvas.scale * 100)}%`;
    }

    _syncList() {
        const {map: open} = this._canvas;
        this._list.remove_all();
        const maps = open && !this._maps.some(({id}) => id === open.id) ? [open, ...this._maps] : this._maps;
        for (const map of maps) {
            const words = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 2});
            const count = topicsOf(map).length, day = dateText(new Date(map.changed), {dateStyle: 'medium'});
            [[this._canvas.painter.titleOf(map), []],
                [`${n_('{count} topic', '{count} topics', count)} · ${day}`, ['dim-label', 'caption']]]
                .forEach(([label, classes]) => words.append(new Gtk.Label({label, xalign: 0, ellipsize: 3,
                    css_classes: classes})));
            const row = new Gtk.ListBoxRow({child: words});
            row.map = map;
            this._list.append(row);
            if (map.id === open?.id)
                this._list.select_row(row);
        }
    }

    _say(title, undo = null) {
        const toast = new Adw.Toast({title: GLib.markup_escape_text(title, -1), timeout: undo ? UNDO_S : 4});
        if (undo) {
            toast.button_label = _('Undo');
            toast.connect('button-clicked', undo);
        }
        this._toasts.add_toast(toast);
    }

    // ---- The maps ----

    _show(map) {
        if (map && map.id === this._canvas.map?.id)
            return;
        this._canvas.stopEditing(true);
        this._save();
        this._canvas.show(map);
        this._syncList();
        this._sync();
    }

    _make() {
        this._show(newMap(_('New mind map')));
        this._canvas.edit();
    }

    _copy() {
        const map = copyMap(this._canvas.map);
        map.root.text = this._copyName(map);
        this._show(map);
        this._changed();
    }

    _copyName(map) {
        return copyName(this._canvas.painter.titleOf(map), name => _('{name} (copy)', {name}));
    }

    _delete() {
        const {map, painter} = this._canvas, name = painter.titleOf(map), wasPinned = isPinned(this._settings, map.id);
        this._unsaved.delete(map.id);
        this._maps = this._maps.filter(({id}) => id !== map.id);
        setPinned(this._settings, map.id, false);
        this._write(() => removeMap(map.id));
        this._canvas.show(this._maps[0] ?? null);
        this._syncList();
        this._sync();
        this._say(_('“{name}” was deleted', {name}), () => {
            this._show(map);
            this._changed();
            setPinned(this._settings, map.id, wasPinned);
        });
    }

    _pin(on) {
        this._changed(); // (a new one has no file yet)
        setPinned(this._settings, this._canvas.map.id, on);
        this._say(on ? _('The map is on the desktop now') : _('The map is no longer on the desktop'));
    }

    // ---- Saving, and what others change ----

    _changed() {
        const {map} = this._canvas;
        map.changed = Date.now();
        this._maps = [map, ...this._maps.filter(({id}) => id !== map.id)];
        this._unsaved.set(map.id, map);
        this._syncList();
        this._sync();
        this._saveIn(SAVE_MS);
    }

    _saveIn(ms) {
        if (this._saveId)
            GLib.Source.remove(this._saveId);
        this._saveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._saveId = 0;
            this._save();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Now, all there is to save. */
    _save() {
        if (this._saveId)
            GLib.Source.remove(this._saveId);
        this._saveId = 0;
        for (const id of this._unsaved.keys())
            this._write(() => this._writeMap(id));
        return this._writing;
    }

    /** One at a time, in order. */
    _write(write) {
        this._writing = Promise.resolve(this._writing).then(write).then(() => (this._problem = null)).catch(e => {
            console.error(e);
            if (!this._problem) // (once, not with each try)
                this._say(_('The mind map couldn’t be saved: {error}', {error: e.message}));
            this._problem = e.message;
            if (!this._saveId && this._unsaved.size)
                this._saveIn(AGAIN_MS);
        });
    }

    async _writeMap(id) {
        const there = await readMapOf(id).catch(() => null), map = this._unsaved.get(id);
        if (!map) // deleted, or saved already
            return;
        const known = this._known.has(id) && JSON.parse(this._known.get(id));
        if (there && known && there.changed !== known.changed) {
            const isOpen = map === this._canvas.map;
            const amend = edit => isOpen ? this._canvas.amend(edit) : edit(map);
            if (isSameButTicks(known, there)) { // something was ticked on the desktop
                amend(changed => takeTicks(changed, known, there));
            } else { // a backup brought another one: both are kept
                const [copy, name] = [GLib.uuid_string_random(), this._copyName(map)];
                amend(changed => (changed.id = copy));
                map.root.text = name;
                this._unsaved.delete(id);
                this._unsaved.set(copy, map);
                this._readSoon();
                await this._writeMap(copy);
                return;
            }
        }
        const text = JSON.stringify(map);
        await writeMap(map);
        this._known.set(id, text);
        if (JSON.stringify(this._unsaved.get(id)) === text)
            this._unsaved.delete(id);
    }

    _readSoon() {
        if (this._readId)
            return;
        this._readId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SAVE_MS, () => {
            this._readId = 0;
            this._readAgain().catch(e => console.error(e));
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Mostly this window's own doing; but the dock can change or delete one, and a backup can bring others. */
    async _readAgain() {
        await this._writing;
        const maps = this._canvas.isEditing ? [] : await readMaps(), {map: open} = this._canvas;
        if (this._canvas.isEditing) {
            this._readSoon(); // when the user is done
            return;
        }
        if (this._isClosing)
            return;
        for (const map of maps.filter(({id}) => !this._unsaved.has(id)))
            this._known.set(map.id, JSON.stringify(map));
        const isNew = [...this._unsaved.values()].filter(({id}) => !maps.some(map => map.id === id));
        const wasKept = this._maps.some(({id}) => id === open?.id);
        this._maps = [...isNew, ...maps.map(map => this._unsaved.get(map.id) ?? map)]; // what isn't saved yet is newer
        const now = this._maps.find(({id}) => id === open?.id);
        if (now && now.changed !== open.changed || !now && wasKept)
            this._canvas.show(now ?? this._maps[0] ?? null);
        this._syncList();
        this._sync();
    }

    // ---- Sticky notes ----

    async _readNotes() {
        const bytes = await readFile(dataFile('notes.json'));
        this._notes = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : [];
        this._canvas.painter.notes = this._notes;
        if (!this._canvas.map)
            return;
        this._canvas.refresh();
        this._sync();
    }

    _ask(method, text, answer = null) {
        return Gio.DBus.session.call('org.gnome.Shell', PATH, INTERFACE, method, new GLib.Variant('(s)', [text]),
            answer && new GLib.VariantType(answer), Gio.DBusCallFlags.NONE, -1, null);
    }

    _sayNoNotes(error) {
        console.warn(`dockster: ${error.message}`);
        this._say(_('Dockster’s sticky notes have to be on the dock for that'));
    }

    /** note: null for a new one; isOwn: as a topic of its own, else on the chosen one */
    async _putNote(note, isOwn) {
        const {topic} = this._canvas;
        if (!note) {
            const title = isOwn ? '' : topic.text;
            const [id] = (await this._ask('New', title, '(s)')).deepUnpack();
            note = {id, title, lines: [], colour: 'yellow'};
            this._notes.push(note); // until its file says the same
        }
        if (isOwn)
            this._canvas.addMade(newTopic('', {note: note.id}));
        else
            this._canvas.set('note', note.id, topic.id);
    }

    _openNote(id) {
        const topic = topicsOf(this._canvas.map).find(found => found.topic.id === id).topic;
        if (this._canvas.painter.noteOf(topic))
            this._ask('Open', topic.note).catch(e => this._sayNoNotes(e));
        else
            this._say(_('This note was deleted'));
    }

    // ---- Paper ----

    _print() {
        this._canvas.stopEditing(true);
        try {
            printMap(this, this._canvas.map, this._notes);
        } catch (e) {
            this._say(_('It couldn’t be printed: {error}', {error: e.message}));
        }
    }

    async _keepAs(ending, write) {
        this._canvas.stopEditing(true);
        const {map, painter} = this._canvas;
        try {
            const file = await askFile(this, painter.titleOf(map), ending);
            if (!file)
                return;
            write(file, map, this._notes);
            this._say(_('Saved as {name}', {name: file.get_basename()}));
        } catch (e) {
            this._say(_('It couldn’t be saved: {error}', {error: e.message}));
        }
    }
});
