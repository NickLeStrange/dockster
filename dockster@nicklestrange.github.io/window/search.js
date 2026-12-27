// SPDX-License-Identifier: GPL-2.0-or-later
//
// Finding a setting by what it is called, or by what is said about it.

import Adw from 'gi://Adw';

import {TOPICS} from '../prefs/topics.js';
import {_, languageTag} from '../shared/language.js';
import {rowsIn} from './pages.js';

const plain = text => text.replace(/<[^>]*>/g, '').normalize('NFD').replace(/\p{M}/gu, '')
    .toLocaleLowerCase(languageTag());

/**
 * What can be found on a page: {title, about, where, page, row}. widget: its name, on the page of one; row: null for
 * what is all of the page, or its looks
 */
export function entriesOf(id, page, widget = null) {
    const topic = _(TOPICS.find(one => one.id === (widget ? 'widgets' : id)).title);
    const entries = rowsIn(page).filter(({title}) => title).map(row => {
        const group = widget ?? row.get_ancestor(Adw.PreferencesGroup)?.title;
        return {title: row.title, about: row.subtitle ?? '', where: group ? `${topic} › ${group}` : topic, page: id,
            row: widget && row.lookKey && !row.visible ? null : row};
    });
    return widget ? [{title: widget, about: '', where: topic, page: id, row: null}, ...entries] : entries;
}

/** Those with all the words, first those with them in their title. The same setting on two pages is only found once. */
export function results(entries, text) {
    const wanted = plain(text).split(/\s+/).filter(Boolean), found = new Map();
    for (const entry of entries) {
        const title = plain(entry.title), all = `${title} ${plain(entry.where)} ${plain(entry.about)}`;
        if (entry.row?.visible === false || !wanted.every(word => all.includes(word)))
            continue;
        const rank = wanted.every(word => title.includes(word)) ? 0 : 1, known = `${title}|${plain(entry.about)}`;
        if (!found.has(known))
            found.set(known, {...entry, rank});
    }
    return [...found.values()].sort((a, b) => a.rank - b.rank);
}
