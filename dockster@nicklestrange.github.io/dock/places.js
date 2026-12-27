// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where things are, in the menus of what is on the dock or the desktop: "Show On", for the displays and workspaces it
// shows on (shared/layout.js), and taking it off. None of it while the dock is locked.

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_, N_} from '../shared/language.js';
import {AREAS, canFlyOut, IN_FLY_OUT, isPinnedKey, togglePlace} from '../shared/layout.js';
import {takeOff} from './contents.js';
import {subMenu} from './reading.js';

const TYPE = 'a(sasai)';
const [DISPLAYS, WORKSPACES] = [0, 1];

export const workspaceCount = () => global.workspace_manager.n_workspaces;

/** The displays with a dock, as they are named, if there is more than one. */
function dockDisplays(docks) {
    return docks.all.length > 1 ? docks.connected.filter(({index}) => docks.on(index)) : [];
}

const AREA_NAMES = {left: [N_('Left'), N_('Top')], centre: [N_('Middle'), N_('Middle')],
    right: [N_('Right'), N_('Bottom')],
    [IN_FLY_OUT]: [N_('In the Fly-Out'), N_('In the Fly-Out')]};

/** Which area of the taskbar it is in. Apps stay together, but for those dragged elsewhere. */
function addAreas(menu, {docks, monitorIndex, settings}, key) {
    const dock = docks.on(monitorIndex);
    if (dock && !dock.isTaskbar && canFlyOut(key) && !settings.get_boolean('locked')) {
        const inside = dock.arrangement.areaOf(key) === IN_FLY_OUT;
        menu.addAction(inside ? _('Take Out of the Fly-Out') : _('Keep in the Fly-Out'),
            () => dock.arrangement.setArea(key, inside ? AREAS[1] : IN_FLY_OUT));
        return;
    }
    if (!dock?.isTaskbar || settings.get_boolean('locked') || isPinnedKey(key))
        return;
    const list = subMenu(_('Place on the Taskbar'));
    for (const area of canFlyOut(key) ? [...AREAS, IN_FLY_OUT] : AREAS) {
        const item = list.menu.addAction(_(AREA_NAMES[area][dock.vertical ? 1 : 0]),
            () => dock.arrangement.setArea(key, area));
        item.setOrnament(dock.arrangement.areaOf(key) === area ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
    }
    menu.addMenuItem(list);
}

/** Adds the lists to a menu, for what has this key. Nothing to choose from, no list. */
export function addPlaces(menu, dock, key) {
    if (!dock.isDesktop)
        addAreas(menu, dock, key);
    const displays = dockDisplays(dock.docks), count = workspaceCount();
    if (dock.isDesktop || dock.settings.get_boolean('locked') || !displays.length && count < 2)
        return;
    const list = subMenu(_('Show On'));
    const {settings} = dock;
    const read = () => settings.get_value('item-places').deepUnpack();
    const syncs = [];
    const add = (label, part, value, all) => {
        const item = new PopupMenu.PopupMenuItem(label);
        // The menu stays open: there may be more to choose.
        item.activate = () => {
            settings.set_value('item-places', new GLib.Variant(TYPE, togglePlace(read(), key, part, value, all)));
            syncs.forEach(sync => sync());
        };
        syncs.push(() => {
            const chosen = read().find(([k]) => k === key)?.[part + 1] ?? [];
            item.setOrnament(!chosen.length || chosen.includes(value)
                ? PopupMenu.Ornament.CHECK
                : PopupMenu.Ornament.NONE);
        });
        list.menu.addMenuItem(item);
    };
    if (displays.length) {
        list.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Displays')));
        displays.forEach(({name, connector}) => add(name, DISPLAYS, connector, displays.map(d => d.connector)));
    }
    if (count > 1) {
        const all = Array.from({length: count}, (_v, i) => i);
        list.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Workspaces')));
        all.forEach(i => add(Meta.prefs_get_workspace_name(i), WORKSPACES, i, all));
    }
    syncs.forEach(sync => sync());
    menu.addMenuItem(list);
}

/** Adds how to take an item off the dock; or off the desktop, also back to the dock. */
export function addRemoval(menu, {dock, placeKey}) {
    if (dock.settings.get_boolean('locked'))
        return;
    if (!dock.isDesktop) {
        menu.addAction(_('Remove from Dock'), () => takeOff(dock.settings, placeKey));
        return;
    }
    const {desktop} = dock.docks;
    menu.addAction(_('Put Back on the Dock'), () => desktop.putBack(placeKey));
    menu.addAction(_('Remove from Desktop'), () => desktop.remove(placeKey));
}
