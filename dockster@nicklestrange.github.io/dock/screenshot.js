// SPDX-License-Identifier: GPL-2.0-or-later
//
// Taking a screenshot: the picker (screenshotPicker.js) says of what. The picture goes to the clipboard and to the
// Screenshots folder, under the names GNOME gives its own, and then to a window of its own to draw on
// (tools/editor.js).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {_, languageTag} from '../shared/language.js';
import {makeFolder, removeFile} from '../shared/storage.js';
import {ScreenshotPicker} from './screenshotPicker.js';

Gio._promisify(Shell.Screenshot.prototype, 'screenshot_stage_to_content');
Gio._promisify(Shell.Screenshot, 'composite_to_stream');
Gio._promisify(Gio.Subprocess.prototype, 'wait_check_async');
Gio._promisify(Gio.File, 'new_tmp_async');
Gio._promisify(Gio.File.prototype, 'create_async');
Gio._promisify(Gio.File.prototype, 'load_bytes_async');
Gio._promisify(Gio.OutputStream.prototype, 'splice_async');

const SETTLE_MS = 120; // for what the pointer was on, such as the button's name, to go
const tool = name => Gio.File.new_for_uri(import.meta.url).resolve_relative_path(`../../tools/${name}.js`).get_path();

/** What the desktop's own say in the user's language. */
const gnomeText = text => GLib.dgettext('gnome-shell', text);

/** Writes it all, and closes the file. */
function write(stream, bytes) {
    const {CLOSE_SOURCE, CLOSE_TARGET} = Gio.OutputStreamSpliceFlags;
    return stream.splice_async(Gio.MemoryInputStream.new_from_bytes(bytes), CLOSE_SOURCE | CLOSE_TARGET,
        GLib.PRIORITY_DEFAULT, null);
}

/** Puts it in the Screenshots folder, under a name that is free; says which file it is. */
async function save(bytes) {
    const pictures = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES) || GLib.get_home_dir();
    const folder = Gio.File.new_for_path(pictures).get_child(gnomeText('Screenshots'));
    await makeFolder(folder);
    const name = gnomeText('Screenshot From %s').replace('%s',
        GLib.DateTime.new_now_local().format('%Y-%m-%d %H-%M-%S'));
    for (let i = 0; ; i++) {
        const file = folder.get_child(`${name}${i ? `-${i}` : ''}.png`);
        let stream;
        try {
            stream = await file.create_async(Gio.FileCreateFlags.NONE, GLib.PRIORITY_DEFAULT, null);
        } catch (e) {
            if (e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS))
                continue;
            throw e;
        }
        try {
            await write(stream, bytes);
            return file;
        } catch (e) { // half a picture is of no use, such as when the disk is full
            await removeFile(file);
            throw e;
        }
    }
}

export class Screenshots {
    constructor(settings) {
        this._settings = settings;
        this._delays = new Set();
    }

    /** The picker, while it is there. */
    get picker() {
        return this._picker ?? null;
    }

    /** The last one's file. */
    get last() {
        return this._last ?? null;
    }

    _after(ms, then) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._delays.delete(id);
            then();
            return GLib.SOURCE_REMOVE;
        });
        this._delays.add(id);
    }

    /** seconds: to wait first, to open a menu for example */
    start(seconds = 0) {
        this._after(seconds * 1000 || SETTLE_MS, () => this._pick().catch(e => this._failed(e)));
    }

    async _pick() {
        if (this._picker || this._freezing)
            return;
        this._freezing = true;
        try {
            const [content, scale] = await new Shell.Screenshot().screenshot_stage_to_content();
            if (this._stopped)
                return;
            this._picker = new ScreenshotPicker(content, this._settings, {
                picked: what => this._take(content.get_texture(), scale, what).catch(e => this._failed(e)),
                closed: () => (this._picker = null),
            });
            this._picker.open();
        } finally {
            this._freezing = false;
        }
    }

    /** what: {rect}, in the stage's px; and {path}, points in it, for freeform; or {window} */
    async _take(texture, scale, {rect, path, window}) {
        let area = rect && [rect.x, rect.y, rect.width, rect.height].map(n => Math.round(n * scale));
        let from = texture;
        let at = scale;
        if (window) {
            // All of it, also what is behind another window; without its shadow.
            const actor = window.get_compositor_private();
            const frame = window.get_frame_rect();
            const buffer = window.get_buffer_rect();
            from = actor.paint_to_content(null).get_texture();
            at = actor.get_resource_scale();
            area = [frame.x - buffer.x, frame.y - buffer.y, frame.width, frame.height].map(n => Math.round(n * at));
        }
        global.display.get_sound_player().play_from_theme('screen-capture', gnomeText('Screenshot taken'), null);
        const stream = Gio.MemoryOutputStream.new_resizable();
        await Shell.Screenshot.composite_to_stream(from, ...area, at, null, 0, 0, 1, stream);
        stream.close(null);
        let bytes = stream.steal_as_bytes();
        if (path)
            bytes = await this._cut(bytes,
                path.map(([x, y]) => [Math.round((x - rect.x) * scale), Math.round((y - rect.y) * scale)]));
        St.Clipboard.get_default().set_content(St.ClipboardType.CLIPBOARD, 'image/png', bytes);
        if (this._stopped || this._mayNotSave)
            return;
        const file = await save(bytes);
        if (this._stopped)
            return;
        this._last = file;
        if (this._settings.get_boolean('screenshot-edit'))
            this.edit(file);
        else
            this._tell(file);
    }

    /** Some workplaces forbid it. */
    get _mayNotSave() {
        return new Gio.Settings({schema_id: 'org.gnome.desktop.lockdown'}).get_boolean('disable-save-to-disk');
    }

    /** Only what is within the line drawn: see-through outside it. By a program of its own, as it can take a moment. */
    async _cut(bytes, points) {
        const [temporary, stream] = await Gio.File.new_tmp_async('dockster-XXXXXX.png', GLib.PRIORITY_DEFAULT, null);
        try {
            await write(stream.output_stream, bytes);
            const process = Gio.Subprocess.new(['gjs', '-m', tool('cut'), temporary.get_path(), JSON.stringify(points)],
                Gio.SubprocessFlags.NONE);
            await process.wait_check_async(null);
            const [cut] = await temporary.load_bytes_async(null);
            return cut;
        } finally {
            await removeFile(temporary);
        }
    }

    /** In a window of its own. That stays when the dock goes, as the user may be drawing. */
    edit(file) {
        const context = global.create_app_launch_context(global.get_current_time(), -1);
        const launcher = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.NONE});
        launcher.set_environ(context.get_environment());
        const token = context.get_startup_notify_id(null, []);
        if (token)
            launcher.setenv('XDG_ACTIVATION_TOKEN', token, true); // to come to the front
        launcher.spawnv(['gjs', '-m', tool('editor'), file.get_path(), languageTag().replace('-', '_')]);
        Main.overview.hide();
    }

    _tell(file) {
        const source = new MessageTray.Source({title: _('Screenshots'), iconName: 'camera-photo-symbolic'});
        Main.messageTray.add(source);
        const notification = new MessageTray.Notification({
            source,
            title: _('Screenshot taken'),
            body: _('It’s in your Screenshots folder, and ready to paste.'),
            gicon: new Gio.FileIcon({file}),
        });
        notification.addAction(_('Draw on It'), () => this.edit(file));
        notification.addAction(_('Show in Files'), () => {
            Gio.AppInfo.get_default_for_type('inode/directory', false)?.launch([file],
                global.create_app_launch_context(0, -1));
            Main.overview.hide();
        });
        notification.connect('activated', () => this.edit(file));
        source.addNotification(notification);
    }

    _failed(e) {
        console.error(`dockster: no screenshot: ${e.message}\n${e.stack}`);
        this._picker?.close();
        Main.notifyError(_('Couldn’t take the screenshot'), e.message);
    }

    stop() {
        this._stopped = true;
        this._delays.forEach(id => GLib.Source.remove(id));
        this._delays.clear();
        this._picker?.close();
    }
}
