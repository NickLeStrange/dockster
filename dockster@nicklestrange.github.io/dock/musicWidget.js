// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is playing, on the dock: the cover, with or without the title beside it, in one of its looks (musicPicture.js).
// A click opens the rest (musicBubble.js).

import GObject from 'gi://GObject';

import {_} from '../shared/language.js';
import {ownId} from '../shared/ownLooks.js';
import {MusicBubble} from './musicBubble.js';
import {musicPicture, songData} from './musicPicture.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';

export const MusicWidget = GObject.registerClass(
class MusicWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.settings.connectObject('changed::music-shows', () => this.refresh(),
            'changed::music-sound', () => this.refresh(), 'changed::music-sound-look', () => this.refresh(), this);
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
        return {dock: 'music-look', desktop: 'desktop-music-look'};
    }

    lookData() {
        const {player} = this;
        return player
            ? songData(this.dock.docks, player.title || player.app.get_name(), player.artist)
            : songData(this.dock.docks, _('Nothing is playing'));
    }

    /** Whether the user wants to see the title, and there is one. */
    get _hasTitle() {
        return Boolean(this.player) && !this.dock.vertical && this.settings.get_string('music-shows') === 'cover-title';
    }

    /** There may be no room for it (fit.js). */
    get showsTitle() {
        return this._hasTitle && !this.dock.fit?.isTight;
    }

    /** Only the cover, if there is no more to show; one the user made is as wide as it is. */
    get aspect() {
        return this.showsTitle || ownId(this.look.name) ? super.aspect : 1;
    }

    /** px of the stage that the title takes on the dock, or would */
    get titleRoom() {
        if (!this._hasTitle || !this.visible)
            return 0;
        const {superWidgets} = this.dock.docks, whole = superWidgets.lookFor(this, true);
        const more = whole ? whole.aspect - superWidgets.lookFor(this, false).aspect
            : ownId(this.look.name) ? 0 : super.aspect - 1;
        return Math.max(0, more) * this.shownSize * scaleFactor();
    }

    _makeDrawn(size, width, {looks, name, clock}, onDesktop) {
        return musicPicture(this.dock.docks, size, width, {
            look: looks.get(name),
            name,
            data: this.lookData(onDesktop),
            ink: this.ink,
            clock,
        });
    }

    /** Another song, or none, or it paused. */
    sync() {
        super.sync();
        const {player} = this;
        const shown = player ? [player.name, player.title, player.artist, player.cover, player.playing].join('\n') : '';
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
