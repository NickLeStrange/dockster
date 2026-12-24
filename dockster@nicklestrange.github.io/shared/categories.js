// SPDX-License-Identifier: GPL-2.0-or-later
//
// The kinds of apps there are, for the start menu, from the categories in their desktop files.

/** [the category in a desktop file, name, icon]; an app is in each that it names. */
export const CATEGORIES = [
    ['Utility', 'Accessories', 'applications-utilities'],
    ['Development', 'Development', 'applications-engineering'],
    ['Education', 'Education', 'accessories-dictionary'],
    ['Game', 'Games', 'applications-games'],
    ['Graphics', 'Graphics', 'applications-graphics'],
    ['Network', 'Internet', 'network-workgroup'],
    ['Office', 'Office', 'x-office-document'],
    ['Science', 'Science', 'applications-science'],
    ['AudioVideo', 'Sound and Video', 'applications-multimedia'],
    ['Settings', 'Settings', 'preferences-system'],
    ['System', 'System', 'computer'],
    ['', 'Other', 'application-x-executable'],
];

/** The categories (their first parts above) of an app with these in its desktop file. */
export function categoriesOf(text) {
    const own = (text ?? '').split(';');
    if (own.includes('Audio') || own.includes('Video'))
        own.push('AudioVideo');
    const found = CATEGORIES.map(([id]) => id).filter(id => id && own.includes(id));
    return found.length ? found : [''];
}
