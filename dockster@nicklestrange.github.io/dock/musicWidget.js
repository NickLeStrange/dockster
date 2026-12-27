// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is playing, on the dock: the cover, with or without the title beside it. A click opens the rest
// (musicBubble.js).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {cssColour} from '../shared/colours.js';
import {_} from '../shared/language.js';
import {coverPicture, MusicBubble} from './musicBubble.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';

const WITH_TITLE = 3.6; // how wide it is then, for its height
const COVER = 0.92; // of its height
const GAP = 0.16;

export const MusicWidget = GObject.registerClass(
class MusicWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.settings.connectObject('changed::music-shows', () => this.refresh(), this);
        this.refresh();
    }

    get player() {
        return this.dock.docks.players.current;
    }

    get labelText() {
        const {player} = this;
        return player
            ? [player.title, player.artist].filter(Boolean).join(' – ') || player.app.get_name()
            : _('Nothing is playing');
    }

    get lookKeys() {
        return {desktop: 'desktop-card-look'};
    }

    get cardText() {
        return {name: _('Music'), detail: this.labelText};
    }

    get aspect() {
        return this.player && this.settings.get_string('music-shows') === 'cover-title' ? WITH_TITLE : 1;
    }

    makeFace(size, width) {
        const px = size * scaleFactor();
        const cover = coverPicture(this.player, Math.round(size * COVER));
        cover.set({x_expand: width === 1, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        const face = new St.BoxLayout({
            width: px * width,
            height: px,
            style: `spacing: ${Math.round(size * GAP)}px; color: ${cssColour(this.ink)};`,
        });
        face.add_child(cover);
        if (width > 1)
            face.add_child(this._makeText(size));
        return face;
    }

    _makeText(size) {
        const {title, artist} = this.player;
        const box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        const add = (text, height, opacity) => {
            const label = new St.Label({text, opacity, style: `font-size: ${Math.round(size * height)}px;`});
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            box.add_child(label);
        };
        add(title || this.player.app.get_name(), 0.3, 255);
        if (artist)
            add(artist, 0.25, 180);
        return box;
    }

    /** Another song, or none, or it paused. */
    sync() {
        super.sync();
        const {player} = this;
        const shown = player ? [player.name, player.title, player.artist, player.cover].join('\n') : '';
        if (this._shown !== shown) {
            const isFirst = this._shown === undefined;
            this._shown = shown;
            if (!isFirst) {
                this.refresh();
                this.dock.placement.queueUpdate?.(); // it may be wider now
            }
        }
        this._bubble?.sync();
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new MusicBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        const {player} = this;
        if (!player)
            return;
        menu.addAction(player.playing ? _('Pause') : _('Play'), () => player.playPause());
        if (player.canGoNext)
            menu.addAction(_('Next Song'), () => player.next());
        if (player.canGoPrevious)
            menu.addAction(_('Previous Song'), () => player.previous());
    }

    stop() {
        this.settings.disconnectObject(this);
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
