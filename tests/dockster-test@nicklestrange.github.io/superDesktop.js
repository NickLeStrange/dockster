// SPDX-License-Identifier: GPL-2.0-or-later
//
// The parts "super-desktop" and "super-desktop-back" (extension.js): a super theme draws GNOME's top bar, and its menus,
// dialogs and messages have its colours; all of it is as GNOME had it once that is off, whatever was open.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Modal from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

const THEMES = ['gravelight', 'teahouse', 'lagoon', 'moongarden', 'azure-vista', 'sea-glass', 'skyline-seven',
    'afterglow'];
const all = actor => [actor, ...actor.get_children().flatMap(all)];
const groundOf = actor => {
    const {red, green, blue} = actor.get_theme_node().get_background_color();
    return [red, green, blue];
};
/** What is written, as it is seen on this ground */
const seenOn = (actor, ground) => {
    const {red, green, blue, alpha} = actor.get_theme_node().get_foreground_color();
    const part = alpha / 255 * actor.get_paint_opacity() / 255;
    return [red, green, blue].map((c, i) => c * part + ground[i] * (1 - part));
};
const iconsOf = actor => actor.get_children().flatMap(one => [one, ...iconsOf(one)])
    .filter(one => one instanceof St.Icon && one.has_style_class_name('system-status-icon'));
const inkOf = actor => {
    const {red, green, blue} = actor.get_theme_node().get_foreground_color();
    return [red, green, blue];
};
const shine = ([r, g, b]) => [r, g, b].map(c => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(shine(a), shine(b)) + 0.05) / (Math.min(shine(a), shine(b)) + 0.05);

export async function superDesktopChecks(test, dock, win, {sleep, waitFor}, part) {
    const check = (...args) => test._check(...args), s = dock.settings, {skin, docks} = dock;
    const {panel, layoutManager: {panelBox}} = Main, {quickSettings, dateMenu} = panel.statusArea;
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    s.set_string('top-bar', 'shown');
    await sleep(600);
    // Ubuntu's sheet says this
    const ubuntu = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_tmp_dir(), 'ubuntu-icons.css']));
    ubuntu.replace_contents('#panel .system-status-icon { color: #f2f2f2 !important; }', null, false, Gio.FileCreateFlags.NONE, null);
    St.ThemeContext.get_for_stage(global.stage).get_theme().load_stylesheet(ubuntu);
    const asEver = () => JSON.stringify({height: panel.height, style: panel.get_style(), classes: panel.get_style_class_name(),
        ground: groundOf(panel), ink: inkOf(dateMenu), children: panelBox.get_children().length, sheet: Main.getThemeStylesheet(),
        menus: [quickSettings, dateMenu].map(({menu}) => [menu.box.get_style(), menu.box.get_style_class_name(),
            groundOf(menu.box), menu.box.get_parent() === menu._boxPointer.bin]), area: Main.layoutManager.getWorkAreaForMonitor(0).y});
    const before = asEver();
    const wear = async theme => {
        s.set_string('super-theme', theme);
        s.set_boolean('super-themes', true);
        await waitFor(() => skin.on && skin.name === theme && !skin.pictures.isBusy && dock.opacity === 255, 60000);
        await sleep(700);
    };
    const bar = () => panelBox.get_children().find(({name}) => name === 'docksterSuperTop');
    win.unmaximize();
    const windows = global.get_window_actors().map(({meta_window: one}) => one);
    windows.forEach(one => one.minimize());

    const looks = async theme => {
        await wear(theme);
        const style = skin.theme.panelStyle(), top = skin.theme.topBarStyle();
        check(`${theme}: it draws the top bar`, bar()?.get_children().length > 1 && panel.height === top.height,
            `${bar()?.get_children().length} ${panel.height}`);
        check(`${theme}: windows leave as much room for it`, Main.layoutManager.getWorkAreaForMonitor(0).y === top.height);
        check(`${theme}: what is written on it is in its ink`, `${inkOf(dateMenu)}` === `${top.ink}`, `${inkOf(dateMenu)}`);
        const odd = iconsOf(Main.panel).filter(icon => `${inkOf(icon)}` !== `${icon.has_style_class_name('privacy-indicator') ? [255, 120, 0] : top.ink}`);
        check(`${theme}: so are its icons, also where GNOME has a colour for them`, iconsOf(Main.panel).length > 5 && !odd.length, `${odd.map(inkOf)}`);
        for (const [name, {menu}] of Object.entries({quickSettings, dateMenu})) {
            menu.open();
            await sleep(900);
            const pairs = all(menu.box).filter(on => on.mapped && on instanceof St.Label && on.text).map(on => {
                let under = on;
                while (under !== menu.box && under.get_theme_node().get_background_color().alpha < 200)
                    under = under.get_parent();
                const ground = under === menu.box ? style.colour : groundOf(under);
                return [on.text, contrast(seenOn(on, ground), ground).toFixed(1)];
            });
            const poor = pairs.filter(([, much]) => much < 3);
            check(`${theme}: ${name} can be read`, pairs.length > 1 && !poor.length, `${pairs.length}: ${poor.slice(0, 8).join(' | ')}`);
            check(`${theme}: ${name} has its frame`, all(menu._boxPointer.bin).some(on => on.constructor.name === 'PanelFrame'));
            await test._shot(`desktop-${theme}-${name}`);
            menu.close();
            await sleep(500);
        }
        const source = MessageTray.getSystemSource();
        Main.messageTray.bannerBlocked = false;
        source.addNotification(new MessageTray.Notification({source, title: 'A message', body: 'Written in the colours of the theme',
            urgency: MessageTray.Urgency.CRITICAL}));
        const dialog = new Modal.ModalDialog({destroyOnClose: true});
        dialog.contentLayout.add_child(new St.Label({text: 'Is this dialog in the style of the theme?'}));
        dialog.setButtons([{label: 'No', action: () => dialog.close()}, {label: 'Yes', default: true, action: () => dialog.close()}]);
        dialog.open();
        await sleep(1200);
        await test._shot(`desktop-${theme}-dialog`);
        check(`${theme}: a dialog has its frame`, all(dialog).some(on => on.constructor.name === 'PanelFrame'));
        dialog.close();
        Main.messageTray.bannerBlocked = true;
        source.notifications.forEach(one => one.destroy());
        await sleep(700);
        Main.overview.show();
        await sleep(1200);
        await test._shot(`desktop-${theme}-overview`);
        // As with Blur my Shell: the wallpaper is behind it all
        const {overviewGroup, uiGroup} = Main.layoutManager, overview = overviewGroup.get_children()
            .find(one => one.name === 'overview');
        const wallpaper = new St.Widget({width: global.stage.width, height: global.stage.height,
            style: 'background-gradient-direction: vertical; background-gradient-start: #f09040; background-gradient-end: #101c30;'});
        overviewGroup.insert_child_at_index(wallpaper, 0);
        uiGroup.add_style_class_name('blurred-overview');
        Main.overview.showApps();
        await sleep(1200);
        const veil = overview.get_theme_node().get_background_color();
        const worst = [0, 255].map(grey => ['red', 'green', 'blue'].map(c =>
            Math.round(veil[c] * veil.alpha / 255 + grey * (1 - veil.alpha / 255))));
        const least = Math.min(...worst.map(ground => contrast(inkOf(overview), ground)));
        check(`${theme}: over a blurred wallpaper, the overview is its glass`, veil.alpha >= 0.6 * 255 - 1 &&
            overview.width === global.stage.width && overview.height === global.stage.height, `${veil.alpha} ${overview.width}`);
        check(`${theme}: and names can be read, whatever the wallpaper`, least >= 4.4, `${least}`);
        await test._shot(`desktop-${theme}-blurred`);
        uiGroup.remove_style_class_name('blurred-overview');
        wallpaper.destroy();
        Main.overview.hide();
        await sleep(800);
    };

    if (part === 'super-desktop') {
        for (const theme of THEMES)
            await looks(theme);
        return;
    }
    await wear('gravelight');

    // What hangs down makes room
    win.unminimize();
    win.move_resize_frame(true, 500, 400, 500, 300);
    await sleep(800);
    const hanging = () => bar().get_children()[0]._shown.has('raised');
    check('nothing is in the way: what hangs from it shows', hanging());
    win.maximize();
    await waitFor(() => !hanging(), 3000);
    check('over a maximised window it doesn’t hang down', !hanging());
    await test._shot('desktop-maximised');
    win.unmaximize();
    await waitFor(hanging, 3000);
    check('and it is back after that', hanging());

    // The switches, and back
    s.set_boolean('super-top-bar', false);
    await sleep(300);
    check('without the top bar, GNOME’s menus stay dressed', !bar() && Main.getThemeStylesheet() && panel.get_style() === null);
    s.set_boolean('super-top-bar', true);
    s.set_boolean('super-gnome', false);
    await sleep(500);
    check('and the other way round', bar() && !Main.getThemeStylesheet());
    s.set_boolean('super-gnome', true);
    await sleep(500);
    s.set_boolean('super-desktop', false);
    await sleep(600);
    check('both off: all is as GNOME had it', asEver() === before, `${before}\n${asEver()}`);
    s.set_boolean('super-desktop', true);
    await sleep(600);
    quickSettings.menu.open();
    await sleep(500);
    s.set_boolean('super-themes', false);
    await sleep(1500);
    quickSettings.menu.close();
    await sleep(500);
    check('the theme taken off while a menu is open: the same', asEver() === before, `${before}\n${asEver()}`);

    // Another theme of GNOME Shell's, such as the User Themes extension has; and GNOME's light look
    const own = `${GLib.get_user_cache_dir()}/own.css`;
    GLib.file_set_contents(own, '.modal-dialog { background-color: #303034; spacing: 7px; }');
    Main.setThemeStylesheet(own);
    Main.loadTheme();
    await wear('lagoon');
    const sheet = () => new TextDecoder().decode(Main.getThemeStylesheet().load_contents(null)[1]);
    check('the user’s own theme is coloured too', Main.getThemeStylesheet().get_path() !== own && /spacing: 7px/.test(sheet()));
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}), scheme = desktop.get_string('color-scheme');
    desktop.set_string('color-scheme', 'prefer-light');
    await sleep(800);
    const {red, green, blue} = dateMenu.menu.box.get_theme_node().get_foreground_color();
    check('GNOME light: the theme’s colours all the same', `${[red, green, blue]}` === `${skin.theme.panelStyle().ink}`, `${[red, green, blue]}`);
    desktop.set_string('color-scheme', scheme);
    await sleep(500);
    s.set_boolean('super-themes', false);
    await sleep(800);
    check('and that theme is back after it', Main.getThemeStylesheet()?.get_path() === own);
    Main.setThemeStylesheet(null);
    Main.loadTheme();
    await sleep(300);
    await wear('gravelight');
    docks.superGnome._dropSheet();
    const plain = GLib.get_monotonic_time();
    Main.loadTheme();
    const usual = GLib.get_monotonic_time() - plain; // as when it turns dark
    const since = GLib.get_monotonic_time();
    docks.superGnome.sync();
    const ours = GLib.get_monotonic_time() - since;
    check('colouring GNOME takes little longer than its own themes do', ours < usual * 2 + 60000, `${ours} ${usual}`);
    s.set_string('top-bar', 'never');
    await sleep(500);
    check('a bar nobody sees isn’t drawn', !bar());
    s.set_string('top-bar', 'shown');
    await sleep(500);
    docks.superGnome.queue();
    Main.extensionManager.disableExtension('dockster@nicklestrange.github.io');
    await sleep(1000);
    check('Dockster off: all is as GNOME had it', asEver() === before, `${before}\n${asEver()}`);
    check('and nothing is left over the windows', !Main.uiGroup.get_children().some(({name}) => name?.startsWith('dockster')));
    Main.extensionManager.enableExtension('dockster@nicklestrange.github.io');
    await sleep(1500);
}
