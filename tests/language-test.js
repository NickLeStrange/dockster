// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which language Dockster speaks on which PC (language.js), and how. gjs -m tests/language-test.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const dir = `file://${Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_path()}/dockster@nicklestrange.github.io`;
const {_, n_, useLanguage, languageTag, chosenLanguage, isSystemLanguage, dayName, isRightToLeft, listText} = await import(`${dir}/shared/language.js`);

let failed = 0;
const test = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    failed += !ok;
    print(ok ? 'PASS' : 'FAIL', name, ok ? '' : `-- ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
};
/** The language on a PC in that one, with that choice in the settings. */
const on = (system, chosen = '') => {
    GLib.setenv('LANGUAGE', system, true);
    GLib.setenv('LC_ALL', 'C.UTF-8', true);
    useLanguage(chosen);
    return languageTag();
};
test('that of the PC', ['de_DE.UTF-8', 'de_AT', 'fr_CA', 'pt_BR', 'ja_JP', 'zh_CN', 'af_ZA', 'he_IL', 'ar_EG', 'fa_IR', 'ur_PK', 'en_GB', 'en_US'].map(name => on(name)),
    ['de', 'de', 'fr', 'pt-BR', 'ja', 'zh-CN', 'af', 'he', 'ar', 'fa', 'ur', 'en-GB', 'en-GB']);
test('British English where there is none', ['fi_FI', 'zh_TW', 'hu_HU', 'C', 'nonsense!', 'fi_FI:de_DE'].map(name => on(name)), Array(6).fill('en-GB'));
test('the chosen one', [on('de_DE', 'es'), chosenLanguage(), isSystemLanguage(), on('de_DE'), chosenLanguage(), isSystemLanguage()], ['es', 'es', false, 'de', null, true]);
test('one that is no longer there', on('fr_FR', 'xx'), 'fr');

on('de_DE');
test('a text', [_('Trash'), _('Open {name}', {name: 'Web'}), _('nowhere|Not translated'), _('$& {name}', {name: '$&'})], ['Papierkorb', 'Web öffnen', 'Not translated', '$& $&']);
on('en_GB');
test('in English', [_('workspace|Work'), n_('1 item', '{count} items', 1), n_('1 item', '{count} items', 2), dayName(1, 'long'), listText(['A', 'B', 'C'])],
    ['Work', '1 item', '2 items', 'Monday', 'A, B and C']);
on('ru_RU');
test('numbers the Russian way', [1, 3, 5, 21].map(count => n_('1 item', '{count} items', count)), ['1 объект', '3 объекта', '5 объектов', '21 объект']);
on('ja_JP');
test('and the Japanese', [1, 5].map(count => n_('1 item', '{count} items', count)), ['1個の項目', '5個の項目']);
on('ar_EG');
test('the Arabic, which has six', [0, 1, 2, 3, 11, 100].map(count => n_('1 item', '{count} items', count)),
    ['لا عناصر', 'عنصر واحد', 'عنصران', '3 عناصر', '11 عنصرًا', '100 عنصر']);
on('he_IL');
test('the Hebrew', [1, 2, 5].map(count => n_('1 item', '{count} items', count)), ['פריט אחד', 'שני פריטים', '5 פריטים']);
on('fa_IR');
test('and the Persian, with their own figures', n_('1 item', '{count} items', 25), '۲۵ مورد');
test('from right to left', ['he_IL', 'ar_EG', 'fa_IR', 'ur_PK', 'en_GB', 'ja_JP'].map(name => on(name) && isRightToLeft()), [true, true, true, true, false, false]);
System.exit(failed ? 1 : 0);
