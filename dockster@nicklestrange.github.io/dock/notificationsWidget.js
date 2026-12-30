// SPDX-License-Identifier: GPL-2.0-or-later
//
// A bell on the dock, with how many notifications wait. A click lists all of them, also those of apps that aren't on
// the dock: for when the top bar is hidden (topBar.js).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_, n_} from '../shared/language.js';
import {column, paragraph, tool} from './controls.js';
import {NoticeList} from './noticeList.js';
import {DockBubble} from './popup.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';

const ROWS = 5;

class NoticesBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource);
        this._widget = widget;
    }

    open(animate) {
        if (!this.isOpen)
            this._build();
        super.open(animate);
    }

    _build() {
        this.empty();
        const {notices} = this.dock.docks, frame = column('dockster-bubble-frame');
        const header = new St.BoxLayout({style: 'spacing: 10px;'});
        header.add_child(new St.Label({
            text: _('Notifications'),
            style_class: 'dockster-bubble-title',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        this.quiet = tool('notifications', '', () => this._widget.toggleQuiet());
        header.add_child(this.quiet);
        frame.add_child(header);
        this.list = new NoticeList(notices, null,
            {most: Math.min(ROWS, Math.floor((this.room[1] - 120) / 84)), opened: () => this.close(),
                time: this.dock.docks.time});
        this._none = paragraph(_('Nothing new. Notifications from your apps show up here.'),
            {style_class: 'dockster-stack-note'});
        frame.add_child(this.list);
        frame.add_child(this._none);
        this.box.add_child(frame);
        this.sync();
    }

    sync() {
        if (!this.list)
            return;
        this.list.sync();
        this._none.visible = !this.list.visible;
        const quiet = this._widget.isQuiet;
        this.quiet.child.icon_name = quiet
            ? 'notifications-disabled-symbolic'
            : 'preferences-system-notifications-symbolic';
        this.quiet.accessible_name = quiet ? _('Do Not Disturb is on') : _('Do Not Disturb is off');
    }
}

export const NotificationsWidget = GObject.registerClass(
class NotificationsWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this._desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this._desktop.connectObject('changed::show-banners', () => {
            this.refresh();
            this._bubble?.sync();
        }, this);
        this.refresh();
    }

    get isQuiet() {
        return !this._desktop?.get_boolean('show-banners');
    }

    /** GNOME's Do Not Disturb: they still come, but don't pop up. */
    toggleQuiet() {
        this._desktop.set_boolean('show-banners', this.isQuiet);
    }

    get _count() {
        return this.dock.docks.notices.list().length;
    }

    get labelText() {
        const count = this._count;
        return (count ? n_('1 notification', '{count} notifications', count) : _('No notifications')) +
            (this.isQuiet ? `. ${_('Do Not Disturb is on')}` : '');
    }

    get lookKeys() {
        return {dock: 'notifications-look', desktop: 'desktop-card-look'};
    }

    lookData() {
        return {waiting: this._count > 0, quiet: this.isQuiet};
    }

    get cardText() {
        return {name: _('Notifications'),
            detail: this.isQuiet ? _('Do Not Disturb') : this._count ? n_('1 waiting', '{count} waiting', this._count)
                : _('None waiting')};
    }

    makeFace(size, width) {
        if (this.look.name !== 'gnome')
            return super.makeFace(size, width);
        const icon = new St.Icon({icon_name: this.isQuiet
            ? 'notifications-disabled-symbolic'
            : 'preferences-system-notifications-symbolic',
            icon_size: Math.round(size * 0.66)});
        icon.set_size(size * scaleFactor(), size * scaleFactor());
        return icon;
    }

    /** Some came or went. */
    sync() {
        super.sync();
        this.frame.badges.setState({count: this._count, sound: null, name: ''}, this.dock.iconSize,
            this.dock.iconZoomMax);
        if (this._shownCount !== this._count) {
            this._shownCount = this._count;
            this.repaint(); // (some looks show it)
        }
        this.syncLabel();
        this._bubble?.sync();
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new NoticesBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        if (this._count)
            menu.addAction(_('Clear All'),
                () => this.dock.docks.notices.list().forEach(notification => notification.destroy()));
        menu.addAction(this.isQuiet ? _('Turn Off Do Not Disturb') : _('Do Not Disturb'), () => this.toggleQuiet());
    }

    stop() {
        this._desktop?.disconnectObject(this);
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
