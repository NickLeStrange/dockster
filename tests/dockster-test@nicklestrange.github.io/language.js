// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "language" (extension.js): the dock in every language it has, changed while it runs.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const SHOWN = ['start-menu', 'notes', 'trash', 'calendar', 'tray', 'notifications'];
/** What the trash is called. */
const TRASH = {af: 'Asblik', de: 'Papierkorb', 'en_GB': 'Trash', es: 'Papelera', fr: 'Corbeille', it: 'Cestino', nl: 'Prullenbak', 'pt_BR': 'Lixeira', ru: 'Корзина', ja: 'ゴミ箱', 'zh_CN': '回收站'};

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
    s.reset('language');
    check('and in that of the PC again', await isIn('en_GB'), label('trash'));
    check('with everything still on it', SHOWN.every(name => label(name)) && main().icons.length > 0, SHOWN.map(label));
    ['hide-mode', ...SHOWN.map(name => `show-${name}`)].forEach(key => s.reset(key));
    await sleep(500);
}
