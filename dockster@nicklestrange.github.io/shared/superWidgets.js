// SPDX-License-Identifier: GPL-2.0-or-later
//
// Whose look a widget has: that of the super theme the dock wears, as long as it wears one, or what the user chose for
// this widget: another super theme's, or one of the ordinary looks whatever the dock wears.
//
// The setting `super-widgets` has {the setting of a widget's look, or * for all: a theme's name, or OWN}. What isn't in
// it goes along with the dock. After a / comes the look that the theme has for it, if not its usual one: lagoon/record,
// or /record in whatever the dock wears. Nothing after the / is its usual look, where * says another for all.

import GLib from 'gi://GLib';

import {isFree} from './dockPlace.js';
import {themeFile} from './superThemes.js';

const KEY = 'super-widgets';
export const OWN = 'own'; // its ordinary look
export const ALL = '*';

const read = settings => settings.get_value(KEY).deepUnpack();

/** The dock can be dressed in one, and is. */
export const isWorn = settings => settings.get_boolean('super-themes') && settings.get_string('position') === 'bottom' &&
    !isFree(settings);

/** High contrast is on, and nothing wears a super theme then. isGnomes: whether it is in GNOME's settings */
export function inContrast(settings, isGnomes) {
    const when = settings.get_string('contrast');
    return when === 'always' || when === 'gnome' && isGnomes;
}

/** The theme the dock wears, or would: one that is gone is as the first. */
export function wornTheme(settings) {
    const name = settings.get_string('super-theme');
    return themeFile(name) ? name : 'gravelight';
}

/** What a choice says: {theme, look}, each a name or null. */
export function partsOf(choice) {
    const [theme, look = null] = (choice ?? '').split('/');
    return {theme: theme || null, look};
}

export const choiceFor = (theme, look) => look ? `${theme ?? ''}/${look}` : theme || null;

/** A theme's name and maybe a look, OWN, or null: it goes along with the dock. */
export function choiceOf(settings, lookKey) {
    const all = read(settings), choice = all[lookKey] ?? all[ALL] ?? null;
    const {theme, look} = partsOf(choice);
    return choice === OWN || (theme ? themeFile(theme) : look) ? choice : null;
}

/** The super theme whose look it has now, or null: its ordinary one. */
export function superLookOf(settings, lookKey) {
    const choice = choiceOf(settings, lookKey);
    return choice === OWN ? null : partsOf(choice).theme ?? (isWorn(settings) ? wornTheme(settings) : null);
}

/** Which of the theme's looks for it, or null: the usual one. */
export const shapeOf = (settings, lookKey) => partsOf(choiceOf(settings, lookKey)).look;

/** What to choose for one widget. look: null is the usual one, which has to be said if all have another. */
export const choiceIn = (settings, theme, look) =>
    choiceFor(theme, look) ?? (shapeOf(settings, ALL) ? '/' : null);

/** choice: as choiceOf() gives them */
export function choose(settings, lookKey, choice) {
    const all = lookKey === ALL ? {} : read(settings);
    delete all[lookKey];
    if (choice)
        all[lookKey] = choice;
    settings.set_value(KEY, new GLib.Variant('a{ss}', all));
}

/** The user chose one of the ordinary looks for it. */
export const chooseOrdinary = (settings, lookKey) =>
    superLookOf(settings, lookKey) && choose(settings, lookKey, OWN);
