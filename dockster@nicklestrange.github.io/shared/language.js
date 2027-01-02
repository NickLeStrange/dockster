// SPDX-License-Identifier: GPL-2.0-or-later
//
// The language of all that Dockster says: the PC's own, or the one chosen in the settings, which GNOME's translations
// (gettext) have no way to do. Without a translation it is British English, as written in the code.
//
// A translation is translations/<language>.json: {English text: that text}, or for a text with a number in it
// {English text: {one, few, many, other}}, whichever of those the language has.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const ENGLISH = 'en_GB';
/** [its file, its name], by name. */
export const LANGUAGES = [
    ['af', 'Afrikaans'], ['de', 'Deutsch'], [ENGLISH, 'English (UK)'], ['es', 'Español'],
    ['fr', 'Français'], ['it', 'Italiano'],
    ['nl', 'Nederlands'], ['pt_BR', 'Português (Brasil)'], ['ru', 'Русский'], ['he', 'עברית'],
    ['ar', 'العربية'], ['ur', 'اردو'],
    ['fa', 'فارسی'], ['ja', '日本語'], ['zh_CN', '简体中文'],
];
const RIGHT_TO_LEFT = ['he', 'ar', 'ur', 'fa'];

let language = ENGLISH, chosen = false, texts = {}, plurals = new Intl.PluralRules('en-GB');

const tagOf = name => name.replace(/[.@].*/, '').replace('_', '-');

/** The language and how it is written, as de-Latn; null for "C". */
function kindOf(name) {
    try {
        const {language: spoken, script} = new Intl.Locale(tagOf(name)).maximize();
        return `${spoken}-${script}`;
    } catch {
        return null;
    }
}

/** The first of the PC's languages; the others are only for apps without it. */
const systemKind = () => kindOf(GLib.get_language_names()[0]);

function read(name) {
    if (name === ENGLISH)
        return {};
    try {
        const file = Gio.File.new_for_uri(import.meta.url).resolve_relative_path(`../../translations/${name}.json`);
        return JSON.parse(new TextDecoder().decode(file.load_contents(null)[1]));
    } catch (e) {
        console.warn(`dockster: can't read the translation ${name}: ${e.message}`);
        return {};
    }
}

/** Until useLanguage() is called again. */
export const forgetLanguage = () => (texts = {});

/** wanted: as the setting `language`; '' for the PC's own. */
export function useLanguage(wanted) {
    const known = LANGUAGES.map(([name]) => name), system = systemKind();
    chosen = known.includes(wanted);
    language = chosen ? wanted : known.find(name => kindOf(name) === system) ?? ENGLISH;
    texts = read(language);
    plurals = new Intl.PluralRules(languageTag());
}

/** As JavaScript's Intl wants it, such as pt-BR. */
export const languageTag = () => tagOf(language);

/** It is written from right to left. */
export const isRightToLeft = () => RIGHT_TO_LEFT.includes(language);

/** The one that was chosen, or null while it goes by the PC. */
export const chosenLanguage = () => chosen ? languageTag() : null;

/** Whether what GNOME says is in the same language. */
export const isSystemLanguage = () => kindOf(language) === systemKind();

/** Persian has figures of its own. */
const said = value => language === 'fa' && typeof value === 'number'
    ? `${value}`.replace(/\d/g, figure => '۰۱۲۳۴۵۶۷۸۹'[figure])
    : value;
const fill = (text, values) => values ? text.replace(/\{(\w+)\}/g, (all, name) => said(values[name]) ?? all) : text;

/**
 * In the user's language, with {name} for values.name. "place|Text" is for a text that means something else in another
 * place.
 */
export const _ = (text, values) => fill(texts[text] ?? text.slice(text.indexOf('|') + 1), values);

/** Marks a text that is translated where it is shown: it is made before the language is known. */
export const N_ = text => text;

/** The same as _() for {count} things. */
export function n_(one, many, count, values) {
    const own = texts[many]?.[plurals.select(count)] ?? texts[many]?.other ?? (count === 1 ? one : many);
    return fill(own, {count, ...values});
}

/** A date or time in the user's language; options as for Intl.DateTimeFormat. */
export const dateText = (date, options) => new Intl.DateTimeFormat(languageTag(), options).format(date);

/** 0 is Sunday; length: 'long', 'short' or 'narrow'. */
export const dayName = (day, length) => dateText(new Date(2023, 0, 1 + day), {weekday: length}); // (a Sunday)

/** 'A', 'A and B', 'A, B and C'. */
export const listText = names => new Intl.ListFormat(languageTag()).format(names);
