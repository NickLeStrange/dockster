// SPDX-License-Identifier: GPL-2.0-or-later
//
// Notifications to read, open and clear: those of some apps (previews.js), or all (notificationsWidget.js).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {_, dateText} from '../shared/language.js';
import {button, column, paragraph, scrolling, tool} from './controls.js';
import {scaleFactor} from './util.js';

const ROW = 84; // px of CSS: about as high as one is

/** What it says, without its markup. */
function plainBody({body, useBodyMarkup}) {
    if (!body || !useBodyMarkup)
        return body ?? '';
    try {
        return Pango.parse_markup(body, -1, '\u0000')[2];
    } catch {
        return body;
    }
}

function agoText(datetime, clockText) {
    const minutes = Math.floor(GLib.DateTime.new_now_local().difference(datetime) / 60e6);
    if (minutes < 1)
        return _('Just now');
    if (minutes < 60)
        return _('{minutes} min ago', {minutes});
    const ms = datetime.to_unix() * 1000, time = clockText(new Date(ms));
    return minutes < 1440 ? time : `${dateText(ms, {day: 'numeric', month: 'short'})}, ${time}`;
}

export const NoticeList = GObject.registerClass(
class NoticeList extends St.BoxLayout {
    /** apps: whose, or null for all; most: how many show at once; opened(): one was clicked; time: timekeeper.js */
    constructor(notices, apps, {most, opened, time}) {
        super({orientation: Clutter.Orientation.VERTICAL, style_class: 'dockster-notices'});
        this._notices = notices;
        this._apps = apps;
        this._most = most;
        this._opened = opened;
        this._time = time;
        this._rows = column('dockster-notices-rows');
        this._clear = button(_('Clear All'), null, () => this.clear(), 'dockster-notices-clear');
        this.add_child(scrolling(this._rows));
        this.add_child(this._clear);
        this.sync();
    }

    get rows() {
        return this._rows.get_children();
    }

    clear() {
        this._notices.list(this._apps).forEach(notification => notification.destroy());
    }

    sync() {
        const list = this._notices.list(this._apps);
        this.visible = list.length > 0;
        this._clear.visible = list.length > 1;
        const look = list.map(n => `${n.title}\n${n.body}\n${n.datetime.to_unix()}`).join('\n\n');
        if (look === this._look && list.every((n, i) => n === this._shown[i]))
            return; // one that is being clicked stays
        this._look = look;
        this._shown = list;
        this._rows.destroy_all_children();
        for (const notification of list)
            this._rows.add_child(this._makeRow(notification));
        this.get_first_child().style = `max-height: ${this._most * ROW}px;`;
    }

    _makeRow(notification) {
        const {title, source} = notification;
        const text = column('dockster-notice-text', {x_expand: true});
        const heading = new St.Label({text: title || source.title, style_class: 'dockster-notice-title'});
        heading.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        text.add_child(heading);
        const body = plainBody(notification).trim();
        if (body) {
            const said = paragraph(body, {style_class: 'dockster-notice-body'});
            said.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            text.add_child(said);
        }
        const from = this._apps?.length === 1 ? '' : `${source.title} · `;
        text.add_child(new St.Label({text: `${from}${agoText(notification.datetime, date => this._time.clockText(date))}`,
            style_class: 'dockster-notice-when'}));
        const box = new St.BoxLayout({style: 'spacing: 10px;', x_expand: true, x_align: Clutter.ActorAlign.FILL});
        const gicon = notification.gicon ?? source.icon;
        if (gicon)
            box.add_child(new St.Icon({
                gicon,
                icon_size: 28,
                fallback_icon_name: 'dialog-information-symbolic',
                y_align: Clutter.ActorAlign.START,
            }));
        box.add_child(text);
        const open = new St.Button({
            child: box,
            style_class: 'dockster-notice',
            can_focus: true,
            x_expand: true,
            accessible_name: _('Open: {name}',
                {name: title}),
        });
        open.connect('clicked', () => {
            this._opened(); // first: this goes with it
            this._notices.open(notification);
        });
        const remove = tool('window-close', _('Clear: {name}', {name: title}), () => notification.destroy());
        remove.add_style_class_name('dockster-notice-clear');
        remove.y_align = Clutter.ActorAlign.START;
        const row = new St.BoxLayout({style_class: 'dockster-notice-row', width: 310 * scaleFactor()});
        row.add_child(open);
        row.add_child(remove);
        row.open = open;
        row.remove = remove;
        return row;
    }
});
