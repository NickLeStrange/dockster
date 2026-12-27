// SPDX-License-Identifier: GPL-2.0-or-later
//
// The update, from what is new in it to logging out: one dialog that goes along with how far it is.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';

import {_} from '../shared/language.js';
import {UpdateRing} from '../shared/updateRing.js';
import {DOWNLOADING, FAILED, FOUND, INSTALLED, INSTALLING, logOut, READY} from '../shared/updates.js';
import {updateTexts} from '../shared/updateTexts.js';
import {accentColour} from './accent.js';
import {column, paragraph, scrolling, symbolic} from './controls.js';
import {setReading} from './reading.js';
import {animates, scaleFactor} from './util.js';

const RING = 148; // px
const STEPS = [[DOWNLOADING, () => _('Download')], [INSTALLING, () => _('Install')],
    [INSTALLED, () => _('Log out and in')]];
/** How many of the steps are done. */
const DONE = {[READY]: 1, [INSTALLING]: 1, [INSTALLED]: 2};

const Ring = GObject.registerClass(
class Ring extends St.DrawingArea {
    constructor(updates) {
        super({width: RING * scaleFactor(), height: RING * scaleFactor(), x_align: Clutter.ActorAlign.CENTER});
        this._updates = updates;
        this._ring = new UpdateRing();
        this._timeline = new Clutter.Timeline({actor: this, duration: 1000, repeat_count: -1});
        this._timeline.connect('new-frame', () => this.queue_repaint());
        this.connect('notify::mapped', () => this.mapped && animates() ? this._timeline.start() : this._timeline.stop());
        this.connect('destroy', () => this._timeline.stop());
    }

    vfunc_repaint() {
        const {state, progress} = this._updates, cr = this.get_context();
        const {red, green, blue} = this.get_theme_node().get_foreground_color();
        this._ring.set(state, progress, animates() ? GLib.get_monotonic_time() / 1e6 : null);
        this._ring.draw(cr, ...this.get_surface_size(), accentColour().map(v => v / 255),
            [red, green, blue].map(v => v / 255));
        cr.$dispose();
    }
});

/** What there is to do, with a tick at what is done and a light at what is going on. */
function stepsRow(state) {
    const row = new St.BoxLayout({style_class: 'dockster-update-steps', x_align: Clutter.ActorAlign.CENTER});
    const done = DONE[state] ?? 0;
    STEPS.forEach(([own, name], i) => {
        const isDone = i < done, isNow = own === state;
        const step = new St.BoxLayout({
            style_class: `dockster-update-step ${isDone ? 'done' : isNow ? 'now' : ''}`,
        });
        step.add_child(new St.Bin({
            style_class: 'dockster-update-number',
            child: isDone ? symbolic('object-select', 12) : new St.Label({text: `${i + 1}`}),
        }));
        step.add_child(new St.Label({text: name(), y_align: Clutter.ActorAlign.CENTER}));
        row.add_child(step);
        if (i < STEPS.length - 1)
            row.add_child(new St.Widget({
                style_class: `dockster-update-line ${i < done ? 'done' : ''}`,
                y_align: Clutter.ActorAlign.CENTER,
            }));
    });
    return row;
}

function newsList(news) {
    const list = column('dockster-update-news');
    for (const [what, about] of news) {
        const item = column('dockster-update-item');
        item.add_child(paragraph(what, {style_class: 'dockster-update-what'}));
        item.add_child(paragraph(about));
        list.add_child(item);
    }
    return scrolling(list, {style_class: 'dockster-update-scroll'});
}

export const UpdateDialog = GObject.registerClass(
class UpdateDialog extends ModalDialog.ModalDialog {
    constructor(updates, settings) {
        super({styleClass: 'dockster-update'});
        setReading(this);
        this._updates = updates;
        this.ring = new Ring(updates);
        this._title = paragraph('', {style_class: 'dockster-update-title'});
        this._text = paragraph('', {style_class: 'dockster-update-text'});
        this._more = column('dockster-update-more');
        for (const part of [this.ring, this._title, this._text, this._more])
            this.contentLayout.add_child(part);
        settings.connectObject('changed::update-state', () => this._sync(),
            'changed::update-progress', () => this._syncTexts(), this);
        this.connect('destroy', () => settings.disconnectObject(this));
        this._sync();
    }

    _syncTexts() {
        [this._title.text, this._text.text] = updateTexts(this._updates);
        if (!animates())
            this.ring.queue_repaint();
    }

    _sync() {
        const {state, found} = this._updates;
        this._syncTexts();
        this._more.destroy_all_children();
        if (state === FOUND && found.news.length)
            this._more.add_child(newsList(found.news));
        this._more.add_child(stepsRow(state));
        const buttons = this._buttons(state);
        this.setButtons(buttons);
        if (buttons[0].key && buttons.length > 1) // (what it asks for, not "Hide")
            this.buttonLayout.get_last_child().add_style_class_name('dockster-suggested');
        if (!animates())
            this.ring.queue_repaint();
    }

    _buttons(state) {
        const updates = this._updates, later = {label: _('Not Now'), action: () => this.close(), key: Clutter.KEY_Escape};
        const main = (label, action) => [later, {label, action, default: true}];
        switch (state) {
        case FOUND:
            return main(_('Update Now'), () => updates.download());
        case DOWNLOADING:
            return [{label: _('Cancel'), action: () => updates.cancel()},
                {label: _('Hide'), action: () => this.close(), key: Clutter.KEY_Escape, default: true}];
        case READY:
            return main(_('Install Now'), () => updates.install());
        case INSTALLING:
            return [{label: _('Hide'), action: () => this.close(), key: Clutter.KEY_Escape, default: true}];
        case INSTALLED:
            return main(_('Log Out…'), () => {
                this.close();
                logOut();
            });
        case FAILED:
            return main(_('Try Again'), () => updates.download());
        default:
            return [{label: _('Close'), action: () => this.close(), key: Clutter.KEY_Escape, default: true}];
        }
    }
});
