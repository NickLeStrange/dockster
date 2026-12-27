// SPDX-License-Identifier: GPL-2.0-or-later
//
// Newer versions of Dockster (shared/updates.js): a message at the top of the first page that can be closed, and all of
// it on the page About.

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {UpdateRing} from '../shared/updateRing.js';
import {DOWNLOADING, FAILED, FOUND, INSTALLED, logOut, NONE, READY, Updates} from '../shared/updates.js';
import {problemText, updateTexts} from '../shared/updateTexts.js';
import {switchRow} from './rows.js';

const RING = 92; // px

const label = (classes, props = {}) => new Gtk.Label({css_classes: classes, xalign: 0, wrap: true, ...props});

/** state(): how far it is, or null while GitHub is being asked */
function ringOf(updates, state) {
    const ring = new UpdateRing();
    const area = new Gtk.DrawingArea({width_request: RING, height_request: RING, valign: Gtk.Align.CENTER});
    area.set_draw_func((_area, cr, width, height) => {
        const accent = Adw.StyleManager.get_default().get_accent_color_rgba(), ink = area.get_color();
        const moves = area.get_settings().gtk_enable_animations;
        ring.set(state(), updates.progress, moves ? GLib.get_monotonic_time() / 1e6 : null);
        ring.draw(cr, width, height, ...[accent, ink].map(({red, green, blue}) => [red, green, blue]));
        cr.$dispose();
    });
    area.add_tick_callback(() => {
        area.queue_draw();
        return GLib.SOURCE_CONTINUE;
    });
    return area;
}

/** What is new, folded away. */
function newsOf(news) {
    const list = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin_top: 10});
    for (const [what, about] of news) {
        const item = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 2});
        item.append(label(['heading'], {label: what}));
        item.append(label(['dim-label'], {label: about}));
        list.append(item);
    }
    return new Gtk.Expander({label: _('What’s new'), child: list, margin_top: 6});
}

/** canClose: it can be put away until the next version, and is only there if there is one */
function card(updates, settings, {canClose}) {
    let isLooking = false, problem = null; // what went wrong as it looked (updateTexts.js)
    const title = label(['title-3']), text = label(['dim-label']);
    const buttons = new Gtk.Box({spacing: 8, margin_top: 10}), news = new Gtk.Box();
    const words = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        spacing: 4,
        hexpand: true,
        valign: Gtk.Align.CENTER,
    });
    [title, text, buttons, news].forEach(part => words.append(part));
    const inside = new Gtk.Box({spacing: 18, margin_top: 14, margin_bottom: 14, margin_start: 14, margin_end: 14});
    inside.append(ringOf(updates, () => isLooking ? null : problem ? FAILED : updates.state));
    inside.append(words);
    const whole = new Gtk.Overlay({child: inside, css_classes: ['card']});
    const group = new Adw.PreferencesGroup();
    group.add(whole);
    if (canClose) {
        const close = new Gtk.Button({
            icon_name: 'window-close-symbolic',
            tooltip_text: _('Close'),
            css_classes: ['flat', 'circular'],
            halign: Gtk.Align.END,
            valign: Gtk.Align.START,
            margin_top: 6,
            margin_end: 6,
        });
        close.connect('clicked', () => settings.set_string('update-closed', updates.found?.version ?? ''));
        whole.add_overlay(close);
    }

    const clear = box => {
        while (box.get_first_child())
            box.remove(box.get_first_child());
    };
    const add = (name, clicked, isMain = true) => {
        const made = new Gtk.Button({label: name, css_classes: isMain ? ['pill', 'suggested-action'] : ['pill']});
        made.connect('clicked', () => clicked());
        buttons.append(made);
    };
    const look = async () => {
        [isLooking, problem] = [true, null];
        sync();
        const shown = new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 900, () => {
            resolve(); // long enough to be seen
            return GLib.SOURCE_REMOVE;
        }));
        try {
            await updates.look();
        } catch (e) {
            console.warn(`dockster: ${e.message}`);
            problem = e.kind ?? 'network';
        }
        await shown;
        isLooking = false;
        sync();
    };
    const syncTexts = () => {
        [title.label, text.label] = isLooking ? [_('Looking for a newer version…'), ''] : updateTexts(updates);
        if (problem && !isLooking)
            [title.label, text.label] = [_('Couldn’t look for a newer version'), problemText(problem)];
        text.visible = Boolean(text.label);
    };
    const sync = () => {
        const {state, found} = updates;
        if (state !== NONE)
            problem = null;
        syncTexts();
        [buttons, news].forEach(clear);
        if (canClose)
            group.visible = state !== NONE && settings.get_string('update-closed') !== found?.version;
        if (isLooking)
            return;
        const actions = {
            [NONE]: [_('Check Now'), look, false],
            [FOUND]: [_('Update Now'), () => updates.download()],
            [DOWNLOADING]: [_('Cancel'), () => updates.cancel(), false],
            [READY]: [_('Install Now'), () => updates.install()],
            [INSTALLED]: [_('Log Out…'), logOut],
            [FAILED]: [_('Try Again'), () => updates.download()],
        };
        if (actions[state])
            add(...actions[state]);
        if (found?.news.length && [FOUND, READY, INSTALLED].includes(state))
            news.append(newsOf(found.news));
    };
    const ids = ['state', 'info', 'closed'].map(name => settings.connect(`changed::update-${name}`, sync));
    ids.push(settings.connect('changed::update-progress', syncTexts));
    group.connect('destroy', () => ids.splice(0).forEach(id => settings.disconnect(id)));
    sync();
    return group;
}

/** first: the page the window opens with; about: the page About */
export function addUpdates(preferences, settings, {window, first, about}, shellVersion) {
    const updates = new Updates(settings, preferences, shellVersion);
    if (!updates.isPossible)
        return;
    first.insert(card(updates, settings, {canClose: true}), 0);
    const group = new Adw.PreferencesGroup({title: _('Updates')});
    group.add(switchRow(settings, 'look-for-updates', _('Look for new versions'),
        _('Once a day, Dockster asks GitHub whether there’s a newer one, and tells you. It’s only installed if you say so.')));
    about.add(card(updates, settings, {canClose: false}));
    about.add(group);
    window.connect('close-request', () => {
        updates.stop();
        return false;
    });
}
