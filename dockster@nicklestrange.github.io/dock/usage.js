// SPDX-License-Identifier: GPL-2.0-or-later
//
// How busy the computer is, from what Linux says about itself in /proc and /sys. One class for each thing that can be
// measured; read() gives {fraction: 0..1 or null, text: short, detail: in words, heat: as in temperature.js, if it
// knows}. Most compare with the time before, so the first one has no fraction yet.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_} from '../shared/language.js';
import {childrenOf, readLine, readText} from './files.js';

Gio._promisify(Gio.File.prototype, 'query_filesystem_info_async');

const DISK = /^(sd[a-z]+|hd[a-z]+|vd[a-z]+|xvd[a-z]+|nvme\d+n\d+|mmcblk\d+)$/; // whole drives, not their parts
// their traffic is counted elsewhere
const VIRTUAL = /^(lo|veth|virbr|vnet|vmnet|docker|podman|br-|cni|tun|tap|wg|tailscale|zt)/;
const SECTOR = 512;
const AGAIN = 30; // seconds until NVIDIA's tool is tried once more, if it stopped or isn't there yet
const FAST = 125e6; // bytes a second that fill the network's meter: 1 Gbit/s

const seconds = () => GLib.get_monotonic_time() / 1e6;
const clamp = value => Math.min(1, Math.max(0, value));
const percent = fraction => fraction === null ? '–' : `${Math.round(fraction * 100)}%`;

/** /proc/stat: ticks spent working, and all of them. */
export function parseCpu(text) {
    const ticks = text.split('\n', 1)[0].trim().split(/\s+/).slice(1, 9).map(Number);
    const total = ticks.reduce((a, b) => a + b, 0);
    return {busy: total - ticks[3] - ticks[4], total};
}

/** /proc/meminfo, in bytes. */
export function parseMemory(text) {
    const value = name => Number(text.match(new RegExp(`^${name}:\\s+(\\d+)`, 'm'))?.[1] ?? 0) * 1024;
    return {total: value('MemTotal'), available: value('MemAvailable')};
}

/** /proc/diskstats: for each drive, ms at work and bytes read and written. */
export function parseDisks(text) {
    return new Map(text.split('\n').map(line => line.trim().split(/\s+/)).filter(f => DISK.test(f[2]))
        .map(f => [f[2], {busy: Number(f[12]), read: f[5] * SECTOR, written: f[9] * SECTOR}]));
}

/** /proc/net/dev: bytes in and out over all real connections. */
export function parseNetwork(text) {
    const sum = {received: 0, sent: 0};
    for (const line of text.split('\n').slice(2)) {
        const [name, values] = line.split(':').map(part => part.trim());
        if (!values || VIRTUAL.test(name))
            continue;
        const numbers = values.split(/\s+/).map(Number);
        sum.received += numbers[0];
        sum.sent += numbers[8];
    }
    return sum;
}

/** Bytes a second, short enough for a meter: 340K, 1.2M. */
export function shortRate(rate) {
    for (const [unit, size] of [['G', 1e9], ['M', 1e6]]) {
        if (rate >= size * 0.9995)
            return `${(rate / size).toFixed(rate < size * 9.95 ? 1 : 0)}${unit}`;
    }
    return `${Math.round(rate / 1e3)}K`;
}

const rateText = rate => `${GLib.format_size(Math.round(rate))}/s`;

/** Something to measure; stop() ends what it started for that. */
class Source {
    stop() {}
}

class Cpu extends Source {
    async read(cancellable) {
        const now = parseCpu(await readText('/proc/stat', cancellable));
        const last = this._last;
        this._last = now;
        const fraction = last && now.total > last.total
            ? clamp((now.busy - last.busy) / (now.total - last.total))
            : null;
        return {
            fraction,
            text: percent(fraction),
            detail: _('Processor: {percent} busy', {percent: percent(fraction)}),
        };
    }
}

class Memory extends Source {
    async read(cancellable) {
        const {total, available} = parseMemory(await readText('/proc/meminfo', cancellable));
        const fraction = total ? clamp(1 - available / total) : null;
        return {
            fraction,
            text: percent(fraction),
            detail: _('Memory: {used} of {total} in use',
                {used: GLib.format_size(total - available), total: GLib.format_size(total)}),
        };
    }
}

/** The busiest drive, all drives' traffic, and the room left where the user's files are. */
class Disk extends Source {
    async read(cancellable) {
        const now = parseDisks(await readText('/proc/diskstats', cancellable)), at = seconds();
        const [last, before] = [this._last, this._at];
        this._last = now;
        this._at = at;
        let fraction = null, traffic = '';
        if (last && now.size) {
            const time = at - before;
            const each = [...now].filter(([name]) => last.has(name)).map(([name, disk]) => {
                const old = last.get(name);
                return {
                    busy: (disk.busy - old.busy) / 1000 / time,
                    read: (disk.read - old.read) / time,
                    written: (disk.written - old.written) / time,
                };
            });
            const sum = key => each.reduce((a, d) => a + d[key], 0);
            fraction = clamp(Math.max(0, ...each.map(d => d.busy)));
            traffic = _(', reading {read}, writing {written}',
                {read: rateText(sum('read')), written: rateText(sum('written'))});
        }
        const info = await Gio.File.new_for_path(GLib.get_home_dir())
            .query_filesystem_info_async('filesystem::size,filesystem::free', GLib.PRIORITY_LOW, cancellable);
        const [free, size] = ['free', 'size'].map(k => GLib.format_size(info.get_attribute_uint64(`filesystem::${k}`)));
        return {
            fraction,
            text: percent(fraction),
            detail: _('Disk: {percent} busy{traffic}. {free} free of {size}', {
                percent: percent(fraction),
                traffic,
                free,
                size,
            }),
        };
    }
}

class Network extends Source {
    async read(cancellable) {
        const now = parseNetwork(await readText('/proc/net/dev', cancellable)), at = seconds();
        const [last, before] = [this._last, this._at];
        this._last = now;
        this._at = at;
        if (!last)
            return {fraction: null, text: '–', detail: _('Network')};
        const [down, up] = ['received', 'sent'].map(k => Math.max(0, now[k] - last[k]) / (at - before));
        // From a few kB to hundreds of MB: each step of the meter is so many times as much, not so much more.
        const fraction = clamp(Math.log10(1 + (down + up) / 1e3) / Math.log10(1 + FAST / 1e3));
        return {
            fraction,
            text: shortRate(down + up),
            detail: _('Network: {down} down, {up} up', {down: rateText(down), up: rateText(up)}),
        };
    }
}

/**
 * The busiest graphics card. AMD's say how busy they are; Intel's, how long they have been asleep; for NVIDIA's, the
 * tool that comes with their driver keeps telling as long as it runs.
 */
class Gpu extends Source {
    async read(cancellable) {
        this._cards ??= await this._find(cancellable);
        cancellable.set_error_if_cancelled(); // (the meter is gone: nothing is to be started any more)
        const at = seconds(), all = [];
        for (const card of this._cards) {
            const value = Number(await readText(card.path, cancellable).catch(() => NaN));
            if (card.kind === 'busy') {
                all.push(value / 100);
            } else {
                if (card.last !== undefined)
                    all.push(1 - (value - card.last) / 1000 / (at - card.at));
                card.last = value;
                card.at = at;
            }
        }
        if (!this._nvidia && !(at - this._tried < AGAIN)) {
            this._tried = at;
            if (this._hasNvidia())
                this._followNvidia(cancellable).catch(e => console.warn(`dockster: no nvidia-smi: ${e.message}`));
        }
        if (this._nvidia)
            all.push(this._nvidiaBusy);
        const known = all.filter(Number.isFinite);
        const fraction = known.length ? clamp(Math.max(...known)) : null;
        const silent = !this._cards.length && !this._nvidia;
        return {
            fraction,
            text: percent(fraction),
            heat: this._nvidia && this._nvidiaHeat,
            detail: silent
                ? _('Graphics: this card doesn’t say how busy it is')
                : _('Graphics: {percent} busy', {percent: percent(fraction)}),
        };
    }

    async _find(cancellable) {
        const dir = Gio.File.new_for_path('/sys/class/drm'), names = [];
        try {
            for await (const infos of childrenOf(dir, 'standard::name', cancellable))
                names.push(...infos.map(i => i.get_name()));
        } catch (e) {
            if (cancellable.is_cancelled())
                throw e;
        }
        const cards = [];
        for (const name of names.filter(n => /^card\d+$/.test(n))) {
            for (const [kind, file] of [['busy', 'device/gpu_busy_percent'], ['asleep', 'gt/gt0/rc6_residency_ms'],
                ['asleep', 'device/tile0/gt0/gtidle/idle_residency_ms'], ['asleep', 'power/rc6_residency_ms']]) {
                const path = `/sys/class/drm/${name}/${file}`;
                if (await readText(path, cancellable).then(() => true, () => false)) {
                    cards.push({kind, path});
                    break;
                }
            }
        }
        return cards;
    }

    _hasNvidia() {
        return GLib.file_test('/proc/driver/nvidia/version', GLib.FileTest.EXISTS) &&
            Boolean(GLib.find_program_in_path('nvidia-smi'));
    }

    async _followNvidia(cancellable) {
        this._nvidia = Gio.Subprocess.new(['nvidia-smi', '--query-gpu=utilization.gpu,temperature.gpu',
            '--format=csv,noheader,nounits', '-l', '2'],
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
        const process = this._nvidia, lines = new Gio.DataInputStream({base_stream: process.get_stdout_pipe()});
        try {
            for (;;) {
                const line = await readLine(lines, cancellable);
                if (line === null)
                    break;
                const [busy, celsius] = line.split(',').map(value => Number.parseInt(value));
                this._nvidiaBusy = busy / 100;
                this._nvidiaHeat = Number.isFinite(celsius) ? {celsius, limit: 100} : null;
            }
        } catch (e) {
            if (!cancellable.is_cancelled())
                console.warn(`dockster: can't read what nvidia-smi says: ${e.message}`);
        } finally {
            process.force_exit();
            if (this._nvidia === process)
                this._nvidia = this._nvidiaBusy = this._nvidiaHeat = null;
        }
    }

    stop() {
        this._nvidia?.force_exit();
        this._nvidia = null;
    }
}

export const SOURCES = {cpu: Cpu, memory: Memory, disk: Disk, gpu: Gpu, network: Network};
