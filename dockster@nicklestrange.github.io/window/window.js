// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dockster's own settings window: the topics at the side, and on the right the dock as it is now with the settings
// under it. What there is to set comes from prefs/, as in GNOME's window (../prefs.js).

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import {loadLooks} from '../prefs/lookFiles.js';
import {iconButton, lockedBanner} from '../prefs/rows.js';
import {TOPICS} from '../prefs/topics.js';
import {_, isRightToLeft, languageTag, N_, useLanguage} from '../shared/language.js';
import {DockPicture, withHint} from './dockPicture.js';
import {TopicIcon} from './icons.js';
import {makePage, PAGE_IDS, pageFor, WIDEST, words} from './pages.js';
import {entriesOf, results} from './search.js';
import {dress} from './style.js';

const SIDE = 262; // px
const [NARROW, LOW] = ['max-width: 860px', 'max-height: 560px'];
const PAUSE = 50; // ms between pages that are made ahead
const HOME = {id: 'home', title: N_('page|Home')};

export const SettingsWindow = GObject.registerClass(
class SettingsWindow extends Adw.ApplicationWindow {
    /** extension: {metadata, path}; open(): its settings, read anew each time */
    constructor(app, extension, open, shellVersion) {
        super({application: app, title: _('Dockster Settings'), default_width: 1160, default_height: 860,
            width_request: 360, height_request: 320, icon_name: 'preferences-system'});
        Object.assign(this, {_extension: extension, _open: open, _shellVersion: shellVersion});
        dress(this);
        this.connect('close-request', () => {
            this._stopMaking();
            return false;
        });
    }

    /** All of it, in the language that is chosen. */
    async fill(id = 'home') {
        const settings = this._settings = this._open();
        useLanguage(settings.get_string('language'));
        this.title = _('Dockster Settings');
        Gtk.Widget.set_default_direction(isRightToLeft() ? Gtk.TextDirection.RTL : Gtk.TextDirection.LTR);
        await loadLooks();
        const {metadata} = this._extension;
        let updates = null;
        if (metadata.releases) { // (not from extensions.gnome.org, which updates it itself)
            const {updateGroups} = await import('../prefs/updates.js');
            updates = updateGroups(this._extension, settings, this, this._shellVersion);
        }
        this._picture = new DockPicture(settings);
        const {_picture: picture} = this;
        this._context = {settings, window: this, picture, metadata, updates};
        this._pages = new Map();
        this._entries = [];
        this._stopMaking();
        this._build();
        this.turnTo(id);
        this._makeAhead();
        const before = languageTag();
        settings.connect('changed::language', () => {
            useLanguage(settings.get_string('language'));
            if (languageTag() !== before) // (once the list it was chosen from has closed)
                GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                    this.fill(this._shown).catch(e => console.error(e));
                    return GLib.SOURCE_REMOVE;
                });
        });
    }

    add_toast(toast) {
        this._toasts.add_toast(toast);
    }

    // ---- What is in it ----

    _build() {
        this._stack = new Gtk.Stack({transition_type: Gtk.StackTransitionType.CROSSFADE, transition_duration: 150,
            vexpand: true});
        this._found = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list'],
            valign: Gtk.Align.START, margin_top: 12, margin_bottom: 24, margin_start: 24, margin_end: 24});
        this._found.connect('row-activated', (_l, {entry}) => this._goTo(entry));
        const found = new Adw.Clamp({child: this._found, maximum_size: WIDEST});
        this._stack.add_named(new Gtk.ScrolledWindow({child: found}), 'found');
        this._stack.add_named(new Adw.StatusPage({icon_name: 'edit-find-symbolic', title: _('Nothing found'),
            description: _('Try another word.')}), 'nothing');
        const around = new Adw.Clamp({child: withHint(this._picture), maximum_size: WIDEST,
            tightening_threshold: WIDEST, margin_start: 24, margin_end: 24});
        const header = new Adw.HeaderBar({show_title: false});
        const menu = iconButton('sidebar-show-symbolic', _('Show the topics'),
            () => (this._split.show_sidebar = !this._split.show_sidebar));
        menu.visible = false;
        header.pack_start(menu);
        const content = new Adw.ToolbarView({content: this._stack});
        content.add_top_bar(header);
        content.add_top_bar(lockedBanner(this._settings));
        content.add_top_bar(around);
        this._split = new Adw.OverlaySplitView({sidebar: this._makeSide(), content, min_sidebar_width: SIDE,
            max_sidebar_width: SIDE});
        this._toasts = new Adw.ToastOverlay({child: this._split});
        this.content = this._toasts;
        this._points?.forEach(point => this.remove_breakpoint(point));
        this._points = [[NARROW, true, false], [LOW, false, true], [`${NARROW} and ${LOW}`, true, true]]
            .map(([when, isNarrow, isLow]) => {
                const point = new Adw.Breakpoint({condition: Adw.BreakpointCondition.parse(when)});
                if (isNarrow) {
                    point.add_setter(this._split, 'collapsed', true);
                    point.add_setter(menu, 'visible', true);
                }
                if (isLow)
                    point.add_setter(around, 'visible', false);
                this.add_breakpoint(point);
                return point;
            });
    }

    _makeSide() {
        const side = new Adw.ToolbarView(), header = new Adw.HeaderBar({show_title: false});
        header.pack_start(words('Dockster', ['title-3'], {margin_start: 10}));
        this._search = new Gtk.SearchEntry({placeholder_text: _('Search settings'), margin_start: 10, margin_end: 10,
            margin_bottom: 10});
        this._search.connect('search-changed', () => this._find(this._search.text));
        this._search.connect('stop-search', () => (this._search.text = ''));
        this._search.connect('activate', () => {
            const first = this._found.get_row_at_index(0);
            if (first && this._search.text)
                this._goTo(first.entry);
        });
        const keys = new Gtk.ShortcutController({scope: Gtk.ShortcutScope.GLOBAL});
        keys.add_shortcut(new Gtk.Shortcut({trigger: Gtk.ShortcutTrigger.parse_string('<Control>f'),
            action: Gtk.CallbackAction.new(() => {
                this._split.show_sidebar = true;
                return this._search.grab_focus();
            })}));
        side.add_controller(keys);
        this._topics = new Gtk.ListBox({css_classes: ['topics']});
        for (const {id, title} of [HOME, ...TOPICS]) {
            const line = new Gtk.Box({spacing: 12});
            line.append(new TopicIcon(id));
            line.append(words(_(title), [], {natural_wrap_mode: Gtk.NaturalWrapMode.NONE}));
            const row = new Gtk.ListBoxRow({child: line});
            row.topic = id;
            this._topics.append(row);
        }
        this._topics.connect('row-activated', (_l, {topic}) => {
            this._search.text = '';
            this.turnTo(topic);
        });
        side.add_top_bar(header);
        side.add_top_bar(this._search);
        side.content = new Gtk.ScrolledWindow({child: this._topics, hscrollbar_policy: Gtk.PolicyType.NEVER});
        return side;
    }

    // ---- Going from one page to another ----

    _page(id) {
        let made = this._pages.get(id);
        if (!made) {
            made = makePage(id, this._context, other => this.turnTo(other));
            this._pages.set(id, made);
            this._stack.add_named(made.page, id);
            if (id !== HOME.id) // (what is there is on other pages too)
                this._entries.push(...entriesOf(id, made.page, made.title));
        }
        return made;
    }

    /** id: as for makePage() (pages.js) */
    turnTo(id) {
        const known = pageFor(id);
        const {mark = []} = this._page(known);
        this._shown = known;
        this._stack.visible_child_name = known;
        this._picture.mark(mark);
        this._topics.remove_css_class('searching');
        const topic = known.startsWith('widget:') ? 'widgets' : known;
        for (let i = 0, row; (row = this._topics.get_row_at_index(i)); i++) {
            if (row.topic === topic)
                this._topics.select_row(row);
        }
        if (this._split.collapsed)
            this._split.show_sidebar = false;
    }

    /** The other pages, one by one while nothing else is going on: the next is there at once, and can be searched. */
    _makeAhead() {
        const left = [...PAGE_IDS];
        this._aheadId = GLib.timeout_add(GLib.PRIORITY_LOW, PAUSE, () => {
            if (left.length)
                this._page(left.shift());
            if (left.length)
                return GLib.SOURCE_CONTINUE;
            this._aheadId = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopMaking() {
        if (this._aheadId)
            GLib.source_remove(this._aheadId);
        this._aheadId = 0;
    }

    // ---- Searching ----

    _find(text) {
        if (!text.trim()) {
            this.turnTo(this._shown);
            return;
        }
        PAGE_IDS.forEach(id => this._page(id));
        this._found.remove_all();
        const found = results(this._entries, text);
        for (const entry of found) {
            const row = new Adw.ActionRow({title: GLib.markup_escape_text(entry.title, -1),
                subtitle: GLib.markup_escape_text(entry.where, -1), activatable: true});
            row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
            row.entry = entry;
            this._found.append(row);
        }
        this._topics.add_css_class('searching');
        this._stack.visible_child_name = found.length ? 'found' : 'nothing';
    }

    /** To the page a setting is on, and the setting itself. */
    _goTo({page, row}) {
        this._shown = page;
        this._search.text = '';
        this.turnTo(page);
        if (!row)
            return;
        row.add_css_class('found');
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => { // (once it is in its place)
            if (row.get_mapped()) {
                row.get_ancestor(Gtk.Viewport)?.scroll_to(row, null);
                row.grab_focus();
            }
            return GLib.SOURCE_REMOVE;
        });
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2000, () => {
            row.remove_css_class('found');
            return GLib.SOURCE_REMOVE;
        });
    }
});
