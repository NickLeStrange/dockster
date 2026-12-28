// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a click on the startup apps' widget opens: the apps that start with the session, all others to add to them, and
// the services that run behind the scenes.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {_, N_} from '../shared/language.js';
import {needsCare} from '../shared/units.js';
import {button, column, paragraph, scrolling, symbolic, tool} from './controls.js';
import {DockBubble} from './popup.js';
import {Startup} from './startup.js';
import {chips, onOff} from './timeControls.js';
import {scaleFactor} from './util.js';

const {CENTER} = Clutter.ActorAlign;
const WIDTH = 470, HEIGHT = 420; // px of CSS: of the list
const AROUND = 230; // px of CSS, above and below the list
const ICON = 32, FAINT = 175; // opacity
const NO_ICON = 'application-x-executable';
const VIEWS = [['apps', N_('Apps')], ['services', N_('Services')]];
const GROUPS = [
    ['session', N_('Start with your session')],
    ['other', N_('Started when something needs them')],
    ['blocked', N_('Switched off')],
];
const PROBLEM = N_('That didn’t work. Please try again.');

function words(title, detail) {
    const box = column('', {x_expand: true, y_align: CENTER});
    for (const [text, styleClass] of [[title, ''], [detail, 'dockster-startup-detail']]) {
        const label = new St.Label({text: text ?? '', style_class: styleClass, visible: Boolean(text),
            opacity: styleClass ? FAINT : 255});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        box.add_child(label);
    }
    return box;
}

const iconOf = name => {
    const fallback_gicon = new Gio.ThemedIcon({name: NO_ICON});
    try {
        return new St.Icon({gicon: Gio.icon_new_for_string(name || NO_ICON), fallback_gicon, icon_size: ICON});
    } catch {
        return new St.Icon({gicon: fallback_gicon, icon_size: ICON});
    }
};

export class StartupBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-bubble'});
        this.startup = new Startup(this.dock.docks.settings, () => this._fill());
        this.connect('open-state-changed', (_m, open) => !open && this.startup.stop());
    }

    open(animate) {
        if (!this.isOpen) {
            this.prepare();
            this._line = null; // what is said below the list
            this._build('apps');
            this.startup.start();
        }
        super.open(animate);
    }

    destroy() {
        this.startup.destroy();
        super.destroy();
    }

    // ---- What is where ----

    get view() {
        return this._view;
    }

    /** view: 'apps', 'services', or 'add': the apps to choose from */
    show(view) {
        this._view = view;
        this._line = null;
        this._search.text = '';
        this._fill();
        this._list.vadjustment.value = 0;
        if (view === 'add')
            this._search.grab_key_focus();
    }

    _build(view) {
        this.empty();
        this._view = view;
        const frame = column('dockster-bubble-frame', {width: WIDTH * scaleFactor()});
        const top = new St.BoxLayout({style: 'spacing: 10px;'});
        this.back = tool('go-previous', _('Back'), () => this.show('apps'));
        this._title = new St.Label({style_class: 'dockster-bubble-title', x_expand: true, y_align: CENTER});
        this.addButton = button(_('Add App'), 'list-add', () => this.show('add'));
        [this.back, this._title, this.addButton].forEach(child => top.add_child(child));
        this.views = chips(VIEWS.map(([value, name]) => [value, _(name)]), value => value === this._view,
            value => this.show(value));
        this._about = paragraph('', {style_class: 'dockster-startup-detail'});
        this._search = new St.Entry({
            can_focus: true,
            x_expand: true,
            primary_icon: symbolic('edit-find'),
        });
        this._search.clutter_text.connect('text-changed', () => this._fill());
        this._rows = column('dockster-startup-rows', {x_expand: true});
        const height = Math.min(HEIGHT, this.room[1] - AROUND);
        this._list = scrolling(this._rows, {
            x_expand: true, overlay_scrollbars: false, style: `height: ${height}px;`,
        });
        this._below = column('');
        for (const child of [top, this.views, this._about, this._search, this._list, this._below])
            frame.add_child(child);
        this.box.add_child(frame);
        this._fill();
    }

    /** The list anew. Whoever has the keyboard in it keeps it. */
    _fill() {
        if (!this._rows)
            return;
        const {_view: view} = this, focus = global.stage.key_focus, isAdding = view === 'add';
        const held = focus && this._rows.contains(focus) ? focus.holds : null;
        if (held)
            this.actor.grab_key_focus();
        this.back.visible = isAdding;
        this.views.visible = !isAdding;
        this.views.sync();
        this.addButton.visible = view === 'apps';
        this._title.text = isAdding ? _('Add an App') : _('Startup Apps');
        this._about.visible = view === 'services';
        this._about.text = _('Small programs without a window. Only change one if you know what it’s for.');
        this._search.visible = view !== 'apps';
        this._search.hint_text = isAdding ? _('Search apps') : _('Search services');
        this._rows.destroy_all_children();
        this.rows = [];
        ({apps: () => this._fillApps(), add: () => this._fillToAdd(), services: () => this._fillServices()})[view]();
        if (held)
            (this._holder(held) ?? this.views.get_first_child()).grab_key_focus();
        this._sayBelow();
    }

    _holder(name) {
        return this.rows.flatMap(row => row.get_children()).find(child => child.holds === name && child.visible);
    }

    _say(text) {
        this._rows.add_child(paragraph(text, {style_class: 'dockster-stack-note'}));
    }

    _heading(text) {
        this._rows.add_child(new St.Label({text, style_class: 'dockster-startup-heading'}));
    }

    /** key: whose row it is; children: what it has, of which those one can use are found again by their name */
    _addRow(key, children) {
        const row = new St.BoxLayout({style_class: 'dockster-startup-row', x_expand: true});
        row.key = key;
        for (const child of children.filter(Boolean)) {
            if (child instanceof St.Button)
                child.holds = `${key} ${child.what}`;
            row.add_child(child);
        }
        this._rows.add_child(row);
        this.rows.push(row);
    }

    // ---- The apps ----

    _fillApps() {
        const {apps} = this.startup;
        if (!apps) {
            this._say(_('One moment…'));
            return;
        }
        const users = apps.filter(item => !item.isSystem), parts = apps.filter(item => item.isSystem);
        users.forEach(item => this._addApp(item));
        if (!users.length)
            this._say(_('No apps start with your session yet. Add those you always use.'));
        if (parts.length)
            this._heading(_('Parts of your system'));
        parts.forEach(item => this._addApp(item));
    }

    _addApp(item) {
        const {startup} = this, {name} = item, isRunning = startup.isRunning(item);
        const state = isRunning ? _('Running') : item.isOn ? '' : _('Off');
        const run = isRunning ? tool('media-playback-stop', _('Quit {name}', {name}), () =>
            this._try(() => startup.quitApp(item)))
            : tool('media-playback-start', _('Start {name} now', {name}), () =>
                this._try(() => startup.startApp(item)));
        run.what = 'run';
        run.visible = isRunning || !item.isSystem;
        const bin = item.canRemove ? tool('user-trash', _('Remove {name} from this list', {name}), () =>
            this._try(async () => {
                const run = await startup.remove(item);
                this._line = {text: _('“{name}” was removed', {name}), label: _('Undo'), run};
            })) : null;
        if (bin)
            bin.what = 'bin';
        const turn = this._makeSwitch(_('Start {name} with your session', {name}), item.isOn, item.isSystem &&
            needsCare(item.id), name, on => startup.setAppOn(item, on));
        this._addRow(item.id, [
            iconOf(item.icon), words(name, [state, item.about].filter(Boolean).join(' · ')), run, bin, turn,
        ]);
    }

    _fillToAdd() {
        const typed = this._search.text.trim().toLowerCase();
        const found = this.startup.toAdd.filter(info =>
            [info.get_name(), info.get_description() ?? ''].some(text => text.toLowerCase().includes(typed)));
        for (const info of found) {
            const box = new St.BoxLayout({style_class: 'dockster-start-row-box', x_expand: true});
            box.add_child(iconOf(info.get_icon()?.to_string()));
            box.add_child(words(info.get_name(), info.get_description()));
            const row = new St.Button({child: box, style_class: 'dockster-start-row', can_focus: true, x_expand: true,
                accessible_name: info.get_name()});
            row.key = info.get_id();
            row.connect('clicked', () => this._try(async () => {
                await this.startup.add(info);
                this.show('apps');
            }));
            this._rows.add_child(row);
            this.rows.push(row);
        }
        if (!found.length)
            this._say(_('Nothing found'));
    }

    // ---- The services ----

    _fillServices() {
        const {services, hasServices} = this.startup, typed = this._search.text.trim().toLowerCase();
        if (!services || !hasServices) {
            this._say(services ? _('Your system has no services Dockster can show.') : _('One moment…'));
            return;
        }
        const found = services.filter(({name, title}) =>
            [name, title].some(text => text.toLowerCase().includes(typed)));
        for (const [group, title] of GROUPS) {
            const members = found.filter(service => service.group === group);
            if (members.length)
                this._heading(_(title));
            members.forEach(service => this._addService(service));
        }
        if (!found.length)
            this._say(_('Nothing found'));
    }

    _addService(service) {
        const {startup} = this, {title: name, isRunning, isNeeded} = service;
        const state = isNeeded ? _('Your session needs it') : isRunning ? _('Running') : _('Not running');
        const said = words(name, `${state} · ${service.name}`);
        if (isNeeded) {
            this._addRow(service.name, [said]);
            return;
        }
        const run = isRunning ? tool('media-playback-stop', _('Stop {name}', {name}), () =>
            this._ifSure(service.needsCare, _('Stop “{name}”? Part of your desktop, such as sound or passwords, ' +
                'may not work until you start it again or log back in.', {name}), _('Stop'), () =>
                startup.stopService(service)))
            : tool('media-playback-start', _('Start {name} now', {name}), () =>
                this._try(() => startup.startService(service)));
        run.what = 'run';
        run.visible = isRunning ? service.canStop : service.isOn;
        const turn = service.canTurn ? this._makeSwitch(_('Let {name} start', {name}), service.isOn, service.needsCare,
            name, on => startup.setServiceOn(service, on)) : null;
        this._addRow(service.name, [said, run, turn]);
    }

    // ---- Doing it ----

    /** change(on): async */
    _makeSwitch(label, isOn, needsCare, name, change) {
        const turn = onOff(label, isOn, on => {
            const sure = needsCare && !on;
            this._ifSure(sure, _('Switch off “{name}”? Part of your desktop, such as sound or passwords, may not ' +
                'work the next time you log in. You can switch it on again here.', {name}), _('Switch Off'), () =>
                change(on));
        });
        turn.what = 'turn';
        return turn;
    }

    /** Asks first, if it is something the desktop uses. */
    _ifSure(ask, text, label, run) {
        if (!ask) {
            this._try(run);
            return;
        }
        this._line = {text, label, run, isQuestion: true};
        this._fill(); // (a switch goes back to how it was)
        this.sureButton.grab_key_focus();
    }

    async _try(job) {
        this._line = null;
        try {
            await job();
        } catch (e) {
            if (e instanceof GLib.Error)
                Gio.DBusError.strip_remote_error(e);
            console.warn(`dockster: ${e.message}`);
            this._line = {text: _(PROBLEM)};
        }
        if (this.isOpen)
            this._fill();
    }

    /** A question, what can be undone, or what went wrong. */
    _sayBelow() {
        const focus = global.stage.key_focus, {_line: line} = this;
        if (focus && this._below.contains(focus))
            this.actor.grab_key_focus();
        this._below.destroy_all_children();
        this.sureButton = null;
        this._below.visible = Boolean(line);
        if (!line)
            return;
        this._below.add_child(paragraph(line.text));
        if (!line.run)
            return;
        const buttons = new St.BoxLayout({style: 'spacing: 10px; padding-top: 8px;', x_align: Clutter.ActorAlign.END,
            x_expand: true});
        if (line.isQuestion)
            buttons.add_child(button(_('Cancel'), null, () => this._try(() => {})));
        this.sureButton = button(line.label, null, () => this._try(line.run));
        buttons.add_child(this.sureButton);
        this._below.add_child(buttons);
    }
}
