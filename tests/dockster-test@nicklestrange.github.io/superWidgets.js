// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-widgets" (extension.js): every widget in the look of a super theme, by itself, or as the user chose
// for one; and the fly-outs in its style.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {App} from './background.js';
import {hand} from './desktop.js';

const WIDGETS = ['start-menu', 'workspaces', 'notes', 'mindmaps', 'clipboard', 'passwords', 'screenshot', 'magnifier',
    'startup', 'pet', 'notifications', 'tray', 'weather', 'analog-clock', 'calendar', 'trash', 'music'];

export async function superWidgetChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock;
    const mouse = hand(sleep), find = key => dock.widgets.find(widget => widget.key === `show-${key}`);
    const choose = map => s.set_value('super-widgets', new GLib.Variant('a{ss}', map));
    s.set_string('hide-mode', 'fixed');
    s.set_int('icon-size', 36);
    WIDGETS.forEach(key => s.set_boolean(`show-${key}`, true));
    await mouse.move(m.x + 800, m.y + 300);
    await waitFor(() => dock.widgets.length >= WIDGETS.length, 4000);
    await sleep(700);
    check('without a super theme widgets have their ordinary looks', WIDGETS.every(key => !find(key).superLook));

    s.set_boolean('super-themes', true);
    const signs = key => key === 'workspaces' ? find(key)._marks.get_children() : find(key).image.pictures;
    const shown = key => signs(key).length > 0 && signs(key).every(sign => sign._look);
    check('with one, each has the theme’s', await waitFor(() => WIDGETS.every(shown), 25000),
        WIDGETS.filter(key => !shown(key)).join());
    await sleep(1200);
    await test._shot('super-widgets');
    check('the bell shows that something waits', signs('notifications')[0]._look._shown.has('waiting') ===
        find('notifications').lookData().waiting);
    check('the calendar says which day it is', signs('calendar')[0]._look._fields.day === `${new Date().getDate()}`,
        signs('calendar')[0]._look._fields.day);
    check('the clock’s hands point to the time', signs('analog-clock')[0]._look._byField.length === 3);
    const wide = dock.zoomItems.filter(item => item.slot).map(item => item.get_transformed_extents());
    check('nothing is over anything else', wide.every((box, i) => !i ||
        box.get_x() >= wide[i - 1].get_x() + wide[i - 1].get_width() - 1));

    new Gio.Settings({schema_id: 'org.gnome.mutter'}).set_boolean('dynamic-workspaces', false);
    new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'}).set_int('num-workspaces', 6);
    const {workspace_manager: manager} = global;
    for (let i = 0; i < 50 && manager.n_workspaces < 6; i++) // GNOME takes its time
        await sleep(100);
    await sleep(600);
    const spaces = find('workspaces');
    check('the slot of the workspaces is as wide as they are', signs('workspaces').length === 6 &&
        spaces.width > signs('workspaces').length * signs('workspaces')[0].width, `${spaces.width}, ${signs('workspaces').length} of ${manager.n_workspaces}`);

    // ---- The user's choice for one ----
    choose({'notes-look': 'own'});
    await sleep(500);
    check('one can keep its ordinary look', !find('notes').superLook && find('trash').superLook);
    choose({'notes-look': 'teahouse', 'digital-clock-look': 'own'});
    check('or have another theme’s', await waitFor(() => find('notes').superLook?.theme.name === 'Tea House' &&
        shown('notes'), 8000) && find('trash').superLook.theme.name === 'Gravelight');
    s.set_boolean('show-digital-clock', true);
    await sleep(700);
    check('a clock with its own look stands in a widget’s slot', find('digital-clock').filling.opacity === 255);
    s.set_boolean('show-digital-clock', false);
    choose({'*': 'own'});
    await sleep(500);
    check('or all keep theirs', WIDGETS.every(key => !find(key).superLook));
    choose({});
    await sleep(500);
    check('and back', await waitFor(() => WIDGETS.every(shown), 8000));

    // ---- Other looks of a theme ----
    const idOf = key => find(key).superLook?.element.id;
    s.set_boolean('show-digital-clock', true);
    s.set_boolean('show-cpu', true);
    s.set_boolean('show-background-apps', true);
    await sleep(2000); // (apps need something to report to)
    const apps = await Promise.all(['Chat', 'Cloud', 'Mail'].map(title => new App(title).start()));
    const looks = {'notes': 'cat', 'trash': 'monster', 'workspaces': 'paws', 'calendar': 'cake', 'weather': 'snowglobe',
        'digital-clock': 'flip', 'meter': 'battery', 'background-apps': 'lanterns', 'analog-clock': 'owl', 'music': 'record', 'start-menu': 'gem'};
    choose(Object.fromEntries(Object.entries(looks).map(([key, look]) => [`${key}-look`, `/${look}`])));
    const cells = () => find('background-apps').cells.map(cell => cell.get_first_child());
    const wears = () => Object.entries(looks).filter(([key, look]) => idOf(key === 'meter' ? 'cpu' : key) !== `${key}/${look}`).map(([key]) => key);
    const drawn = () => ['notes', 'trash', 'workspaces', 'calendar', 'weather', 'digital-clock', 'cpu', 'analog-clock', 'music'].every(shown);
    check('each can have another of the theme’s looks', await waitFor(() => !wears().length && drawn(), 20000), wears().join());
    check('an app in the background has one of its own', await waitFor(() => cells().length === 3 && cells().every(sign => sign._look), 8000),
        cells().length);
    check('a meter with another look is no orb any more', find('cpu').visible && find('cpu').filling.opacity === 255);
    check('a meter shows how busy it is', signs('cpu')[0]._look._shown.has('over-0') === find('cpu').value.fraction > 0);
    check('a clock what time it is', /^\d+$/.test(signs('digital-clock')[0]._look._fields.minutes));
    await sleep(900);
    await test._shot('super-other-looks');
    choose({'notes-look': 'teahouse/cat', 'trash-look': 'lagoon/nothing', 'background-apps-look': '/jar'});
    check('also in another theme, and one that isn’t there is as the usual', await waitFor(() => idOf('notes') === 'notes/cat' &&
        find('notes').superLook.theme.name === 'Tea House' && shown('notes') && shown('trash'), 12000) && !idOf('trash'));
    check('or one for all apps', await waitFor(() => cells().length === 1 && cells()[0]._look?.get_n_children() > 1, 8000));
    await sleep(600);
    await test._shot('super-jar');
    choose({'notes-look': '/toast'});
    s.set_string('super-theme', 'lagoon');
    check('it goes along when the dock wears another', await waitFor(() => find('notes').superLook?.theme.name === 'Lagoon' &&
        idOf('notes') === 'notes/toast' && shown('notes'), 25000));
    s.set_string('super-theme', 'gravelight');
    apps.forEach(app => app.quit());
    ['digital-clock', 'cpu', 'background-apps'].forEach(key => s.set_boolean(`show-${key}`, false));
    choose({});
    check('and has the usual one again', await waitFor(() => WIDGETS.every(key => shown(key) && !idOf(key)), 25000));
    await sleep(600);

    // ---- The user's own logo, and a style for all widgets ----
    const startLook = () => signs('start-menu')[0]._look, startShows = () => [...startLook()._shown].join();
    check('the start menu has the theme’s own sign', startShows() === 'no-logo', startShows());
    s.set_string('start-menu-icon', 'logo:ubuntu');
    check('or the logo the user chose', await waitFor(() => shown('start-menu') && startShows() === 'logo' &&
        startLook()._fields.logo.to_string().endsWith('ubuntu.svg'), 5000), startShows());
    await sleep(400);
    await test._shot('super-logo');
    s.reset('start-menu-icon');
    check('and its own again', await waitFor(() => shown('start-menu') && startShows() === 'no-logo', 5000));
    s.set_string('super-theme', 'afterglow');
    choose({'*': '/tiles', 'notes-look': '/colour', 'trash-look': '/'});
    check('one style is for all widgets, but for those that have another', await waitFor(() => WIDGETS.every(shown) &&
        idOf('passwords') === 'passwords/tiles' && idOf('notes') === 'notes/colour' && !idOf('trash') &&
        find('trash').superLook.theme.name === 'Afterglow', 25000), `${idOf('passwords')} ${idOf('notes')} ${idOf('trash')}`);
    await sleep(600);
    await test._shot('super-styles');
    s.set_string('super-theme', 'gravelight');
    check('a theme without that style has its usual looks', await waitFor(() => find('pet').superLook?.theme.name === 'Gravelight' &&
        WIDGETS.every(shown) && !idOf('pet'), 25000));
    choose({});
    await sleep(600);

    // ---- Fly-outs ----
    const dressed = bubble => bubble?.skin?._frame?._look && bubble.skin._frame.get_children().some(on => on.constructor.name === 'SuperLook');
    for (const key of ['calendar', 'weather', 'start-menu', 'notifications']) {
        const widget = find(key);
        widget.activate();
        await sleep(900);
        const bubble = widget.bubble ?? widget._bubble ?? widget.menu;
        check(`${key}: its fly-out is in the theme’s style`, await waitFor(() => dressed(bubble), 6000));
        check(`${key}: what is in it has the theme’s colour`, bubble?.actor.has_style_class_name('dockster-super-panel'));
        await test._shot(`super-fly-${key}`);
        bubble?.close();
        await sleep(400);
    }
    const trash = find('trash');
    trash.openMenu();
    await sleep(700);
    await test._shot('super-menu');
    const menu = dock.menuManager.activeMenu;
    check('a menu too', dressed(menu) || Boolean(menu?.skin?._frame?._look));
    const label = menu?.box.get_first_child()?.label ?? menu?._getMenuItems?.()[0]?.label;
    const {red, green, blue} = label.get_theme_node().get_foreground_color();
    check('its words are readable', red > 180 && green > 170 && blue > 130, [red, green, blue].join());
    menu.close();
    await sleep(300);
    s.set_int('panels-transparency', 0);
    s.set_boolean('panels-blur', true);
    await sleep(300);
    find('calendar').activate();
    await sleep(700);
    check('Blur my Shell can blur behind it', find('calendar').bubble.skin.wantsBlur);
    find('calendar').bubble.close();
    await sleep(500);

    // ---- Off, but one was chosen ----
    s.set_boolean('super-themes', false);
    choose({'trash-look': 'gravelight'});
    check('without one, a widget can still have a super theme’s look', await waitFor(() => find('trash').superLook &&
        shown('trash'), 8000) && !find('notes').superLook);
    await sleep(500);
    await test._shot('super-one');
    choose({});
    await sleep(500);
    check('off, all have their ordinary looks', WIDGETS.every(key => !find(key).superLook));
    check('and the fly-outs GNOME’s', !docks.superPanels.look && !docks.superPanels._sheet &&
        !St.ThemeContext.get_for_stage(global.stage).get_theme().get_custom_stylesheets()
            .some(file => file.get_path()?.includes('/panel-')));

    // ---- At login: the theme is already on as Dockster starts ----
    s.set_boolean('super-themes', true);
    await sleep(500);
    const extensions = Main.extensionManager, UUID = 'dockster@nicklestrange.github.io';
    extensions.disableExtension(UUID);
    await waitFor(() => !extensions.lookup(UUID).stateObj._docks, 5000);
    extensions.enableExtension(UUID);
    await waitFor(() => extensions.lookup(UUID).stateObj._docks?.all.length, 8000);
    const again = extensions.lookup(UUID).stateObj._docks, [fresh] = again.all;
    const signsOf = widget => widget.key === 'show-workspaces' ? widget._marks.get_children() : widget.image?.pictures ?? [];
    const plain = () => WIDGETS.filter(key => {
        const widget = fresh.widgets.find(one => one.key === `show-${key}`);
        return !widget || !signsOf(widget).length || !signsOf(widget).every(sign => sign._look);
    });
    check('after a new start all widgets wear it at once', await waitFor(() => !plain().length, 8000), plain().join());
    check('and fly-outs do', again.superPanels.look && again.superPanels._sheet);
    await test._shot('super-login');
}
