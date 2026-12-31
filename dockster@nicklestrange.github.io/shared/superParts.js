// SPDX-License-Identifier: GPL-2.0-or-later
//
// Parts with settings. <define name="flower" petals="#f00"> has one, with what it is unless a <use/> says otherwise,
// and {petals} in the part stands for it. Filling them in gives a part like any other.

import {ThemeError} from './superXml.js';

/** Where a <use/> puts the part, as a <group> does. */
export const PLACED = ['x', 'y', 'turn', 'scale', 'flip'];
const SIZES = ['w', 'h', 'l', 'r', 'm']; // they stand for sizes in sums
const NOT_SETTINGS = ['name', 'part', 'layout', ...PLACED];
const MOST = 4e6; // characters in all parts that are filled in: parts in parts can get very many

const settingsOf = e => [...e.attributes].filter(([key]) => !NOT_SETTINGS.includes(key));

export class Parts {
    /** isSum(text): whether that is a sum, which stays one if it's put into another */
    constructor(isSum) {
        this._isSum = isSum;
        this._made = new Map(); // what is asked for -> the part
        this._written = 0;
    }

    /** This <define> with the settings of a <use/>, or its own. The same ones give the same object. */
    fill(part, use = null) {
        const settings = new Map(settingsOf(part));
        for (const key of settings.keys()) {
            if (SIZES.includes(key))
                throw new ThemeError(`A setting can’t be called “${key}”: that is a size`, part.line);
        }
        for (const [key, value] of use ? settingsOf(use) : []) {
            if (!settings.has(key))
                throw new ThemeError(`The part “${part.get('name')}” has no setting “${key}”`, use.line);
            settings.set(key, value);
        }
        if (!settings.size)
            return part;
        const key = JSON.stringify([part.get('name'), ...settings.values()]);
        if (!this._made.has(key))
            this._made.set(key, this._copy(part, settings, part.line));
        return this._made.get(key);
    }

    _copy(e, settings, line) {
        this._count(40, line);
        const attributes = new Map([...e.attributes].map(([key, value]) =>
            [key, this._put(value, settings, line, key === 'd' ? 'path' : 'sum')]));
        return Object.assign(Object.create(Object.getPrototypeOf(e)), e, {
            attributes, text: this._put(e.text, settings, line, 'words'),
            children: e.children.map(child => this._copy(child, settings, line)),
        });
    }

    _put(text, settings, line, kind) {
        this._count(text.length, line);
        return text.replace(/\{([A-Za-z_][\w-]*)\}/g, (all, key, at) => {
            if (!settings.has(key))
                return all;
            const value = settings.get(key);
            this._count(value.length, line);
            if (kind === 'words' || all === text || !this._isSum(value))
                return value;
            const before = text.slice(0, at); // (in a path, sums are in brackets like these)
            return kind === 'path' && before.lastIndexOf('{') <= before.lastIndexOf('}') ? `{${value}}` : `(${value})`;
        });
    }

    _count(length, line) {
        this._written += length;
        if (this._written > MOST)
            throw new ThemeError('Parts are used with too many different settings', line);
    }
}
