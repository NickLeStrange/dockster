// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pet's button: it says how the pet feels, and a click shows more (petPanel.js).

import GObject from 'gi://GObject';

import {_, N_} from '../shared/language.js';
import {MOODS, PetBubble} from './petPanel.js';
import {DockWidget} from './widget.js';

const CHORES = [
    ['food', N_('Fill the Food Bowl')], ['water', N_('Fill the Water Bowl')], ['litter', N_('Clean the Litter Box')],
];

export const PetWidget = GObject.registerClass(
class PetWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.refresh();
        this._unlisten = this._pets.listen(() => this.syncLabel());
    }

    get _pets() {
        return this.dock.docks.pets;
    }

    get labelText() {
        const {name, isInBed, mind} = this._pets;
        return _('{name}: {mood}', {name, mood: isInBed ? _('In bed') : _(MOODS[mind.mood])});
    }

    get lookKeys() {
        return {dock: 'pet-look', desktop: 'desktop-card-look'};
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new PetBubble(this, this._pets);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        const {_pets: pets} = this;
        menu.addAction(_('Call'), () => pets.call());
        if (!pets.isInBed)
            menu.addAction(_('Go to Bed'), () => (pets.isInBed = true));
        CHORES.filter(([kind]) => pets.care?.has(kind) && pets.mind.needsTending(kind))
            .forEach(([kind, text]) => menu.addAction(_(text), () => pets.care.tend(kind)));
    }

    stop() {
        this._unlisten?.();
        this._unlisten = null;
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
