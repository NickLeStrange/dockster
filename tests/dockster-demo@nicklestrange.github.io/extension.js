// SPDX-License-Identifier: GPL-2.0-or-later
//
// Plays a scene for the README ($DOCKSTER_SCENE) in a throwaway headless GNOME Shell and takes a picture of it 20 times a
// second; tests/record.sh starts it and makes a GIF of the pictures.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const OUT = '/tmp/out';
const DOCK = 'dockster@nicklestrange.github.io';
const SCENE = GLib.getenv('DOCKSTER_SCENE');
const EVERY_MS = 50;
const VIEW = {width: 880, height: 500}; // px of the screen's bottom middle
const HOME = GLib.get_home_dir();
const APPS = ['org.gnome.Nautilus', 'org.gnome.TextEditor', 'org.gnome.Calculator', 'org.gnome.Calendar', 'org.gnome.clocks',
    'org.gnome.Loupe', 'org.gnome.Rhythmbox3', 'org.gnome.Settings'].map(id => `${id}.desktop`);
const PIN = {files: APPS[0], editor: APPS[1], calculator: APPS[2], calendar: APPS[3], clocks: APPS[4], pictures: APPS[5], music: APPS[6]};
const CURSOR = `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="34"><path d="M3 2v24l6-5.500 4 9.500 4.500-2-4-9.200h8.500z"
    fill="#111" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`;
Gio._promisify(Shell.Screenshot.prototype, 'screenshot_area');

const sleep = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));

async function waitFor(test, ms = 15000) {
    for (let t = 0; t < ms; t += 50) {
        const found = test();
        if (found)
            return found;
        await sleep(50);
    }
    throw new Error(`waited too long for ${test}`);
}

const centre = actor => {
    const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
    return [x + w / 2, y + h / 2];
};

export default class DocksterDemo extends Extension {
    enable() {
        this._play().catch(e => console.error(`demo: ${e}\n${e.stack}`)).finally(() => GLib.file_set_contents(`${OUT}/done`, ''));
    }

    disable() {}

    async _play() {
        this.dock = await waitFor(() => Main.extensionManager.lookup(DOCK)?.stateObj?._docks?.main);
        this.settings = this.dock.settings;
        St.Settings.get().uninhibit_animations(); // off without a graphics card
        Main.messageTray.bannerBlocked = true;
        const seat = global.stage.get_context().get_backend().get_default_seat();
        this._mouse = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
        this._keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        this._at = [640, 420];
        this._mouse.notify_absolute_motion(GLib.get_monotonic_time(), ...this._at);
        global.settings.set_strv('favorite-apps', APPS);
        this.settings.set_string('hide-mode', 'fixed');
        Main.overview.hide();
        await waitFor(() => !Main.overview.visible);
        await sleep(1500);
        await this[`_${SCENE}`]();
        await this._stop();
    }

    // ---- The camera ----

    /** A cursor of our own: pictures of a part of the screen don't have the real one. */
    _showCursor() {
        GLib.file_set_contents(`${OUT}/cursor.svg`, CURSOR);
        this._cursor = new St.Icon({gicon: Gio.icon_new_for_string(`${OUT}/cursor.svg`), icon_size: 34, reactive: false});
        global.stage.add_child(this._cursor);
        Shell.util_set_hidden_from_pick(this._cursor, true); // or it is what everything is dropped on
        global.stage.connect('before-update', () => {
            const [x, y] = global.get_pointer();
            this._cursor.set_position(x - 7, y - 2);
        });
    }

    _start(view = VIEW) {
        this._showCursor();
        const {width, height} = global.stage;
        const area = [view.x ?? Math.round((width - view.width) / 2), height - view.height, view.width, view.height];
        const start = GLib.get_monotonic_time();
        this._taken = [];
        this._pending = new Set();
        this._camera = GLib.timeout_add(GLib.PRIORITY_HIGH, EVERY_MS, () => {
            if (this._pending.size < 6)
                this._take(area, Math.round((GLib.get_monotonic_time() - start) / 1000));
            return GLib.SOURCE_CONTINUE;
        });
    }

    _take(area, ms) {
        const file = Gio.File.new_for_path(`${OUT}/${String(ms).padStart(6, '0')}.png`);
        const stream = file.replace(null, false, Gio.FileCreateFlags.NONE, null);
        const taking = new Shell.Screenshot().screenshot_area(...area, stream).then(() => {
            stream.close(null);
            this._pending.delete(taking);
        });
        this._pending.add(taking);
    }

    async _stop() {
        GLib.Source.remove(this._camera);
        await Promise.all(this._pending);
    }

    // ---- The hand ----

    async _move(to, ms = 600) {
        const [x0, y0] = this._at, [x, y] = to instanceof Clutter.Actor ? centre(to) : to;
        const start = GLib.get_monotonic_time();
        for (let t = 0; t < 1;) {
            t = Math.min(1, (GLib.get_monotonic_time() - start) / 1000 / ms);
            const s = t * t * (3 - 2 * t);
            this._mouse.notify_absolute_motion(GLib.get_monotonic_time(), x0 + (x - x0) * s, y0 + (y - y0) * s);
            await sleep(12);
        }
        this._at = [x, y];
    }

    /** To an icon: it moves as the ones around it grow. */
    async _reach(actor, ms = 600) {
        await this._move(actor, ms);
        await this._move(actor, 150);
    }

    async _button(state, button = Clutter.BUTTON_PRIMARY) {
        this._mouse.notify_button(GLib.get_monotonic_time(), button, Clutter.ButtonState[state]);
        await sleep(90);
    }

    async _click(actor, button) {
        await this._reach(actor);
        await sleep(150);
        await this._button('PRESSED', button);
        await this._button('RELEASED', button);
    }

    async _type(text) {
        for (const letter of text) {
            for (const state of ['PRESSED', 'RELEASED'])
                this._keyboard.notify_keyval(GLib.get_monotonic_time(), Clutter.unicode_to_keysym(letter.codePointAt(0)), Clutter.KeyState[state]);
            await sleep(110);
        }
    }

    async _press(key) {
        for (const state of ['PRESSED', 'RELEASED'])
            this._keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState[state]);
        await sleep(100);
    }

    /** Presses these together, holding the last for a while, and shows them: [[Clutter's name, what it says], …] */
    async _combo(keys, {hold = 500, during = null} = {}) {
        this._caption(keys.map(([, name]) => name));
        const send = (key, state) => this._keyboard.notify_keyval(GLib.get_monotonic_time(), Clutter[`KEY_${key}`], Clutter.KeyState[state]);
        for (const [key] of keys) {
            send(key, 'PRESSED');
            await sleep(40);
        }
        await sleep(hold);
        await during?.();
        for (const [key] of keys.toReversed()) {
            send(key, 'RELEASED');
            await sleep(40);
        }
    }

    /** What is pressed, in the picture's corner. */
    _caption(names) {
        this._keys?.destroy();
        this._keys = new St.BoxLayout({style: 'spacing: 8px;', x: this._captionX ?? 224, y: this._captionY ?? 330});
        for (const text of names) {
            this._keys.add_child(new St.Label({text, style: 'background-color: #fafafa; color: #222; border-radius: 9px; padding: 7px 16px; ' +
                'font-size: 21px; font-weight: bold; box-shadow: 0 3px 0 rgba(0,0,0,0.45);'}));
        }
        global.stage.add_child(this._keys);
        Shell.util_set_hidden_from_pick(this._keys, true);
    }

    // ---- The props ----

    _icon(id) {
        return this.dock.iconFor(id);
    }

    async _open(id, {x, y, width, height}, uris = []) {
        const app = Shell.AppSystem.get_default().lookup_app(id);
        if (uris.length)
            app.get_app_info().launch_uris(uris, null);
        else
            app.activate();
        const [window] = await waitFor(() => app.get_windows().length && app.get_windows());
        await sleep(700);
        window.move_resize_frame(false, x, y, width, height);
        return window;
    }

    async _pinFolder(name) {
        const uri = Gio.File.new_for_path(`${HOME}/${name}`).get_uri();
        this.dock.pinFolder(uri);
        return waitFor(() => this.dock.items.folders.get(uri));
    }

    _menuItem(menu, label) {
        const all = section => section._getMenuItems().flatMap(item =>
            item._getMenuItems ? all(item) : item.menu ? [item, ...all(item.menu)] : [item]);
        return waitFor(() => all(menu).find(item => item.visible && item.label?.text.startsWith(label)));
    }

    // ---- The scenes ----

    async _tour() {
        await this._pinFolder('Documents');
        for (const key of ['show-trash', 'show-digital-clock'])
            this.settings.set_boolean(key, true);
        this.settings.set_string('minimize-effect', 'magic-lamp');
        await this._open(PIN.editor, {x: 225, y: 325, width: 480, height: 330}, [`file://${HOME}/Documents/Ideas.txt`]);
        await this._open(PIN.calculator, {x: 735, y: 320, width: 320, height: 380});
        await this._move([640, 520], 100);
        await sleep(500);
        this._start();
        await sleep(400);
        const icons = this.dock.zoomItems.filter(item => item.setZoom);
        await this._reach(icons[0], 700);
        const [x, y] = centre(icons.at(-1));
        await this._move([x, y], 1900);
        await this._click(this._icon(PIN.calculator));
        await sleep(1000);
        await this._click(this._icon(PIN.editor)); // to the front, or away
        await sleep(1300);
        await this._click(this._icon(PIN.calculator));
        await sleep(1100);
        await this._reach(this._icon(PIN.editor));
        await sleep(1700);
        await this._move([640, 470], 700);
        await sleep(700);
    }

    async _reorder() {
        await sleep(300);
        this._start({...VIEW, height: 230});
        for (const [what, before, ms] of [[PIN.music, PIN.editor, 1700], [PIN.files, PIN.pictures, 1700]]) {
            await this._reach(this._icon(what));
            await sleep(200);
            await this._button('PRESSED');
            await this._move([this._at[0], this._at[1] - 30], 250);
            const [x, y] = centre(this._icon(before));
            await this._move([x - 30, y - 8], ms);
            await sleep(600);
            await this._button('RELEASED');
            await sleep(900);
        }
        await this._move([640, 690], 500);
        await sleep(500);
    }

    /** Picks something up from where it is and lets it go at this place. */
    async _drag(actor, to, ms = 1100) {
        await this._reach(actor);
        await sleep(200);
        await this._button('PRESSED');
        await this._move([this._at[0], this._at[1] - 30], 250);
        await this._move(to, ms);
        await sleep(700);
        await this._button('RELEASED');
    }

    async _desktop() {
        const {dragOff, desktop} = this.dock.docks;
        this.settings.set_boolean('icon-zoom', false);
        this.settings.set_int('desktop-icon-size', 80);
        this.settings.set_string('analog-clock-look', 'station');
        this.settings.set_boolean('show-analog-clock', true);
        const pictures = await this._pinFolder('Pictures'), key = pictures.placeKey;
        await sleep(500);
        this._start();
        await sleep(400);
        const choose = async label => {
            const menu = await waitFor(() => dragOff.menu?.isOpen && dragOff.menu);
            await sleep(800);
            await this._click(await this._menuItem(menu, label));
            await sleep(900);
        };
        await this._drag(this._icon(PIN.music), [540, 530]);
        await choose('Remove from Dock');
        await this._drag(this._icon(PIN.calendar), [340, 500]);
        await choose('Put on the Desktop');
        await this._drag(pictures, [340, 620]);
        await choose('Put on the Desktop');
        await this._drag(this.dock.widgetFor('show-analog-clock'), [700, 520]);
        await choose('Put on the Desktop');
        await this._click(desktop.itemFor(key).icon);
        await sleep(1500);
        await this._press(Clutter.KEY_Escape);
        await sleep(400);
        await this._drag(desktop.itemFor(PIN.calendar).icon, centre(this._icon(PIN.clocks)).map((v, i) => i ? v : v - 28));
        await sleep(1100);
        await this._move([640, 560], 500);
        await sleep(600);
    }

    async _lock() {
        // GNOME's System Monitor may not be on this PC.
        GLib.file_set_contents(`${HOME}/.local/share/applications/monitor.desktop`,
            '[Desktop Entry]\nType=Application\nName=System Monitor\nExec=true\nIcon=utilities-system-monitor\n');
        await waitFor(() => Shell.AppSystem.get_default().lookup_app('monitor.desktop'));
        this.settings.set_string('resource-manager', 'monitor.desktop');
        this.settings.set_boolean('icon-zoom', false);
        await sleep(400);
        this._start({...VIEW, height: 400});
        await sleep(400);
        const choose = async label => {
            const [x, y] = this.dock.get_transformed_position();
            await this._move([x + 3, y + this.dock.height / 2], 800);
            await sleep(200);
            await this._button('PRESSED', Clutter.BUTTON_SECONDARY);
            await this._button('RELEASED', Clutter.BUTTON_SECONDARY);
            await waitFor(() => this.dock.dockMenu.isOpen);
            await sleep(700);
            await this._click(await this._menuItem(this.dock.dockMenu, label));
            await sleep(700);
        };
        const caption = new St.Label({style_class: 'dockster-label', style: 'font-size: 20px; padding: 8px 20px;', opacity: 0});
        Main.uiGroup.add_child(caption);
        const say = text => {
            caption.text = text;
            caption.set_position(Math.round(640 - caption.get_preferred_width(-1)[1] / 2), 424);
            caption.opacity = 255;
        };
        const beside = () => centre(this._icon(PIN.pictures)).map((v, i) => i ? v - 8 : v + 30);
        await choose('Lock the Dock');
        say('Locked: nothing can be moved');
        await this._drag(this._icon(PIN.calculator), beside()); // it stays
        await sleep(700);
        await choose('Unlock the Dock');
        say('Unlocked: you can move things again');
        await this._drag(this._icon(PIN.calculator), beside());
        await sleep(1000);
        await this._move([640, 560], 500);
        await sleep(500);
    }

    async _group() {
        this._start({...VIEW, height: 380});
        await this._reach(this._icon(PIN.clocks));
        await sleep(200);
        await this._button('PRESSED');
        await this._move([this._at[0], this._at[1] - 30], 250);
        await this._move(centre(this._icon(PIN.calendar)), 900);
        await sleep(1000);
        await this._button('RELEASED');
        const group = await waitFor(() => this.dock.groupIcons[0]);
        await sleep(900);
        await this._press(Clutter.KEY_BackSpace);
        await this._type('Time');
        await sleep(300);
        await this._press(Clutter.KEY_Return);
        await sleep(700);
        if (group.stack?.isOpen)
            await this._press(Clutter.KEY_Escape);
        await sleep(400);
        await this._reach(this._icon(PIN.calculator));
        await this._button('PRESSED');
        await this._move([this._at[0], this._at[1] - 30], 250);
        await this._move(centre(group), 800);
        await sleep(900);
        await this._button('RELEASED');
        await sleep(1000);
        await this._click(group);
        await sleep(1800);
        await this._move([640, 560], 600);
        await this._press(Clutter.KEY_Escape);
        await sleep(500);
    }

    async _files() {
        this.settings.set_boolean('icon-zoom', false);
        await this._pinFolder('Documents');
        const pictures = await this._pinFolder('Pictures');
        const window = await this._open(PIN.files, {x: 260, y: 315, width: 760, height: 370}, [`file://${HOME}/Holiday`]);
        await sleep(1500);
        const {x, y} = window.get_frame_rect();
        this._start();
        await this._move([x + 340, y + 130], 700); // the first picture
        await sleep(300);
        await this._button('PRESSED');
        await this._move([this._at[0] + 25, this._at[1] + 40], 350);
        await this._move(centre(pictures), 1200);
        await sleep(1100);
        await this._button('RELEASED');
        const menu = await waitFor(() => this.dock.fileDrops.menu?.isOpen && this.dock.fileDrops.menu);
        await sleep(700);
        await this._click(await this._menuItem(menu, 'Copy Here'));
        await sleep(1300);
        await this._click(pictures);
        await sleep(2300);
        await this._press(Clutter.KEY_Escape);
        await sleep(400);
    }

    async _widgets() {
        const trash = Gio.File.new_for_path(`${HOME}/old notes.txt`);
        GLib.file_set_contents(trash.get_path(), 'old');
        global.settings.set_strv('favorite-apps', APPS.slice(0, 4));
        this.settings.set_boolean('icon-zoom', false);
        this.settings.set_string('analog-clock-look', 'station');
        this.settings.set_boolean('analog-clock-seconds', true);
        this._start();
        await sleep(700);
        const show = async (key, ms = 750) => {
            this.settings.set_boolean(key, true);
            await sleep(ms);
        };
        for (const key of ['show-trash', 'show-calendar', 'show-digital-clock', 'show-analog-clock', 'show-workspaces', 'show-cpu', 'show-memory', 'show-tray'])
            await show(key);
        for (const look of ['flip', 'neon', 'cat', 'toaster']) {
            this.settings.set_string('digital-clock-look', look);
            await sleep(700);
        }
        for (const look of ['graph', 'potion', 'longcat', 'ring']) {
            this.settings.set_string('meter-look', look);
            await sleep(700);
        }
        for (const [key, look] of [['analog-clock-look', 'pizza'], ['calendar-look', 'bear'], ['trash-look', 'monster']]) {
            this.settings.set_string(key, look);
            await sleep(800);
        }
        await this._click(this.dock.widgetFor('show-tray'));
        await sleep(1700);
        await this._press(Clutter.KEY_Escape);
        await sleep(600);
    }

    async _effects() {
        this.settings.set_int('effect-speed', 60);
        await this._open(PIN.editor, {x: 330, y: 325, width: 620, height: 340}, [`file://${HOME}/Documents/Ideas.txt`]);
        const icon = this._icon(PIN.editor);
        await this._reach(icon);
        this._start();
        await sleep(300);
        for (const effect of ['black-hole', 'magic-lamp', 'spin', 'fold', 'shatter']) {
            this.settings.set_string('minimize-effect', effect);
            for (let i = 0; i < 2; i++) {
                await this._button('PRESSED');
                await this._button('RELEASED');
                await sleep(1150);
            }
        }
    }

    /** The more playful effects, each there and back. */
    async _playful(effects) {
        this.settings.set_int('effect-speed', 70);
        await this._open(PIN.editor, {x: 330, y: 325, width: 620, height: 340}, [`file://${HOME}/Documents/Ideas.txt`]);
        const icon = this._icon(PIN.editor);
        await this._reach(icon);
        this._start();
        this._captionY = 312;
        await sleep(200);
        for (const [effect, name] of effects) {
            this.settings.set_string('minimize-effect', effect);
            this._caption([name]);
            for (let i = 0; i < 2; i++) {
                await this._button('PRESSED');
                await this._button('RELEASED');
                await sleep(1650);
            }
        }
    }

    _magic() {
        return this._playful([['flames', 'Flames'], ['water', 'Water'], ['pixels', 'Pixels'], ['confetti', 'Confetti'], ['fairy-dust', 'Fairy dust']]);
    }

    _antics() {
        return this._playful([['hop', 'Hop'], ['jelly', 'Jelly'], ['stunt', 'Stunt plane'], ['television', 'Old television'], ['slices', 'Slices']]);
    }

    /** A window closing and opening again, by some of the effects. */
    async _windows() {
        this.settings.set_int('effect-speed', 75);
        const place = {x: 330, y: 325, width: 620, height: 340}, uris = [`file://${HOME}/Documents/Ideas.txt`];
        let window = await this._open(PIN.editor, place, uris);
        this._mouse.notify_absolute_motion(GLib.get_monotonic_time(), 1100, 700);
        this._captionY = 152;
        await sleep(1200);
        this._start({width: 880, height: 660});
        for (const [effect, name] of [['balloon', 'Balloons'], ['beam', 'Flying saucer'], ['portal', 'Portal'], ['zipper', 'Zip'], ['ghost', 'Ghost']]) {
            this._caption([name]);
            for (const key of ['open-effect', 'close-effect'])
                this.settings.set_string(key, effect);
            await sleep(500);
            window.delete(global.get_current_time());
            await sleep(1500);
            window = await this._open(PIN.editor, place, uris);
            await sleep(900);
        }
    }

    /** The dock going and coming back. */
    async _hiding() {
        this.settings.set_int('icon-size', 64);
        this.settings.set_int('hide-time', 550);
        this.settings.set_int('show-time', 550);
        await sleep(700);
        this._start({...VIEW, height: 200});
        this._captionY = 610;
        const {autohide} = this.dock;
        for (const [animation, name] of [['glide', 'Glide'], ['sink', 'Sink'], ['recede', 'Step back'], ['curtain', 'Curtain'], ['tilt', 'Tilt']]) {
            this.settings.set_string('hide-animation', animation);
            this._caption([name]);
            await sleep(500);
            autohide.put(false);
            await sleep(900);
            autohide.put(true);
            await sleep(900);
        }
    }

    /** More and less room, and a skinny one. */
    async _spacing() {
        await this._taskbarProps();
        global.get_window_actors().forEach(({meta_window: window}) => window.minimize());
        await sleep(900);
        this._start({width: 1280, height: 240});
        this._captionY = 575;
        const set = async (name, values, caption) => {
            this._caption([caption]);
            for (const px of values) {
                this.settings.set_int(name, px);
                await sleep(90);
            }
            await sleep(800);
        };
        const up = (from, to, step) => Array.from({length: Math.abs(to - from) / step + 1}, (_v, i) => from + Math.sign(to - from) * i * step);
        await sleep(500);
        await set('item-spacing', up(12, 36, 3), 'More room between the icons');
        await set('item-spacing', up(36, 3, 3), 'Less room between them');
        this.settings.reset('item-spacing');
        await set('padding-top', up(6, 24, 3), 'Room above');
        await set('padding-left', up(6, 36, 5), 'Room at the end');
        this.settings.reset('padding-top');
        this.settings.reset('padding-left');
        await sleep(400);
        this.settings.set_boolean('skinny-dock', true);
        this._caption(['Skinny dock']);
        await sleep(1700);
        this.settings.set_boolean('taskbar', true);
        this._caption(['Taskbar']);
        await sleep(1500);
        this.settings.set_boolean('skinny-taskbar', true);
        this._caption(['Skinny taskbar']);
        await sleep(1900);
    }

    /** Open apps on glass, and the button at the end. */
    /** As it is just after installing it: only the pinned apps are ours. For a picture, not a GIF. */
    async _fresh() {
        global.settings.set_strv('favorite-apps', [PIN.files, PIN.editor, PIN.calendar, PIN.music]);
        this.dock.docks.notices.list().forEach(notification => notification.destroy());
        await this._open(PIN.files, {x: 250, y: 140, width: 780, height: 440});
        await sleep(900);
        this._start({width: 1280, height: 800});
        await sleep(1000);
    }

    async _tiles() {
        await this._taskbarProps();
        await this._open(PIN.editor, {x: 180, y: 180, width: 560, height: 330}, [`file://${HOME}/Documents/Ideas.txt`]);
        await this._open(PIN.calculator, {x: 820, y: 170, width: 330, height: 430});
        this.settings.set_boolean('taskbar', true);
        await sleep(900);
        this._start({width: 1280, height: 660});
        await sleep(300);
        for (const id of [PIN.files, PIN.editor, PIN.calculator]) {
            await this._click(this._icon(id));
            await sleep(1000);
        }
        for (let i = 0; i < 2; i++) {
            await this._move([1278, 798], i ? 200 : 900);
            await sleep(500);
            await this._button('PRESSED');
            await this._button('RELEASED');
            await sleep(1500);
        }
    }

    /** The arrow's looks, and the bell's. */
    async _looks() {
        await this._taskbarProps('cpu', 'memory');
        global.get_window_actors().forEach(({meta_window: window}) => window.minimize());
        this.settings.set_strv('dock-fly-out', ['widget:show-cpu', 'widget:show-memory']);
        this.settings.set_int('icon-size', 72);
        await sleep(1200);
        this._start({width: 1280, height: 200});
        this._captionY = 610;
        for (const [key, looks] of [
            ['fly-out-look', [['chevron', 'Slim arrow'], ['triangle', 'Solid arrow'], ['disc', 'Round button'], ['dot', 'Dot'], ['dots', 'Three dots'], ['squares', 'Four squares'], ['bar', 'Line']]],
            ['notifications-look', [['line', 'Slim bell'], ['bubble', 'Speech bubble'], ['golden', 'Golden bell'], ['mailbox', 'Mailbox'], ['owl', 'Owl'], ['duck', 'Rubber duck'], ['bee', 'Bee'], ['saucer', 'Flying saucer']]],
        ]) {
            await this._move([centre(key === 'fly-out-look' ? this.dock.flyOut : this.dock.widgetFor('show-notifications'))[0], 690], 400);
            for (const [look, name] of looks) {
                this.settings.set_string(key, look);
                this._caption([name]);
                await sleep(800);
            }
        }
    }

    /** Icons that move while their app starts, and under the pointer. */
    async _motions() {
        await this._taskbarProps();
        this.settings.set_int('icon-size', 72);
        await sleep(1200);
        this._start({width: 1280, height: 240});
        this._captionY = 560;
        const {launchMotion} = this.dock.docks, icon = this._icon(PIN.music);
        await this._move([centre(icon)[0], 540], 300);
        for (const [effect, name, ms] of [['pulse', 'Pulse', 1300], ['bounce', 'Bounce', 1500], ['ring', 'Loading ring', 1300], ['fill', 'Fill up', 1700],
            ['rocket', 'Rocket', 2300], ['confetti', 'Confetti', 900]]) {
            this.settings.set_string('launch-effect', effect);
            this._caption([`While an app starts: ${name}`]);
            launchMotion.begin(icon.app);
            await sleep(ms);
            launchMotion._end(icon.app, true);
            await sleep(effect === 'confetti' ? 1300 : 300);
        }
        const between = [PIN.files, PIN.editor, PIN.calendar, PIN.music].map(id => this._icon(id));
        for (const [effect, name] of [['slide', 'Sliding tile'], ['lift', 'Lift'], ['light', 'Follow light'], ['trace', 'Border trace'], ['sparkles', 'Sparkles']]) {
            this.settings.set_string('hover-effect', effect);
            this._caption([`Under the pointer: ${name}`]);
            for (const one of between.reverse()) {
                await this._move(centre(one), 200);
                await sleep(330);
            }
        }
    }

    /** A note from the board to the desktop. */
    async _notes() {
        const {notes, stickyNotes} = this.dock.docks, line = (kind, text, marks = [], more = {}) => ({kind, text, marks, ...more});
        this.settings.set_boolean('show-notes', true);
        notes.items = [
            {id: 'a', title: 'Weekend', colour: 'yellow', lines: [line('check', 'Water the plants', [], {look: 'flower', done: true}),
                line('check', 'Bake bread', [], {look: 'heart', done: false}), line('check', 'Call Mum', [], {look: 'heart', done: false})]},
            {id: 'b', title: 'Book club', colour: 'blue', lines: [line('plain', 'Thursday, seven o’clock', [[0, 8, {b: true, c: '#c01c28'}]]),
                line('bullet', 'Bring biscuits'), line('bullet', 'Finish chapter nine')]},
            {id: 'c', title: 'Holiday', colour: 'green', lines: [line('plain', 'Ideas', [[0, 5, {z: 1.35, i: true}]]), line('number', 'The coast'), line('number', 'The mountains')]},
        ];
        notes.changed();
        this.settings.set_value('notes-window', new GLib.Variant('(iiii)', [40, 30, 640, 460]));
        await sleep(600);
        this._start({width: 1200, height: 800});
        await this._click(this.dock.widgetFor('show-notes'));
        await sleep(900);
        const {board} = stickyNotes, [note] = notes.items, header = () => (stickyNotes.onDesktop(note)?.card ?? board.cardOf(note)).header;
        const grip = () => {
            const [x, y] = header().get_transformed_position();
            return [x + 10, y + 14];
        };
        const drag = async (from, to, ms) => {
            await this._move(from, 700);
            await this._button('PRESSED');
            await this._move(to, ms);
            await this._button('RELEASED');
            await sleep(500);
        };
        const {monitor: m} = this.dock;
        await drag(grip(), [m.x + m.width - 330, m.y + 130], 1300);
        await this._click(board.panel.get_first_child().get_last_child());
        await sleep(500);
        const {x, y, width, height} = stickyNotes.onDesktop(note).box;
        await drag([x + 3, y + height - 3], [x - 60, y + height + 40], 900);
        const {card} = stickyNotes.onDesktop(note), row = card.editor.get_child_at_index(1);
        await this._click(row._sign);
        await sleep(700);
        await this._click(card.editor.fields[2]);
        await this._press(Clutter.KEY_End);
        await this._press(Clutter.KEY_Return);
        await this._type('Read a book');
        await this._click(card.tools.buttons.paper);
        await sleep(300);
        await this._click(card.tools.choices[2]);
        await sleep(600);
        await this._move([m.x + 500, m.y + 400], 700);
        await this._button('PRESSED');
        await this._button('RELEASED');
        await sleep(1200);
    }

    /** Apps that run in the background; these are made up. */
    async _background() {
        const {App} = await import('file:///tmp/src/tests/dockster-test@nicklestrange.github.io/background.js');
        await this._taskbarProps();
        global.get_window_actors().forEach(({meta_window: window}) => window.minimize());
        this.settings.set_boolean('show-background-apps', true);
        this.settings.set_boolean('taskbar', true);
        await sleep(2500);
        this._start({width: 1280, height: 420});
        this._captionY = 420;
        const widget = () => this.dock.widgetFor('show-background-apps');
        for (const [name, icon] of [['Chat', 'user-available'], ['Cloud Storage', 'weather-overcast'], ['Music', 'audio-x-generic']]) {
            this._apps = [...this._apps ?? [], await new App(name, {IconName: icon, Menu: '/MenuBar', ItemIsMenu: true}).start()];
            await sleep(500);
        }
        this._caption(['Their icons show up by themselves']);
        await sleep(900);
        await this._click(widget().cells[0], Clutter.BUTTON_PRIMARY);
        this._caption(['Click one for its menu']);
        await sleep(1600);
        await this._click(await this._menuItem(widget().appMenu, 'Mute'));
        await sleep(700);
        this.settings.set_string('background-apps-look', 'single');
        this._caption(['Or keep them all behind one icon']);
        await sleep(1200);
        await this._click(widget());
        await sleep(1900);
    }

    async _colours() {
        this.settings.set_int('transparency', 0);
        await this._open(PIN.editor, {x: 330, y: 200, width: 620, height: 350}, [`file://${HOME}/Documents/Ideas.txt`]);
        this.settings.set_string('indicator-style', 'line');
        this._start({...VIEW, height: 150});
        await sleep(700);
        for (const [fill, angle, colours] of [
            ['linear', 0, ['#ff5f6d', '#ffc371']],
            ['linear', 0, ['#fc5c7d', '#6a82fb']],
            ['reflected', 0, ['#0f2027', '#2c7744', '#7ee8a2']],
            ['radial', 0, ['#b15fd6', '#41295a']],
            ['diamond', 0, ['#6dd5ed', '#2193b0', '#0f2c4a']],
            ['sweep', 0, ['#200122', '#6f0000', '#f0591e']],
            ['bands', 0, ['#e01b24', '#ff7800', '#f6d32d', '#33d17a', '#3584e4', '#9141ac']],
        ]) {
            this.settings.set_int('gradient-angle', angle);
            this.settings.set_strv('gradient-colours', colours);
            this.settings.set_string('dock-fill', fill);
            await sleep(1000);
        }
        this.settings.reset('dock-fill');
        this.settings.set_string('indicator-colour', 'gradient');
        for (const style of ['line', 'outline', 'glow']) {
            this.settings.set_string('indicator-style', style);
            await sleep(900);
        }
    }

    /** Resting on a window's preview shows the window itself. */
    async _peek() {
        await this._open(PIN.calculator, {x: 760, y: 330, width: 320, height: 380});
        await this._open(PIN.files, {x: 250, y: 330, width: 460, height: 300}, [`file://${HOME}/Holiday`]);
        await this._open(PIN.editor, {x: 300, y: 340, width: 680, height: 340}, [`file://${HOME}/Documents/Ideas.txt`]);
        this._start({width: 900, height: 520});
        await sleep(600);
        const {previews} = this.dock;
        for (const id of [PIN.files, PIN.calculator]) {
            await this._reach(this._icon(id));
            await sleep(1500);
            await waitFor(() => previews._cards.size);
            await this._reach([...previews._cards.values()][0], 400);
            await sleep(1900);
        }
        await this._move([640, 420], 700);
        await sleep(900);
    }

    /** A USB stick is put in, looked at and ejected: a folder stands in for it. */
    async _drives() {
        const location = Gio.File.new_for_path(`${HOME}/Holiday`), {drives} = this.dock.docks, monitor = drives._monitor;
        let there = [];
        const stick = {
            name: 'USB stick', get_name: () => 'USB stick', get_icon: () => new Gio.ThemedIcon({name: 'drive-removable-media'}),
            get_default_location: () => location, get_drive: () => null, can_eject: () => true, can_unmount: () => true,
            is_shadowed: () => false,
            eject_with_operation: () => {
                there = [];
                this.dock.queueRedisplay();
                return Promise.resolve(true);
            },
        };
        drives._monitor = {get_mounts: () => there, disconnectObject: () => monitor.disconnectObject(drives)};
        Main.messageTray.bannerBlocked = false;
        this._start();
        await sleep(900);
        there = [stick];
        this.dock.queueRedisplay();
        const [icon] = await waitFor(() => this.dock.items.drives.size && [...this.dock.items.drives.values()]);
        await sleep(1300);
        await this._click(icon);
        await sleep(1900);
        await this._press(Clutter.KEY_Escape);
        await sleep(500);
        await this._click(icon, Clutter.BUTTON_SECONDARY);
        const menu = await waitFor(() => this.dock.menuManager.activeMenu);
        await sleep(700);
        await this._click(await this._menuItem(menu, 'Eject'));
        await this._move([640, 480], 700);
        await sleep(1700);
        drives._monitor = monitor;
    }

    /** The names of windows on a taskbar, which get narrower as it fills up. */
    async _titles() {
        await this._taskbarProps();
        this.settings.set_boolean('taskbar', true);
        await this._open(PIN.editor, {x: 330, y: 330, width: 560, height: 300}, [`file://${HOME}/Documents/Ideas.txt`]);
        await sleep(900);
        this._start({width: 1280, height: 300});
        await sleep(900);
        this.settings.set_boolean('stack-windows', false);
        this.settings.set_boolean('taskbar-titles', true);
        await sleep(1700);
        for (const name of ['Holiday', 'Pictures', 'Documents', 'Downloads']) {
            Shell.AppSystem.get_default().lookup_app(PIN.files).get_app_info().launch_uris([`file://${HOME}/${name}`], null);
            await sleep(1200);
        }
        await sleep(1300);
    }

    /** What is playing: its place on the dock, and what opens from it. */
    async _nowplaying() {
        const VIDEO = 'io.github.dockster.Video.desktop', {players} = this.dock.docks;
        const window = await this._open(VIDEO, {x: 240, y: 90, width: 800, height: 520});
        await waitFor(() => players.current?.playing);
        this.settings.set_boolean('icon-zoom', false);
        window.minimize();
        await sleep(1500);
        this._start();
        await sleep(600);
        this.settings.set_boolean('show-music', true);
        const widget = await waitFor(() => this.dock.widgetFor('show-music'));
        await sleep(1300);
        await this._click(widget);
        await waitFor(() => widget.bubble?.isOpen);
        const {panel} = widget.bubble;
        await sleep(1500);
        await this._click(panel.play);
        await sleep(1000);
        await this._click(panel.play);
        await sleep(700);
        const [x, y] = panel.slider.get_transformed_position(), [w, h] = panel.slider.get_transformed_size();
        await this._move([x + w * 0.1, y + h / 2]);
        await this._button('PRESSED');
        await this._move([x + w * 0.7, y + h / 2], 900);
        await this._button('RELEASED');
        await sleep(1500);
    }

    /** The music above all windows, with its sound. */
    async _pinned() {
        const VIDEO = 'io.github.dockster.Video.desktop', {docks} = this.dock;
        const video = await this._open(VIDEO, {x: 240, y: 90, width: 800, height: 520});
        await waitFor(() => docks.players.current?.playing);
        this.settings.set_boolean('icon-zoom', false);
        this.settings.set_boolean('music-sound', true);
        this.settings.set_string('music-sound-look', 'rainbow');
        this.settings.set_string('music-look', 'record');
        this.settings.set_boolean('show-music', true);
        video.minimize();
        const widget = await waitFor(() => this.dock.widgetFor('show-music'));
        await sleep(2500);
        this._start({width: 1200, height: 740});
        await sleep(700);
        await this._click(widget);
        await waitFor(() => widget.bubble?.isOpen);
        await sleep(1300);
        await this._click(widget.bubble.panel.pin);
        const pinned = await waitFor(() => docks.pinnedMusic.actor);
        await sleep(1200);
        await this._open(PIN.editor, {x: 330, y: 180, width: 760, height: 460}, [`file://${HOME}/Documents/Ideas.txt`]);
        await sleep(1000);
        const [x, y] = pinned.get_transformed_position();
        await this._move([x + 40, y + 14]);
        await this._button('PRESSED');
        await this._move([140, 190], 1200);
        await this._button('RELEASED');
        await sleep(1600);
    }

    /** A made-up forecast: nothing goes online. */
    _weather() {
        const kinds = ['partly', 'clear', 'clear', 'rain', 'storm', 'partly', 'clear'], add = [0, 3, 6, -3, -5, 0, 4];
        this.dock.docks.weather._ask = async ({name}) => {
            const now = GLib.DateTime.new_now_utc().to_unix(), start = now - now % 3600, noon = 10; // (as if it were ten)
            const entries = Array.from({length: 180}, (_v, i) => {
                const hour = (noon + i) % 24, d = Math.floor((noon + i) / 24), celsius = 20 + (add[d] ?? 0) - 6 * Math.cos((hour - 3) / 12 * Math.PI);
                return {time: start + i * 3600, kind: kinds[d] ?? 'partly', day: hour > 5 && hour < 20, celsius, feels: celsius + 1, value: celsius,
                    text: 'Partly cloudy', humidity: '52%', wind: '12 km/h'};
            });
            return {place: name || 'Cape Town', zone: GLib.TimeZone.new_offset(((noon - Math.floor(start / 3600) % 24 + 36) % 24 - 12) * 3600), entries,
                sun: {rise: start - 4.5 * 3600, set: start + 9.7 * 3600}, credit: 'Weather data from the Norwegian Meteorological Institute.', taken: now};
        };
        this.dock.docks.weather.useCity({name: 'Cape Town', coords: [-33.9, 18.4]});
    }

    /** Large widgets on the desktop, changing looks. */
    async _ondesktop() {
        const wear = looks => Object.entries(looks).forEach(([key, look]) => this.settings.set_string(`desktop-${key}-look`, look));
        global.settings.set_strv('favorite-apps', APPS.slice(0, 6));
        this.settings.set_boolean('icon-zoom', false);
        this.settings.set_strv('animated-looks', ['digital', 'analog', 'weather', 'meter', 'calendar'].map(kind => `desktop-${kind}-look`));
        this.settings.set_int('desktop-icon-size', 54);
        this._weather();
        wear({digital: 'headline', analog: 'sunburst', weather: 'panorama', meter: 'dashboard', calendar: 'month'});
        const places = {'digital-clock': [310, 250], 'analog-clock': [640, 260], calendar: [970, 270], weather: [310, 530], cpu: [640, 540], memory: [970, 540]};
        Object.keys(places).forEach(name => this.settings.set_boolean(`show-${name}`, true));
        this.settings.set_value('desktop-items', new GLib.Variant('a(ssii)',
            Object.entries(places).map(([name, at]) => [`widget:show-${name}`, this.dock.connector, ...at])));
        await this._move([140, 640], 50);
        await sleep(2500);
        this._start({width: 1126, height: 640});
        await sleep(1200);
        for (const looks of [{analog: 'cuckoo', digital: 'neonsign'}, {weather: 'catwindow', meter: 'lavalamp'}, {calendar: 'chocolates', digital: 'aquarium'},
            {analog: 'ferriswheel', weather: 'island'}, {meter: 'dragon', calendar: 'neon'}, {digital: 'flipboard', weather: 'newspaper'}]) {
            wear(looks);
            await sleep(1100);
        }
        await sleep(600);
    }

    /** Blur my Shell turned on: frosted glass for the dock and what opens from it. */
    async _blur() {
        global.settings.set_strv('favorite-apps', APPS.slice(0, 6));
        for (const key of ['show-digital-clock', 'show-weather'])
            this.settings.set_boolean(key, true);
        this.settings.set_boolean('icon-zoom', false);
        this.settings.set_int('icon-size', 64);
        this.settings.set_string('weather-look', 'sky');
        this.settings.set_string('panels-style', 'theme');
        this.settings.set_int('panels-transparency', 60);
        this._weather();
        const widget = await waitFor(() => this.dock.widgetFor('show-weather'));
        await sleep(2500);
        this._start({width: 1200, height: 740});
        await sleep(1200);
        Main.extensionManager.enableExtension('blur-my-shell@aunetx');
        await waitFor(() => this.dock.look.blurred);
        await sleep(1500);
        await this._click(widget);
        await waitFor(() => widget.bubble?.isOpen);
        await sleep(2800);
        await this._press(Clutter.KEY_Escape);
        await sleep(700);
        await this._click(this.dock.iconFor(PIN.files), Clutter.BUTTON_SECONDARY);
        await sleep(2000);
    }

    /** Everything larger: with the wheel, and as a lens. */
    async _magnifier() {
        this.settings.set_boolean('show-magnifier', true);
        await this._open(PIN.editor, {x: 330, y: 330, width: 620, height: 330}, [`file://${HOME}/Documents/Ideas.txt`]);
        const widget = await waitFor(() => this.dock.widgetFor('show-magnifier'));
        await sleep(800);
        this._start();
        await sleep(500);
        const turn = async (direction, times) => {
            for (let i = 0; i < times; i++) {
                this._mouse.notify_discrete_scroll(GLib.get_monotonic_time(), Clutter.ScrollDirection[direction], Clutter.ScrollSource.WHEEL);
                await sleep(150);
            }
        };
        await this._reach(widget);
        await sleep(500);
        await turn('UP', 6);
        await sleep(500);
        await this._move([410, 400], 1300);
        await this._move([450, 500], 1200);
        await this._move(widget, 900);
        await turn('DOWN', 7);
        await sleep(600);
        this.settings.set_string('magnifier-shape', 'lens');
        await this._click(widget);
        await sleep(500);
        await this._move([420, 400], 1300);
        await this._move([430, 520], 1300);
        await sleep(700);
    }

    /** The accent colour, and icons in one colour. */
    async _onecolour() {
        const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        await this._open(PIN.editor, {x: 330, y: 200, width: 620, height: 350}, [`file://${HOME}/Documents/Ideas.txt`]);
        this._captionX = 224;
        this._captionY = 640;
        this._start({...VIEW, height: 200});
        await sleep(700);
        const show = async (caption, key, value, ms = 1300) => {
            this._caption([caption]);
            if (typeof value === 'string')
                this.settings.set_string(key, value);
            else if (typeof value === 'number')
                this.settings.set_int(key, value);
            else
                this.settings.set_boolean(key, value);
            await sleep(ms);
        };
        await show('Accent colour', 'dock-accent', true);
        for (const accent of ['purple', 'green']) {
            desktop.set_string('accent-color', accent);
            await sleep(1000);
        }
        await show('A border', 'border-width', 3);
        this.settings.reset('dock-accent');
        await show('Black and white', 'icon-tint', 'grey');
        await show('Icons in the accent colour', 'icon-tint', 'accent');
    }

    /** A file is dropped on an app, which opens it. */
    async _onapp() {
        this.settings.set_boolean('icon-zoom', false);
        const window = await this._open(PIN.files, {x: 260, y: 315, width: 760, height: 370}, [`file://${HOME}/Holiday`]);
        await sleep(1500);
        const {x, y} = window.get_frame_rect(), app = Shell.AppSystem.get_default().lookup_app(PIN.pictures);
        this._start();
        await this._move([x + 285, y + 125], 700); // the first picture
        await sleep(300);
        await this._button('PRESSED');
        await this._move([this._at[0] + 25, this._at[1] + 40], 350);
        await this._move(centre(this._icon(PIN.pictures)), 1200);
        await sleep(1300);
        await this._button('RELEASED');
        const [opened] = await waitFor(() => app.get_windows().length && app.get_windows());
        await sleep(300);
        opened.move_resize_frame(false, 340, 320, 600, 360);
        await sleep(1800);
    }

    /** As an app sends one. */
    _notify(id, title, body = '') {
        this._sent = (this._sent ?? 0) + 1;
        Gio.DBus.session.call('org.gtk.Notifications', '/org/gtk/Notifications', 'org.gtk.Notifications', 'AddNotification',
            new GLib.Variant('(ssa{sv})', [id.replace('.desktop', ''), `${this._sent}`, {title: new GLib.Variant('s', title), body: new GLib.Variant('s', body)}]), null, 0, -1, null, null);
    }

    /** As an app plays one; it stops with the scene. */
    async _sound(id, title) {
        GLib.spawn_async(null, ['pw-play', '-P', `{application.id="${id.replace('.desktop', '')}" media.name="${title}"}`, `${HOME}/sound.wav`],
            null, GLib.SpawnFlags.SEARCH_PATH, null);
        const app = Shell.AppSystem.get_default().lookup_app(id), {sounds} = this.dock.docks;
        return waitFor(() => sounds.playedBy(app).find(sound => sound.title === title));
    }

    _speaker(id) {
        return this._icon(id)._frame.badges.get_children().at(-1);
    }

    async _badges() {
        this.settings.set_int('icon-size', 64);
        this.settings.set_int('badge-size', 40);
        await sleep(500);
        this._start({...VIEW, height: 170});
        await sleep(700);
        for (const [id, title] of [[PIN.calendar, 'Lunch'], [PIN.clocks, 'Tea'], [PIN.calendar, 'Dentist'], [PIN.editor, 'Saved'],
            [PIN.calendar, 'Call Grandma'], [PIN.clocks, 'Bread']]) {
            this._notify(id, title);
            await sleep(500);
        }
        await sleep(700);
        for (const place of ['top-left', 'bottom-left', 'bottom-right', 'centre', 'top-right']) {
            this.settings.set_string('badge-place', place);
            await sleep(650);
        }
        for (const [shape, colour] of [['rounded', '#e01b24'], ['square', '#1c71d8'], ['diamond', '#9141ac'], ['triangle', '#e66100'],
            ['hexagon', '#26a269'], ['star', '#f6d32d'], ['circle', '#e01b24']]) {
            this.settings.set_string('badge-colour', colour);
            this.settings.set_string('badge-shape', shape);
            await sleep(800);
        }
        this.settings.set_string('badge-content', 'blank');
        await sleep(1200);
    }

    async _mute() {
        this.settings.set_int('icon-size', 64);
        this.settings.set_int('badge-size', 40);
        this.settings.set_boolean('show-labels', false);
        this.settings.set_boolean('show-volume', false);
        await sleep(500);
        this._start({...VIEW, height: 190});
        await sleep(600);
        await this._sound(PIN.music, 'Morning song');
        await sleep(1300);
        for (let i = 0; i < 2; i++) {
            await this._click(this._speaker(PIN.music));
            await sleep(1300);
        }
        await this._move([640, 640], 500);
        this._notify(PIN.music, 'Now playing');
        await sleep(600);
        this._notify(PIN.music, 'New album');
        await sleep(1100);
        this.settings.set_string('sound-place', 'top-right'); // beside the other
        await sleep(1500);
        await this._click(this._speaker(PIN.music));
        await this._move([640, 640], 500);
        await sleep(1500);
    }

    async _volume() {
        const id = 'firefox.desktop';
        global.settings.set_strv('favorite-apps', [PIN.files, PIN.editor, id, PIN.music, PIN.calendar]);
        this.settings.set_int('icon-size', 64);
        await sleep(500);
        const app = await waitFor(() => Shell.AppSystem.get_default().lookup_app(id));
        GLib.file_set_contents('/tmp/page.html', '<title>Baking bread</title><body style="background:#fff8ec;color:#444;font:30px sans-serif;margin:50px"><h1>Baking bread</h1>');
        app.get_app_info().launch_uris(['file:///tmp/page.html'], null);
        const [window] = await waitFor(() => app.get_windows().length && app.get_windows(), 25000);
        await sleep(3000);
        window.unmaximize(); // (Firefox may only have made it large just now)
        await sleep(700);
        window.move_resize_frame(false, 230, 40, 820, 400);
        await waitFor(() => window.get_frame_rect().height === 400);
        await sleep(500);
        this.settings.set_boolean('preview-focused-app', true);
        const song = await this._sound(PIN.music, 'Morning song');
        await this._sound(id, 'Baking bread');
        this._start({...VIEW, height: 580});
        await sleep(500);
        const {previews} = this.dock;
        const spot = (row, volume) => {
            const [x, y] = row.slider.get_transformed_position(), [w, h] = row.slider.get_transformed_size();
            return [x + 8 + (w - 16) * volume / 1.5, y + h / 2];
        };
        const slide = async (row, stops) => {
            await this._move(spot(row, 1), 700);
            await this._button('PRESSED');
            for (const volume of stops) {
                await this._move(spot(row, volume), 1000);
                await sleep(500);
            }
            await this._button('RELEASED');
            await sleep(600);
        };
        await this._reach(this._icon(PIN.music));
        await waitFor(() => previews.volumePanel);
        await sleep(900);
        await slide(previews.volumePanel.rows[0], [0.3, 1.5, 0]);
        await sleep(700);
        song.volume = 1;
        await this._reach(this._icon(id));
        await this._sound(id, 'Radio');
        await sleep(1300);
        await slide(previews.volumePanel.rows[1], [0.4]);
        await slide(previews.volumePanel.all, [0.6]);
        await this._move([640, 520], 500);
        await sleep(600);
    }

    async _hotkeys() {
        global.settings.set_strv('favorite-apps', APPS.slice(0, 7));
        this.settings.set_int('icon-size', 56);
        this._captionY = 490;
        await sleep(500);
        this._start({...VIEW, height: 500});
        await this._move([1000, 420], 100);
        const SUPER = ['Super_L', 'Super'];
        await sleep(900);
        await this._combo([SUPER, ['z', 'Z']], {hold: 1500, during: async () => {
            this._caption(['Super', '3']);
            await this._press(Clutter.KEY_3);
            await sleep(200);
        }});
        const calculator = Shell.AppSystem.get_default().lookup_app(PIN.calculator);
        const [window] = await waitFor(() => calculator.get_windows().length && calculator.get_windows());
        window.move_resize_frame(false, 700, 310, 320, 380);
        await sleep(1700);
        await this._combo([SUPER, ['z', 'Z']], {hold: 200});
        await sleep(1000);
        await this._combo([['5', '5'], ['h', 'H']], {hold: 250}); // gone
        await sleep(1700);
        await this._combo([SUPER, ['z', 'Z']], {hold: 200}); // faint
        await sleep(1400);
        await this._combo([['5', '5'], ['h', 'H']], {hold: 250});
        await sleep(1500);
        for (const pause of [1600, 1400])
            await this._combo([SUPER, ['b', 'B']], {hold: 250}).then(() => sleep(pause));
        this._caption([]);
        await sleep(500);
    }

    async _startkeys() {
        this.settings.set_boolean('show-start-menu', true);
        this.settings.set_string('start-menu-icon', 'logo:ubuntu');
        this.settings.set_boolean('start-menu-name', false);
        this.settings.set_int('icon-size', 56);
        global.settings.set_strv('favorite-apps', APPS.slice(0, 4));
        this._captionY = 95;
        await sleep(700);
        this._captionX = 60;
        this._start({width: 1200, height: 720});
        await this._move([1060, 110], 100);
        await sleep(700);
        await this._combo([['Super_L', 'Super'], ['x', 'X']], {hold: 250});
        await sleep(1200);
        for (const [key, name, times] of [['Down', '↓', 4], ['Left', '←', 1], ['Down', '↓', 3], ['Right', '→', 1]]) {
            for (let i = 0; i < times; i++) {
                await this._combo([[key, name]], {hold: 60});
                await sleep(260);
            }
            await sleep(500);
        }
        this._caption(['c', 'a', 'l', 'c']);
        await this._type('calc');
        await sleep(900);
        await this._combo([['Return', 'Enter']], {hold: 100});
        await sleep(2200);
    }

    async _wheel() {
        this.settings.set_int('icon-size', 64);
        await sleep(500);
        this._start({...VIEW, height: 300});
        await sleep(400);
        await this._sound(PIN.music, 'Morning song');
        await sleep(600);
        await this._reach(this._icon(PIN.music));
        await sleep(1300);
        for (const [direction, times] of [['DOWN', 12], ['UP', 14], ['DOWN', 24], ['UP', 12]]) {
            for (let i = 0; i < times; i++) {
                this._mouse.notify_discrete_scroll(GLib.get_monotonic_time(), Clutter.ScrollDirection[direction], Clutter.ScrollSource.WHEEL);
                await sleep(90);
            }
            await sleep(800);
        }
        await this._move([640, 560], 500);
        await sleep(400);
    }

    async _ways() {
        this.settings.set_int('icon-size', 56);
        await sleep(500);
        this._start({...VIEW, height: 640});
        await sleep(500);
        const icon = this._icon(PIN.calculator);
        await this._click(icon, Clutter.BUTTON_SECONDARY);
        await sleep(1000);
        await this._click(await this._menuItem(icon.menu, 'More Ways'));
        await sleep(1300);
        await this._click(await this._menuItem(icon.menu, 'Start Options'));
        await sleep(900);
        await this._type('--equation="6*7"');
        await sleep(1300);
        await this._press(Clutter.KEY_Return);
        await sleep(700);
        await this._click(icon);
        const app = icon.app;
        const [window] = await waitFor(() => app.get_windows().length && app.get_windows());
        window.move_resize_frame(false, 480, 200, 330, 430);
        await sleep(2600);
    }

    async _logos() {
        this.settings.set_boolean('show-start-menu', true);
        this.settings.set_int('icon-size', 64);
        global.settings.set_strv('favorite-apps', APPS.slice(0, 5));
        this.dock.arrangement.place('widget:show-start-menu', this.dock.placedItems[0].placeKey);
        await sleep(600);
        this._start({...VIEW, height: 150});
        await sleep(900);
        for (const logo of ['ubuntu', 'fedora', 'debian', 'archlinux', 'linuxmint', 'opensuse', 'manjaro', 'popos', 'zorin', 'elementary', 'nixos', 'linux']) {
            this.settings.set_string('start-menu-icon', `logo:${logo}`);
            await sleep(650);
        }
    }

    async _tabs() {
        const id = 'firefox.desktop';
        global.settings.set_strv('favorite-apps', [PIN.files, id, ...APPS.slice(1, 5)]);
        new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('toolkit-accessibility', true);
        this.settings.set_boolean('browser-tabs', true);
        await sleep(500);
        const pages = ['Recipes for the weekend', 'Train times', 'News'].map((name, i) => {
            const path = `/tmp/page${i}.html`;
            GLib.file_set_contents(path, `<title>${name}</title><body style="background:#fff8ec;color:#444;font:30px sans-serif;margin:50px"><h1>${name}</h1>`);
            return `file://${path}`;
        });
        const app = await waitFor(() => Shell.AppSystem.get_default().lookup_app(id));
        app.get_app_info().launch_uris(pages, null);
        const [window] = await waitFor(() => app.get_windows().length && app.get_windows(), 25000);
        await sleep(1500);
        window.unmaximize();
        await waitFor(() => window.get_frame_rect().width < 1270);
        await sleep(700);
        window.move_resize_frame(false, 230, 260, 820, 420);
        await sleep(5000);
        const icon = this._icon(id);
        this._start({...VIEW, height: 800});
        await sleep(300);
        await this._click(icon);
        await sleep(1300);
        await this._click(icon, Clutter.BUTTON_SECONDARY);
        await sleep(900);
        await this._click(await this._menuItem(icon.menu, 'Open Tabs'));
        await sleep(1000);
        await this._click(await this._menuItem(icon.menu, 'Train times'));
        await sleep(2000);
    }

    /** An app's menu in the start menu, which stays. */
    async _startmenu() {
        this.settings.set_boolean('show-start-menu', true);
        this.settings.set_string('start-menu-icon', 'gnome');
        this.settings.set_boolean('icon-zoom', false);
        this.settings.set_boolean('start-menu-name', false);
        global.settings.set_strv('favorite-apps', APPS.filter(id => id !== PIN.calculator));
        await sleep(700);
        this._start({width: 1280, height: 800});
        await sleep(400);
        const start = this.dock.widgetFor('show-start-menu');
        await this._click(start);
        await sleep(900);
        const {bubble} = start, row = () => bubble._list.get_children().find(r => r.app?.get_id() === PIN.calculator);
        for (const label of ['Pin to Dock', 'Unpin from Dock']) {
            await this._click(row(), Clutter.BUTTON_SECONDARY);
            await waitFor(() => bubble.appMenu?.isOpen);
            await sleep(900);
            await this._click(await this._menuItem(bubble.appMenu, label));
            await sleep(1300);
        }
        await this._click(row());
        await sleep(1700);
    }

    async _resize() {
        for (const [key, value] of [['show-start-menu', true], ['icon-zoom', false], ['start-menu-name', false]])
            this.settings.set_boolean(key, value);
        this.settings.set_string('start-menu-icon', 'gnome');
        await sleep(700);
        this._start({width: 1280, height: 720});
        await sleep(300);
        const start = this.dock.widgetFor('show-start-menu');
        await this._click(start);
        await sleep(700);
        const pull = async (name, dx, dy) => {
            const at = centre(start.bubble.grips.grips.get(name));
            await this._move(at, 600);
            await sleep(250);
            await this._button('PRESSED');
            await this._move([at[0] + dx, at[1] + dy], 1300);
            await this._button('RELEASED');
            await sleep(900);
        };
        await pull('top-right', 170, -30);
        await pull('top', 0, 190);
        await this._click(start);
        await sleep(600);
        await this._click(start);
        await sleep(1300);
    }

    async _spaces() {
        const [mutter, wm] = ['org.gnome.mutter', 'org.gnome.desktop.wm.preferences'].map(id => new Gio.Settings({schema_id: id}));
        mutter.set_boolean('dynamic-workspaces', false);
        wm.set_int('num-workspaces', 3);
        this.settings.set_boolean('show-workspaces', true);
        this.settings.set_string('workspaces-look', 'numbers');
        const calendar = await this._open(PIN.calendar, {x: 220, y: 110, width: 840, height: 560});
        calendar.change_workspace_by_index(1, false);
        await this._open(PIN.files, {x: 260, y: 120, width: 760, height: 520});
        await sleep(500);
        this._start({width: 1280, height: 800});
        await sleep(400);
        await this._click(this.dock.widgetFor('show-workspaces'));
        await waitFor(() => Main.overview.visible && !Main.overview.animationInProgress);
        await sleep(1600);
        Main.overview.hide();
        await sleep(900);
        await this._click(this.dock.widgetFor('show-workspaces'), Clutter.BUTTON_SECONDARY);
        await sleep(1700);
    }

    async _stacks() {
        global.settings.set_strv('favorite-apps', [PIN.editor, PIN.files, PIN.calendar, PIN.clocks]);
        for (const [i, name] of ['Music', 'Pictures', 'Documents'].entries()) {
            GLib.mkdir_with_parents(`${HOME}/${name}`, 0o755);
            const app = Shell.AppSystem.get_default().lookup_app(PIN.files), before = app.get_windows();
            app.get_app_info().launch_uris([`file://${HOME}/${name}`], null);
            const window = await waitFor(() => app.get_windows().find(w => !before.includes(w)));
            await sleep(900);
            window.move_resize_frame(false, 380 + 110 * i, 400 + 40 * i, 620, 340);
        }
        this._start({...VIEW, height: 640});
        await sleep(400);
        const icon = this._icon(PIN.files), {previews} = this.dock;
        await this._reach(icon);
        await waitFor(() => previews._row);
        await sleep(1000);
        await this._reach(previews._row.icons[2], 450);
        await sleep(900);
        await this._click(previews._row.icons[2]);
        await sleep(700);
        await this._move([800, 480], 500);
        await sleep(800);
        this._captionY = 640;
        for (const look of ['Staggered', 'Fanned', 'Cards', 'Grid']) {
            this.settings.set_string('stack-look', look.toLowerCase());
            this._caption([look]);
            await sleep(1100);
        }
    }

    /** The ways a stack splits. */
    async _splits() {
        global.settings.set_strv('favorite-apps', [PIN.editor, PIN.calendar, PIN.files, PIN.clocks]);
        const app = Shell.AppSystem.get_default().lookup_app(PIN.files);
        for (const name of ['Music', 'Pictures', 'Documents', 'Videos']) {
            GLib.mkdir_with_parents(`${HOME}/${name}`, 0o755);
            const before = app.get_windows();
            app.get_app_info().launch_uris([`file://${HOME}/${name}`], null);
            const window = await waitFor(() => app.get_windows().find(w => !before.includes(w)));
            await sleep(900);
            window.minimize();
        }
        await sleep(900);
        this.settings.set_int('preview-size', 60);
        await this._move([800, 300], 100);
        this._start({...VIEW, height: 360});
        this._captionY = 460;
        const {previews} = this.dock, names = this.settings.settings_schema.get_key('stack-spread-effect').get_range().recursiveUnpack()[1];
        for (const name of names) {
            this.settings.set_string('stack-spread-effect', name);
            this._caption([name[0].toUpperCase() + name.slice(1)]);
            await sleep(350);
            previews.open(this._icon(PIN.files));
            await sleep(300);
            previews._spread();
            await sleep(1250);
            previews.close();
            await waitFor(() => !previews._folding);
            await sleep(250);
        }
    }

    /** What a taskbar usually has on it. */
    async _taskbarProps(...more) {
        global.settings.set_strv('favorite-apps', [PIN.files, PIN.editor, PIN.calendar, PIN.music]);
        this.settings.set_string('digital-clock-look', 'date');
        this.settings.set_boolean('start-menu-name', false);
        this.settings.set_boolean('icon-zoom', false);
        for (const name of ['start-menu', 'workspaces', 'notifications', 'tray', 'digital-clock', ...more])
            this.settings.set_boolean(`show-${name}`, true);
        this.dock.docks.notices.list().forEach(notification => notification.destroy());
        await this._open(PIN.files, {x: 330, y: 330, width: 620, height: 320});
        await sleep(700);
    }

    async _taskbar() {
        await this._taskbarProps('cpu');
        // The taskbar has the same on it: it remembers its own.
        const shown = ['start-menu', 'workspaces', 'notifications', 'tray', 'digital-clock', 'cpu'];
        this.settings.set_value('other-mode', new GLib.Variant('a{sv}', {
            ...Object.fromEntries(shown.map(name => [`show-${name}`, new GLib.Variant('b', true)])),
            'digital-clock-look': new GLib.Variant('s', 'date'),
            'start-menu-name': new GLib.Variant('b', false),
        }));
        this._start({width: 1280, height: 560});
        this._captionY = 270;
        await sleep(700);
        const [x, y] = this.dock.get_transformed_position();
        await this._move([x + 3, y + this.dock.height / 2], 800);
        await this._button('PRESSED', Clutter.BUTTON_SECONDARY);
        await this._button('RELEASED', Clutter.BUTTON_SECONDARY);
        await waitFor(() => this.dock.dockMenu.isOpen);
        await sleep(700);
        await this._click(await this._menuItem(this.dock.dockMenu, 'Turn into a Taskbar'));
        await sleep(400);
        this._caption(['Apps on the left']);
        await this._move([1000, 560], 600);
        await sleep(1300);
        this.settings.set_string('taskbar-apps', 'centre');
        this._caption(['Apps in the middle']);
        await sleep(1700);
        this.settings.set_string('taskbar-start', 'centre');
        this._caption(['Start menu in the middle too']);
        await sleep(1700);
        this.settings.set_string('taskbar-start', 'left');
        this._caption(['Drag things where you want them']);
        await sleep(900);
        await this._drag(this.dock.widgetFor('show-cpu'), [230, this.dock.get_transformed_position()[1] + this.dock.height / 2], 1400);
        await sleep(1500);
    }

    async _flyout() {
        const caption = (...names) => {
            this._captionX = names[0] ? 470 : this._captionX;
            this._caption(names);
        };
        await this._taskbarProps('cpu', 'memory', 'calendar', 'trash');
        ['tray', 'notifications', 'start-menu'].forEach(name => this.settings.set_boolean(`show-${name}`, false));
        global.get_window_actors().forEach(({meta_window: window}) => window.minimize());
        await sleep(900);
        const {dock} = this, {flyOut} = dock, widget = name => dock.widgetFor(`show-${name}`);
        this._start({width: 1280, height: 400});
        this._captionY = 440;
        caption('On a dock');
        await sleep(700);
        await this._drag(widget('cpu'), centre(widget('memory')), 1300);
        await sleep(900);
        await this._drag(widget('trash'), centre(flyOut), 1100);
        await sleep(600);
        await this._click(flyOut);
        await sleep(1500);
        await this._drag(widget('trash'), [centre(this._icon(PIN.music))[0] + dock.iconSize * 0.75, centre(flyOut)[1]], 1200);
        await sleep(700);
        await this._click(flyOut);
        await sleep(800);
        await this._drag(widget('cpu'), [centre(this._icon(PIN.music))[0] + dock.iconSize * 0.75, centre(flyOut)[1]], 1200);
        await sleep(1500);
        this.settings.set_boolean('taskbar', true);
        caption('On a taskbar');
        await sleep(1300);
        await this._drag(widget('cpu'), centre(widget('memory')), 1100);
        await sleep(700);
        await this._click(flyOut);
        await sleep(1900);
    }

    async _solid() {
        this.settings.set_int('transparency', 75);
        this.settings.set_string('solid-when', 'near');
        this.settings.set_int('solid-distance', 30);
        this.settings.set_int('solid-time', 500);
        const window = await this._open(PIN.editor, {x: 250, y: 60, width: 780, height: 420}, [`file://${HOME}/Documents/Ideas.txt`]);
        await sleep(900);
        this._start({width: 1280, height: 800});
        this._captionX = 40;
        this._captionY = 640;
        await sleep(900);
        const drag = async dy => {
            const {x, y} = window.get_frame_rect();
            await this._move([x + 200, y + 22], 500);
            await this._button('PRESSED');
            await this._move([x + 200, y + 22 + dy], 1100);
            await this._button('RELEASED');
            await this._move([1150, 560], 400);
        };
        await drag(228);
        this._caption(['A window is near']);
        await sleep(1500);
        await drag(-210);
        this._caption(['It’s gone again']);
        await sleep(1300);
        this.settings.set_string('solid-fill', 'other');
        this.settings.set_string('solid-colour', '#1a5fb4');
        window.maximize();
        this._captionY = 560;
        this._caption(['Maximised, in another colour']);
        await sleep(2000);
        window.unmaximize();
        this._keys.destroy();
        this._keys = null;
        await sleep(1500);
    }

    async _together() {
        const MANAGER = 'io.github.dockster.Manager.desktop', SETTINGS = 'org.gnome.Shell.Extensions.desktop';
        global.settings.set_strv('favorite-apps', [PIN.files, PIN.editor, MANAGER, PIN.calendar, PIN.music]);
        const manager = await this._open(MANAGER, {x: 60, y: 90, width: 560, height: 400});
        const system = Shell.AppSystem.get_default();
        const options = async title => {
            const process = Gio.Subprocess.new(['python3', '/tmp/src/tests/testapp.py', 'org.gnome.Shell.Extensions', title], 0);
            const [window] = await waitFor(() => system.lookup_app(SETTINGS)?.get_windows().length && system.lookup_app(SETTINGS).get_windows());
            window.move_resize_frame(false, 660, 90, 560, 400);
            return process;
        };
        await sleep(900);
        this._start({width: 1280, height: 800});
        this._captionX = 40;
        this._captionY = 30;
        await sleep(300);
        this._caption(['An extension’s settings get their own icon']);
        const first = await options('Weather: settings');
        await sleep(1300);
        const icon = this._icon(SETTINGS);
        await this._click(icon, Clutter.BUTTON_SECONDARY);
        await sleep(700);
        await this._click(await this._menuItem(icon.menu, 'Group Windows'));
        await sleep(900);
        this._caption(['Put them under Extension Manager']);
        await this._click(await this._menuItem(icon.menu, 'Extension Manager'));
        await sleep(1000);
        await this._reach(this._icon(MANAGER));
        await sleep(2000);
        await this._move([1000, 560], 600);
        first.force_exit();
        await sleep(700);
        manager.activate(global.get_current_time());
        this._caption(['The next time, they go there by themselves']);
        await options('Clock: settings');
        await sleep(600);
        await this._reach(this._icon(MANAGER));
        await sleep(2000);
    }

    async _appimage() {
        this.settings.set_boolean('icon-zoom', false);
        const window = await this._open(PIN.files, {x: 260, y: 315, width: 760, height: 370}, [`file://${HOME}/Downloads`]);
        await sleep(1800);
        const {x, y} = window.get_frame_rect(), before = global.settings.get_strv('favorite-apps').length;
        this._start();
        await this._move([x + 340, y + 130], 700);
        await sleep(300);
        await this._button('PRESSED');
        await this._move([this._at[0] + 25, this._at[1] + 40], 350);
        const [left, right] = [PIN.clocks, PIN.calendar].map(id => centre(this._icon(id)));
        await this._move([(left[0] + right[0]) / 2, left[1]], 1200);
        await this._move([(left[0] + right[0]) / 2 + 2, left[1]], 200);
        await sleep(1300);
        await this._button('RELEASED');
        await waitFor(() => global.settings.get_strv('favorite-apps').length > before);
        await sleep(700);
        await this._move([640, 560], 500);
        await sleep(500);
        await this._reach(this._icon(global.settings.get_strv('favorite-apps').find(id => id.startsWith('dockster-appimage-'))));
        await sleep(1800);
    }

    async _playpause() {
        const VIDEO = 'io.github.dockster.Video.desktop', {players} = this.dock.docks, app = Shell.AppSystem.get_default().lookup_app(VIDEO);
        global.settings.set_strv('favorite-apps', [PIN.files, PIN.editor, VIDEO, PIN.calendar, PIN.music]);
        await this._open(VIDEO, {x: 240, y: 90, width: 800, height: 520});
        const badge = () => this._icon(VIDEO)._frame.badges.get_children().find(child => /^(Play|Pause) /.test(child.accessible_name));
        await waitFor(badge);
        await sleep(900);
        this._start({width: 900, height: 640});
        await sleep(700);
        const to = playing => waitFor(() => players.stateOf([app]) === (playing ? 'playing' : 'paused'));
        await this._click(badge());
        await to(false);
        await this._move([1050, 660], 600);
        await sleep(1000);
        await this._click(badge());
        await to(true);
        await sleep(500);
        await waitFor(() => this.dock.previews._cards.size);
        await sleep(600);
        const [{mediaButton: button}] = this.dock.previews._cards.values();
        await this._click(button);
        await sleep(1100);
        await this._click(button);
        await sleep(1000);
        await this._move([1050, 640], 600);
        await sleep(900);
    }

    async _popups() {
        await this._taskbarProps();
        this.settings.set_boolean('taskbar', true);
        await sleep(900);
        const tray = Main.messageTray;
        tray.bannerBlocked = false;
        this._captionY = 260;
        this._start({width: 1280, height: 800});
        await sleep(400);
        for (const [place, name, title, body] of [['top', 'Top middle', 'Lunch with Sam', 'Today at 12:30'], ['bottom-right', 'Bottom right', 'Dentist', 'Tomorrow at 10:00'],
            ['bottom-left', 'Bottom left', 'Call Grandma', 'She’s home after six']]) {
            this.settings.set_string('notifications-at', place);
            this._caption([name]);
            this._notify(PIN.calendar, title, body);
            await waitFor(() => tray._banner);
            await sleep(1900);
            tray._expireNotification();
            await waitFor(() => !tray._banner);
            await sleep(300);
        }
        const icon = Gio.ThemedIcon.new('audio-volume-high-symbolic');
        for (const [place, name] of [['bottom', 'Volume: bottom middle'], ['bottom-right', 'Volume: bottom right']]) {
            this.settings.set_string('system-popups-at', place);
            this._caption([name]);
            for (const level of [0.4, 0.5, 0.6, 0.7]) {
                Main.osdWindowManager.showAll(icon, null, level, 1);
                await sleep(220);
            }
            await sleep(1900);
        }
    }

    async _top() {
        for (const key of ['start-menu', 'digital-clock', 'trash'])
            this.settings.set_boolean(`show-${key}`, true);
        this.settings.set_boolean('start-menu-name', false);
        await sleep(700);
        this._captionY = 380;
        this._start({width: 1280, height: 800});
        for (const [position, name] of [['bottom', 'Bottom'], ['left', 'Left'], ['top', 'Top'], ['right', 'Right'], ['top', 'Top']]) {
            this.settings.set_string('position', position);
            this._caption([name]);
            await sleep(1200);
        }
        const icons = this.dock.icons;
        await this._reach(icons[0], 700);
        await this._move(centre(icons.at(-1)), 1500);
        await this._click(this.dock.widgetFor('show-start-menu'));
        await sleep(1700);
        this.dock.menuManager.activeMenu?.close();
        this.settings.set_boolean('floating', false);
        this._caption(['Without the gap']);
        await this._move([640, 500], 600);
        await sleep(1500);
        this.settings.set_boolean('taskbar', true);
        this._caption(['As a taskbar']);
        await sleep(1900);
    }

    async _pip() {
        const VIDEO = 'io.github.dockster.Video.desktop', {pip} = this.dock.docks;
        global.settings.set_strv('favorite-apps', [PIN.files, PIN.editor, VIDEO, PIN.calendar, PIN.music]);
        await this._open(VIDEO, {x: 110, y: 90, width: 800, height: 520});
        await sleep(1800);
        this._start({width: 1280, height: 800});
        await sleep(500);
        await this._click(this._icon(VIDEO), Clutter.BUTTON_SECONDARY);
        await sleep(400);
        await this._click(await this._menuItem(this._icon(VIDEO).menu, 'Picture in Picture'));
        await waitFor(() => pip.actor?.picture.crop);
        await this._move([1100, 300], 500);
        await this._open(PIN.editor, {x: 60, y: 60, width: 900, height: 560}, [`file://${HOME}/Documents/Ideas.txt`]);
        await sleep(900);
        const grab = async (from, to, ms) => {
            await this._move(from, 600);
            await this._button('PRESSED');
            await this._move(to, ms);
            await this._button('RELEASED');
            await sleep(300);
        };
        const at = (x, y) => [pip.actor.x + pip.actor.width * x, pip.actor.y + pip.actor.height * y];
        await grab(at(0.3, 0.3), [900, 160], 1100);
        await grab([pip.actor.x + 3, pip.actor.y + pip.actor.height - 3], [pip.actor.x - 110, pip.actor.y + pip.actor.height + 60], 900);
        const {controls} = pip.actor;
        await this._click(controls.play);
        await sleep(900);
        await this._click(controls.play);
        await this._click(controls.skips[1]);
        await sleep(400);
        const [sx, sy] = controls.slider.get_transformed_position(), [sw, sh] = controls.slider.get_transformed_size();
        await grab([sx + sw * 0.95, sy + sh / 2], [sx + sw * 0.35, sy + sh / 2], 700);
        await this._click(controls.mute);
        await sleep(600);
        await this._click(controls.full);
        await sleep(1500);
        await this._click(controls.full);
        await sleep(600);
        await this._move([300, 660], 600);
        await sleep(1100);
    }

    async _radialProps() {
        for (const name of ['notes', 'screenshot', 'digital-clock', 'analog-clock', 'calendar', 'trash', 'cpu'])
            this.settings.set_boolean(`show-${name}`, true);
        global.settings.set_strv('favorite-apps', [PIN.files, PIN.editor, PIN.calculator, PIN.calendar, PIN.music]);
        await this._open(PIN.pictures, {x: 200, y: 90, width: 640, height: 440}, [`file://${HOME}/wallpaper.png`]);
        await this._open(PIN.clocks, {x: 480, y: 150, width: 620, height: 440});
        global.get_window_actors().forEach(({meta_window: window}) => window.minimize());
        this._notify(PIN.calendar, 'Lunch with Sam', 'Today at 12:30');
        this._captionY = 60;
        await sleep(900);
    }

    async _radial() {
        await this._radialProps();
        this.settings.set_int('radial-time', 700);
        const {radial} = this.dock.docks, there = () => waitFor(() => radial.ring?.settled && radial.ring);
        const round = async (ring, ms) => {
            const [cx, cy] = [640, 400], [x0, y0] = centre(ring.items[0]), r = Math.hypot(x0 - cx, y0 - cy);
            await this._move([x0, y0], 500);
            for (let i = 1; i <= 24; i++)
                await this._move([cx + r * Math.sin(i / 24 * 2 * Math.PI), cy - r * Math.cos(i / 24 * 2 * Math.PI)], ms / 24);
        };
        this._start({width: 1280, height: 800});
        await sleep(400);
        await this._combo([['Super_L', 'Super'], ['r', 'R']], {hold: 200});
        const ring = await there();
        await round(ring, 2200);
        await this._click(ring.arrows[1]);
        await sleep(1100);
        const press = async (key, name, times) => {
            this._caption([name]);
            for (let i = 0; i < times; i++) {
                await this._press(key);
                await sleep(380);
            }
        };
        await this._move([1180, 740], 500);
        await press(Clutter.KEY_Down, '↓', 2);
        await press(Clutter.KEY_Right, '→', 1);
        await waitFor(() => ring.settled);
        await press(Clutter.KEY_Right, '→', 3);
        await sleep(400);
        await press(Clutter.KEY_c, 'C', 1);
        await waitFor(() => ring.settled);
        await sleep(500);
        for (let i = 0; i < 6 && global.stage.key_focus?.key !== PIN.calculator; i++) {
            await press(Clutter.KEY_c, 'C', 1);
            await waitFor(() => ring.settled);
        }
        await sleep(700);
        await press(Clutter.KEY_Return, 'Enter', 1);
        await sleep(1900);
    }

    async _radialways() {
        await this._radialProps();
        const {radial} = this.dock.docks;
        this.settings.set_int('radial-time', 900);
        this._captionX = 330;
        await this._move([1200, 60], 300);
        this._start({width: 700, height: 800});
        for (const [name, title] of [['vacuum', 'Vacuum'], ['grow', 'Grow'], ['whirl', 'Whirl'], ['fan', 'Fan'], ['pop', 'Pop']]) {
            this.settings.set_string('radial-animation', name);
            this._caption([title]);
            radial.toggle(this.dock);
            await waitFor(() => radial.ring?.settled);
            await sleep(500);
            radial.toggle(this.dock);
            await sleep(1200);
        }
    }

    async _topbar() {
        this.settings.set_boolean('show-digital-clock', true);
        const window = await this._open(PIN.editor, {x: 330, y: 230, width: 620, height: 380}, [`file://${HOME}/Documents/Ideas.txt`]);
        this.settings.set_string('top-bar', 'smart');
        this._captionY = 600;
        await sleep(600);
        this._start({...VIEW, height: 800});
        this._caption(['Hide when covered']);
        const carry = async y => {
            const r = window.get_frame_rect(), x = r.x + 250;
            await this._move([x, r.y + 20], 700);
            await this._button('PRESSED');
            await this._move([x, y + 20], 1100);
            await this._button('RELEASED');
            await sleep(1100);
        };
        await carry(6);
        await this._move([700, 1], 600);
        this.dock.docks.topBar.reveal();
        await sleep(1300);
        await this._move([700, 350], 500);
        await sleep(900);
        await carry(230);
        this.settings.set_string('top-bar', 'maximised');
        this._caption(['Only with a maximised window']);
        await sleep(1500);
        window.maximize();
        await sleep(1700);
        window.unmaximize();
        await sleep(1700);
        this.settings.set_string('top-bar', 'never');
        this._caption(['Never shown']);
        window.maximize();
        await sleep(1900);
    }

    async _notifications() {
        this.settings.set_boolean('show-notifications', true);
        this.settings.set_boolean('icon-zoom', false);
        this.dock.docks.notices.list().forEach(notification => notification.destroy());
        await this._open(PIN.calendar, {x: 260, y: 270, width: 700, height: 400});
        const [window] = Shell.AppSystem.get_default().lookup_app(PIN.calendar).get_windows();
        window.unmaximize();
        await sleep(600);
        window.move_resize_frame(false, 260, 270, 700, 400);
        await sleep(400);
        window.minimize();
        await sleep(900);
        for (const [id, title, body] of [[PIN.clocks, 'Bread is ready', 'Take it out of the oven'], [PIN.editor, 'Saved', 'Ideas.txt'],
            [PIN.calendar, 'Dentist', 'Tomorrow at 10:00'], [PIN.calendar, 'Lunch with Sam', 'Today at 12:30'], [PIN.calendar, 'Call Grandma', 'She’s home after six']]) {
            this._notify(id, title, body);
            await sleep(150);
        }
        this._start({...VIEW, height: 640});
        await sleep(500);
        const {previews} = this.dock;
        await this._reach(this._icon(PIN.calendar));
        const list = await waitFor(() => previews.noticeList);
        await sleep(1300);
        await this._click(list.rows[1].remove);
        await sleep(1100);
        await this._click(list.rows[0].open);
        await sleep(1900);
        const bell = this.dock.widgetFor('show-notifications');
        await this._click(bell);
        await sleep(1500);
        await this._click(bell.bubble.list._clear);
        await sleep(1500);
    }

    async _alarm() {
        this.settings.set_boolean('show-digital-clock', true);
        this.settings.set_boolean('icon-zoom', false);
        const {alarms} = this.dock.docks.time;
        this.dock.docks.notices.list().forEach(notification => notification.destroy()); // GNOME's own
        await sleep(600);
        this._start({...VIEW, height: 800});
        await sleep(400);
        const clock = this.dock.widgetFor('show-digital-clock');
        await this._click(clock);
        await sleep(900);
        const {bubble} = clock, chip = (box, value) => box.get_children().find(c => c.value === value);
        await this._click(bubble.newButton);
        await sleep(700);
        await this._click(bubble.hour.entry);
        await this._type('07');
        await this._click(bubble.minute.entry);
        await this._type('30');
        await this._click(bubble.name);
        await this._type('Wake up');
        await this._click(chip(bubble.repeats, 'days'));
        await sleep(500);
        for (const day of [6, 0])
            await this._click(bubble.week.get_children().find(c => c.value === day));
        await this._click(chip(bubble.sound.chips, 'marimba'));
        await sleep(500);
        await this._click(bubble.save);
        await sleep(1600);
        await this._press(Clutter.KEY_Escape);
        await sleep(600);
        Main.messageTray.bannerBlocked = false;
        alarms.items[0].at = Date.now() - 1000;
        alarms.check();
        await sleep(2300);
        await this._move([590, 100], 900);
        await sleep(800);
    }

    async _stopwatch() {
        this.settings.set_boolean('show-analog-clock', true);
        this.settings.set_boolean('icon-zoom', false);
        this.dock.docks.notices.list().forEach(notification => notification.destroy());
        await sleep(600);
        this._start({...VIEW, height: 800});
        await sleep(400);
        const clock = this.dock.widgetFor('show-analog-clock');
        await this._click(clock);
        await sleep(600);
        const {bubble} = clock;
        await this._click(bubble.box.get_first_child().get_first_child().get_last_child());
        await sleep(600);
        await this._click(bubble.goal[2].entry);
        await this._type('05');
        await sleep(400);
        Main.messageTray.bannerBlocked = false;
        await this._click(bubble.start);
        await this._move([this._at[0] + 90, this._at[1] + 40], 500);
        await sleep(7300);
    }

    /** The cat on the dock, petted, picked up, and on a window. */
    async _pet() {
        this.settings.set_string('pet-name', 'Miso');
        this.settings.set_boolean('show-pet', true);
        this.settings.set_boolean('icon-zoom', false);
        await this._open(PIN.calculator, {x: 420, y: 410, width: 400, height: 440});
        await sleep(1500);
        const {pets} = this.dock.docks, {pet, mind} = pets, m = this.dock.monitor;
        const over = (dx, dy = 0.45) => {
            const {x, y, width, height} = pet.actor;
            return [x + width * dx, y + height * dy];
        };
        const until = (doing, step) => waitFor(() => pet.doing !== doing || pet._step.kind === step, 9000);
        pet.x = m.x + m.width / 2 + 60;
        pet.y = this.dock.placement.shownRect().y - 60;
        pet.follow('drop');
        await sleep(300);
        this._start({width: 1100, height: 800});
        await sleep(900);
        pet.turnTo(pet.x + 100);
        pet._plan = [{kind: 'walk', move: 'walk', x: pet.x + 110}, {kind: 'stay', move: 'sit', seconds: 9}].values();
        pet._next();
        pet._go();
        await sleep(2800);
        mind.patience = 1;
        for (let i = 0; i < 7; i++)
            await this._move(over(i % 2 ? 0.8 : 0.35), 330);
        await sleep(700);
        await this._button('PRESSED');
        await this._move([m.x + 340, m.y + 560], 1500);
        await sleep(500);
        await this._button('RELEASED');
        await sleep(300);
        await this._move([m.x + 960, m.y + 480], 800);
        await waitFor(() => pet.on && pet.doing === 'drop' && pet._step.move === 'sit', 4000);
        pet.follow('explore');
        await until('climb', 'climb');
        await waitFor(() => pet.on?.rect && pet._step.kind === 'stay', 12000);
        await sleep(900);
        pet.follow('down');
        await waitFor(() => pet._shown.move === 'land', 15000);
        await sleep(1500);
    }

    /** The zoomies: off a window, and off the side of the display. */
    async _petzoomies() {
        this.settings.set_boolean('show-pet', true);
        this.settings.set_boolean('icon-zoom', false);
        const m = this.dock.monitor, win = await this._open(PIN.calculator, {x: 420, y: 410, width: 400, height: 440});
        await sleep(1500);
        const {pet} = this.dock.docks.pets, {x} = win.get_frame_rect();
        Object.assign(pet, {x: x - 170, y: m.y + m.height - 100});
        pet.follow('drop');
        await sleep(1500);
        this._start({width: m.width, height: 560});
        await sleep(300);
        pet.follow('zoomies');
        await waitFor(() => pet.doing !== 'zoomies' || pet._shown.move === 'rest', 25000);
        await sleep(900);
    }

    /** From one window to the next, to see what is there. */
    async _petexplore() {
        this.settings.set_boolean('show-pet', true);
        this.settings.set_boolean('pet-needs', false);
        this.settings.set_boolean('pet-toys', false);
        this.settings.set_boolean('pet-tree', false);
        this.settings.set_string('pet-coat', 'calico');
        this.settings.set_boolean('icon-zoom', false);
        const m = this.dock.monitor;
        await this._open(PIN.files, {x: 40, y: 330, width: 420, height: 330});
        await this._open(PIN.calculator, {x: 830, y: 290, width: 320, height: 370});
        await this._open(PIN.editor, {x: 500, y: 430, width: 330, height: 230});
        await sleep(1200);
        const {pet, mind} = this.dock.docks.pets, been = new Set();
        Object.assign(mind, {energy: 0.9, fun: 0.9, love: 0.9, _random: () => 0.99});
        Object.assign(pet, {x: m.x + 330, y: m.y + 250});
        pet.follow('drop');
        await sleep(1500);
        this._start({width: m.width, height: m.height - 40});
        for (let i = 0; i < 5 && been.size < 3; i++) {
            pet.follow('explore');
            await waitFor(() => {
                if (pet.on?.rect)
                    been.add(pet.on.rect.id);
                return been.size === 3 || pet.doing !== 'explore';
            }, 60000);
        }
        await sleep(2600);
    }

    /** With the apps on the dock, and two more ways to play with a toy. */
    async _petfun() {
        this.settings.set_boolean('show-pet', true);
        this.settings.set_boolean('pet-needs', false);
        this.settings.set_boolean('pet-tree', false);
        this.settings.set_string('pet-coat', 'calico');
        this.settings.set_boolean('icon-zoom', false);
        await sleep(1200);
        const {pets} = this.dock.docks, {pet, mind, toys} = pets, m = this.dock.monitor, [yarn, mouse] = toys.all;
        const dock = this.dock.placement.shownRect(), toDock = dock.y - 60, isOver = plan => () => pet.doing !== plan;
        Object.assign(mind, {energy: 0.9, fun: 0.9, love: 0.9, _random: () => 0.99});
        Object.assign(yarn, {x: dock.x + 260, y: toDock, vx: 0, vy: 0});
        Object.assign(mouse, {x: m.x + 20, y: toDock, vx: 0, vy: 0});
        toys.look();
        Object.assign(pet, {x: dock.x + 60, y: toDock});
        pet.follow('drop');
        await sleep(1800);
        const chance = Math.random;
        let turn = 0;
        Math.random = () => [0.3, 0.9, 0.5, 0.2, 0.7][turn++ % 5]; // two or three apps, and not for long
        this._start({width: 620, height: 260});
        pet.follow('icons');
        await waitFor(isOver('icons'), 40000);
        for (const plan of ['wrestle', 'bring']) {
            pet.thrown = yarn;
            pet.follow(plan);
            await waitFor(() => pet.doing !== plan || ['rest', 'sit'].includes(pet._shown.move) && !pet.toy, 30000);
            await sleep(900);
        }
        Math.random = chance;
        await sleep(900);
    }

    /** The ball on its tree, and its cardboard box. */
    async _petbox() {
        for (const key of ['pet-needs', 'pet-toys', 'icon-zoom'])
            this.settings.set_boolean(key, false);
        this.settings.set_string('pet-coat', 'calico');
        this.settings.set_boolean('show-pet', true);
        await sleep(1200);
        const {pet, mind} = this.dock.docks.pets, m = this.dock.monitor, floor = m.y + m.height - 8;
        this.settings.set_value('pet-places', new GLib.Variant('a{sd}', {tree: 0.05, box: 0.195}));
        Object.assign(mind, {energy: 0.9, fun: 0.9, love: 0.9, _random: () => 0.99});
        Object.assign(pet, {x: m.x + 190, y: floor - 20});
        pet.follow('drop');
        await sleep(1800);
        const chance = Math.random;
        let turn = 0;
        Math.random = () => [0.4, 0.3, 0.6][turn++ % 3];
        this._start({x: 0, width: 460, height: 260});
        pet.follow('ball');
        await waitFor(() => pet.doing !== 'ball', 40000);
        Math.random = () => 0.4;
        pet.follow('box');
        await waitFor(() => pet.doing !== 'box', 40000);
        mind.energy = 0.05;
        pet.follow('sleep');
        await sleep(6500);
        Math.random = chance;
    }

    /** It plays with its yarn, and goes to its tree: up, asleep, and to the post. */
    async _petplay() {
        this.settings.set_boolean('show-pet', true);
        this.settings.set_boolean('pet-needs', false);
        this.settings.set_string('pet-coat', 'calico');
        this.settings.set_boolean('icon-zoom', false);
        await sleep(1200);
        const {pets} = this.dock.docks, {pet, mind, care, toys} = pets, m = this.dock.monitor, floor = m.y + m.height - 8;
        this.settings.set_value('pet-places', new GLib.Variant('a{sd}', {tree: 0.15}));
        Object.assign(mind, {energy: 0.9, fun: 0.5, love: 0.9, _random: () => 0.5});
        const [yarn, mouse] = toys.all, once = move => ({kind: 'once', move});
        Object.assign(yarn, {x: m.x + 130, y: floor, vx: 0, vy: 0});
        Object.assign(mouse, {x: m.x + 40, y: floor, vx: 0, vy: 0});
        Object.assign(pet, {x: m.x + 90, y: floor - 20});
        pet.follow('drop');
        await sleep(1600);
        this._start({width: 560, height: 330, x: m.x});
        pet.thrown = yarn;
        pet.follow('play');
        await waitFor(() => pet.doing !== 'play' || pet._shown.move === 'rest', 12000);
        for (let i = 0; i < 5 && pet.on?.part !== 'top'; i++) {
            pet.follow('perch');
            await waitFor(() => pet.on?.part && pet._shown.move === 'sit', 7000);
        }
        await sleep(700);
        pet._plan = [{kind: 'stay', move: 'rest', seconds: 0.7}, {kind: 'stay', move: 'curl', seconds: 60}].values();
        pet._next();
        pet._go();
        await sleep(5000);
        pet._plan = [once('stretch')].values();
        pet._next();
        pet._go();
        await sleep(1900);
        pet.follow('down');
        await waitFor(() => !pet.on?.part && pet.on, 6000);
        care.raise('tree');
        for (let i = 0; i < 6 && pet._shown.move !== 'scratch'; i++) {
            pet.follow('scratch');
            await waitFor(() => pet._shown.move === 'scratch' || pet.doing !== 'scratch', 7000);
        }
        await sleep(2600);
    }

    /** It eats, and goes to its litter box; that has fumes, and is cleaned. */
    async _petcare() {
        this.settings.set_boolean('show-pet', true);
        this.settings.set_string('pet-coat', 'calico');
        this.settings.set_int('pet-size', 3);
        this.settings.set_boolean('icon-zoom', false);
        await sleep(1200);
        const {pets} = this.dock.docks, {pet, mind, care} = pets, m = this.dock.monitor;
        this.settings.set_value('pet-places', new GLib.Variant('a{sd}', {food: 0.035, water: 0.09, litter: 0.24}));
        Object.assign(mind, {food: 0.2, water: 0.9, relief: 0.9, energy: 0.9, fun: 0.9, love: 0.9, _random: () => 0.5});
        care.sync();
        Object.assign(pet, {x: m.x + m.width * 0.16, y: m.y + m.height - 40});
        pet.follow('drop');
        await sleep(1400);
        this._start({width: 560, height: 330, x: m.x});
        pet.follow('eat');
        await waitFor(() => mind.supplies.food < 3, 15000);
        await sleep(1200);
        mind.relief = 0.1;
        pet.follow('toilet');
        await waitFor(() => care._things.litter.poops[0]?.covered === 1, 30000);
        await sleep(1300);
        mind.supplies.litter = 3;
        care.sync();
        pet.follow('sit');
        pet.x = m.x + m.width * 0.13;
        pet.y = care.spot('litter').y;
        pet.follow('sit');
        await sleep(3500);
        await this._move([care.spot('litter').x, care.spot('litter').y - 20], 900);
        await sleep(400);
        care.tend('litter');
        await sleep(1500);
    }

    /** What the cat does by itself: washing, after its tail, and asleep. */
    async _petways() {
        this.settings.set_boolean('show-pet', true);
        this.settings.set_int('pet-size', 3);
        this.settings.set_boolean('icon-zoom', false);
        await sleep(1500);
        const {pet} = this.dock.docks.pets, m = this.dock.monitor;
        pet.x = m.x + m.width / 2 - 20;
        pet.y = this.dock.placement.shownRect().y - 60;
        pet.follow('drop');
        await sleep(1500);
        const once = move => ({kind: 'once', move}), stay = (move, seconds) => ({kind: 'stay', move, seconds});
        pet._plan = [stay('sit', 1), once('washpaw'), once('washside'), once('washback'), stay('sit', 0.5), once('chase'),
            once('chase'), once('chase'), once('chase'), once('flop'), stay('chew', 2.2), stay('rest', 0.8), stay('curl', 6),
            stay('rest', 0.6), stay('loaf', 5.4), stay('rest', 0.6), stay('back', 9)].values();
        pet._next();
        pet._go();
        this._start({width: 640, height: 330});
        await waitFor(() => pet._shown.move === 'back', 40000);
        await sleep(6500);
    }

    async _screenshot() {
        this.settings.set_boolean('show-screenshot', true);
        this.settings.set_boolean('icon-zoom', false);
        await this._open(PIN.pictures, {x: 250, y: 130, width: 560, height: 420}, [`file://${HOME}/wallpaper.png`]);
        await sleep(1200);
        const {screenshots} = this.dock.docks;
        this._start({width: 960, height: 800});
        await sleep(400);
        await this._reach(this.dock.widgetFor('show-screenshot'));
        await this._button('PRESSED');
        this._cursor.hide(); // or it is in the picture
        await this._button('RELEASED');
        await waitFor(() => screenshots.picker);
        this._cursor.show();
        await sleep(1300);
        await this._move([560, 110], 800);
        await this._button('PRESSED');
        await this._move([1060, 450], 1300);
        await sleep(500);
        await this._button('RELEASED');
        const editor = await waitFor(() => global.get_window_actors().map(a => a.meta_window).find(w => w.get_title() === 'Screenshot'));
        await sleep(900);
        editor.move_resize_frame(false, 173, 70, 934, 640);
        await sleep(900);
        const {x, y} = editor.get_frame_rect(), at = (dx, dy) => [x + dx, y + dy];
        const press = async place => {
            await this._move(place, 600);
            await this._button('PRESSED');
            await this._button('RELEASED');
            await sleep(300);
        };
        const draw = async (...points) => {
            await this._move(points[0], 500);
            await this._button('PRESSED');
            for (const point of points.slice(1))
                await this._move(point, 700);
            await this._button('RELEASED');
            await sleep(400);
        };
        const [select, arrow, oval, text, yellow] = [25, 201, 333, 465, 678].map(dx => at(dx, 60)); // the buttons
        const [curved, dashed, copy] = [at(326, 101), at(466, 101), at(868, 23)];
        await draw(at(228, 485), at(301, 445), at(374, 494), at(447, 445), at(520, 494));
        await press(yellow);
        await press(oval);
        await draw(at(394, 208), at(636, 450));
        // Beside the picture too: it grows by that.
        await press(arrow);
        await press(curved);
        await draw(at(130, 330), at(378, 330));
        await press(text);
        await press(at(76, 226));
        await sleep(500);
        await this._type('Look here!');
        await this._press(Clutter.KEY_Return);
        await sleep(700);
        // Each can be changed later.
        await press(select);
        await press(at(442, 330));
        await press(dashed);
        await sleep(1200);
        await press(copy);
        await sleep(1800);
    }
}
