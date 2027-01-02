// SPDX-License-Identifier: GPL-2.0-or-later
//
// Drives Dockster in a throwaway headless GNOME Shell and writes what it finds to $DOCKSTER_TEST_OUT; tests/shell.sh
// starts it and checks the pictures. $DOCKSTER_TEST_PART is what to test: effects, dock, drag, files, progress, widgets, extras, desktop, sound, keys, apps,
// displays (two of them), hiding, hiding-more, hiding-two (displays), start (the start menu), notes, clipboard, passwords, backup, topbar, notices, alarms, screenshot, recording, stacks, taskbar, top, pip, radial, solid, flyout, grouping, settings, media, mouse, fitting, more-apps, finding, music, trim, background, popups, language, fresh (as just installed), clicks (many of them), or scales, with $DOCKSTER_TEST_SCALES (1,1.25).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';

import {alarmChecks} from './alarms.js';
import {appChecks} from './apps.js';
import {backupChecks} from './backup.js';
import {clipboardChecks} from './clipboard.js';
import {desktopChecks, hand} from './desktop.js';
import {displayChecks} from './displays.js';
import {hidingChecks} from './hiding.js';
import {keyChecks} from './keys.js';
import {markChecks, motionChecks} from './motion.js';
import {motionsChecks} from './motions.js';
import {ownLooksChecks} from './ownLooks.js';
import {panelsChecks} from './panels.js';
import {mouseChecks} from './mouse.js';
import {movingChecks} from './moving.js';
import {accessChecks} from './access.js';
import {magnifierChecks} from './magnifier.js';
import {moreAppsChecks} from './moreApps.js';
import {musicChecks} from './music.js';
import {musicBarsChecks} from './musicBars.js';
import {musicSoundChecks} from './musicSound.js';
import {mendedChecks} from './mended.js';
import {superFramesChecks} from './superFrames.js';
import {superAppsChecks} from './superApps.js';
import {superDesktopChecks} from './superDesktop.js';
import {superKeysChecks} from './superKeys.js';
import {musicMoreChecks} from './musicMore.js';
import {noteChecks} from './notes.js';
import {noticeChecks} from './notices.js';
import {passwordChecks} from './passwords.js';
import {placeChecks} from './place.js';
import {pipChecks} from './pip.js';
import {radialChecks} from './radial.js';
import {solidChecks} from './solid.js';
import {findingChecks} from './finding.js';
import {fittingChecks} from './fitting.js';
import {flyOutChecks} from './flyOut.js';
import {freshChecks} from './fresh.js';
import {groupingChecks} from './grouping.js';
import {settingsChecks} from './settings.js';
import {mediaChecks} from './media.js';
import {popupChecks} from './popups.js';
import {recordingChecks} from './recording.js';
import {screenshotChecks} from './screenshot.js';
import {soundChecks} from './sound.js';
import {stackChecks} from './stacks.js';
import {startChecks} from './startMenu.js';
import {taskbarChecks} from './taskbar.js';
import {topChecks} from './top.js';
import {topBarChecks} from './topBar.js';
import {separatorsChecks} from './separators.js';
import {superBringsChecks} from './superBrings.js';
import {superMoreChecks} from './superMore.js';
import {superPictureChecks} from './superPictures.js';
import {superChecks} from './superThemes.js';
import {superReadableChecks} from './superReadable.js';
import {superFittingChecks} from './superFitting.js';
import {superSmallChecks} from './superSmall.js';
import {superStretchChecks, superZoomChecks} from './superZoom.js';
import {superWidgetChecks} from './superWidgets.js';
import {trimChecks} from './trim.js';
import {updatesChecks} from './updates.js';
import {languageChecks} from './language.js';
import {lookChecks} from './looks.js';
import {weatherChecks} from './weather.js';
import {calendarChecks} from './calendar.js';
import {mindMapChecks} from './mindMaps.js';
import {startupChecks} from './startup.js';
import {petChecks} from './pet.js';
import {petCareChecks} from './petCare.js';
import {petBoxChecks} from './petBox.js';
import {petPanelChecks} from './petPanel.js';
import {petPlayChecks} from './petPlay.js';
import {windowChecks} from './windows.js';
import {backgroundChecks} from './background.js';

const OUT = GLib.getenv('DOCKSTER_TEST_OUT') ?? '/tmp';
const PART = GLib.getenv('DOCKSTER_TEST_PART') ?? 'dock';
const DOCK = 'dockster@nicklestrange.github.io';
Gio._promisify(Shell.Screenshot.prototype, 'screenshot');

const sleep = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    r();
    return GLib.SOURCE_REMOVE;
}));

async function waitFor(fn, ms = 8000, step = 100) {
    for (let t = 0; t < ms; t += step) {
        try {
            const v = fn();
            if (v)
                return v;
        } catch {}
        await sleep(100);
    }
    return null;
}

const displayConfig = (method, params) => new Promise((resolve, reject) => Gio.DBus.session.call(
    'org.gnome.Mutter.DisplayConfig', '/org/gnome/Mutter/DisplayConfig', 'org.gnome.Mutter.DisplayConfig', method,
    params, null, Gio.DBusCallFlags.NONE, 10000, null, (c, res) => {
        try {
            resolve(c.call_finish(res).recursiveUnpack());
        } catch (e) {
            reject(e);
        }
    }));

const m0 = () => Main.layoutManager.primaryMonitor;

let started = false;

function pinFolder(dock, path) {
    const uri = Gio.File.new_for_path(path).get_uri();
    dock.pinFolder(uri);
    return uri;
}

export default class DocksterTest extends Extension {
    enable() {
        if (started)
            return;
        started = true;
        this._data = {checks: [], shots: [], done: false};
        this._write(); // at once: shell.sh takes no file after 30 s as the test not having loaded
        this._run().catch(e => this._check('the test ran without errors', false, `${e}\n${e.stack}`))
            .finally(() => {
                this._data.done = true;
                this._write();
            });
    }

    disable() {}

    async _nvidiaChecks(gpu, sleep) {
        // NVIDIA's tool, made up: it says something twice and stops, as it does when the card goes to sleep
        const source = gpu._source, tool = '/tmp/stand-in', path = GLib.getenv('PATH');
        GLib.mkdir_with_parents(tool, 0o755);
        GLib.file_set_contents(`${tool}/nvidia-smi`, '#!/bin/bash\necho "37, 61"; sleep 4; echo "[N/A], [N/A]"; sleep 3\n');
        GLib.chmod(`${tool}/nvidia-smi`, 0o755);
        GLib.setenv('PATH', `${tool}:${path}`, true);
        source._hasNvidia = () => true;
        const says = async what => {
            source._tried = undefined; // (or it waits half a minute)
            for (let i = 0; i < 80 && !what(); i++)
                await sleep(100);
            return what();
        };
        const isRead = () => source._nvidiaBusy === 0.37 && gpu.value.fraction >= 0.37 && gpu._heat?.celsius === 61;
        const isHeard = await says(isRead), text = gpu.labelText, isGone = await says(() => source._nvidia === null);
        this._check('an NVIDIA card is read', isHeard && isGone, `${isHeard} ${text} ${isGone}`);
        this._check('and once more after its tool has stopped', await says(isRead), gpu.labelText);
        delete source._hasNvidia;
        source.stop();
        GLib.setenv('PATH', path, true);
    }

    _check(name, ok, detail = '') {
        this._data.checks.push({name, ok: Boolean(ok), detail: String(detail)});
        console.log(`checked: ${name}`); // to see in shell.log what came after which
        this._write();
    }

    _write() {
        GLib.file_set_contents(`${OUT}/results.json`, JSON.stringify(this._data, null, 1));
    }

    async _setScale(wanted) {
        const [serial, monitors] = await displayConfig('GetCurrentState', null);
        const [[connector], modes] = monitors[0];
        const mode = modes.find(m => m[6]['is-current']) ?? modes[0];
        const scale = mode[5].reduce((a, b) => Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a);
        await displayConfig('ApplyMonitorsConfig', new GLib.Variant('(uua(iiduba(ssa{sv}))a{sv})',
            [serial, 1, monitors.map(([[name], all], i) => i === 0 ? [0, 0, scale, 0, true, [[connector, mode[0], {}]]]
                : [Math.round(mode[1] / scale), 0, 1, 0, false, [[name, (all.find(m => m[6]['is-current']) ?? all[0])[0], {}]]]), {'layout-mode': new GLib.Variant('u', 1)}]));
        await sleep(700);
        return scale;
    }

    async _shot(name) {
        const stream = Gio.File.new_for_path(`${OUT}/${name}.png`).replace(null, false, Gio.FileCreateFlags.NONE, null);
        await new Shell.Screenshot().screenshot(false, stream);
        stream.close(null);
    }

    // Minimise into the dock and back. GNOME turns animations off on software rendering (as here), and then
    // minimises at once with no effect: turn them on, and slow them down so screenshots land inside the effect.
    async _effectChecks(dock, win) {
        const st = St.Settings.get();
        st.uninhibit_animations();
        Main.messageTray.bannerBlocked = true; // no notification over the screenshots
        if (Main.messageTray._banner)
            Main.messageTray._hideNotification?.(true);
        const actor = win.get_compositor_private();
        const m = Main.layoutManager.primaryMonitor;
        win.move_resize_frame(false, m.x + 200, m.y + 120, 640, 420);
        await sleep(1200);
        const rect = win.get_buffer_rect();
        const fx = dock.docks.minimizeEffect;
        const target = fx?.target(win);
        this._check('the black hole aims at the window\'s own icon on the dock',
            target && target.icon === dock.icons.find(i => i.app.get_windows().includes(win)),
            target ? `${target.icon.accessible_name} at ${target.x},${target.y}` : 'no target');

        // The shape, worked out: whole at the start, all in the hole at the end, near side first between.
        const {strandAt, turnFor, EFFECTS} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/dock/effects.js`);
        const box = {x: 100, y: 100, width: 640, height: 420}, hole = [420, 900];
        const bounds = ss => [Math.min(...ss.map(t => t.x1)), Math.min(...ss.map(t => t.y1)),
            Math.max(...ss.map(t => t.x2)), Math.max(...ss.map(t => t.y2))];
        const shape = [];
        for (const side of ['bottom', 'top', 'left', 'right']) {
            // The hole beside the window for a side dock.
            const h = side === 'bottom' ? hole : {top: [420, 5], left: [10, 300], right: [1200, 300]}[side];
            const [l, t, r, b] = bounds(strandAt(0, box, h, side));
            const whole = Math.abs(l - 100) < 0.5 && Math.abs(t - 100) < 0.5 && Math.abs(r - 740) < 0.5 &&
                Math.abs(b - 520) < 0.5 && strandAt(0, box, h, side).every(x => x.brightness === 1 && x.alpha === 1);
            const gone = strandAt(1, box, h, side).every(x => Math.hypot((x.x1 + x.x2) / 2 - h[0], (x.y1 + x.y2) / 2 - h[1]) < 1 &&
                x.alpha === 0);
            shape.push(`${side}: whole ${whole}, gone ${gone}`);
            if (!whole || !gone)
                shape.push('FAILED');
        }
        const half = strandAt(0.5, box, hole);
        const fallen = st0 => {
            const c = [(st0.x1 + st0.x2) / 2, (st0.y1 + st0.y2) / 2];
            return 1 - Math.hypot(c[0] - hole[0], c[1] - hole[1]) / Math.hypot(420 - hole[0], (st0.y1 + st0.y2) / 2 - hole[1]);
        };
        const near = half.at(-1), far = half[0], middle = half[half.length >> 1];
        const length = bounds(half)[3] - bounds(half)[1];
        this._check('black hole shape: whole at the start, all in the hole at the end, spaghettified between',
            !shape.includes('FAILED') && near.y2 > 520 + 150 && middle.x2 - middle.x1 < 640 * 0.6 && length > 420 * 1.2 &&
            far.brightness > near.brightness,
            `${shape.join('; ')}; halfway: near side down to ${near.y2.toFixed(0)}, middle ${
                (middle.x2 - middle.x1).toFixed(0)} of 640 px wide, ${length.toFixed(0)} px long (was 420)`);

        // A maximised window with its icon in the middle of the dock: the icon moves a little either side of the
        // window's middle as the taskbar turns back into the dock, and the strand must keep to one side, not flip.
        const wide = {x: 0, y: 32, width: 1600, height: 880};
        const turn = turnFor(wide, [799, 950]);
        const middleAt = (hx, t) => {
            const ss = strandAt(0.5, wide, [hx, 950], 'bottom', undefined, t);
            const mid = ss[ss.length >> 1];
            return (mid.x1 + mid.x2) / 2;
        };
        const spread = xs => Math.max(...xs) - Math.min(...xs);
        const kept = [799, 800, 801].map(hx => middleAt(hx, turn));
        // As it was, choosing the side each frame (the test would miss the flip if this didn't flip either).
        const eachFrame = [799, 800, 801].map(hx => middleAt(hx, turnFor(wide, [hx, 950])));
        this._check('black hole: an icon in the middle, moving a pixel either way, doesn\'t flip the strand',
            spread(kept) < 5 && spread(eachFrame) > 50, `strand middle at x ${kept.map(x => x.toFixed(0))}; ` +
            `choosing the side each frame: ${eachFrame.map(x => x.toFixed(0))}`);

        // Every effect, worked out for each side: the window exactly as it is at the start, nothing of it left at
        // the end, no jumps on the way, and sums that hold up with the icon in odd places (under the window too).
        const corners = q => {
            const a = (q.angle ?? 0) * Math.PI / 180, [cx, cy] = [(q.x1 + q.x2) / 2, (q.y1 + q.y2) / 2];
            return [[q.x1, q.y1], [q.x2, q.y1], [q.x1, q.y2], [q.x2, q.y2]].map(([x, y]) =>
                [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
        };
        const extent = (qs, faded = false) => {
            const seen = qs.filter(q => faded ? !q.shape : q.alpha > 0.02) // (specks come and go)
               .flatMap(corners);
            const [xs, ys] = [seen.map(c => c[0]), seen.map(c => c[1])];
            return seen.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null;
        };
        for (const [id, effect] of Object.entries(EFFECTS)) {
            const wrong = [];
            for (const [side, h, scale] of [['bottom', [420, 900]], ['bottom', [1300, 900]], ['bottom', [300, 400]],
                ['top', [420, 5]], ['left', [10, 300]], ['right', [1200, 300]]].flatMap(place => [0.5, 1, 2].map(scale => [...place, scale]))) {
                const move = {rect: box, hole: h, side, size: 48, turn: turnFor(box, h, side), scale};
                const start = effect.at(0, move), e0 = extent(start);
                const area = start.reduce((n, q) => n + (q.x2 - q.x1) * (q.y2 - q.y1), 0);
                // Each piece shows the part of the window it is over.
                const inPlace = start.every(q => Math.abs(q.x1 - (100 + 640 * q.s1)) < 1 && Math.abs(q.y1 - (100 + 420 * q.t1)) < 1 &&
                    Math.abs(q.x2 - (100 + 640 * q.s2)) < 1 && Math.abs(q.y2 - (100 + 420 * q.t2)) < 1);
                if (!e0 || [100, 100, 740, 520].some((v, i) => Math.abs(v - e0[i]) > 1) || Math.abs(area - 640 * 420) > 700 ||
                    !inPlace || start.some(q => q.angle || q.brightness < 0.99 || q.alpha < 0.99))
                    wrong.push(`${side} ${h}: starts at ${e0?.map(Math.round)}, area ${Math.round(area)}, in place ${inPlace}`);
                if (extent(effect.at(1, move)))
                    wrong.push(`${side} ${h}: still there at the end`);
                let last = e0, jump = 0;
                for (let i = 1; i <= 200; i++) {
                    const qs = effect.at(i / 200, move);
                    if (!qs.every(q => ['x1', 'y1', 'x2', 'y2', 's1', 't1', 's2', 't2', 'brightness', 'alpha'].every(k => Number.isFinite(q[k])) &&
                        q.x2 >= q.x1 && q.y2 >= q.y1)) {
                        wrong.push(`${side} ${h}: bad numbers at ${i / 200}`);
                        break;
                    }
                    const now = extent(qs, true);
                    if (now && last)
                        jump = Math.max(jump, ...now.map((v, k) => Math.abs(v - last[k])));
                    last = now;
                }
                if (jump > 60)
                    wrong.push(`${side} ${h}, scale ${scale}: jumps ${Math.round(jump)} px in 1/200 of the way`);
            }
            this._check(`${id}: starts as the window is, moves smoothly, ends in the icon, on every side, at every scale`, !wrong.length,
                wrong.join('; '));
        }

        // For real, slowed down eight times (4.5 s): two screenshots on the way in.
        st.slow_down_factor = 8;
        const running = () => fx._running.get(actor);
        const before = running();
        win.minimize(); // (mutter starts the effects a moment later)
        const during = Boolean(await waitFor(running, 1000, 10));
        const progress = [];
        for (const t of [1300, 1400]) {
            await sleep(t);
            progress.push(running()?.flying.progress ?? -1);
            await this._shot(`blackhole-${progress.length}`);
        }
        const finished = await waitFor(() => !running() && !actor.visible, 6000);
        this._check('minimising: the window falls into the black hole, then is minimised',
            !before && during && progress[0] > 0.1 && progress[1] > progress[0] && progress[1] < 1 && finished &&
            win.minimized, `effect ${during}, progress at the shots ${progress.map(p => p.toFixed(2))}, ` +
            `finished ${Boolean(finished)}, visible ${actor.visible}`);
        const g = target.icon;
        const [ix, iy] = g.get_transformed_position();
        this._data.blackhole = {top: Main.layoutManager.panelBox.height, window: {x: rect.x, y: rect.y, width: rect.width, height: rect.height},
            icon: {x: ix, y: iy, width: g.width, height: g.height}, progress};

        // Restoring: it pours back out, and ends exactly as it was.
        win.unminimize();
        const out = Boolean(await waitFor(running, 1000, 10));
        await sleep(1500); // of 3.7 s: still on its way out
        this._data.blackhole.restoring = running()?.flying.progress ?? -1;
        await this._shot('blackhole-restoring');
        const restored = await waitFor(() => !running() && actor.visible &&
            !Main.wm._unminimizing.has(actor), 6000);
        await sleep(300);
        const r2 = win.get_buffer_rect();
        this._check('restoring: the window pours out of the icon and is back as it was',
            out && restored && actor.x === r2.x && actor.y === r2.y && actor.scale_x === 1 && actor.opacity === 255 &&
            r2.x === rect.x && r2.y === rect.y, `effect ${out}, at ${actor.x},${actor.y} (was ${rect.x},${rect.y}), ` +
            `scale ${actor.scale_x}, opacity ${actor.opacity}`);

        // Restored halfway through falling in: it comes straight back out, nothing left behind.
        st.slow_down_factor = 4;
        win.minimize();
        await sleep(500);
        win.unminimize();
        const back = await waitFor(() => !running() && actor.visible && !win.minimized &&
            !Main.wm._minimizing.has(actor) && !Main.wm._unminimizing.has(actor), 6000);
        await sleep(300);
        this._check('restoring while it falls in brings it straight back',
            back && actor.opacity === 255 && actor.scale_x === 1 && !fx._running.size &&
            Main.layoutManager.uiGroup.get_children().every(c => c.constructor.name !== 'FlyingWindow'),
            `back ${Boolean(back)}, opacity ${actor.opacity}, still running ${fx._running.size}`);

        // The other effects for real, in and out, with pictures of the way in.
        this._data.effects = {};
        for (const id of Object.keys(EFFECTS).filter(e => e !== 'black-hole')) {
            dock.settings.set_string('minimize-effect', id);
            st.slow_down_factor = 4;
            win.minimize();
            const went = Boolean(await waitFor(running, 1000, 10));
            const used = running()?.flying._effect === EFFECTS[id];
            const shots = [];
            for (const at of [0.3, 0.5, 0.7]) {
                await waitFor(() => !running() || running().flying.progress >= at, 6000, 10);
                shots.push(running()?.flying.progress ?? -1);
                await this._shot(`effect-${id}-${shots.length}`);
            }
            const down = await waitFor(() => !running() && !actor.visible && win.minimized, 8000);
            st.slow_down_factor = 1;
            win.unminimize();
            const came = Boolean(await waitFor(running, 1000, 10));
            const up = await waitFor(() => !running() && actor.visible && !Main.wm._unminimizing.has(actor), 6000);
            await sleep(200);
            const now = win.get_buffer_rect();
            this._data.effects[id] = {shots};
            this._check(`${id}: minimises and restores the window, back as it was`,
                went && used && down && came && up && shots[0] > 0 && actor.opacity === 255 && actor.scale_x === 1 &&
                now.x === rect.x && now.y === rect.y && !fx._running.size,
                `in ${went} (this effect ${used}), minimised ${Boolean(down)}, out ${came}, restored ${Boolean(up)}, shots at ${
                    shots.map(x => x.toFixed(2))}, opacity ${actor.opacity}, at ${now.x},${now.y}`);
        }

        // The speed and scale settings.
        const timed = async speed => {
            dock.settings.set_int('effect-speed', speed);
            const times = [];
            for (const minimise of [true, false]) {
                minimise ? win.minimize() : win.unminimize();
                await waitFor(running, 1000, 5);
                const from = GLib.get_monotonic_time();
                await waitFor(() => !running(), 8000, 5);
                times.push((GLib.get_monotonic_time() - from) / 1000);
                await sleep(300);
            }
            return times;
        };
        dock.settings.set_string('minimize-effect', 'spin'); // 480 ms in, 420 out
        const [slow, usual, fast] = [await timed(25), await timed(100), await timed(300)];
        this._check('the animation speed setting: slower, as designed, faster', slow.every(t => t > 1500 && t < 2600) &&
            usual.every(t => t > 350 && t < 900) && fast.every(t => t < 330),
            [slow, usual, fast].map(ts => ts.map(Math.round)).join(' | '));
        dock.settings.reset('effect-speed');
        dock.settings.set_int('effect-scale', 200);
        win.minimize();
        await waitFor(running, 1000, 5);
        const used = running()?.flying.move.scale;
        await waitFor(() => !running(), 6000);
        win.unminimize();
        await waitFor(() => !running() && actor.visible && !Main.wm._unminimizing.has(actor), 6000);
        this._check('the animation scale setting reaches the effect', used === 2, `${used}`);
        dock.settings.reset('effect-scale');

        // "GNOME" in the dock's settings: GNOME's own animation.
        dock.settings.set_string('minimize-effect', 'gnome');
        win.minimize();
        const gnomeOwn = Boolean(await waitFor(() => Main.wm._minimizing.has(actor), 1000, 10)) && !running();
        await waitFor(() => !actor.visible, 6000);
        win.unminimize();
        await waitFor(() => actor.visible && !Main.wm._unminimizing.has(actor), 6000);
        dock.settings.reset('minimize-effect');
        this._check('set to GNOME, windows minimise with GNOME\'s own animation', gnomeOwn);
        st.slow_down_factor = 1;
        st.inhibit_animations();
        await sleep(500);
    }

    // Stretching only for a maximised window (and its switch), transparency, the icon zoom frame by frame, Show
    // Apps at the start and with an image, the resource manager in the dock's menu.
    async _lookChecks(dock, win) {
        const s = dock.settings;
        const m = m0();
        const top = Main.layoutManager.panelBox.height;
        const taskbar = () => waitFor(() => dock.placement.isTaskbar && dock.placement.taskbarProgress === 1, 1500);
        win.unminimize();
        win.move_resize_frame(false, m.x, m.y + top, m.width / 2, m.height - top);
        await sleep(1200);
        this._check('a window tiled to full height doesn\'t stretch the dock', !await taskbar(),
            `${JSON.stringify(win.get_frame_rect())}`);
        const max = on => {
            if (win.set_maximize_flags)
                on ? win.maximize() : win.unmaximize();
            else
                on ? win.maximize(3) : win.unmaximize(3);
        };
        max(true);
        this._check('a maximised one does', await taskbar());
        s.set_boolean('stretch', false);
        const back = await waitFor(() => !dock.placement.isTaskbar && dock.placement.taskbarProgress === 0, 2500);
        await sleep(400);
        this._check('with stretching switched off it is a dock again', back && dock.width < m.width);
        s.reset('stretch');
        await taskbar();
        max(false);
        await waitFor(() => dock.placement.taskbarProgress === 0, 3000);

        const alpha = () => dock.look.backdrop.bgActor.get_theme_node().get_background_color().alpha;
        const before = alpha();
        s.set_int('transparency', 60);
        await sleep(100);
        const more = alpha();
        s.set_boolean('transparent', false);
        await sleep(100);
        this._check('the transparency slider and switch set the background', Math.abs(before - 209) <= 1 &&
            Math.abs(more - 102) <= 1 && alpha() === 255, `${before}, 60%: ${more}, off: ${alpha()}`);
        s.reset('transparency');
        s.reset('transparent');

        // The zoom, with a mouse sweeping along the dock.
        win.minimize();
        s.set_string('hide-mode', 'fixed');
        St.Settings.get().uninhibit_animations();
        await sleep(1500);
        const mouse = global.stage.get_context().get_backend().get_default_seat()
            .create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
        const move = (x, y) => mouse.notify_absolute_motion(GLib.get_monotonic_time(), x, y);
        const items = dock.zoomItems.filter(i => i.setZoom);
        const y = dock.y + dock.height / 2;
        const rest = items.map(i => i.get_transformed_position()[0]);
        move(800, 300);
        await sleep(300);
        let layouts = 0;
        const lid = dock.connect('notify::allocation', () => layouts++);
        const frames = [];
        let sweeping = true;
        const draw = dock.zoom._apply;
        const costs = [];
        dock.zoom._apply = function () {
            const t0 = GLib.get_monotonic_time();
            draw.call(this);
            costs.push((GLib.get_monotonic_time() - t0) / 1000);
        };
        const fid = dock.zoom._timeline.connect('new-frame', () => {
            if (!sweeping)
                return;
            const [px] = global.get_pointer();
            const edges = items.map(i => {
                const [x] = i.get_transformed_position();
                return [x, x + i.get_transformed_size()[0]];
            });
            frames.push({t: GLib.get_monotonic_time() / 1000, strength: dock.zoom.strength, px,
                scales: items.map(i => i.scale_x), edges, bg: dock.look.backdrop.bgActor.width});
        });
        const [from, to] = [dock.x + 4, dock.x + dock.width - 4];
        move(from, y);
        for (let i = 0; i <= 120; i++) {
            move(from + (to - from) * i / 120, y);
            await sleep(8);
        }
        sweeping = false; // the mouse jumps next, which no hand does
        const mid = items[Math.floor(items.length / 2)];
        const [mx] = [dock.x + mid.get_allocation_box().x1 + mid.width / 2];
        move(mx, y);
        await waitFor(() => !dock.zoom.running, 3000);
        await sleep(100);
        const factor = dock.zoom.factor;
        const at = mid.get_transformed_position()[0] + mid.get_transformed_size()[0] / 2;
        this._check('the icon under the pointer grows to the size set, and stays under it',
            Math.abs(mid.scale_x - factor) < 0.01 && Math.abs(at - mx) < 1.5, `×${mid.scale_x.toFixed(3)} of ×${factor
            }, middle at ${at.toFixed(1)}, pointer ${mx.toFixed(1)}`);
        const bg = dock.look.backdrop.bgActor;
        const [bx] = bg.get_transformed_position();
        const ends = [items[0], items.at(-1)].map(i => i.get_transformed_position()[0]);
        const lastEnd = ends[1] + items.at(-1).get_transformed_size()[0];
        this._check('the background widens to hold the zoomed icons', bx <= ends[0] + 1 && bx + bg.width >= lastEnd - 1 &&
            bg.width > dock.width + 10, `background ${bx.toFixed(0)}-${(bx + bg.width).toFixed(0)}, icons ${
            ends[0].toFixed(0)}-${lastEnd.toFixed(0)}, dock ${dock.width}`);
        await this._shot('zoom');
        const stopped = costs.length;
        await sleep(700);
        this._check('at rest under a still pointer nothing is redrawn', costs.length === stopped && !dock.zoom.running,
            `${costs.length - stopped} frames`);
        sweeping = true;
        const leaves = frames.length;
        move(800, 300);
        await waitFor(() => dock.zoom.strength === 0 && !dock.zoom.running, 3000);
        await sleep(100);
        const again = items.map(i => i.get_transformed_position()[0]);
        this._check('leaving puts every icon back exactly', items.every(i => i.scale_x === 1 && i.translation_x === 0) &&
            again.every((x, i) => Math.abs(x - rest[i]) < 0.01) && bg.width === dock.width);
        dock.disconnect(lid);
        dock.zoom._timeline.disconnect(fid);
        // Smooth: how far an icon's size changes between two frames, allowing for how long the frame was; no overlap.
        let jump = 0, overlap = 0;
        delete dock.zoom._apply;
        for (let f = 1; f < frames.length; f++) {
            if (f === leaves)
                continue;
            const dt = Math.max(frames[f].t - frames[f - 1].t, 16);
            const moved = Math.abs(frames[f].px - frames[f - 1].px);
            frames[f].scales.forEach((v, i) => {
                const step = Math.abs(v - frames[f - 1].scales[i]);
                jump = Math.max(jump, step / (dt / 16.7 + moved / 8));
            });
            frames[f].edges.slice(1).forEach(([x], i) => (overlap = Math.max(overlap, frames[f].edges[i][1] - x)));
        }
        const gaps = frames.slice(1).map((f, i) => f.t - frames[i].t).sort((a, b) => a - b);
        costs.sort((a, b) => a - b);
        const cost = costs[Math.floor(costs.length * 0.95)];
        this._check('the zoom is smooth: no jump between frames, icons never overlap, nothing laid out again',
            frames.length > 40 && jump < 0.13 && overlap < 1.5 && layouts === 0 && cost < 4,
            `${frames.length} frames, largest step ${jump.toFixed(3)}, overlap ${overlap.toFixed(1)} px, ${
                layouts} layouts, frame time median ${gaps[gaps.length >> 1]?.toFixed(1)} ms, of it ours ${cost.toFixed(2)} ms`);
        this._data.zoom = {frames: frames.length, jump, overlap, layouts, median: gaps[gaps.length >> 1],
            p95: gaps[Math.floor(gaps.length * 0.95)], cost};
        // On a side dock: away from the edge, making room along it.
        for (const side of ['left', 'right']) {
            s.set_string('position', side);
            await sleep(700);
            const [cx, cy] = mid.get_transformed_position();
            move(cx + mid.width / 2, cy + mid.height / 2);
            const grown = await waitFor(() => dock.zoom.strength === 1 && !dock.zoom.running, 3000);
            const [gx] = mid.get_transformed_position();
            const edge = side === 'left' ? gx - cx : gx + mid.get_transformed_size()[0] - cx - mid.width;
            this._check(`icons zoom on a dock on the ${side}, away from the edge`, grown && mid.scale_x > 1.5 &&
                Math.abs(edge) < 1 && items[0].translation_y < 0 && items.at(-1).translation_y > 0 &&
                items.every(i => i.translation_x === 0), `×${mid.scale_x.toFixed(2)}, edge moved ${edge.toFixed(1)
                }, strength ${dock.zoom.strength}, hover ${dock.hover}, enabled ${dock.zoom.enabled}`);
            await this._shot(`zoom-${side}`);
            move(800, 300);
            await waitFor(() => dock.zoom.strength === 0, 3000);
        }
        s.reset('position');
        await sleep(700);
        s.set_boolean('icon-zoom', false);
        move(mx, y);
        await sleep(500);
        this._check('switched off, nothing zooms', items.every(i => i.scale_x === 1));
        s.reset('icon-zoom');
        move(800, 300);
        await sleep(300);

        // Not floating, the dock sits against its edge, square there, on every side.
        s.set_boolean('floating', false);
        for (const side of ['left', 'right', 'bottom']) {
            s.set_string('position', side);
            await sleep(800);
            const node = dock.look.backdrop.bgActor.get_theme_node();
            const round = [St.Corner.TOPLEFT, St.Corner.TOPRIGHT, St.Corner.BOTTOMRIGHT, St.Corner.BOTTOMLEFT]
                .map(c => node.get_border_radius(c)).join();
            const gap = {left: dock.x - m.x, right: m.x + m.width - dock.x - dock.width,
                bottom: m.y + m.height - dock.y - dock.height}[side];
            const want = {left: '0,17,17,0', right: '17,0,0,17', bottom: '18,18,0,0'}[side]; // half its half thickness
            this._check(`not floating, the dock sits against the ${side} edge, its corners there square`,
                Math.abs(gap) < 0.01 && round === want && !dock.placement.isTaskbar, `gap ${gap}, corners ${round}`);
            await this._shot(`stuck-${side}`);
        }
        s.reset('position');
        const hidden = () => dock.translation_y !== 0 && dock.y + dock.translation_y === m.y + m.height - 1;
        s.set_string('hide-mode', 'autohide');
        this._check('and still hides, all but its edge strip', await waitFor(hidden, 4000),
            `at ${dock.y + dock.translation_y} of ${m.y + m.height}`);
        s.set_string('hide-mode', 'fixed');
        s.reset('floating');
        await sleep(800);
        this._check('floating again, it leaves its gap', m.y + m.height - dock.y - dock.height === 6);

        // Show Apps
        const shown = () => dock.get_children().filter(c => c.visible);
        s.set_boolean('show-apps-first', true);
        await sleep(300);
        this._check('Show Apps moves to the left end', shown()[0] === dock.showApps);
        const image = GLib.build_filenamev([GLib.get_tmp_dir(), 'show-apps.svg']);
        GLib.file_set_contents(image, '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">' +
            '<circle cx="48" cy="48" r="44" fill="#ff00aa"/></svg>');
        s.set_string('show-apps-image', Gio.File.new_for_path(image).get_uri());
        await sleep(600);
        await this._shot('show-apps');
        const [sx, sy] = dock.showApps.image.get_transformed_position();
        this._data.showApps = {x: sx + dock.showApps.image.width / 2, y: sy + dock.showApps.image.height / 2};
        this._check('Show Apps takes an image', dock.showApps.customPicture?.file.get_path() === image);
        GLib.unlink(image);
        dock.showApps.setIconSize(dock.iconSize);
        const isGone = await waitFor(() => dock.showApps.customPicture === null, 3000);
        this._check('an image that is gone gives GNOME\'s icon back', isGone &&
            dock.showApps.image.pictures[0].icon_name === 'view-app-grid-symbolic');
        s.reset('show-apps-image');
        s.reset('show-apps-first');

        const other = Shell.AppSystem.get_default().get_installed().find(a => a.should_show() &&
            a.get_id() !== s.get_string('resource-manager'));
        s.set_string('resource-manager', other.get_id());
        dock.dockMenu.openAt(m.x + 10, m.y + m.height - 10);
        await sleep(200);
        const label = dock.dockMenu._getMenuItems()[0].label.text;
        dock.dockMenu.close();
        this._check('the dock menu offers the resource manager chosen', label === other.get_name(), label);
        await this._systemMonitorChecks(dock);
        s.set_string('hide-mode', 'intellihide');
        win.unminimize();
        await sleep(800);
    }

    // With none chosen, or the chosen one gone, the one that is installed.
    async _systemMonitorChecks(dock) {
        const s = dock.settings, {systemMonitor} = await import(`file://${Main.extensionManager.lookup(DOCK).path}/shared/systemMonitors.js`);
        const app = (id, categories = 'System;', terminal = false, shows = true) => ({get_id: () => id, get_categories: () => categories,
            get_boolean: () => terminal, should_show: () => shows});
        const [gnome, resources, own, top, editor] = [app('org.gnome.SystemMonitor.desktop'), app('net.nokyan.Resources.desktop'),
            app('some.Watcher.desktop', 'GTK;Monitor;'), app('btop.desktop', 'System;Monitor;', true), app('editor.desktop', null)];
        const found = (apps, chosen) => systemMonitor(apps, chosen)?.get_id() ?? null;
        const all = [found([editor, resources]), found([top, own, editor]), found([top]), found([resources, gnome]), found([editor]),
            found([resources, editor], 'editor.desktop'), found([resources], 'gone.desktop')];
        this._check('it finds the system monitor there is', all.join() === ['net.nokyan.Resources.desktop', 'some.Watcher.desktop', 'btop.desktop',
            'org.gnome.SystemMonitor.desktop', null, 'editor.desktop', 'net.nokyan.Resources.desktop'].join(), all);
        const real = systemMonitor(Shell.AppSystem.get_default().get_installed());
        for (const chosen of ['', 'gone.desktop']) {
            s.set_string('resource-manager', chosen);
            dock.dockMenu.openAt(dock.monitor.x + 10, dock.monitor.y + dock.monitor.height - 10);
            await sleep(300);
            const [item] = dock.dockMenu._getMenuItems();
            if (!chosen)
                await this._shot('dock-menu-monitor');
            dock.dockMenu.close();
            this._check(`the menu offers it${chosen ? ', also when the chosen one is gone' : ''}`, real && item.sensitive && item.label.text === real.get_name(), item.label.text);
        }
        const file = `${GLib.get_user_data_dir()}/applications/watcher.desktop`, sign = `${GLib.get_tmp_dir()}/watcher-opened`;
        GLib.mkdir_with_parents(GLib.path_get_dirname(file), 0o755);
        GLib.file_set_contents(file, `[Desktop Entry]\nType=Application\nName=Watcher\nExec=touch ${sign}\n`);
        await waitFor(() => Shell.AppSystem.get_default().lookup_app('watcher.desktop'), 9000);
        s.set_string('resource-manager', 'watcher.desktop');
        s.set_boolean('show-cpu', true);
        const meter = await waitFor(() => dock.widgetFor('show-cpu'), 3000);
        meter.activate();
        const isThere = () => GLib.file_test(sign, GLib.FileTest.EXISTS);
        await waitFor(isThere, 5000);
        this._check('a meter opens it', isThere());
        GLib.unlink(file);
        ['show-cpu', 'resource-manager'].forEach(key => s.reset(key));
    }

    // Corners from square to half circles, floating and not, at the bottom and on a side: what is at the ends keeps its
    // padding all round. And the separators.
    async _cornerAndSeparatorChecks(dock, win) {
        const s = dock.settings;
        win.minimize();
        s.set_string('hide-mode', 'fixed');
        s.set_strv('folders', [Gio.File.new_for_path('/tmp').get_uri()]);
        // The least room between the dock's outline and the box (corners 12 px round) of its first and last item.
        const room = () => {
            const [R, W, H] = [dock.placement.cornerRadius, dock.width, dock.height];
            const items = dock.get_children().filter(c => c.visible && c.has_style_class_name('dockster-item'));
            const boxes = [items[0], items.at(-1)].map(i => i.get_allocation_box());
            let least = Infinity;
            for (const b of boxes) {
                for (const [cx, sx] of [[b.x1 + 12, -1], [b.x2 - 12, 1]]) {
                    for (const [cy, sy] of [[b.y1 + 12, -1], [b.y2 - 12, 1]]) {
                        for (let a = 0; a <= 90; a += 5) { // round this corner of the box
                            const x = cx + sx * 12 * Math.cos(a * Math.PI / 180), y = cy + sy * 12 * Math.sin(a * Math.PI / 180);
                            const [dx, dy] = [Math.min(x, W - x), Math.min(y, H - y)];
                            least = Math.min(least, dx < R && dy < R ? R - Math.hypot(R - dx, R - dy) : Math.min(dx, dy));
                        }
                    }
                }
            }
            return least;
        };
        const wrong = [], radii = [];
        for (const [position, floating] of [['bottom', true], ['bottom', false], ['left', true], ['right', false]]) {
            s.set_string('position', position);
            s.set_boolean('floating', floating);
            for (const round of [0, 25, 50, 75, 100]) {
                s.set_int('corner-roundness', round);
                await sleep(350);
                const half = (dock.vertical ? dock.width : dock.height) / 2;
                const node = dock.look.backdrop.bgActor.get_theme_node();
                const drawn = Math.max(...[0, 1, 2, 3].map(c => node.get_border_radius(c)));
                radii.push(drawn);
                const least = room();
                if (Math.abs(drawn - half * round / 100) > 1.01 || Math.abs(least - 6) > 0.6)
                    wrong.push(`${position}, floating ${floating}, ${round}%: radius ${drawn} of ${half}, room ${least.toFixed(1)}`);
                if (round % 50 === 0)
                    await this._shot(`corners-${position}-${floating ? 'floating' : 'edge'}-${round}`);
            }
        }
        this._check('corners from square to half circles, the padding round the icons always the same', !wrong.length,
            `${wrong.join('; ')} (radii ${radii})`);
        s.reset('corner-roundness');
        s.reset('floating');

        const separators = () => dock.get_children().filter(c => c.visible && c.style_class === 'dockster-separator');
        const looks = new Set();
        for (const position of ['bottom', 'left']) {
            s.set_string('position', position);
            for (const style of ['line', 'faded', 'double', 'bar', 'dots']) {
                s.set_string('separator-style', style);
                await sleep(300);
                const one = separators()[0];
                looks.add(`${style} ${position === 'bottom' ? one?.width : one?.height}`);
                await this._shot(`separator-${position}-${style}`);
            }
        }
        s.reset('position');
        s.reset('separator-style');
        await sleep(300);
        const [before, wide] = [separators().length, dock.width];
        s.set_boolean('separators', false);
        await sleep(300);
        this._check('separators in five styles, the same on a side, and none when switched off', looks.size === 5 && before > 0 &&
            !separators().length && dock.width < wide, `${[...looks].join(', ')}; ${before} before, ${separators().length} off`);
        s.reset('separators');
        s.reset('folders');
        s.set_string('hide-mode', 'intellihide');
        win.unminimize();
        await sleep(800);
    }

    // Names switched off, previews larger and smaller.
    async _hoverChecks(dock, win) {
        const s = dock.settings;
        const icon = dock.iconFor(Shell.WindowTracker.get_default().get_window_app(win)?.get_id());
        s.set_boolean('preview-focused-app', true);
        const named = dock.previews.open(dock.showApps);
        s.set_boolean('show-labels', false);
        const unnamed = dock.previews.open(dock.showApps);
        this._check('names on hover can be switched off, previews staying', named === 'label' && unnamed === null &&
            !dock.previews.isOpen && dock.previews.open(icon) === 'previews', `${named}, ${unnamed}`);
        s.reset('show-labels');
        const widths = [];
        for (const size of [50, 100, 250]) {
            s.set_int('preview-size', size);
            dock.previews.open(icon);
            await sleep(400);
            const popup = dock.previews.popup;
            widths.push(popup.width);
            const m = m0();
            if (popup.x < m.x || popup.y < m.y || popup.x + popup.width > m.x + m.width || popup.y + popup.height > dock.y)
                widths.push('off the screen');
            await this._shot(`preview-${size}`);
        }
        this._check('previews from half to two and a half times the size', widths.length === 3 && widths[1] - widths[0] === 110 &&
            widths[2] - widths[1] === 330, widths.join());
        // Eight of them at the largest still fit.
        const many = [];
        for (const position of ['bottom', 'left']) {
            s.set_string('position', position);
            const [w, h] = dock.previews._previewSize(8);
            const m = m0();
            many.push(position === 'bottom' ? 8 * (w + 20) <= m.width : 8 * (h + 56) <= m.height, w > 0 && h > 0);
        }
        this._check('many previews shrink to fit on the screen', many.every(Boolean), many.join());
        for (const key of ['position', 'preview-size', 'preview-focused-app'])
            s.reset(key);
        dock.previews.close();
        await sleep(500);
    }

    // Files dragged from an app (tests/testapp.py) with a real mouse onto a folder on the dock; Files does the rest.
    async _fileChecks(dock, win) {
        // The new mouse starts in the hot corner.
        new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
        Main.overview.hide();
        await waitFor(() => !Main.overview.visible, 4000);
        const s = dock.settings;
        s.set_string('hide-mode', 'fixed');
        const home = GLib.get_home_dir();
        const file = `${home}/drag me.txt`, inbox = `${home}/Inbox`;
        const there = path => GLib.file_test(path, GLib.FileTest.EXISTS);
        GLib.mkdir_with_parents(inbox, 0o755);
        GLib.mkdir_with_parents(`${home}/Other`, 0o755);
        GLib.file_set_contents(file, 'hello');
        const uri = pinFolder(dock, inbox);
        pinFolder(dock, `${home}/Other`);
        win.move_resize_frame(false, 480, 200, 640, 420);
        win.activate(global.get_current_time());
        const icon = await waitFor(() => dock.items.folders.get(uri), 3000);
        await sleep(800);
        const seat = global.stage.get_context().get_backend().get_default_seat();
        const mouse = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
        const keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        const now = () => GLib.get_monotonic_time();
        let at = [800, 300];
        const move = async (x, y, steps = 14) => {
            const [x0, y0] = at;
            for (let i = 1; i <= steps; i++) {
                mouse.notify_absolute_motion(now(), x0 + (x - x0) * i / steps, y0 + (y - y0) * i / steps);
                await sleep(16);
            }
            at = [x, y];
        };
        const button = state => mouse.notify_button(now(), Clutter.BUTTON_PRIMARY, Clutter.ButtonState[state]);
        const key = async (k, state) => {
            keyboard.notify_keyval(now(), k, Clutter.KeyState[state]);
            await sleep(80);
        };
        const pick = async () => {
            await move(800, 430);
            await sleep(150);
            button('PRESSED');
            await sleep(80);
            await move(840, 470);
        };
        const onto = async actor => {
            const [x, y] = actor.get_transformed_position();
            const [w, h] = actor.get_transformed_size();
            await move(x + w / 2, y + h / 2);
            await sleep(300);
        };
        const drops = dock.fileDrops;
        const marked = () => icon.has_style_class_name('dockster-drop-onto');

        await pick();
        await onto(icon);
        this._check('files dragged onto a folder on the dock: it is marked, and a label says what happens', drops.icon === icon && marked() &&
            icon.scale_x > 1.1 && drops.label?.text === 'Move or copy “drag me.txt” to “Inbox”', `${drops.label?.text}, scale ${icon.scale_x}`);
        await this._shot('files-over');
        dock.queueRedisplay();
        await sleep(400);
        this._check('and it stays so when the dock is laid out again meanwhile', drops.icon === icon && marked() && icon.scale_x > 1.1, `scale ${icon.scale_x}`);
        await key(Clutter.KEY_Escape, 'PRESSED');
        await key(Clutter.KEY_Escape, 'RELEASED');
        await sleep(300);
        button('RELEASED');
        await sleep(400);
        this._check('Escape: nothing happens', !drops.menu && !marked() && !drops.label && !drops.over && there(file),
            `menu ${drops.menu}, marked ${marked()}, over ${drops.over}`);

        await pick();
        await onto(dock.showApps);
        const other = drops.icon;
        button('RELEASED');
        await sleep(400);
        this._check('dropped on anything else: nothing happens', !other && !drops.menu && there(file));

        await pick();
        await onto(icon);
        button('RELEASED');
        const menu = await waitFor(() => drops.menu?.isOpen && drops.menu, 3000);
        await sleep(300);
        await this._shot('files-ask');
        const items = menu?._getMenuItems() ?? [];
        this._check('dropped, it asks whether to move or copy', items.map(i => i.label?.text).join('|') ===
            'drag me.txt to Inbox|Move Here|Copy Here|Cancel', items.map(i => i.label?.text).join('|'));
        if (items[2]) {
            await onto(items[2]);
            button('PRESSED');
            await sleep(60);
            button('RELEASED');
        }
        const copied = await waitFor(() => there(`${inbox}/drag me.txt`), 20000);
        this._check('Copy Here: Files puts a copy there, the original stays', copied && there(file), `copied ${copied}, original ${there(file)}`);

        // From one folder's contents to the next: its contents, not the question of before nor its right-click menu.
        icon.openMenu().close(false);
        const next = dock.folderIcons.find(i => i !== icon);
        const click = async () => {
            button('PRESSED');
            await sleep(60);
            button('RELEASED');
            await sleep(500);
        };
        const open = () => [drops.menu, icon.menu, icon.stack, next.stack].map(m => Number(m?.isOpen ?? false)).join('');
        const names = () => icon.stack?.items.length;
        const seen = [];
        await onto(next);
        await click();
        seen.push(open());
        await onto(icon);
        await sleep(500);
        seen.push(`${open()} with ${names()}`);
        await this._shot('files-next-folder');
        await onto(next);
        await sleep(300);
        GLib.file_set_contents(`${inbox}/new.txt`, 'new');
        await onto(icon);
        await sleep(500);
        seen.push(`${open()} with ${names()}`);
        await click();
        seen.push(open());
        GLib.unlink(`${inbox}/new.txt`);
        this._check('from an open folder to the next: what is in it now, not the menus it had', seen.join() ===
            '0001,0010 with 1,0010 with 2,0000', `question, menu, contents, other's contents: ${seen.join()}`);

        // The same for an app's menu, which says what is true now.
        const app = dock.icons.find(i => i.windows.length);
        const shown = app.openMenu();
        shown.close(false);
        const count = () => {
            const flat = m => m._getMenuItems().flatMap(i => i._getMenuItems ? flat(i) : [i]);
            return flat(app.menu).map(i => i.label?.text).filter(Boolean);
        };
        const before = count();
        app.menu.removeAll();
        await onto(next);
        await click();
        await onto(app);
        await sleep(400);
        this._check('and from a folder to an app: its menu, made anew', app.menu.isOpen && before.length && count().join() === before.join(),
            `open ${app.menu.isOpen}: ${count().join()}; before: ${before.join()}`);
        app.menu.close(false);
        await sleep(300);

        // With Shift, moved without asking.
        GLib.unlink(`${inbox}/drag me.txt`);
        win.activate(global.get_current_time());
        await sleep(600);
        await pick();
        await key(Clutter.KEY_Shift_L, 'PRESSED');
        await onto(icon);
        const shift = drops.label?.text;
        button('RELEASED');
        await sleep(100);
        await key(Clutter.KEY_Shift_L, 'RELEASED');
        const moved = await waitFor(() => there(`${inbox}/drag me.txt`) && !there(file), 20000);
        this._check('with Shift it is moved, unasked', moved && shift === 'Move “drag me.txt” to “Inbox”', `${shift}, moved ${moved}`);

        // What doesn't go.
        const {comingInto, parseUris} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/dock/fileDrops.js`);
        const f = p => Gio.File.new_for_path(p);
        const going = comingInto(f('/a/b'), ['/a/b/x', '/a/b', '/a', '/a/c', '/ab'].map(f)).map(x => x.get_path());
        const uris = parseUris('# from a page\r\nhttps://example.org/a.png\r\nfile:///a%20b\r\n').map(x => x.get_path());
        this._check('not what is there already, a folder into itself, or web links', going.join() === '/a/c,/ab' && uris.join() === '/a b',
            `${going.join()}; ${uris.join()}`);

        // By the setting; and a hidden dock comes out for it.
        GLib.file_set_contents(file, 'again');
        GLib.unlink(`${inbox}/drag me.txt`);
        s.set_string('drop-action', 'copy');
        s.set_string('hide-mode', 'autohide');
        await move(800, 300);
        win.activate(global.get_current_time());
        const hidden = await waitFor(() => !dock.autohide.shown, 4000);
        await sleep(500);
        await pick();
        await move(800, 999);
        const out = await waitFor(() => dock.autohide.shown, 2000);
        await sleep(400);
        await onto(icon);
        await sleep(2500); // longer than it stays out by itself
        const stays = dock.autohide.shown, text = drops.label?.text;
        button('RELEASED');
        const again = await waitFor(() => there(`${inbox}/drag me.txt`), 20000);
        this._check('a hidden dock comes out for files and stays; set to copy, it copies', hidden && out && stays && again && there(file) &&
            text === 'Copy “drag me.txt” to “Inbox”', `hidden ${Boolean(hidden)}, out ${out}, stays ${stays}, ${text}, copied ${again}`);
        s.reset('drop-action');
        s.set_strv('folders', []);
        s.set_string('hide-mode', 'fixed');
        await move(800, 300);
        await sleep(600);
    }

    // The widgets (widgets.js), with a real mouse.
    async _widgetChecks(dock, win) {
        St.Settings.get().uninhibit_animations();
        new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
        const mutter = new Gio.Settings({schema_id: 'org.gnome.mutter'});
        const wm = new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'});
        mutter.set_boolean('dynamic-workspaces', false);
        wm.set_int('num-workspaces', 4);
        Main.overview.hide();
        await waitFor(() => !Main.overview.visible, 4000);
        const s = dock.settings;
        s.set_string('hide-mode', 'fixed');
        win.move_resize_frame(false, 480, 200, 640, 420);
        await sleep(600);
        const seat = global.stage.get_context().get_backend().get_default_seat();
        const mouse = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
        const now = () => GLib.get_monotonic_time();
        const move = async (x, y) => {
            mouse.notify_absolute_motion(now(), x, y);
            await sleep(120);
        };
        const middle = actor => {
            const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
            return [x + w / 2, y + h / 2];
        };
        const click = async (actor, button = Clutter.BUTTON_PRIMARY) => {
            await move(...middle(actor));
            mouse.notify_button(now(), button, Clutter.ButtonState.PRESSED);
            await sleep(60);
            mouse.notify_button(now(), button, Clutter.ButtonState.RELEASED);
            await sleep(450);
        };
        const scroll = async (actor, direction) => {
            await move(...middle(actor));
            mouse.notify_discrete_scroll(now(), Clutter.ScrollDirection[direction], Clutter.ScrollSource.WHEEL);
            await sleep(450);
        };
        await move(800, 100);
        s.set_boolean('icon-zoom', false); // the icons would move away from where the mouse is sent
        const KEYS = ['show-workspaces', 'show-cpu', 'show-memory', 'show-disk', 'show-gpu', 'show-network', 'show-tray',
            'show-digital-clock', 'show-analog-clock', 'show-calendar', 'show-trash'];
        const of = key => dock.widgetFor(key);

        this._check('all widgets are off at first', KEYS.every(k => !s.get_boolean(k)) && dock.widgets.length === 0 &&
            !dock.items._separators.widgets.get_parent());
        KEYS.toReversed().forEach(k => s.set_boolean(k, true));
        await sleep(3500); // two measurements
        const order = dock.get_children().filter(c => c.key?.startsWith?.('show-')).map(c => c.key);
        const wide = dock.widgets.map(w => Math.round(w.width / dock.showApps.width * 100) / 100);
        await this._shot('widgets-all');
        this._check('switched on, they are together before Show Apps', order.join() === KEYS.join() &&
            dock.get_children().at(-2) === dock.showApps && dock.items._separators.widgets.visible, `${order}; widths ${wide}`);
        const heights = new Set(dock.widgets.map(w => w.height));
        this._check('as high as an icon, and named', heights.size === 1 && [...heights][0] === dock.showApps.height &&
            dock.widgets.every(w => w.labelText && w.accessible_name === w.labelText), dock.widgets.map(w => w.labelText).join(' | '));

        // Meters.
        const meters = dock.widgets.filter(w => w.kind);
        const values = Object.fromEntries(meters.map(w => [w.kind, w.value.fraction]));
        this._check('the meters measure', ['cpu', 'memory', 'disk', 'network'].every(k => values[k] >= 0 && values[k] <= 1) &&
            values.memory > 0 && (values.gpu === null || values.gpu >= 0), JSON.stringify(values));
        await this._nvidiaChecks(meters.find(w => w.kind === 'gpu'), sleep);
        for (const look of ['bar', 'graph']) {
            s.set_string('meter-look', look);
            await sleep(200);
            await this._shot(`widgets-meters-${look}`);
        }
        s.reset('meter-look');

        // Calendar.
        const calendar = of('show-calendar');
        s.set_string('calendar-region', 'th-TH');
        s.set_string('calendar-shows', 'day-month-year');
        await sleep(200);
        const thai = calendar.labelText;
        this._check('the calendar in another region\'s way', thai.includes(`${new Date().getFullYear() + 543}`), thai);
        s.set_string('calendar-region', 'en-GB');
        dock.previews.open(calendar);
        await sleep(400);
        this._check('pointing at it says the full date', dock.previews.popup?.text === calendar.labelText &&
            calendar.labelText.includes(`${new Date().getFullYear()}`), dock.previews.popup?.text);
        dock.previews.close();
        const usual = Gio.AppInfo.get_default_for_type('text/calendar', false);
        s.set_string('calendar-app', 'not-there.desktop');
        s.set_string('calendar-click', 'app');
        if (!usual) {
            await click(calendar);
            const opened = Main.panel.statusArea.dateMenu.menu.isOpen;
            Main.panel.statusArea.dateMenu.menu.close(false);
            this._check('without a calendar app, a click opens GNOME\'s own calendar', opened);
        }
        s.reset('calendar-app');
        s.reset('calendar-click');

        // Clocks.
        const digital = of('show-digital-clock'), analog = of('show-analog-clock');
        const times = {};
        for (const format of ['24', '12', '12-ampm', 'system']) {
            s.set_string('digital-clock-format', format);
            times[format] = digital.time;
        }
        const hour = new Date().getHours();
        this._check('the digital clock\'s formats', times['24'].hours === `${hour}`.padStart(2, '0') && !times['12'].half &&
            times['12'].hours === `${hour % 12 || 12}` && times['12-ampm'].half === (hour < 12 ? 'AM' : 'PM') && times.system.hours,
            JSON.stringify(times));
        s.set_string('digital-clock-format', '12-ampm');
        const widths = [];
        for (const look of ['plain', 'card', 'stacked', 'flip', 'lcd', 'date']) {
            s.set_string('digital-clock-look', look);
            s.set_string('analog-clock-look', {plain: 'classic', card: 'numbers', stacked: 'minimal', flip: 'night', lcd: 'station', date: 'classic'}[look]);
            await sleep(250);
            widths.push(digital.width > analog.width * 1.3);
            await this._shot(`widgets-clock-${look}`);
        }
        this._check('every look is drawn; only the stacked digital one is as narrow as an icon', widths.join() === 'true,true,false,true,true,true', widths);
        let draws = 0;
        const {lookData} = analog;
        analog.lookData = (...args) => {
            draws++;
            return lookData.apply(analog, args);
        };
        await sleep(2300);
        const still = draws;
        s.set_boolean('analog-clock-seconds', true);
        await sleep(3300);
        this._check('a second hand moves every second; without one, nothing is drawn meanwhile', still <= 1 && draws - still >= 3, `${still}, then ${draws - still}`);
        delete analog.lookData;
        for (const key of ['analog-clock-seconds', 'digital-clock-look', 'analog-clock-look', 'digital-clock-format', 'calendar-region', 'calendar-shows'])
            s.reset(key);

        // Workspaces.
        const spaces = of('show-workspaces'), at = () => global.workspace_manager.get_active_workspace_index();
        await waitFor(() => spaces._marks.get_n_children() === 4, 3000);
        await sleep(300);
        const dots = spaces._marks.get_children();
        await click(spaces);
        const shown = await waitFor(() => Main.overview.visible && !Main.overview.animationInProgress, 4000);
        await this._shot('widgets-overview');
        spaces.activate();
        const back = await waitFor(() => !Main.overview.visible, 4000);
        this._check('a click on the workspaces shows them all, in the overview, without a menu; another goes back', shown && back && at() === 0 &&
            !spaces.menu?.isOpen, `${shown}, ${back}, at ${at()}`);
        global.workspace_manager.get_workspace_by_index(2).activate(global.get_current_time());
        const third = at();
        await sleep(600);
        const long = dots.map(dot => Math.round(dot.width));
        await this._shot('widgets-workspaces');
        this._check('a dot for each workspace, a long one for that in use', dots.length === 4 && third === 2 && long[2] > long[0] * 2 &&
            long[0] === long[3], `${dots.length} dots, at ${third}, ${long}`);
        await scroll(spaces, 'UP');
        const up = at();
        await scroll(spaces, 'DOWN');
        await scroll(spaces, 'DOWN');
        this._check('and the wheel moves along', up === 1 && at() === 3, `${up}, ${at()}`);
        global.workspace_manager.get_workspace_by_index(0).activate(global.get_current_time());
        wm.set_int('num-workspaces', 2);
        this._check('dots come and go with workspaces', await waitFor(() => spaces._marks.get_n_children() === 2, 3000));

        // System tray.
        const tray = of('show-tray'), quick = Main.panel.statusArea.quickSettings;
        const own = [quick.menu.sourceActor, quick.menu._arrowAlignment, quick.menu._boxPointer._userArrowSide];
        await click(tray);
        const box = quick.menu._boxPointer, [mx, my] = box.get_transformed_position();
        const [tx, ty] = middle(tray);
        await sleep(300);
        await this._shot('widgets-tray-open');
        const above = my + box.height <= dock.y + 12 && mx < tx && mx + box.width > tx;
        this._check('a click on the tray opens GNOME\'s system menu above it', quick.menu.isOpen && above && dock.busy,
            `open ${quick.menu.isOpen}, menu ${Math.round(mx)},${Math.round(my)} ${box.width}x${box.height}, tray ${Math.round(tx)},${Math.round(ty)}`);
        await click(tray);
        await sleep(300);
        this._check('another closes it, and the top bar has it back', !quick.menu.isOpen && !dock.menuOpen && own.join() ===
            [quick.menu.sourceActor, quick.menu._arrowAlignment, box._userArrowSide].join(), `open ${quick.menu.isOpen}, ${dock.menuOpen}`);
        await click(quick);
        const top = quick.menu.isOpen && box.get_transformed_position()[1] < 80;
        await sleep(200);
        quick.menu.close(false);
        this._check('where it opens as ever', top, `${box.get_transformed_position()}`);
        // There is no sound here: a stand-in for the device.
        const max = tray._control.get_vol_max_norm();
        const sink = {volume: 0.5 * max, is_muted: true, pushed: 0, push_volume() {
            this.pushed++;
        }, change_is_muted(muted) {
            this.is_muted = muted;
        }, disconnectObject() {}};
        tray._sink?.disconnectObject(tray);
        tray._sink = sink;
        await scroll(tray, 'UP');
        const louder = [Math.round(sink.volume / max * 100), sink.is_muted, sink.pushed];
        const label = tray.labelText;
        await scroll(tray, 'DOWN');
        await scroll(tray, 'DOWN');
        await this._shot('widgets-volume');
        const quieter = Math.round(sink.volume / max * 100);
        sink.volume = 0.98 * max;
        tray.changeVolume(0.05);
        const full = Math.round(sink.volume / max * 100);
        sink.volume = 0.02 * max;
        tray.changeVolume(-0.05);
        this._check('the wheel over the tray changes the volume', louder[0] > 50 && !louder[1] && louder[2] >= 1 && label.includes(`${louder[0]}%`) &&
            quieter < louder[0] && full === 100 && sink.volume === 0 && sink.is_muted, `${louder}; ${quieter}; ${full}; ${label}`);
        sink.volume = 0.6 * max;
        sink.is_muted = false;
        for (const look of ['row', 'pill', 'volume', 'gear']) {
            s.set_string('tray-look', look);
            await sleep(200);
            await this._shot(`widgets-tray-${look}`);
        }
        s.reset('tray-look');
        tray._sink = null;

        // Trash.
        const trash = of('show-trash'), home = GLib.get_home_dir();
        const run = command => new Promise(r => Gio.Subprocess.new(['bash', '-c', command], 0).wait_async(null, r));
        const empty = trash.state;
        await this._shot('widgets-trash-empty');
        await run(`cd "${home}" && echo hi > one.txt && gio trash one.txt`);
        const some = await waitFor(() => trash.state === 'items' && trash.labelText.startsWith('Trash: 1 item, 3'), 6000);
        await sleep(300);
        await this._shot('widgets-trash-items');
        s.set_int('trash-full-size', 1);
        await run(`cd "${home}" && truncate -s 1100M big.bin && gio trash big.bin`);
        const filled = await waitFor(() => trash.state === 'full', 6000);
        await sleep(300);
        await this._shot('widgets-trash-full');
        const says = trash.labelText.replaceAll('\u00a0', ' ');
        this._check('the trash is empty, has something in it, or is full', empty === 'empty' && some && filled && says.startsWith('Trash is full: 2 items, 1.2 GB'),
            `${empty}, ${Boolean(some)}, ${Boolean(filled)}, ${says}`);
        GLib.file_set_contents(`${home}/drop.txt`, 'x');
        const file = Gio.File.new_for_path(`${home}/drop.txt`);
        dock.fileDrops._files = [file];
        const [text, takes] = dock.fileDrops._describe(trash);
        dock.fileDrops._files = null;
        dock.fileDrops._cancellable = new Gio.Cancellable();
        await dock.fileDrops._drop(trash, Promise.resolve([file]), 'ask');
        const thrown = await waitFor(() => !file.query_exists(null) && trash._items === 3, 20000);
        this._check('files dropped on it are thrown away', takes && text === 'Move “drop.txt” to the trash' && thrown, `${text}; ${trash.labelText}`);
        await click(trash, Clutter.BUTTON_SECONDARY);
        const entries = () => trash.menu._getMenuItems().map(i => i.label?.text).filter(Boolean);
        const menu = trash.menu?.isOpen && entries().join('|');
        await this._shot('widgets-menu');
        trash.menu.close(false);
        this._check('its menu', menu === 'Open Trash|Empty Trash…|Keep in the Fly-Out|Show On|Widget Settings…|Remove from Dock', menu);
        await run(`rm -rf "${home}"/.local/share/Trash/files/* "${home}"/.local/share/Trash/info/*`);
        this._check('and empty again', await waitFor(() => trash.state === 'empty', 6000), trash.labelText);

        // How hot they are: 61 of 100 °C, whatever this computer has.
        const [hot, cold] = [of('show-cpu'), of('show-memory')], told = () => hot.lookData().text;
        hot._thermometer = {read: async () => ({celsius: 61, limit: 100})};
        s.set_string('weather-unit', 'celsius');
        await hot._measure();
        while (hot._heat?.celsius !== 61)
            await sleep(100);
        this._check('pointing at a meter tells its temperature too', hot.labelText.endsWith('Temperature: 61 °C') && told().endsWith('%') &&
            !cold.labelText.includes('Temperature'), `${hot.labelText}; ${told()}`);
        s.set_string('meter-shows', 'temperature');
        this._check('a meter can show it itself, if there is one', told() === '61°' && hot.lookData().fraction === 0.61 && cold.lookData().text.endsWith('%'), told());
        await sleep(200);
        await this._shot('widgets-meters-hot');
        s.set_string('weather-unit', 'fahrenheit');
        this._check('in Fahrenheit too', told() === '142°' && hot.labelText.endsWith('142 °F'), told());
        s.set_string('weather-unit', 'celsius');
        s.set_string('meter-shows', 'both');
        const both = hot.lookData();
        this._check('or both together', both.name === 'CPU 61°' && both.text.endsWith('%') && both.fraction === hot.value.fraction && cold.lookData().name === 'MEM', `${both.name}, ${both.text}`);
        await sleep(200);
        await this._shot('widgets-meters-both');
        this._check('and on the desktop something else', hot.lookData(true).name === 'CPU');
        s.set_string('desktop-meter-shows', 'temperature');
        this._check('as chosen there', hot.lookData(true).text === '61°' && hot.lookData().text.endsWith('%'));
        s.reset('desktop-meter-shows');
        s.reset('meter-shows');
        s.reset('weather-unit');
        s.reset('trash-full-size');

        // On a light dock, on a side, zoomed, and at another size.
        s.set_string('dock-colour', '#f0f0f0');
        await sleep(400);
        await this._shot('widgets-light');
        this._check('dark on a light dock', dock.ink[0] < 100);
        s.reset('dock-colour');
        s.set_boolean('icon-zoom', true);
        await sleep(300);
        await move(...middle(digital));
        await sleep(700);
        const zoomed = [digital.scale_x, of('show-tray').scale_x, spaces.scale_x];
        await this._shot('widgets-zoom');
        this._check('they zoom like icons', zoomed[0] > 1.3 && zoomed[1] > 1.1 && zoomed[2] === 1, zoomed);
        await move(800, 100);
        await sleep(500);
        s.set_boolean('icon-zoom', false);
        await sleep(400);
        s.set_string('position', 'left'); // both at once: each asks for a new layout
        s.set_int('icon-size', 32);
        await sleep(900);
        await this._shot('widgets-left');
        this._check('on a side, all are as narrow as an icon', dock.widgets.every(w => w.width === dock.showApps.width) &&
            dock.height < 1000, `${dock.widgets.map(w => w.width)}; dock ${dock.width}x${dock.height}`);
        await click(tray);
        await sleep(300);
        const right = quick.menu.isOpen && box.get_transformed_position()[0] >= dock.x + dock.width - 12;
        await this._shot('widgets-left-tray');
        quick.menu.close(false);
        this._check('the tray\'s menu opens beside it', right, `${box.get_transformed_position()}`);
        s.reset('position');
        s.reset('icon-size');
        await sleep(600);

        // Off again: one from its menu, the rest with the dock, the tray's menu open.
        await click(calendar, Clutter.BUTTON_SECONDARY);
        const remove = calendar.menu._getMenuItems().find(i => i.label?.text === 'Remove from Dock');
        remove.activate(Clutter.get_current_event());
        await sleep(500);
        this._check('Remove from Dock switches it off', !s.get_boolean('show-calendar') && !of('show-calendar') && dock.widgets.length === 10);
        await click(tray);
        const gone = dock.widgets;
        let destroyed = 0;
        gone.forEach(w => w.connect('destroy', () => destroyed++));
        Main.extensionManager.disableExtension(DOCK);
        await sleep(2500);
        this._check('with the extension off, nothing of them is left', !quick.menu.isOpen && quick.menu.sourceActor === own[0] &&
            destroyed === gone.length && gone.every(w => !w._timeoutId && !w._clock));
    }

    // What apps say they are busy with (tests/testapp.py), files on their way into a folder, and an app folder's previews.
    async _progressChecks(dock, win) {
        St.Settings.get().uninhibit_animations();
        Main.overview.hide();
        await waitFor(() => !Main.overview.visible, 4000);
        const s = dock.settings;
        s.set_string('hide-mode', 'fixed');
        const [TEST, OTHER] = ['Test', 'Other'].map(n => `io.github.dockster.${n}.desktop`);
        const icon = id => dock.iconFor(id);
        const ready = await waitFor(() => icon(TEST)?.windows.length && icon(OTHER)?.windows.length, 15000);
        this._check('the two test apps are on the dock', ready);
        await sleep(800);
        const say = (bus, id, props) => bus.emit_signal(null, '/test', 'com.canonical.Unity.LauncherEntry', 'Update',
            new GLib.Variant('(sa{sv})', [`application://${id}`, props]));
        const b = v => new GLib.Variant('b', v), d = v => new GLib.Variant('d', v);
        const act = (id, name) => Gio.DBus.session.call(id.replace('.desktop', ''), `/${id.replace('.desktop', '').replaceAll('.', '/')}`,
            'org.gtk.Actions', 'Activate', new GLib.Variant('(sava{sv})', [name, [], {}]), null, 0, -1, null, null);
        const bar = i => (i._frame ?? i._frame).progress;
        const filled = x => x._fill.width / x.width;
        const own = Gio.DBus.session;

        say(own, TEST, {progress: d(0.25), 'progress-visible': b(true)});
        await sleep(600);
        const x = bar(icon(TEST));
        const quarter = [x.visible, filled(x), icon(TEST)._frame.marks.opacity];
        say(own, TEST, {progress: d(0.75)});
        await sleep(600);
        const more = filled(x);
        const [bx, by] = x.get_transformed_position(), [ix, iy] = icon(TEST).get_transformed_position();
        const p = icon(TEST).image, [, py] = p.get_transformed_position();
        await this._shot('progress-75');
        this._check('a task an app reports fills a bar under its icon, in place of the marks', quarter[0] && Math.abs(quarter[1] - 0.25) < 0.03 &&
            quarter[2] === 0 && Math.abs(more - 0.75) < 0.03 && by >= py + p.height && by + x.height <= iy + icon(TEST).height &&
            bx >= ix && !bar(icon(OTHER)).visible, `${quarter}, then ${more}, bar at ${by}, icon to ${py + p.height}`);
        say(own, TEST, {'progress-visible': b(false)});
        await sleep(400);
        this._check('and goes when it is done', !x.visible && icon(TEST)._frame.marks.opacity === 255);

        const bus = Gio.DBusConnection.new_for_address_sync(GLib.getenv('DBUS_SESSION_BUS_ADDRESS'),
            Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION, null, null);
        say(bus, TEST, {progress: d(0.4), 'progress-visible': b(true)});
        await sleep(500);
        const there = x.visible;
        bus.close_sync(null);
        this._check('or when the app is gone without a word', there && await waitFor(() => !x.visible, 3000));

        act(OTHER, 'half');
        const half = await waitFor(() => bar(icon(OTHER)).visible, 3000);
        this._check('an app that gives another name is known by its process', half && Math.abs(bar(icon(OTHER)).state - 0.5) < 0.01 &&
            !x.visible);

        act(TEST, 'busy');
        const throbs = await waitFor(() => x.visible && x.state === 'busy', 3000);
        const places = new Set();
        for (let i = 0; i < 12; i++) {
            places.add(Math.round(x._fill.translation_x));
            await sleep(70);
        }
        await this._shot('progress-busy');
        this._check('an app that is just busy gets a throbber', throbs && places.size > 6 &&
            [...places].every(v => v >= 0 && v <= x.width - x._fill.width + 1), `${throbs}, at ${[...places]}`);

        // In the user's colour, and with marks elsewhere.
        const colour = () => {
            const c = x._fill.get_theme_node().get_background_color();
            return [c.red, c.green, c.blue].join();
        };
        s.set_string('indicator-custom-colour', '#ff00aa');
        s.set_string('indicator-colour', 'custom');
        await sleep(200);
        const custom = colour();
        s.set_string('indicator-colour', 'off');
        await sleep(200);
        const plain = colour();
        s.set_string('indicator-side', 'top');
        await sleep(400);
        const [, ty] = x.get_transformed_position(), [, tp] = p.get_transformed_position();
        const top = icon(TEST)._frame.marks.opacity === 255 && ty >= tp + p.height && ty + x.height <= dock.y + dock.height;
        await this._shot('progress-top');
        s.reset('indicator-side');
        s.set_string('indicator-style', 'glow');
        await sleep(300);
        await this._shot('progress-glow');
        s.reset('indicator-style');
        s.reset('indicator-colour');
        s.reset('indicator-custom-colour');
        this._check('in the colour set for the marks, and under the icon wherever they are', custom === '255,0,170' && plain === '255,255,255' && top,
            `${custom}; ${plain}; ${top}`);
        s.set_boolean('show-progress', false);
        await sleep(200);
        const off = !x.visible && !bar(icon(OTHER)).visible;
        s.reset('show-progress');
        await sleep(200);
        this._check('switched off, there are none', off && x.visible);

        // Both apps in a folder: its previews, and their bars.
        const others = Main.overview.dash ? global.settings.get_strv('favorite-apps').slice(0, 1) : [];
        global.settings.set_strv('favorite-apps', [...others, TEST, OTHER]);
        await sleep(400);
        s.set_value('app-groups', new GLib.Variant('a(ssas)', [['1', 'Work', [TEST, OTHER]]]));
        const group = await waitFor(() => dock.groupIcons[0], 3000);
        await sleep(500);
        const g = bar(group);
        this._check('an app folder shows its apps\' tasks', g.visible && Math.abs(g.state - 0.5) < 0.01, `${g.state}`);
        s.set_boolean('preview-focused-app', true);
        const sizes = [];
        for (const size of [100, 200]) {
            s.set_int('preview-size', size);
            dock.previews.open(group);
            await sleep(500);
            const cards = dock.previews.popup.get_children();
            sizes.push([cards.length, cards[0].width]);
            await this._shot(`progress-previews-${size}`);
        }
        const bars = [...dock.previews._cards.values()].map(({app, bar}) => [app.get_id(), bar.visible, bar.state]);
        const states = Object.fromEntries(bars.map(([id, , state]) => [id, state]));
        this._check('resting on it shows its apps\' windows, in the size set, with their progress', sizes.every(([n]) => n === 2) &&
            sizes[1][1] - sizes[0][1] === 220 && states[TEST] === 'busy' && states[OTHER] === 0.5 && bars.every(w => w[1]),
            `${JSON.stringify(sizes)}, ${JSON.stringify(bars)}`);
        act(TEST, 'idle');
        await sleep(600);
        const live = [...dock.previews._cards.values()].find(({app}) => app.get_id() === TEST)?.bar;
        this._check('which changes while they are open', dock.previews.isOpen && live && !live.visible);
        s.reset('preview-size');
        s.reset('preview-focused-app');
        win.activate(global.get_current_time());
        await waitFor(() => win.has_focus(), 3000);
        dock.previews.open(group);
        await sleep(300);
        const rest = [...dock.previews._cards.values()].map(({app}) => app.get_id()).join();
        dock.previews.popup.get_first_child().emit('clicked', Clutter.BUTTON_PRIMARY);
        const went = await waitFor(() => global.display.focus_window?.get_title() === 'Other App', 3000);
        this._check('without the app in use, as for an app; a click goes to the window', rest === OTHER && went && !dock.previews.isOpen, rest);
        const stack = group.toggleStack();
        await sleep(500);
        const inStack = stack.items.map(i => i._frame.progress.state);
        await this._shot('progress-stack');
        stack.close();
        this._check('and in the open folder each app has its own', JSON.stringify(inStack) === '[null,0.5]', JSON.stringify(inStack));
        s.reset('app-groups');

        // Files on their way: slowly by a stand-in, then many by Files itself.
        const {mover} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/dock/fileDrops.js`);
        const home = GLib.get_home_dir();
        for (const f of ['Inbox', 'many'])
            GLib.mkdir_with_parents(`${home}/${f}`, 0o755);
        GLib.file_set_contents(`${home}/big.bin`, 'x'.repeat(1000000));
        const file = path => Gio.File.new_for_path(`${home}/${path}`);
        const uri = pinFolder(dock, `${home}/Inbox`);
        const folder = await waitFor(() => dock.items.folders.get(uri), 3000);
        await sleep(500);
        const f = bar(folder);
        const follow = async (files, ms) => {
            const seen = [];
            let over = false;
            const job = dock.fileDrops._run('copy', files, file('Inbox'));
            Promise.resolve(job).then(() => (over = true));
            await waitFor(() => {
                if (f.state !== null && f.state !== seen.at(-1))
                    seen.push(f.state);
                return seen.length > 2 && f.state === null;
            }, ms);
            return seen;
        };
        const real = mover.run;
        mover.run = (action, files, to) => {
            const out = to.get_child('big.bin').create(Gio.FileCreateFlags.NONE, null);
            let n = 0;
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => {
                out.write_all(new TextEncoder().encode('x'.repeat(100000)), null);
                if (n === 5)
                    this._shot('progress-files');
                if (++n < 10)
                    return GLib.SOURCE_CONTINUE;
                out.close(null);
                return GLib.SOURCE_REMOVE;
            });
        };
        const slow = await follow([file('big.bin')], 9000);
        mover.run = real;
        const numbers = slow.filter(v => typeof v === 'number');
        this._check('files on their way into a folder: its icon shows how much has arrived', numbers.length >= 4 && f.state === null &&
            numbers.every((v, i) => !i || v > numbers[i - 1]) && numbers.at(-1) >= 0.7, slow.join());

        const made = Gio.Subprocess.new(['bash', '-c', `cd "${home}/many" && head -c 9000000 /dev/zero | split -b 300 -a 4 -`], 0);
        await new Promise(r => made.wait_async(null, r));
        const start = GLib.get_monotonic_time();
        const many = await follow([file('many')], 45000);
        const took = (GLib.get_monotonic_time() - start) / 1e6;
        const reports = [...dock.progress._entries.values()].filter(e => /nautilus/i.test(e.appId)).length;
        const arrived = file('Inbox/many').query_exists(null);
        this._check('a real copy by Files: followed to its end', arrived && f.state === null && dock.progress._jobs.size === 0,
            `${many.length} steps in ${took.toFixed(1)} s, to ${many.at(-1)}; Files itself reported: ${reports}`);
        this._data.filesCopy = `${many.length} steps in ${took.toFixed(1)} s: ${many.map(v => v.toFixed?.(2) ?? v)}; Files itself reported: ${reports}`;
        s.reset('folders');
    }

    // Every style of the marks of running apps, on every side, in every colour; and the dock's own colour.
    async _indicatorChecks(dock, win) {
        const s = dock.settings;
        win.activate(global.get_current_time());
        await sleep(600);
        const running = () => dock.icons.find(i => i.windows.includes(win));
        const box = a => {
            const [x, y] = a.get_transformed_position();
            const [w, h] = a.get_transformed_size();
            return {x, y, w, h, cx: x + w / 2, cy: y + h / 2};
        };
        const shot = name => this._shot(name);
        const wrong = [], bad = [];
        for (const style of ['dots', 'squares', 'diamonds', 'rings', 'dashes', 'line', 'segments', 'outline', 'highlight', 'glow']) {
            s.set_string('indicator-style', style);
            await sleep(250);
            const icon = running(), {marks, _halo: halo} = icon._frame;
            const around = ['outline', 'highlight', 'glow'].includes(style);
            const h = box(halo), p = box(icon.image);
            const ok = around ? halo.visible && !marks.visible && Math.abs(h.cx - p.cx) < 1 && Math.abs(h.cy - p.cy) < 1 && h.w >= p.w
                : !halo.visible && marks.visible && marks.get_n_children() === 1 && marks.get_first_child().width > 1;
            if (!ok)
                wrong.push(`${style}: around ${halo.visible} ${h.w} on ${p.w}, ${marks.get_n_children()} marks`);
            await shot(`indicator-${style}`);
        }
        this._check('ten styles of marks for running apps', !wrong.length, wrong.join('; '));

        // Many windows, and small icons: they stay within the icon.
        const frame = running()._frame;
        const entry = {app: running().app, window: win};
        const other = {app: dock.icons.find(i => i !== running())?.app ?? entry.app, window: null};
        for (const size of [24, 48]) {
            s.set_int('icon-size', size);
            for (const style of ['dots', 'squares', 'diamonds', 'rings', 'dashes', 'line', 'segments']) {
                s.set_string('indicator-style', style);
                frame.show([entry, other, other, other, other, other]);
                const [, width] = frame.marks.get_preferred_width(-1);
                const n = frame.marks.get_n_children();
                if (width > size + 2 || n !== (style === 'line' ? 1 : 4))
                    bad.push(`${style} at ${size}: ${n} marks, ${width} px`);
            }
        }
        this._check('with many windows, four marks at most, no wider than the icon', !bad.length, bad.join('; '));
        s.reset('icon-size');

        const sides = [];
        s.set_string('indicator-style', 'dashes');
        for (const position of ['bottom', 'left']) {
            s.set_string('position', position);
            for (const side of ['top', 'left', 'right', 'bottom']) {
                s.set_string('indicator-side', side);
                await sleep(400);
                const icon = running(), m = box(icon._frame.marks.get_first_child()), p = box(icon.image), i = box(icon);
                const ok = {top: m.y + m.h <= p.y, bottom: m.y >= p.y + p.h, left: m.x + m.w <= p.x, right: m.x >= p.x + p.w}[side];
                const centred = side === 'top' || side === 'bottom' ? Math.abs(m.cx - p.cx) <= 1 : Math.abs(m.cy - p.cy) <= 1;
                const within = m.x >= i.x && m.y >= i.y && m.x + m.w <= i.x + i.w && m.y + m.h <= i.y + i.h;
                if (!ok || !centred || !within)
                    sides.push(`${side}, dock ${position}: ${JSON.stringify([m, p])}`);
                await shot(`indicator-${position}-${side}`);
            }
        }
        this._check('marks on any side of the icon, with the dock at the bottom and on a side', !sides.length, sides.join('; '));
        s.reset('position');
        s.reset('indicator-side');
        s.set_string('indicator-style', 'dots');
        await sleep(400);

        const mark = () => {
            const c = running()._frame.marks.get_first_child().get_theme_node().get_background_color();
            return [c.red, c.green, c.blue].join();
        };
        const own = mark(); // (the test app has no icon, so white)
        const coloured = dock.icons.filter(i => i.app.get_app_info()).map(i => dock.markColours(i.app)[0].join());
        s.set_string('indicator-custom-colour', '#ff00aa');
        s.set_string('indicator-colour', 'custom');
        await sleep(100);
        const custom = mark();
        s.set_string('indicator-colour', 'off');
        await sleep(100);
        const plain = mark();
        const back = () => dock.look.backdrop.bgActor.get_theme_node().get_background_color();
        s.set_string('dock-colour', '#f0e0d0');
        await sleep(300);
        const c = back(), onLight = mark();
        await shot('dock-light');
        const fore = dock.showApps.get_theme_node().get_foreground_color().red;
        this._check('marks in the icon\'s colour, the user\'s, or none', coloured.some(x => x !== '255,255,255') && custom === '255,0,170' &&
            plain === '255,255,255', `${coloured.join(' ')}; ${custom}; ${plain}`);
        this._check('the dock in a colour, as transparent as before; what is on a light one is dark', c.red === 240 && c.green === 224 &&
            c.blue === 208 && Math.abs(c.alpha - 209) <= 1 && onLight === '40,40,40' && fore === 40,
            `${[c.red, c.green, c.blue, c.alpha]}, marks ${onLight}, Show Apps ${fore}`);
        s.set_string('dock-colour', '#1a5fb4');
        s.set_string('indicator-colour', 'custom');
        await sleep(300);
        await shot('dock-blue');
        for (const key of ['dock-colour', 'indicator-colour', 'indicator-custom-colour'])
            s.reset(key);
        await sleep(300);
        this._check('and back to the default', back().red === 30 && mark() === own, `${back().red}, ${mark()}`);
        s.reset('indicator-style');
    }

    // Dragging with a real mouse: reordering, app folders, and what the dock shows meanwhile.
    async _dragChecks(dock, win) {
        win.minimize();
        const s = dock.settings;
        s.set_string('hide-mode', 'fixed');
        // Without folders in the app grid: GNOME logs an error of its own when the last app of one has been pinned and the
        // favourites change again.
        new Gio.Settings({schema_id: 'org.gnome.desktop.app-folders'}).set_strv('folder-children', []);
        const apps = Shell.AppSystem.get_default().get_installed().filter(a => a.should_show()).map(a => a.get_id()).slice(0, 7);
        const [a, b, c, d, e, f, unpinned] = apps;
        const pins = ids => global.settings.set_strv('favorite-apps', ids);
        pins([a, b, c, d, e, f]);
        await sleep(800);
        const mouse = global.stage.get_context().get_backend().get_default_seat()
            .create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
        let at = [800, 400];
        const move = async (x, y, steps = 12) => {
            const [x0, y0] = at;
            for (let i = 1; i <= steps; i++) {
                mouse.notify_absolute_motion(GLib.get_monotonic_time(), x0 + (x - x0) * i / steps, y0 + (y - y0) * i / steps);
                await sleep(16);
            }
            at = [x, y];
        };
        const button = async state => {
            mouse.notify_button(GLib.get_monotonic_time(), Clutter.BUTTON_PRIMARY, Clutter.ButtonState[state]);
            await sleep(80);
        };
        // A point on an actor, part of the way along the dock (0..1), where it is laid out and shifted to.
        const point = (actor, part = 0.5) => {
            const [x, y] = actor.get_transformed_position();
            const [w, h] = actor.get_transformed_size();
            return dock.vertical ? [x + w / 2, y + h * part] : [x + w * part, y + h / 2];
        };
        const pick = async actor => {
            await move(...point(actor));
            await sleep(250); // (the zoom)
            await move(...point(actor), 3);
            await button('PRESSED');
            await move(at[0] + (dock.vertical ? 25 : 0), at[1] - (dock.vertical ? 0 : 25), 6);
        };
        const drop = async () => {
            await button('RELEASED');
            await sleep(700);
        };
        const order = () => dock.arrangement.pinned.map(x => x.group ? `[${x.group.apps.map(i => apps.indexOf(i)).join('')}]` : apps.indexOf(x.app)).join('');
        const settled = () => !dock.dragging && !dock.iconDrops.preview.active && dock.zoomItems.every(i => Math.abs(i.translation_x) < 0.01 &&
            Math.abs(i.translation_y) < 0.01 && i.scale_x === 1 && (i.child?.opacity ?? 255) === 255) && !dock.look.backdrop.boxActor.get_n_children();
        const icon = id => dock.iconFor(id);
        const preview = dock.iconDrops.preview;

        // Along the dock and back, slowly: what is shown must not go back and forth.
        await pick(icon(a));
        const seen = [];
        const note = () => {
            const now = JSON.stringify(preview.target);
            if (now !== seen.at(-1))
                seen.push(now);
        };
        const watch = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 8, () => (note(), GLib.SOURCE_CONTINUE));
        const [endX, endY] = point(icon(f));
        await move(endX, endY, 160);
        GLib.source_remove(watch);
        this._check('dragged along the dock, each place is shown once, in order: no flicker', new Set(seen).size === seen.length &&
            seen.length >= 9, seen.join(' '));
        await move(...point(icon(c), 0.9), 40);
        await sleep(300);
        const [cx] = point(icon(c)), [dx] = point(icon(d));
        const gap = dx - cx, step = icon(c).width + 4;
        const frame = preview._frame;
        const [fx] = frame.get_transformed_position();
        this._check('between two icons they make room, with a frame where it will go', preview.target?.before === d &&
            Math.abs(gap - 2 * step) < 1 && frame.opacity === 255 && Math.abs(fx + frame.width / 2 - (cx + dx) / 2) < 1.5,
            `${JSON.stringify(preview.target)}, gap ${gap} of ${2 * step}, frame at ${fx}`);
        await this._shot('drag-between');
        await drop();
        this._check('dropped there, that is where it is', order() === '120345' && settled(), `${order()}, settled ${settled()}`);

        // Let go away from the dock: nothing changes, if the settings say so (desktop.js has the rest).
        s.set_string('drag-off', 'nothing');
        await pick(icon(b));
        await move(...point(icon(d)), 10);
        await move(800, 400);
        const away = preview.target;
        await drop();
        this._check('let go away from the dock, everything stays', away === null && order() === '120345' && settled(),
            `${JSON.stringify(away)}, ${order()}, settled ${settled()}`);

        // Onto another: a folder, which asks for its name.
        await pick(icon(e));
        await move(...point(icon(c)), 30);
        await sleep(300);
        const onto = {target: preview.target?.onto, text: preview.text, marked: icon(c).has_style_class_name('dockster-drop-onto'),
            size: icon(c).scale_x, frame: preview._frame?.opacity ?? 0};
        await this._shot('drag-onto');
        this._check('onto an icon, that one is marked and a label says what happens', onto.target === c && onto.marked &&
            onto.size > 1.1 && !onto.frame && /^New folder with /.test(onto.text), JSON.stringify(onto));
        await drop();
        const group = dock.groupIcons[0];
        const naming = group?.stack?.isOpen && global.stage.get_key_focus() === group.stack.name.clutter_text;
        await this._shot('drag-named');
        this._check('dropped there, they are in a folder, open for its name', order() === '1[24]035' && naming && settled(),
            `${order()}, open ${group?.stack?.isOpen}, naming ${naming}`);
        group.stack.name.text = 'My Things';
        group.stack.name.clutter_text.activate();
        await sleep(500);
        this._check('the name is kept', !group.stack.isOpen && group.labelText === 'My Things' && dock.arrangement.pinned[1].group.name === 'My Things',
            group.labelText);

        // More apps into it, up to all of them; clicked, it fans out.
        for (const id of [f, a, d]) {
            await pick(icon(id));
            await move(...point(group), 30);
            await sleep(200);
            onto.text = preview.text;
            await drop();
        }
        this._check('more apps go into the folder', order() === '1[24503]' && /^Put .* in “My Things”$/.test(onto.text) &&
            dock.groupIcons.length === 1, `${order()}, ${onto.text}`);
        await move(...point(group));
        await button('PRESSED');
        await button('RELEASED');
        await sleep(500);
        const {stack} = group;
        const [, sy] = stack.actor.get_transformed_position();
        await this._shot('group-stack');
        this._check('a click fans its apps out above it, with their names', stack.isOpen && stack.items.length === 5 &&
            sy + stack.actor.height <= dock.y + 12 && stack.scroll.height >= stack.items[0].height && stack.items[0].height > 70,
            `open ${stack.isOpen}, ${stack.items.length} apps, ${stack.scroll.height} high, an app ${stack.items[0].height}`);
        const launched = [];
        const first = stack.items[0];
        first.app.activate = () => launched.push(first.app.get_id());
        await move(...point(first));
        await button('PRESSED');
        await button('RELEASED');
        await sleep(400);
        delete first.app.activate;
        this._check('a click on one starts it', launched.join() === c && !stack.isOpen, launched.join());

        // Out of it again, dragged from the stack onto the dock.
        group.toggleStack();
        await sleep(500);
        await pick(stack.items[1]);
        const closed = !stack.isOpen;
        await move(...point(icon(b), 0.1), 30);
        await sleep(300);
        await move(...point(icon(b), 0.1)); // it has moved aside meanwhile
        await sleep(300);
        const out = {...preview.target, text: preview.text};
        await this._shot('drag-out');
        await drop();
        this._check('dragged out of the folder, an app is on the dock again', closed && order() === '41[2503]' && settled() &&
            out.text === 'Take out of “My Things”', `${order()}, ${JSON.stringify(out)}, closed ${closed}, settled ${settled()}`);

        // The folder itself moves; it doesn't go into an app.
        await pick(group);
        await move(...point(icon(e), 0.3), 30);
        await sleep(200);
        const moved = preview.target;
        await drop();
        this._check('a folder is dragged like an app, and never into one', moved?.before === e && order() === '[2503]41', order());

        // An app that isn't pinned (as from the app grid), and a dock on a side.
        const grid = dock.iconDrops.preview;
        s.set_string('position', 'left');
        await sleep(900);
        const source = {app: Shell.AppSystem.get_default().lookup_app(unpinned),
            getDragActor: () => Shell.AppSystem.get_default().lookup_app(unpinned).create_icon_texture(48)};
        const [, sideY] = point(icon(b), 0.1);
        dock._delegate.handleDragOver(source, null, 20, sideY - dock.y);
        await sleep(400);
        const pin = {...grid.target, text: grid.text};
        await this._shot('drag-side');
        dock._delegate.acceptDrop(source, null, 20, sideY - dock.y + 1);
        await sleep(600);
        this._check('an app from the app grid is pinned where shown, on a side too', pin.before === b && pin.text === 'Pin to the dock' &&
            order() === '[2503]461' && settled(), `${JSON.stringify(pin)}, ${order()}, settled ${settled()}`);
        s.reset('position');
        await sleep(600);

        // Renamed in the settings window; an app's own menu takes it out; windows minimise into the folder.
        s.set_value('app-groups', new GLib.Variant('a(ssas)', s.get_value('app-groups').deepUnpack().map(([id, , ids]) => [id, 'Tools', ids])));
        await sleep(400);
        group.toggleStack();
        await sleep(400);
        const shownName = group.stack.name.text;
        const menu = group.openAppMenu(group.stack.items[1]);
        await sleep(400);
        const takeOut = menu._getMenuItems().flatMap(i => i instanceof PopupMenu.PopupMenuSection ? i._getMenuItems() : [i])
            .find(i => i.label?.text === 'Take Out of Folder');
        const alone = menu.isOpen && !group.stack.isOpen;
        takeOut?.activate(null);
        await sleep(500);
        this._check('renamed in the settings; an app is taken out with its menu', group.labelText === 'Tools' && shownName === 'Tools' &&
            alone && order() === '[203]5461' && dock.iconFor(c) === group, `${group.labelText}, ${shownName}, ${alone}, ${order()}`);
        dock.arrangement.pinned = [...dock.arrangement.pinned.filter(x => x.app !== f && !x.group), {...dock.arrangement.pinned[0],
            group: {...dock.arrangement.pinned[0].group, apps: [c, f, a, d]}}].sort((x, y) => Boolean(y.group) - Boolean(x.group));
        await sleep(400);

        // Its menu takes it apart; and its apps are ordinary favourites all along.
        const favourites = global.settings.get_strv('favorite-apps').map(i => apps.indexOf(i)).join('');
        dock.separateGroup(group.key);
        await sleep(400);
        this._check('separated, the apps are on the dock by themselves; GNOME had them as favourites all along',
            favourites === '2503461' && order() === '2503461' && !dock.groupIcons.length, `${favourites}, ${order()}`);
    }

    // The user's own apps in the dock's menu, Show Apps' menu, and Uninstall only where it works.
    // Keep on Top, a browser's tabs (of tests/testapp.py, said to be one), gradients, and everything back to default.
    async _extraChecks(dock, win) {
        const s = dock.settings;
        const items = menu => menu._getMenuItems().flatMap(i => i instanceof PopupMenu.PopupMenuSection ? items(i) : [i]);
        const find = (menu, label) => items(menu).find(i => i.label?.text.startsWith(label));
        const tracker = Shell.WindowTracker.get_default();
        const activate = item => item.activate(Clutter.get_current_event());

        const icon = dock.iconFor(tracker.get_window_app(win).get_id());
        let menu = icon.openMenu();
        activate(find(menu, 'Keep on Top'));
        await sleep(300);
        const above = win.is_above();
        menu = icon.openMenu();
        await sleep(300);
        const ticked = find(menu, 'Keep on Top')._ornament === PopupMenu.Ornament.CHECK;
        await this._shot('extras-menu');
        activate(find(menu, 'Keep on Top'));
        await sleep(300);
        this._check('Keep on Top puts a window above the others, says so, and lets it go', above && ticked && !win.is_above(),
            `${above} ${ticked} ${win.is_above()}`);

        // A browser, before the feature is on: the menu offers it, and asks first.
        const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        const entry = `${GLib.get_home_dir()}/.local/share/applications/io.github.dockster.Browser.desktop`;
        GLib.mkdir_with_parents(GLib.path_get_dirname(entry), 0o755);
        GLib.file_set_contents(entry, '[Desktop Entry]\nType=Application\nName=Test Browser\nExec=true\nCategories=Network;WebBrowser;\n');
        const program = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('testapp.py').get_path();
        const start = () => Gio.Subprocess.new(['python3', program, 'io.github.dockster.Browser', 'Browser window', 'tabs'], 0);
        const browser = () => dock.icons.find(i => i.app.get_id() === 'io.github.dockster.Browser.desktop');
        let running = start();
        await waitFor(browser, 15000);
        await sleep(1000);
        menu = browser().openMenu();
        activate(find(menu, 'Show Open Tabs'));
        await sleep(600);
        const dialog = Main.uiGroup.get_children().flatMap(c => c.get_children?.() ?? []).concat(Main.layoutManager.modalDialogGroup.get_children())
            .find(c => c.dialogLayout && c.visible);
        await this._shot('extras-tabs-ask');
        const asked = !s.get_boolean('browser-tabs') && !desktop.get_boolean('toolkit-accessibility');
        const buttons = dialog.dialogLayout.buttonLayout.get_children();
        buttons.at(-1).emit('clicked', 0);
        await sleep(600);
        this._check('for a browser its tabs are offered, and switched on only once agreed to', asked && s.get_boolean('browser-tabs') &&
            desktop.get_boolean('toolkit-accessibility') && s.get_boolean('accessibility-was-off'));

        running.force_exit();
        await waitFor(() => !browser(), 5000);
        running = start();
        await waitFor(browser, 15000);
        await sleep(2000);
        win.activate(global.get_current_time());
        const [window] = dock.windowsFor(browser().app);
        window.minimize();
        await sleep(600);
        menu = browser().openMenu();
        const list = await waitFor(() => {
            const item = find(menu, 'Open Tabs');
            return item?.visible && item;
        }, 5000);
        await sleep(300);
        this._check('they are folded away at first', list && !list.menu.isOpen);
        list?.setSubmenuShown(true);
        await sleep(500);
        await this._shot('extras-tabs');
        const tabs = list ? items(list.menu) : [];
        const names = tabs.map(i => `${i.label.text}${i._ornament === PopupMenu.Ornament.DOT ? '*' : ''}`).join();
        this._check('its open tabs are in its menu, the one it is on marked', tabs.length === 12 && names.startsWith('News*,Mail,A page'), names);
        const [listed, whole] = [list?.menu.actor.height, menu.actor.width];
        this._check('many tabs scroll, and a long name is cut off', listed > 100 && listed <= 320 && whole < 420, `${listed} high, ${whole} wide`);
        if (tabs.length > 1)
            activate(tabs[1]);
        const back = await waitFor(() => window.has_focus() && !window.minimized, 4000);
        await sleep(800);
        const now = tabs.length ? (await dock.browserTabs.of([window]))[0].tabs.find(t => t.selected)?.title : '';
        this._check('choosing one brings the window back, on that tab', back && now === 'Mail', `${back} ${now}`);
        running.force_exit();
        await waitFor(() => !browser(), 5000);

        // Gradients, each kind, along each side, and see-through.
        s.set_string('hide-mode', 'fixed');
        s.set_boolean('icon-zoom', false);
        s.set_int('transparency', 0);
        s.set_strv('gradient-colours', ['#ff0000', '#00ff00', '#0000ff']);
        await sleep(500);
        for (const style of ['linear', 'reflected', 'radial', 'diamond', 'sweep', 'bands']) {
            s.set_string('dock-fill', style);
            await sleep(300);
            await this._shot(`extras-fill-${style}`);
        }
        const at = dock.placement.shownRect();
        this._data.fills = {x: at.x, y: at.y, width: at.width, height: at.height};
        s.set_strv('gradient-colours', ['#ffffff', '#ffe680']);
        await sleep(300);
        const light = dock.has_style_class_name('dockster-light');
        s.set_strv('gradient-colours', ['not a colour']);
        await sleep(300);
        const drawn = dock.look.backdrop.bgActor.get_first_child()?.visible;
        s.set_strv('gradient-colours', ['#000000', '#203040']);
        await sleep(300);
        this._check('on a light gradient what is on the dock is dark, and a wrong setting does no harm', light && drawn &&
            !dock.has_style_class_name('dockster-light'));
        s.set_string('position', 'left');
        s.reset('gradient-colours');
        s.set_int('gradient-angle', 90);
        await sleep(800);
        await this._shot('extras-fill-left');
        s.set_string('indicator-colour', 'gradient');
        for (const style of ['line', 'outline', 'dots']) {
            s.set_string('indicator-style', style);
            await sleep(400);
            await this._shot(`extras-marks-${style}`);
        }

        // Everything back.
        const {restoreDefaults} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/shared/defaults.js`);
        pinFolder(dock, GLib.get_home_dir());
        const changed = () => s.settings_schema.list_keys().filter(key => key !== 'backup-due' && s.get_user_value(key) !== null).join();
        s.set_int('icon-size', 32);
        s.set_int('corner-roundness', 100);
        s.set_boolean('floating', false);
        await sleep(800);
        restoreDefaults(s, {keepFolders: true});
        await sleep(800);
        const kept = changed();
        const sizes = [dock.showApps.width, dock.placement.cornerRadius];
        this._check('and the dock has its own size again', sizes.join() === '56,18', sizes);
        restoreDefaults(s, {keepFolders: false});
        await sleep(800);
        this._check('restoring the defaults undoes it all, keeping folders if asked', kept === 'folders' && changed() === '' &&
            !dock.folderIcons.length && dock.position === 'bottom', `${kept}; ${changed()}`);
        this._check('GNOME\'s accessibility setting is put back as well', !desktop.get_boolean('toolkit-accessibility'));
        await this._shot('extras-restored');

        // The session ends with everything on: GNOME destroys the dock without switching the extension off first.
        for (const key of s.settings_schema.list_keys().filter(k => /^show-(trash|calendar|.*clock|tray|workspaces|cpu|memory|disk|gpu|network)$/.test(k)))
            s.set_boolean(key, true);
        s.set_string('dock-fill', 'sweep');
        await sleep(1500);
        dock.dockMenu.openAt(300, 300);
    }

    async _menuChecks(dock, win) {
        const s = dock.settings;
        const m = m0();
        const items = menu => menu._getMenuItems().flatMap(i => i instanceof PopupMenu.PopupMenuSection ? items(i) : [i]);
        const labels = menu => items(menu).filter(i => i.visible && i.label?.text).map(i => i.label.text);
        const apps = Shell.AppSystem.get_default().get_installed().filter(a => a.should_show()).slice(0, 7);
        s.set_strv('menu-apps', ['gone.desktop', ...apps.map(a => a.get_id())]);
        dock.dockMenu.openAt(m.x + 10, m.y + m.height - 10);
        await sleep(300);
        const listed = labels(dock.dockMenu);
        await this._shot('dock-menu');
        dock.dockMenu.close();
        const want = apps.slice(0, 4).map(a => a.get_name()); // five, one of them gone
        this._check('the dock menu has the apps added, five at most, without those gone',
            JSON.stringify(listed.slice(2, -8)) === JSON.stringify(want), `${listed.join(', ')}; wanted ${want.join(', ')}`);
        s.reset('menu-apps');

        dock.dockMenu.openAt(m.x + 300, m.y + m.height - 100);
        const picker = dock.dockMenu.widgetMenu.menu, choices = picker._getMenuItems();
        const pick = name => choices.find(({label}) => label.text === name).activate(null);
        const ticked = () => choices.filter(item => item._ornament === PopupMenu.Ornament.CHECK).length;
        const before = ticked();
        dock.dockMenu.widgetMenu.menu.open(false);
        await sleep(400);
        const bar = dock.dockMenu._scroll.vadjustment, wheel = hand(sleep), seen = [];
        await wheel.over(choices[8]);
        for (const way of ['UP', 'DOWN']) {
            for (let i = 0; i < 12; i++) {
                wheel.device.notify_discrete_scroll(GLib.get_monotonic_time(), Clutter.ScrollDirection[way], Clutter.ScrollSource.WHEEL);
                await sleep(30);
            }
            await sleep(300);
            seen.push(Math.round(bar.value));
        }
        this._check('the wheel scrolls the menu from on the open list too', seen[0] === 0 && bar.upper > bar.page_size && seen[1] === Math.round(bar.upper - bar.page_size),
            `${seen}; ${bar.upper} in ${bar.page_size}`);
        pick('Trash');
        pick('Calendar');
        await sleep(900);
        await this._shot('dock-menu-widgets');
        this._check('widgets are put on the dock from its menu, one after another',
            choices.length === 24 && dock.widgetFor('show-trash') && dock.widgetFor('show-calendar') && dock.dockMenu.isOpen && ticked() === before + 2,
            `${choices.length}, ${before}, ${ticked()}, ${dock.dockMenu.isOpen}`);
        pick('Trash');
        pick('Calendar');
        await sleep(600);
        this._check('and taken off again', !dock.widgetFor('show-trash') && !dock.widgetFor('show-calendar') && ticked() === before);
        dock.dockMenu.close();
        ['show-trash', 'show-calendar'].forEach(key => s.reset(key));

        // What GNOME would do is caught: nothing really locks or shuts down.
        const system = SystemActions.getDefault();
        const done = [];
        const fake = {canLockScreen: true, canSuspend: true, canRestart: true, canPowerOff: true};
        for (const [key, value] of Object.entries(fake))
            Object.defineProperty(system, key, {configurable: true, get: () => value});
        const actions = ['activateLockScreen', 'activateSuspend', 'activateRestart', 'activatePowerOff'];
        for (const name of actions)
            system[name] = () => done.push(name);
        dock.showApps.emit('clicked', Clutter.BUTTON_SECONDARY);
        await sleep(400);
        const menu = dock.showApps._menu;
        const power = menu ? labels(menu) : [];
        await this._shot('power-menu');
        for (const label of ['Lock', 'Suspend', 'Restart…', 'Shut Down…'])
            menu?._getMenuItems().find(i => i.label?.text === label)?.activate(Clutter.get_current_event());
        this._check('right-clicking Show Apps offers lock, log out, suspend, restart and shut down, each doing its own',
            power.slice(0, 5).join() === 'Lock,Log Out…,Suspend,Restart…,Shut Down…' && power.at(-1) === 'Remove from Dock' && done.join() === actions.join(), `${power}; ${done}`);
        fake.canSuspend = false;
        Object.defineProperty(system, 'canSuspend', {configurable: true, get: () => false});
        menu?.open();
        this._check('what the PC can\'t do isn\'t offered', menu && !labels(menu).includes('Suspend'), menu ? labels(menu).join() : '');
        menu?.close();
        for (const key of [...Object.keys(fake), ...actions])
            delete system[key];
        await sleep(500);

        // Uninstall: a system app's menu doesn't have it, a Flatpak's does.
        const icon = dock.icons.find(i => i.app.get_app_info()?.get_filename());
        const menuOf = async path => {
            const [real, info] = [icon.app, icon.app.get_app_info()];
            if (path) {
                const own = GioUnix.DesktopAppInfo.new_from_filename(path);
                icon.app = {get_app_info: () => own, get_id: () => GLib.path_get_basename(path), get_name: () => 'Test Flatpak',
                    is_window_backed: () => false, can_open_new_window: () => false, get_windows: () => [], get_pids: () => []};
            }
            const opened = icon.openMenu();
            await sleep(1000);
            const found = labels(opened);
            opened.close();
            icon.app = real;
            return info ? found : [];
        };
        const system_ = await menuOf(null);
        const flatpak = `${GLib.get_home_dir()}/.local/share/flatpak/exports/share/applications/org.example.App.desktop`;
        GLib.mkdir_with_parents(GLib.path_get_dirname(flatpak), 0o755);
        GLib.file_set_contents(flatpak, '[Desktop Entry]\nType=Application\nName=X\nExec=true\nX-Flatpak=org.example.App\n');
        const removable = await menuOf(flatpak);
        this._check('Uninstall is in the menu only of apps that can be uninstalled', system_.length > 1 &&
            !system_.some(l => /ninstall/.test(l)) && removable.includes('Uninstall…'), `${system_}; ${removable}`);
    }

    // The real Blur my Shell, where it is there to test with (shell.sh copies it in), as a dock and stretched.
    async _blurMyShellChecks(dock, win) {
        const uuid = 'blur-my-shell@aunetx';
        if (!Main.extensionManager.lookup(uuid)) {
            this._data.blurMyShell = 'not here';
            return;
        }
        Main.extensionManager.enableExtension(uuid);
        const find = () => dock.look.backdrop.get_children().find(c => c.name === 'bms-dash-backgroundgroup');
        const blur = await waitFor(find, 8000);
        await sleep(1000);
        const clear = () => dock.look.backdrop.bgActor.get_theme_node().get_background_color().alpha === 0;
        const clip = () => {
            const b = find()?.get_first_child();
            return b ? b.get_clip().map(Math.round) : [];
        };
        const near = (a, b) => a.length === 4 && a.every((v, i) => Math.abs(v - b[i]) <= 2);
        const where = () => [dock.x + dock.translation_x, dock.y + dock.translation_y, dock.width, dock.height];
        this._check('Blur my Shell blurs behind the dock, instead of its own background', blur && dock.look.blurred && clear() &&
            near(clip(), where()), `blur ${Boolean(blur)}, at ${clip()}, dock ${where()}`);
        await this._shot('blur-dock');
        const tint = () => dock.look.backdrop.boxActor.get_children().find(a => a.name === 'docksterTint');
        const untinted = !tint();
        dock.settings.set_string('dock-colour', '#1a5fb4');
        await sleep(500);
        const over = tint()?.get_theme_node().get_background_color();
        await this._shot('blur-coloured');
        this._check('a colour the user has chosen goes over the blur', untinted && over?.blue === 180 && Math.abs(over.alpha - 209) <= 1 &&
            tint().width === dock.look.backdrop.bgActor.width, `${untinted}, ${over?.blue}, ${over?.alpha}`);
        dock.settings.reset('dock-colour');
        await sleep(300);
        dock.settings.set_boolean('floating', false);
        await sleep(800);
        this._check('and when it isn\'t floating', near(clip(), where()), `at ${clip()}, dock ${where()}`);
        await this._shot('blur-stuck');
        dock.settings.reset('floating');
        await sleep(500);
        dock.settings.set_string('hide-mode', 'fixed');
        win.set_maximize_flags ? win.maximize() : win.maximize(3);
        await waitFor(() => dock.placement.isTaskbar && dock.placement.taskbarProgress === 1, 4000);
        await sleep(800);
        this._check('and when it is stretched, edge to edge', dock.placement.taskbarProgress === 1 && near(clip(), where()) &&
            dock.width === m0().width, `at ${clip()}, dock ${where()}`);
        await this._shot('blur-stretched');
        dock.settings.set_boolean('blur-my-shell', false);
        await sleep(800);
        this._check('switched off, the dock has its own background', !dock.look.blurred && !clear());
        dock.settings.reset('blur-my-shell');
        dock.settings.set_string('hide-mode', 'intellihide');
        win.set_maximize_flags ? win.unmaximize() : win.unmaximize(3);
        Main.extensionManager.disableExtension(uuid);
        await sleep(1200);
    }

    // Real clicks, from a virtual mouse, on each kind of icon: they have to get through GNOME's own input handling
    // (which differs between versions), not just work when the handler is called.
    async _clickChecks(dock, win) {
        const mouse = global.stage.get_context().get_backend().get_default_seat()
            .create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
        const click = async (actor, button = Clutter.BUTTON_PRIMARY) => {
            const [x, y] = actor.get_transformed_position();
            const [w, h] = actor.get_transformed_size();
            const now = () => GLib.get_monotonic_time();
            mouse.notify_absolute_motion(now(), x + w / 2, y + h / 2 - 20);
            await sleep(100);
            mouse.notify_absolute_motion(now(), x + w / 2, y + h / 2);
            await sleep(150);
            mouse.notify_button(now(), button, Clutter.ButtonState.PRESSED);
            await sleep(70);
            mouse.notify_button(now(), button, Clutter.ButtonState.RELEASED);
            await sleep(100);
        };
        // Looked up each time: GNOME may give the window a new app object, and the dock then a new icon for it.
        const icon = () => dock.iconFor(Shell.WindowTracker.get_default().get_window_app(win)?.get_id());
        dock.settings.set_string('hide-mode', 'fixed');
        // Focus it as a person would, by clicking its middle.
        const r = win.get_frame_rect();
        await click({get_transformed_position: () => [r.x, r.y], get_transformed_size: () => [r.width, r.height]});
        await waitFor(() => win.has_focus(), 3000);
        await sleep(500);
        await click(icon());
        const minimised = await waitFor(() => win.minimized, 3000);
        this._check('a real click on the focused app\'s icon minimises it', minimised,
            `focus ${global.display.focus_window?.get_title()}`);
        await sleep(1200);
        // The clicks part: many of them, for what only goes wrong now and then.
        let lost = 0;
        const many = PART === 'clicks' ? 14 : 0;
        for (let n = 0; n < many; n++) {
            const min = win.minimized;
            await click(icon());
            if (!await waitFor(() => win.minimized !== min, 1500))
                lost++;
            await sleep(n % 3 * 400 + 300);
        }
        if (many)
            this._check(`${many} real clicks in a row all arrive`, lost === 0, `${lost} lost`);
        if (!win.minimized) {
            win.minimize();
            await sleep(1200);
        }

        // Meanwhile GNOME puts the app on a new object, as it does now and then with a window that has no launcher: the
        // icon under the pointer has to stay, or the click is lost.
        const was = icon();
        const favourites = dock.items._favourites;
        const swap = PART !== 'clicks';
        const pid = swap ? was.connect('notify::pressed', () => {
            if (!was.pressed)
                return;
            const fresh = a => a.get_id() !== was.app.get_id() ? a
                : new Proxy(a, {get: (target, k) => typeof target[k] === 'function' ? target[k].bind(target) : target[k]});
            dock.items._favourites = {getFavorites: () => favourites.getFavorites().map(fresh)};
            dock.redisplay();
            dock.items._favourites = favourites;
        }) : 0;
        await click(was);
        const restored = await waitFor(() => !win.minimized && win.has_focus(), 3000);
        if (pid)
            was.disconnect(pid);
        const kept = icon() === was;
        dock.redisplay();
        this._check('a real click on it again restores it', minimised && restored && kept,
            `icon kept ${kept}, minimised ${win.minimized}, focus ${
                global.display.focus_window?.get_title()}, overview ${Main.overview.visible}`);
        await sleep(1200);
        await click(icon(), Clutter.BUTTON_SECONDARY);
        const menu = await waitFor(() => icon().menu?.isOpen, 3000);
        this._check('a real right click opens the app\'s menu', menu);
        icon().menu?.close();
        await sleep(400);

        // Its preview: minimised, hover the icon, click the picture.
        win.minimize();
        mouse.notify_absolute_motion(GLib.get_monotonic_time(), 800, 300);
        await sleep(1200);
        const now = icon();
        this._check('the app\'s icon still has its window', now?.windows.includes(win), `${now?.windows.length} windows`);
        const [hx, hy] = now.get_transformed_position();
        mouse.notify_absolute_motion(GLib.get_monotonic_time(), hx + now.width / 2, hy + now.height / 2);
        const popup = await waitFor(() => dock.previews.popup?.opacity === 255 && dock.previews.popup, 3000);
        const popupClass = popup?.style_class;
        const isPreview = popupClass === 'dockster-previews';
        if (isPreview)
            await click(popup.get_first_child());
        const back = await waitFor(() => !win.minimized, 3000);
        this._check('a real click on a window\'s preview brings it back', isPreview && back,
            `popup ${popupClass}, minimised ${win.minimized}`);
        await sleep(1000);

        const pinned = [...dock.get_children()].find(c => c.app && c.app.state === Shell.AppState.STOPPED);
        let launched = 0;
        if (pinned) {
            pinned.app = new Proxy(pinned.app, {get: (t, k) => k === 'activate' ? () => launched++
                : typeof t[k] === 'function' ? t[k].bind(t) : t[k]});
            await click(pinned);
        }
        this._check('a real click on a pinned app that isn\'t running launches it', launched === 1,
            pinned ? `launched ${launched} times` : 'no pinned app');

        const uri = pinFolder(dock, GLib.get_home_dir());
        const folder = await waitFor(() => dock.items.folders.get(uri), 3000);
        await sleep(500);
        await click(folder);
        const stack = await waitFor(() => folder.stack?.isOpen, 3000);
        this._check('a real click on a folder opens its stack', stack);
        folder.stack?.close();
        dock.settings.set_strv('folders', []);
        await sleep(500);
        await click(dock.showApps);
        const grid = await waitFor(() => Main.overview.visible, 3000);
        this._check('a real click on Show Apps opens the app grid', grid);
        Main.overview.hide();
        await waitFor(() => !Main.overview.visible, 4000);
        dock.settings.set_string('hide-mode', 'intellihide');
        mouse.notify_absolute_motion(GLib.get_monotonic_time(), 800, 300);
        await sleep(500);
    }

    // Folders on the dock: pinning, the stack fanning out above the icon (arrow and all), its items, how many
    // show before scrolling, opening an item, a missing folder, removing, and the dock menu's Add Folder to Dock.
    async _folderChecks(dock, win) {
        win.minimize();
        await waitFor(() => !win.get_compositor_private().visible, 4000);
        const dir = GLib.build_filenamev([GLib.get_tmp_dir(), 'dockster-folder-test']);
        GLib.mkdir_with_parents(dir, 0o755);
        const names = ['Alpha', 'beta'];
        for (const d of names)
            GLib.mkdir_with_parents(`${dir}/${d}`, 0o755);
        const files = ['10 notes.txt', '2 notes.txt', 'photo.png', 'song.mp3', 'doc.pdf',
            ...[1, 2, 3, 4, 5, 6, 7].map(i => `f0${i}.txt`)];
        for (const f of [...files, '.hidden', 'old~'])
            GLib.file_set_contents(`${dir}/${f}`, 'x');
        const {launcher} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/dock/launcher.js`);
        const opened = [];
        const realOpen = launcher.open;
        launcher.open = file => opened.push(file.get_path());

        const separators = () => dock.get_children().filter(c => c.visible &&
            c.style_class === 'dockster-separator').length;
        const separatorsBefore = separators();
        const uri = pinFolder(dock, dir);
        const icon = await waitFor(() => dock.items.folders.get(uri), 3000);
        await waitFor(() => icon?.labelText === 'dockster-folder-test' && icon.gicon, 3000);
        const kids = dock.get_children().filter(c => c.visible);
        const at = kids.indexOf(icon);
        const names0 = icon.gicon?.get_names?.() ?? [];
        this._check('a pinned folder is on the dock, after the apps, before Show Apps, with its folder icon',
            icon && kids[at + 1] === dock.showApps && kids[at - 1]?.style_class === 'dockster-separator' &&
            names0.some(n => n.startsWith('folder')), `at ${at} of ${kids.length}, icon ${names0.slice(0, 3)}`);

        // Click: the stack fans out above the icon.
        icon.emit('clicked', 1);
        const stack = await waitFor(() => icon.stack?.isOpen && icon.stack.loaded && icon.stack, 4000);
        if (!stack) {
            const st0 = icon.stack;
            this._check('the folder\'s stack opens and lists the folder', false, `stack ${Boolean(st0)}, open ${
                st0?.isOpen}, loaded ${st0?.loaded}, items ${st0?.items?.length}, note "${st0?._note?.text}", ` +
                `busy menu ${dock.menuManager.activeMenu}`);
            dock.settings.set_strv('folders', []);
            launcher.open = realOpen;
            return;
        }
        await sleep(600);
        const bubble = stack.actor;
        const [bx, by] = bubble.get_transformed_position();
        const [bw, bh] = bubble.get_transformed_size();
        const [ix, iy] = icon.get_transformed_position();
        const [iw] = icon.get_transformed_size();
        const [hasArrowColour, arrowColour] = bubble.get_theme_node().lookup_color('-arrow-background-color', false);
        this._check('the stack opens above the folder\'s icon, without an arrow',
            bubble.arrowSide === St.Side.BOTTOM && !(hasArrowColour && arrowColour.alpha) && by + bh <= iy + 2 && bx < ix + iw / 2 &&
            bx + bw > ix + iw / 2, `bubble ${bx},${by} ${bw}x${bh}, icon ${ix},${iy} ${iw} wide`);
        await this._shot('folder-stack');
        const labels = stack.items.map(i => i.itemLabel.text);
        const want = ['Alpha', 'beta', '2 notes.txt', '10 notes.txt', 'doc.pdf', 'f01.txt', 'f02.txt', 'f03.txt',
            'f04.txt', 'f05.txt', 'f06.txt', 'f07.txt', 'photo.png', 'song.mp3'];
        this._check('the stack lists the folder: folders first, then by name (2 before 10), no hidden files',
            JSON.stringify(labels) === JSON.stringify(want), labels.join(', '));
        const iconNames = i => i.itemIcon.gicon?.get_names?.() ?? [];
        const byName = n => stack.items.find(i => i.itemLabel.text === n);
        const [li, ll] = [byName('photo.png').itemIcon, byName('photo.png').itemLabel];
        this._check('each item has the system\'s icon for it, the name underneath',
            iconNames(byName('Alpha')).some(n => n.startsWith('folder')) &&
            iconNames(byName('photo.png')).some(n => n.startsWith('image')) &&
            iconNames(byName('doc.pdf')).some(n => n.includes('pdf')) &&
            ll.get_transformed_position()[1] > li.get_transformed_position()[1] + li.height - 1,
            ['Alpha', 'photo.png', 'doc.pdf'].map(n => `${n}: ${iconNames(byName(n)).slice(0, 2)}`).join('; '));

        // Ten show (2 rows of 5); the rest a scroll away.
        const adj = stack.scroll.vadjustment;
        const [sx, sy] = stack.scroll.get_transformed_position();
        const visibleItems = () => stack.items.filter(i => {
            const [, y] = i.get_transformed_position();
            return y >= sy - 1 && y + i.height <= sy + stack.scroll.height + 1;
        }).length;
        const firstView = visibleItems();
        this._check('10 items show before scrolling (2 rows of 5), the rest a scroll away',
            firstView === 10 && stack.columns === 5 && adj.upper > adj.page_size + 10,
            `${firstView} shown, ${stack.columns} a row, scroll ${adj.page_size.toFixed(0)} of ${adj.upper.toFixed(0)}`);
        adj.value = adj.upper - adj.page_size;
        await sleep(300);
        const last = stack.items.at(-1);
        const lastY = last.get_transformed_position()[1];
        this._check('scrolling down reveals the rest', lastY + last.height <= sy + stack.scroll.height + 1 &&
            lastY >= sy - 1, `last item at y ${lastY.toFixed(0)}, view ${sy.toFixed(0)}+${stack.scroll.height}`);

        // Click an item: it opens (in its default app), and the stack closes.
        byName('photo.png').emit('clicked', 1);
        await sleep(300);
        this._check('clicking an item opens it and closes the stack',
            opened.at(-1) === `${dir}/photo.png` && !stack.isOpen, `opened ${opened}, open ${stack.isOpen}`);

        // A real right click, with a hand that doesn't quite keep still.
        const pointer = hand(sleep), [mx, my] = pointer.middle(icon);
        await pointer.click(icon, Clutter.BUTTON_SECONDARY);
        for (const [dx, dy] of [[2, 0], [0, -300], [0, 2], [3, 3]]) {
            await pointer.move(mx + dx, my + dy, 4);
            await sleep(150);
        }
        this._check('a right click on a folder opens its menu, which stays', icon.menu?.isOpen && !stack.isOpen,
            `menu ${icon.menu?.isOpen}, contents ${stack.isOpen}`);
        icon.menu?.close(false);
        await pointer.move(mx, my - 300);
        await sleep(300);

        // Fewer in the settings: 6 show, as 2 rows of 3.
        dock.settings.set_int('folder-items', 6);
        icon.toggleStack();
        await waitFor(() => stack.isOpen && stack.loaded, 3000);
        await sleep(400);
        const six = visibleItems();
        this._check('set to 6, the stack shows 6 before scrolling (2 rows of 3)', six === 6 && stack.columns === 3,
            `${six} shown, ${stack.columns} a row`);
        await this._shot('folder-stack-6');
        stack.close();
        dock.settings.reset('folder-items');
        await sleep(300);

        // The dock's own menu offers common folders and Other Folder…
        dock.dockMenu.openAt(m0().x + 10, m0().y + m0().height - 10);
        await sleep(300);
        const sub = dock.dockMenu.folderMenu;
        const offered = sub?.menu._getMenuItems().map(i => i.label?.text) ?? [];
        this._check('the dock menu has Add Folder to Dock: common folders and Other Folder…',
            offered.includes('Home') && offered.at(-1) === 'Other Folder…', offered.join(', '));
        sub?.menu._getMenuItems().find(i => i.label?.text === 'Home')?.activate(Clutter.get_current_event());
        dock.dockMenu.close();
        const home = Gio.File.new_for_path(GLib.get_home_dir()).get_uri();
        const homeIcon = await waitFor(() => dock.items.folders.get(home), 3000);
        this._check('choosing Home there pins it', Boolean(homeIcon) && dock.settings.get_strv('folders').at(-1) === home,
            dock.settings.get_strv('folders').join(' '));

        // A folder that's gone: dimmed, and its stack says so.
        const goneUri = pinFolder(dock, `${dir}-gone`);
        const gone = await waitFor(() => dock.items.folders.get(goneUri)?.missing && dock.items.folders.get(goneUri), 3000);
        const goneStack = gone?.toggleStack();
        await waitFor(() => goneStack?.loaded || goneStack?._note.visible, 3000);
        await sleep(300);
        this._check('a folder that is gone is dimmed, and its stack says so',
            gone && gone.opacity < 255 && goneStack._note.visible && /can’t be found/.test(goneStack._note.text),
            `opacity ${gone?.opacity}, note "${goneStack?._note.text}"`);
        goneStack?.close();

        // Remove from Dock (the folder's own menu): gone from the dock, and the separator with the last of them.
        icon.openMenu();
        await sleep(200);
        icon.menu._getMenuItems().find(i => i.label?.text === 'Remove from Dock').activate(Clutter.get_current_event());
        await waitFor(() => !dock.items.folders.get(uri), 3000);
        dock.settings.set_strv('folders', []);
        await waitFor(() => !dock.folderIcons.length, 3000);
        await sleep(300);
        const seps = separators();
        this._check('Remove from Dock takes it off; with no folders left, no separator for them either',
            !dock.items.folders.get(uri) && !dock.folderIcons.length && seps === separatorsBefore,
            `separators ${seps}, ${separatorsBefore} before`);

        // The settings window: its Folders section (screenshot for a look; the extension's settings load).
        Main.extensionManager.openExtensionPrefs('dockster@nicklestrange.github.io', '', {});
        const prefs = await waitFor(() => global.get_window_actors().map(a => a.meta_window)
            .find(w => w !== win && (w.get_wm_class()?.includes('Extensions') || w.get_title()?.includes('Dock'))), 15000);
        await sleep(2500);
        this._check('the dock\'s settings open', Boolean(prefs), prefs?.get_title() ?? 'no window');
        if (prefs) {
            prefs.move_resize_frame(false, 300, 60, 700, 860);
            await sleep(800);
            await this._shot('folder-prefs');
            prefs.delete(global.get_current_time());
        }
        launcher.open = realOpen;
        win.unminimize();
        await sleep(500);
    }

    /** Turned off, everything is as GNOME has it. */
    async _offChecks() {
        const dash = Main.overview.dash;
        const hidden = !dash.visible, {settings} = Main.extensionManager.lookup(DOCK).stateObj._docks, banners = Main.messageTray._bannerBin;
        settings.set_string('notifications-at', 'bottom-left');
        const moved = banners.y_align === Clutter.ActorAlign.END && /margin: 0px 0px [1-9]/.test(banners.style);
        Main.extensionManager.disableExtension(DOCK);
        await waitFor(() => !Main.extensionManager.lookup(DOCK).stateObj?._docks?.main, 4000);
        Main.overview.show();
        await sleep(1500);
        const icons = dash._box.get_children().filter(c => c.child?._delegate?.icon?.icon);
        this._check('turned off, the dock gives GNOME its own dash back', hidden && dash.visible && dash.height > 40 &&
            icons.length > 0 && !Object.hasOwn(dash, '_adjustIconSize'),
            `hidden before ${hidden}, visible ${dash.visible}, ${dash.height} high, ${icons.length} icons`);
        settings.reset('notifications-at');
        this._check('and notifications are where GNOME has them', moved && banners.y_align === Clutter.ActorAlign.START && banners.x_align === Clutter.ActorAlign.CENTER &&
            !banners.margin_bottom && !banners.style, `${moved} ${banners.y_align} ${banners.margin_bottom}`);
        const left = Main.uiGroup.get_children().map(c => c.name ?? '').filter(n => /dockster|Dhruva/.test(n));
        const menus = Main.uiGroup.get_children().filter(c => c.has_style_class_name?.('app-menu')).length;
        if (menus)
            left.push(`${menus} menus`);
        this._check('and leaves nothing of its own on the screen', !left.length, left.join());
        await this._shot('off');
        Main.overview.hide();
        await waitFor(() => !Main.overview.visible, 4000);

        // At logout GNOME destroys the dock itself, without turning the extension off. Nothing may touch it after that
        // (an error in the log fails the run).
        Main.extensionManager.enableExtension(DOCK);
        const ext = Main.extensionManager.lookup(DOCK).stateObj;
        const dock = await waitFor(() => ext._docks?.main, 4000);
        await sleep(800);
        dock.autohide.queueCheck();
        dock.autohide._queueLateCheck();
        dock.autohide.reveal();
        dock.previews.open(dock.icons[0]);
        dock.queueRedisplay();
        St.BoxLayout.prototype.destroy.call(dock);
        ext._docks = null;
        await sleep(2500);
        this._check('destroyed by GNOME at logout, it stops everything it had going', !dock.autohide._checkId &&
            !dock.autohide._revealTimeoutId && !dock.previews.isOpen);
    }

    /** What there is after logging in. shell.sh turns the setting off for "login-overview". */
    async _login() {
        const isReady = await waitFor(() => !Main.layoutManager._startingUp && Main.actionMode !== Shell.ActionMode.NONE, 15000);
        this._check('GNOME finishes starting, so that the mouse and shortcuts work', isReady);
        await sleep(2500);
        await this._shot(PART);
        // What GNOME says, and what there is to see.
        const {overview} = Main, shows = [overview.visible, overview._overview.controls._stateAdjustment.value > 0].join();
        this._check(PART === 'login' ? 'logging in goes straight to the desktop' : 'or to the overview, if the user wants GNOME to decide',
            shows === (PART === 'login' ? 'false,false' : 'true,true'), shows);
        Main.overview.show();
        const opens = await waitFor(() => Main.overview.visible && !Main.overview.animationInProgress, 4000);
        this._check('the overview still opens after that', opens && Main.sessionMode.hasOverview);
        Main.overview.hide();
        await waitFor(() => !Main.overview.visible, 4000);
    }

    async _run() {
        if (PART.startsWith('login')) {
            await this._login();
            return;
        }
        Main.messageTray.bannerBlocked = true; // "… is ready" would come and go over the checks
        const dock = await waitFor(() => Main.extensionManager.lookup(DOCK)?.stateObj?._docks?.main, 20000);
        await sleep(1500);
        Main.overview.hide();
        const win = await waitFor(() => global.get_window_actors().map(a => a.meta_window)
            .find(w => w.get_title() === 'Dockster Test'), 20000);
        if (PART === 'super') {
            await superChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'super-more') {
            await superMoreChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'super-brings') {
            await superBringsChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'super-pictures') {
            await superPictureChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'super-readable') {
            await superReadableChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'super-apps') {
            await superAppsChecks(this, dock, {sleep, waitFor});
        } else if (PART.startsWith('super-desktop')) {
            await superDesktopChecks(this, dock, win, {sleep, waitFor}, PART);
        } else if (PART === 'super-frames') {
            await superFramesChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'mended') {
            await mendedChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'super-keys') {
            await superKeysChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'more-apps') {
            await moreAppsChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'super-fitting') {
            await superFittingChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'super-zoom') {
            await superZoomChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'super-stretch') {
            await superStretchChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'super-small') {
            await superSmallChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'super-widgets') {
            await superWidgetChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'effects') {
            await this._effectChecks(dock, win);
        } else if (PART === 'drag') {
            await this._dragChecks(dock, win);
        } else if (PART === 'files') {
            await this._fileChecks(dock, win);
            await this._indicatorChecks(dock, win);
        } else if (PART === 'widgets') {
            await this._widgetChecks(dock, win);
        } else if (PART === 'progress') {
            await this._progressChecks(dock, win);
        } else if (PART === 'displays') {
            await displayChecks(this, Main.extensionManager.lookup(DOCK).stateObj._docks, win, {sleep, waitFor});
        } else if (PART === 'sound') {
            await soundChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'keys') {
            await keyChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'apps') {
            await appChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'desktop') {
            await desktopChecks(this, dock, win, {sleep});
        } else if (PART === 'start') {
            await startChecks(this, dock, {sleep, waitFor});
        } else if (PART.startsWith('hiding')) {
            await hidingChecks(this, Main.extensionManager.lookup(DOCK).stateObj._docks, win, PART, {sleep, waitFor});
        } else if (PART === 'notes') {
            await noteChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'clipboard') {
            await clipboardChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'passwords') {
            await passwordChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'backup') {
            await backupChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'topbar') {
            await topBarChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'notices') {
            await noticeChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'alarms') {
            await alarmChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'recording') {
            await recordingChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'screenshot') {
            await screenshotChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'stacks') {
            await stackChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'pip') {
            await pipChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'radial') {
            await radialChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'solid') {
            await solidChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'grouping') {
            await groupingChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'settings') {
            await settingsChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'media') {
            await mediaChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'mouse') {
            await mouseChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'fitting') {
            await fittingChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'finding') {
            await findingChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'access') {
            await accessChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'magnifier') {
            await magnifierChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'separators') {
            await separatorsChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'updates') {
            await updatesChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'music-sound') {
            await musicSoundChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'music-bars') {
            await musicBarsChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'music-more') {
            await musicMoreChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'music') {
            await musicChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'flyout') {
            await flyOutChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'trim') {
            await trimChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'marks') {
            await markChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'motion') {
            await motionChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'calendar') {
            await calendarChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'mindmaps') {
            await mindMapChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'startup') {
            await startupChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'pet') {
            await petChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'pet-box') {
            await petBoxChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'pet-panel') {
            await petPanelChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'pet-play') {
            await petPlayChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'pet-care') {
            await petCareChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'weather') {
            await weatherChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'windows') {
            await windowChecks(this, dock, win, {sleep, waitFor});
        } else if (['looks', 'themes', 'themes-two'].includes(PART)) {
            await lookChecks(this, dock, PART, {sleep, waitFor});
        } else if (PART === 'motions') {
            await motionsChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'place') {
            await placeChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'own-looks') {
            await ownLooksChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'panels') {
            await panelsChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'moving') {
            await movingChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'language') {
            await languageChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'background') {
            await backgroundChecks(this, dock, {sleep, waitFor});
        } else if (PART === 'top') {
            await topChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'taskbar') {
            await taskbarChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'fresh') {
            await freshChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'popups') {
            await popupChecks(this, dock, win, {sleep, waitFor});
        } else if (PART === 'extras') {
            await this._extraChecks(dock, win);
        } else if (PART === 'scales') {
            await this._scaleChecks(dock, win, (GLib.getenv('DOCKSTER_TEST_SCALES') ?? '1,1.25').split(',').map(Number));
        } else {
            await this._clickChecks(dock, win);
            if (PART === 'clicks')
                return;
            await this._folderChecks(dock, win);
            await this._shot('dock');
            await this._lookChecks(dock, win);
            await this._cornerAndSeparatorChecks(dock, win);
            await this._hoverChecks(dock, win);
            await this._menuChecks(dock, win);
            await this._blurMyShellChecks(dock, win);
            await this._offChecks();
        }
    }

    // At each display scale, in each hide mode, with a window of several heights: once settled, the dock must stay as it
    // is. Then a picture of the dock on its own, for shell.sh to check its corners.
    async _scaleChecks(dock, win, scales) {
        for (const wanted of scales) {
            const scale = await this._setScale(wanted);
            const pct = `${Math.round(scale * 100)}%`;
            for (const mode of ['intellihide', 'fixed']) {
                dock.settings.set_string('hide-mode', mode);
                win.unminimize();
                const m = Main.layoutManager.primaryMonitor;
                const top = Main.layoutManager.panelBox.height;
                const shapes = [];
                const id = dock.placement._taskbar.connect('notify::value', () => shapes.push(dock.placement.taskbarProgress.toFixed(2)));
                const sizes = [];
                const id2 = dock.connect('notify::allocation', () => sizes.push(
                    `${dock.x},${dock.y} ${dock.width.toFixed(2)}x${dock.height.toFixed(2)}`));
                const bad = [];
                // From the whole height under the top bar down to clear of the dock, and an ordinary window.
                for (const less of [0, 4, 60, 66, 69, 72, 75, 78, 81, 84, 90, 200]) {
                    win.move_resize_frame(false, m.x + 40, m.y + top, 500, m.height - top - less);
                    await sleep(900);
                    shapes.length = sizes.length = 0;
                    await sleep(700);
                    if (shapes.length > 1 || sizes.length > 2)
                        bad.push(`${less}px short: ${shapes.length} shape and ${sizes.length} size changes, ` +
                            `${[...new Set(sizes)].slice(0, 3).join(' | ')}`);
                }
                dock.placement._taskbar.disconnect(id);
                dock.disconnect(id2);
                this._check(`${pct}, ${mode}: the dock settles, whatever the window's height`, bad.length === 0,
                    `${m.width}x${m.height}; ${bad.join('; ')}`);
            }
            dock.settings.set_string('hide-mode', 'intellihide');
            win.minimize();
            const back = await waitFor(() => !dock.placement.isTaskbar && dock.placement.taskbarProgress === 0 && dock.autohide.shown &&
                dock.translation_y === 0);
            await sleep(500);
            this._check(`${pct}: the dock is itself again once the window is minimised`, back && dock.placement.cornerRadius === 18,
                `${dock.x},${dock.y} ${dock.width}x${dock.height} r${dock.placement.cornerRadius}`);
            const g = dock.look.backdrop.bgActor;
            for (const stuck of [null, 'bottom', 'left', 'right']) {
                dock.settings.set_boolean('floating', !stuck);
                dock.settings.set_string('position', stuck ?? 'bottom');
                await sleep(stuck ? 900 : 300);
                const [gx, gy] = g.get_transformed_position();
                const name = `scale-${Math.round(scale * 100)}${stuck ? `-${stuck}` : ''}`;
                await this._shot(name);
                this._data.shots.push({name, scale, stuck, x: gx, y: gy, width: g.width, height: g.height,
                    radius: dock.placement.cornerRadius});
            }
            dock.settings.reset('floating');
            dock.settings.reset('position');
        }
        // Back to a scale there was: GNOME has the sharper pictures at hand, and changes them while it lays out the screen.
        for (const [style, wanted] of [['dots', 1], ['brackets', 2], ['glow', 1]]) {
            dock.settings.set_string('indicator-style', style);
            await this._setScale(wanted);
            const off = dock.icons.filter(({image, frame: {badges}}) => image.width !== badges.width || image.x !== badges.x);
            this._check(`${style}, back at ${wanted * 100}%: badges are right over their icons`, dock.icons.length && !off.length, off.length);
        }
        dock.settings.reset('indicator-style');
    }
}
