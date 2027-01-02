// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a dock does when a setting changes. Several may change at once (restoring the defaults), so nothing here
// measures the dock or remakes its icons there and then: that is queued, and done once.

import {WIDGET_LOOKS, WIDGETS} from './widgets.js';

const place = dock => dock.placement.queueUpdate();
const contents = dock => dock.queueRedisplay();
const check = dock => dock.autohide.queueCheck();
const look = dock => dock.look.sync();
const marks = dock => dock.syncMarks();
const startMenu = dock => dock.widgetFor('show-start-menu')?.refresh();

const spacing = dock => {
    dock.syncSpacing();
    place(dock);
};

/** Settings that ask for the same, and what that is. */
const CHANGES = [
    [['position', 'dock-free', 'dock-upright'], dock => {
        dock.applyPosition();
        contents(dock); // the handle of a free one
    }],
    [['dock-places'], dock => dock.syncPlace()],
    [['dock-alignment'], place],
    [['locked'], contents],
    [['hide-mode', 'dodge-distance', 'hide-animation', 'corner-roundness'], place],
    [['over-fullscreen'], dock => dock.syncFullscreen()],
    [['radial-dock'], dock => dock.autohide.syncRadial()],
    [['icon-size'], dock => dock.resizeIcons()],
    [['fit-icons', 'shrink-icons'], place],
    [['icon-tint', 'icon-tint-colour'], dock => dock.syncTints()],
    [['icon-zoom', 'icon-zoom-size'], dock => {
        dock.syncZoomSetting();
        dock.resizeIcons();
    }],
    [['hover-effect'], dock => dock.hoverMotion.sync()],
    [['show-running', 'show-apps', 'show-apps-first', 'start-menu-replaces', 'isolate-displays', 'isolate-workspaces',
        'item-places', 'hidden-icons',
        'dock-order', 'dock-fly-out', 'taskbar-order', 'taskbar-places', 'taskbar-apps', 'taskbar-start',
        'taskbar-show-desktop', 'folders', 'show-drives',
        'app-groups', 'separators', 'separator-running', 'own-separators'], contents],
    [['show-apps-image'], dock => {
        dock.showApps.setIconSize(dock.iconSize);
        startMenu(dock);
    }],
    [['start-menu-icon'], startMenu],
    [['app-icons'], dock => {
        dock.appIcons.forEach(icon => icon.setIconSize(dock.iconSize));
        marks(dock); // their colours
    }],
    [['stack-windows'], dock => {
        contents(dock);
        marks(dock);
    }],
    [['stack-look', 'icon-motion'], marks],
    [['separator-style'], dock => dock.syncSeparators()],
    [['floating'], dock => {
        look(dock);
        place(dock);
    }],
    [['padding-top', 'padding-bottom', 'padding-left', 'padding-right', 'item-spacing', 'skinny-dock',
        'skinny-taskbar'], spacing],
    [['fly-out-look'], dock => dock.flyOut.refresh()],
    [['taskbar'], dock => {
        dock.syncTiles();
        dock.syncSpacing();
        contents(dock);
        check(dock);
    }],
    [['taskbar-titles', 'taskbar-title-width'], dock => {
        dock.syncZoomSetting();
        dock.syncTitles();
        dock.resizeIcons();
    }],
    [['taskbar-tiles', 'taskbar-tile-look'], dock => {
        dock.syncTiles();
        marks(dock);
    }],
    [['stretch'], dock => {
        dock.skin?.sync(); // its theme has to be ready for that
        check(dock);
    }],
    [['solid-when', 'solid-distance'], check],
    [['transparent', 'transparency', 'dock-colour', 'dock-accent', 'dock-fill', 'gradient-colours', 'gradient-angle',
        'border-width', 'border-colour',
        'solid-fill', 'solid-colour', 'solid-opacity'], look],
    [['show-progress'], dock => dock.syncProgress()],
    [['blur-my-shell'], dock => {
        dock.look.makeBackdrop();
        place(dock);
    }],
    [WIDGETS.map(([key]) => key), contents],
];
const ON_CHANGE = new Map(CHANGES.flatMap(([keys, change]) => keys.map(key => [key, change])));

export function settingChanged(dock, key) {
    if (ON_CHANGE.has(key))
        ON_CHANGE.get(key)(dock);
    else if (WIDGET_LOOKS.test(key))
        dock.refreshWidgets();
    else if (key.startsWith('indicator-'))
        marks(dock);
}
