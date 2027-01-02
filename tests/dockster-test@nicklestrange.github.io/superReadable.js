// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-readable" (extension.js): in every super theme, all that is written in the fly-outs stands out from
// what is behind it, and Dockster's own signs on the dock are in the theme's colour.

import St from 'gi://St';

import {hand} from './desktop.js';
import {madeUp} from './weather.js';

const WIDGETS = ['start-menu', 'notes', 'mindmaps', 'clipboard', 'passwords', 'trash', 'music', 'notifications', 'startup',
    'pet', 'weather', 'calendar', 'digital-clock'];
const LEAST = 2.6; // of contrast; what is only a hint is paler

const shade = ({red, green, blue}) => [red, green, blue].map(v => v / 255)
    .map(v => v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(shade(a), shade(b)) + 0.05) / (Math.min(shade(a), shade(b)) + 0.05);
const mix = (over, under) => Object.fromEntries(['red', 'green', 'blue'].map(key =>
    [key, Math.round((over[key] * over.alpha + under[key] * (255 - over.alpha)) / 255)]));

/** What is behind it, as far as styles say; panel: the colour of all */
function behind(actor, top, panel) {
    const layers = [];
    for (let at = actor; at && at !== top; at = at.get_parent()) {
        if (at instanceof St.Widget)
            layers.push(at.get_theme_node().get_background_color());
    }
    return layers.reverse().reduce((under, over) => mix(over, under), panel);
}

/** All in it, or in one thing in it, that can't be read. */
function unreadable(top, panel, from = top) {
    const found = [], look = actor => {
        if (!actor.mapped)
            return;
        const isText = actor instanceof St.Label && actor.text, isSign = actor instanceof St.Icon &&
            actor.get_icon_name?.()?.endsWith('-symbolic');
        if (isText || isSign) {
            const under = behind(actor, top, panel), ink = mix(actor.get_theme_node().get_foreground_color(), under);
            const value = contrast(ink, under);
            if (value < LEAST) {
                found.push(`${(isText ? actor.text : actor.icon_name).slice(0, 24)} ${value.toFixed(1)} in ` +
                    `${actor.get_parent().style_class ?? ''}/${actor.get_parent().get_parent()?.style_class ?? ''}`);
            }
        }
        actor.get_children().forEach(look);
    };
    look(from);
    return [...new Set(found)];
}

/** The system's symbols that are on the dock now, such as the arrow of the fly-out. */
function signsOn(actor) {
    const isSign = actor instanceof St.Icon && actor.mapped && actor.get_icon_name?.()?.endsWith('-symbolic');
    return [...isSign ? [actor] : [], ...actor.get_children().flatMap(signsOn)];
}

const inkOf = sign => {
    const {red, green, blue} = sign.get_theme_node().get_foreground_color();
    return [red, green, blue].join();
};

export async function superReadableChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock;
    const find = key => dock.widgets.find(widget => widget.key === `show-${key}`);
    s.set_string('hide-mode', 'fixed');
    WIDGETS.forEach(key => s.set_boolean(`show-${key}`, true));
    docks.weather._ask = ({name}, unit) => Promise.resolve(madeUp(name || 'Nearest', unit));
    docks.weather._where.find = () => Promise.resolve([51.5, -0.13]);
    s.set_string('weather-from', 'here');
    await hand(sleep).move(m.x + 800, m.y + 300);
    await waitFor(() => find('notes') && docks.notes.ready, 5000);
    find('notes').activate();
    await sleep(500);
    ['Shopping', '', 'Ideas', 'Work'].forEach(title => docks.stickyNotes.add({title}));
    await sleep(300);
    docks.stickyNotes._board.close();
    await sleep(400);
    s.set_boolean('show-background-apps', true); // (without any, a sign says what will be there)
    s.set_boolean('show-workspaces', true);
    dock.arrangement.setArea('widget:show-workspaces', 'fly-out');
    s.set_string('fly-out-look', 'arrow'); // (the system's; the others are drawn in the same colour)
    s.set_boolean('super-themes', true);
    for (const name of ['gravelight', 'teahouse', 'lagoon', 'moongarden', 'azure-vista', 'sea-glass',
        'skyline-seven', 'afterglow']) {
        s.set_string('super-theme', name);
        await waitFor(() => dock.skin.name === name && !docks.superLoading.has(dock) && dock.autohide.shown, 20000);
        await sleep(500);
        const {colour: [red, green, blue]} = docks.superPanels.look;
        const signs = signsOn(dock), wanted = {teahouse: '61,90,52', 'sea-glass': '12,59,70', afterglow: '236,235,242'}[name] ?? '255,255,255';
        check(`${name}: Dockster's own signs on the dock are in its colour`, signs.length > 1 &&
            dock.ink.join() === wanted && signs.every(sign => inkOf(sign) === wanted),
        `${dock.ink} ${signs.map(sign => `${sign.icon_name} ${inkOf(sign)}`).join()}`);
        await test._shot(`readable-${name}-dock`);
        for (const key of WIDGETS) {
            const widget = find(key);
            if (!widget) {
                check(`${name}: ${key} is there`, false);
                continue;
            }
            if (key === 'trash')
                widget.openMenu();
            else
                widget.activate();
            await sleep(400);
            const board = key === 'notes' ? docks.stickyNotes._board : null;
            board?._setSelecting(true); // (then there is a red button too)
            const bubble = board ? {actor: board, close: () => board.close()}
                : key === 'trash' ? dock.menuManager.activeMenu : widget.bubble ?? widget._bubble ?? widget.menu;
            if (!bubble?.actor?.mapped) {
                check(`${name}: ${key} opens`, false);
                continue;
            }
            const buttons = actor => [...actor instanceof St.Button ? [actor] : [], ...actor.get_children().flatMap(buttons)];
            const bad = unreadable(bubble.actor, {red, green, blue});
            for (const one of buttons(bubble.actor)) { // as the pointer is on one
                one.add_style_pseudo_class('hover');
                bad.push(...unreadable(bubble.actor, {red, green, blue}, one).map(text => `${text}, pointed at`));
                one.remove_style_pseudo_class('hover');
            }
            check(`${name}: all of ${key} can be read`, !bad.length, bad.slice(0, 8).join(' | '));
            if (key === 'notes')
                await test._shot(`readable-${name}-notes`);
            bubble.close();
            await sleep(300);
        }
    }
}
