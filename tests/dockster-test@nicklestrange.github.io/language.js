// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "language" (extension.js): the dock in every language it has, changed while it runs.

import Clutter from 'gi://Clutter';

import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const SHOWN = ['start-menu', 'notes', 'trash', 'calendar', 'tray', 'notifications'];
/** What the trash is called. */
const TRASH = {af: 'Asblik', de: 'Papierkorb', 'en_GB': 'Trash', es: 'Papelera', fr: 'Corbeille', it: 'Cestino', nl: 'Prullenbak', 'pt_BR': 'Lixeira', ru: 'Корзина', ja: 'ゴミ箱', 'zh_CN': '回收站',
    he: 'אשפה', ar: 'المهملات', fa: 'زباله‌دان', ur: 'ردی'};

export async function languageChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings;
    const main = () => Main.extensionManager.lookup('dockster@nicklestrange.github.io').stateObj._docks.main;
    const label = key => main().widgets.find(widget => widget.key === `show-${key}`)?.labelText ?? '';
    const isIn = name => waitFor(() => label('trash').startsWith(TRASH[name]), 4000);
    s.set_string('hide-mode', 'fixed');
    SHOWN.forEach(name => s.set_boolean(`show-${name}`, true));
    const wrong = [], english = [];
    for (const name of Object.keys(TRASH)) {
        s.set_string('language', name);
        if (!await isIn(name))
            wrong.push(`${name}: ${label('trash')}`);
        await sleep(400);
        if (name !== 'en_GB' && label('start-menu') === 'Start menu')
            english.push(name);
        await test._shot(`language-${name}`);
    }
    check('the dock in each language, right away', !wrong.length, wrong);
    check('all of it', !english.length, english);
    await readingChecks(test, main, {sleep, isIn});
    s.reset('language');
    check('and in that of the PC again', await isIn('en_GB'), label('trash'));
    check('with everything still on it', SHOWN.every(name => label(name)) && main().icons.length > 0, SHOWN.map(label));
    ['hide-mode', ...SHOWN.map(name => `show-${name}`)].forEach(key => s.reset(key));
    await sleep(500);
}

/** What is read goes from right to left in Arabic and the like; the dock doesn't. */
async function readingChecks(test, main, {sleep, isIn}) {
    const {LTR, RTL} = Clutter.TextDirection, s = main().settings, NONE = BoxPointer.PopupAnimation.NONE;
    const walk = actor => [actor, ...actor.get_children().flatMap(walk)];
    const wrong = [], turned = [];
    s.set_boolean('show-digital-clock', true);
    for (const [name, way] of [['he', RTL], ['ar', RTL], ['fa', RTL], ['ur', RTL], ['de', LTR]]) {
        s.set_string('language', name);
        await isIn(name);
        await sleep(400);
        const dock = main(), look = async (what, actor) => {
            await sleep(500);
            if (!actor || walk(actor).filter(a => a.text && a.visible).some(a => a.text_direction !== way && !/^[\d:]*$/.test(a.text)))
                wrong.push(`${name}: ${what}`);
            await test._shot(`reading-${name}-${what}`);
        };
        for (const what of ['start-menu', 'digital-clock', 'notifications']) {
            const widget = dock.widgetFor(`show-${what}`);
            widget.activate();
            await look(what, widget.bubble?.actor);
            widget.bubble?.close(NONE);
            await sleep(300);
        }
        dock.dockMenu.openAt(dock.x + 4, dock.y + 4);
        await sleep(300);
        dock.dockMenu.placeMenu.menu.open(NONE);
        await look('menu', dock.dockMenu.actor);
        if (dock.dockMenu.placeMenu._triangle.icon_name !== `pan-${way === Clutter.get_default_text_direction() ? 'end' : 'start'}-symbolic`)
            wrong.push(`${name}: arrow`);
        dock.dockMenu.close(NONE);
        const {stickyNotes} = dock.docks;
        stickyNotes.toggleBoard(dock.monitor.index);
        await look('notes', stickyNotes.board);
        stickyNotes.board?.close();
        await sleep(300);
        if (walk(dock).some(a => a.text_direction !== LTR))
            turned.push(name);
    }
    s.reset('show-digital-clock');
    test._check('what is read goes the way of the language', !wrong.length, wrong);
    test._check('the dock does not turn round', !turned.length, turned);
}
