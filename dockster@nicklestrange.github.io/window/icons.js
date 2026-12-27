// SPDX-License-Identifier: GPL-2.0-or-later
//
// The icons of the topics (prefs/topics.js), drawn as lines on 24 by 24.

import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Gsk from 'gi://Gsk';
import Gtk from 'gi://Gtk';

const SIZE = 20; // px
const LINES = {
    home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z',
    dock: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 16h10',
    colours: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11zM9 14a3 3 0 0 0 3 3',
    motion: 'M4 14c3-8 6-8 8-2s5 6 8-2M4 20h16',
    apps: 'M5 7h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM8 7V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3',
    widgets: 'M5 4h5v7H4V5zM14 4h6v7h-7V4zM4 13h7v7H4zM13 13h7v7h-7z',
    media: 'M9 18V6l10-2v12M4 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M14 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
    notices: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
    menus: 'M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    desktop: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 8h18M9 21h6',
    keys: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 10h.01M11 10h.01M15 10h.01M8 14h8',
    backup: 'M12 4v10m-4-4 4 4 4-4M5 19h14',
};

export const TopicIcon = GObject.registerClass(
class TopicIcon extends Gtk.Widget {
    constructor(topic) {
        super({valign: Gtk.Align.CENTER, accessible_role: Gtk.AccessibleRole.PRESENTATION});
        this._path = Gsk.Path.parse(LINES[topic]);
        this._stroke = new Gsk.Stroke(2);
        this._stroke.set_line_cap(Gsk.LineCap.ROUND);
        this._stroke.set_line_join(Gsk.LineJoin.ROUND);
    }

    vfunc_measure() {
        return [SIZE, SIZE, -1, -1];
    }

    vfunc_snapshot(snapshot) {
        const size = Math.min(this.get_width(), this.get_height());
        snapshot.translate(new Graphene.Point({x: (this.get_width() - size) / 2, y: (this.get_height() - size) / 2}));
        snapshot.scale(size / 24, size / 24);
        snapshot.append_stroke(this._path, this._stroke, this.get_color());
    }
});
