// SPDX-License-Identifier: GPL-2.0-or-later
//
// In an app's menu (menu.js): a browser's open tabs.

import Pango from 'gi://Pango';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {setBrowserAccess} from '../shared/accessibility.js';
import {isBrowser} from './browserTabs.js';
import {confirm} from './confirm.js';

/** Its tabs, once they are known; or, with that turned off, how to turn it on. */
export function tabsProvider(ctx) {
    const {app, dock, windows} = ctx;
    if (!isBrowser(app))
        return;
    if (!dock.settings.get_boolean('browser-tabs')) {
        ctx.addAction('Show Open Tabs Here…', () => offerTabs(app, dock.settings));
        return;
    }
    if (!windows.length)
        return;
    const list = new PopupMenu.PopupSubMenuMenuItem('Open Tabs');
    list.visible = false;
    ctx.addItem(list);
    let closed = false;
    list.connect('destroy', () => (closed = true));
    dock.browserTabs.of(windows).then(found => {
        if (closed)
            return;
        const known = found.filter(({tabs}) => tabs.length);
        list.visible = true;
        if (known.length && known.every(({tabs}) => tabs[0].activate)) {
            fillTabs(list, known, ctx.close);
            return;
        }
        list.label.text = known.length ? `${app.get_name()} doesn’t let other apps switch its tabs`
            : `Restart ${app.get_name()} to see its tabs here`;
        list.setSensitive(false);
    }).catch(e => {
        if (!closed)
            console.warn(`dockster: can't list tabs: ${e.message}`);
    });
}

function fillTabs(list, known, close) {
    list.label.text = `Open Tabs (${known.reduce((sum, {tabs}) => sum + tabs.length, 0)})`;
    known.forEach(({window, tabs}, i) => {
        if (known.length > 1)
            list.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(`Window ${i + 1}`));
        for (const tab of tabs) {
            const item = list.menu.addAction(tab.title, () => {
                close();
                Main.activateWindow(window);
                tab.activate();
            });
            item.label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            item.setOrnament(tab.selected ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
        }
    });
    list.menu.actor.add_style_class_name('dockster-tabs');
    list.menu._needsScrollbar = () => true; // GNOME only scrolls in menus with a height of their own
}

function offerTabs(app, settings) {
    const name = app.get_name();
    confirm({
        title: 'Show open tabs in the menu?',
        description: `Right-click ${name} on the dock to see its open tabs, and click one to go straight to it.\n\n` +
            'Browsers only share their tabs through GNOME’s accessibility support, so this turns that on. ' +
            'It may make some apps use a little more power. Nothing leaves your computer, and you can turn it off in Dockster’s settings.\n\n' +
            `Close ${name} and open it again afterwards.`,
        label: 'Turn On',
        action: () => {
            setBrowserAccess(settings, 'browser-tabs', true);
            Main.notify('Open tabs are on', `Close ${name} and open it again to see its tabs in the dock’s menu.`);
        },
    });
}
