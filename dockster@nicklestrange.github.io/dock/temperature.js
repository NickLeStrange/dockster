// SPDX-License-Identifier: GPL-2.0-or-later
//
// How hot parts of the computer are, from the sensors Linux knows (/sys/class/hwmon). Not every part has one.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {childrenOf, readText} from './files.js';

const SENSORS = '/sys/class/hwmon';
/**
 * chips: the names of those that measure it; labels: which of a chip's values, the best first; limit: the °C that are
 * too hot, if the chip doesn't say; every: seconds between two looks, as a drive can't rest while it is asked
 */
const PARTS = {
    cpu: {chips: /^(coretemp|k10temp|zenpower|cpu_thermal|cpu\d*_thermal)$/, labels: [/^Package/, /^Tdie/, /^Tctl/],
        limit: 100, every: 0},
    disk: {chips: /^(nvme|drivetemp)$/, labels: [/^Composite/], limit: 80, every: 30},
    gpu: {chips: /^(amdgpu|radeon|nouveau|i915|xe)$/, labels: [/^edge/, /^pkg/], limit: 100, every: 0},
};
const isLimit = celsius => celsius >= 50 && celsius <= 130; // (some chips say 0, or thousands)

/** Which of a chip's values to go by; values: [{number, label}]. */
export function bestOf(values, labels) {
    for (const wanted of labels) {
        const found = values.find(({label}) => wanted.test(label));
        if (found)
            return found;
    }
    return values.toSorted((a, b) => a.number - b.number)[0] ?? null;
}

/** The one nearest to its limit, of [{celsius, limit}]; null if there is none. */
export const hottest = all => all.filter(heat => heat && Number.isFinite(heat.celsius))
    .sort((a, b) => b.celsius / b.limit - a.celsius / a.limit)[0] ?? null;

export class Thermometer {
    /** part: 'cpu', 'disk' or 'gpu' */
    constructor(part) {
        this._part = PARTS[part];
        this._heat = null;
    }

    static knows(part) {
        return part in PARTS;
    }

    /** {celsius, limit: from where on it is too hot} or null, if nothing tells. */
    async read(cancellable) {
        this._sensors ??= await this._find(cancellable);
        const now = GLib.get_monotonic_time() / 1e6;
        if (!this._sensors.length || this._at !== undefined && now - this._at < this._part.every)
            return this._heat;
        this._at = now;
        // (one that is asleep doesn't answer)
        this._heat = hottest(await Promise.all(this._sensors.map(async ({path, limit}) =>
            ({celsius: await numberIn(path, cancellable) / 1000, limit}))));
        return this._heat;
    }

    async _find(cancellable) {
        const {chips, labels, limit} = this._part, sensors = [];
        for (const chip of await namesIn(SENSORS, cancellable)) {
            const dir = `${SENSORS}/${chip}`, name = await textIn(`${dir}/name`, cancellable);
            if (!chips.test(name))
                continue;
            const numbers = (await namesIn(dir, cancellable)).map(file => file.match(/^temp(\d+)_input$/)?.[1])
                .filter(Boolean);
            const values = await Promise.all(numbers.map(async number =>
                ({number: Number(number), label: await textIn(`${dir}/temp${number}_label`, cancellable)})));
            const best = bestOf(values, labels);
            if (!best)
                continue;
            const own = await numberIn(`${dir}/temp${best.number}_crit`, cancellable) / 1000;
            sensors.push({path: `${dir}/temp${best.number}_input`, limit: isLimit(own) ? own : limit});
        }
        return sensors;
    }
}

/** What a file says, or '' if it isn't there. */
async function textIn(path, cancellable) {
    try {
        return (await readText(path, cancellable)).trim();
    } catch (e) {
        if (cancellable.is_cancelled())
            throw e;
        return '';
    }
}

async function numberIn(path, cancellable) {
    const text = await textIn(path, cancellable);
    return text ? Number(text) : NaN;
}

async function namesIn(path, cancellable) {
    const names = [];
    try {
        for await (const infos of childrenOf(Gio.File.new_for_path(path), 'standard::name', cancellable))
            names.push(...infos.map(info => info.get_name()));
    } catch (e) {
        if (cancellable.is_cancelled())
            throw e;
    }
    return names;
}
