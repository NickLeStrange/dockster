// SPDX-License-Identifier: GPL-2.0-or-later
//
// Records a video of a part of the screen, or all of it. GNOME's own recorder does the work, a service of the session;
// here is what is on the screen meanwhile: a place to draw on (recordingCanvas.js), and a bar with the tools and the
// button to stop (recordingTools.js).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {makeFolder} from '../shared/storage.js';
import {setPlaced} from './reading.js';
import {RecordingCanvas} from './recordingCanvas.js';
import {RecordingTools} from './recordingTools.js';

const NAME = 'org.gnome.Shell.Screencast', PATH = '/org/gnome/Shell/Screencast';
const TRIES = 3;
const EDGE = 3; // px, of the line around what is recorded

/** What the desktop's own say in the user's language. */
const gnomeText = text => GLib.dgettext('gnome-shell', text);

/** GNOME's recorder. It answers when the video has begun, or is all written: that may take a while. */
async function call(method, args = null) {
    const answer = await new Promise((resolve, reject) => Gio.DBus.session.call(NAME, PATH, NAME, method, args, null,
        Gio.DBusCallFlags.NONE, GLib.MAXINT32, null, (bus, result) => {
            try {
                resolve(bus.call_finish(result));
            } catch (e) {
                Gio.DBusError.strip_remote_error(e);
                reject(e);
            }
        }));
    return answer.deepUnpack();
}

/** Of the ways to make a video that a PC has, one may crash the recorder. It then takes the next. */
async function begin(rect, options, tries = TRIES) {
    try {
        const path = await newPath();
        return await call('ScreencastArea', new GLib.Variant('(iiiisa{sv})',
            [rect.x, rect.y, rect.width, rect.height, path, options]));
    } catch (e) {
        if (tries > 1 && e.matches?.(Gio.DBusError, Gio.DBusError.NO_REPLY))
            return begin(rect, options, tries - 1);
        throw e;
    }
}

/** Where it goes, as the recorder wants it: it puts in the date and time (%d, %t), and adds the kind of file. */
async function newPath() {
    const videos = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_VIDEOS) || GLib.get_home_dir();
    const folder = Gio.File.new_for_path(videos).get_child(gnomeText('Screencasts'));
    await makeFolder(folder);
    return `${folder.get_path().replaceAll('%', '%%')}/${gnomeText('Screencast From %d %t')}`;
}

export class Recorder {
    /** notices: savedNotices.js */
    constructor(settings, notices) {
        this._settings = settings;
        this._notices = notices;
    }

    /** From the moment it is asked to, until the video is saved. */
    get isActive() {
        return Boolean(this._isActive);
    }

    /** What is on the screen while it records. */
    get canvas() {
        return this._canvas ?? null;
    }

    get tools() {
        return this._tools ?? null;
    }

    /** The last one's file. */
    get last() {
        return this._last ?? null;
    }

    /** rect: in px of the stage */
    async start({x, y, width, height}) {
        if (this._isActive)
            return;
        this._isActive = true;
        // (some kinds of video only do even sizes)
        const rect = {x, y, width: width - width % 2, height: height - height % 2};
        try {
            const options = {'draw-cursor': GLib.Variant.new_boolean(this._settings.get_boolean('recording-pointer'))};
            const [isGoing, path] = await begin(rect, options);
            if (!isGoing)
                throw new Error(_('GNOME’s recorder didn’t start.'));
            this._file = Gio.File.new_for_path(path);
        } catch (e) {
            this._isActive = false;
            this._failed(e);
            return;
        }
        if (this._isGone)
            call('StopScreencast').catch(() => {});
        else
            this._show(rect);
    }

    _show(rect) {
        this._signal = Gio.DBus.session.signal_subscribe(NAME, NAME, 'Error', PATH, null, Gio.DBusSignalFlags.NONE,
            (...args) => this._broke(new Error(args.at(-1).deepUnpack()[1])));
        this._watch = Gio.bus_watch_name(Gio.BusType.SESSION, NAME, Gio.BusNameWatcherFlags.NONE, null,
            () => this._broke(new Error(_('GNOME’s recorder stopped by itself.'))));
        // With other displays than before, the rest of the video would be of something else.
        Main.layoutManager.connectObject('monitors-changed', () => this.stop(), this);
        this._edge = new St.Widget({
            style_class: 'dockster-record-edge',
            x: rect.x - EDGE,
            y: rect.y - EDGE,
            width: rect.width + 2 * EDGE,
            height: rect.height + 2 * EDGE,
        });
        this._canvas = new RecordingCanvas(rect);
        this._tools = new RecordingTools(this._canvas, rect, () => this.stop());
        for (const part of [this._edge, this._canvas, this._tools]) {
            Main.layoutManager.addTopChrome(part);
            setPlaced(part);
        }
        this._tools.place();
    }

    _hide() {
        if (!this._tools)
            return;
        Gio.DBus.session.signal_unsubscribe(this._signal);
        Gio.bus_unwatch_name(this._watch);
        Main.layoutManager.disconnectObject(this);
        for (const part of [this._tools, this._canvas, this._edge])
            part.destroy();
        this._tools = this._canvas = this._edge = null;
    }

    async stop() {
        if (!this._tools)
            return;
        this._hide();
        try {
            await call('StopScreencast');
        } catch (e) {
            this._isActive = false;
            this._failed(e);
            return;
        }
        this._isActive = false;
        this._last = this._file;
        if (!this._isGone)
            this._tell(this._last);
    }

    /** What was recorded until then is there still. */
    _broke(error) {
        this._hide();
        this._isActive = false;
        this._failed(error);
    }

    _tell(file) {
        this._notices.show({
            from: _('Recordings'),
            iconName: 'camera-video-symbolic',
            title: _('Video saved'),
            body: _('It’s in your Screencasts folder, in Videos.'),
            file,
            action: _('Play'),
            open: () => {
                Gio.AppInfo.launch_default_for_uri_async(file.get_uri(), global.create_app_launch_context(0, -1), null,
                    (_o, result) => {
                        try {
                            Gio.AppInfo.launch_default_for_uri_finish(result);
                        } catch (e) {
                            Main.notifyError(_('Couldn’t play the video'), e.message);
                        }
                    });
                Main.overview.hide();
            },
        });
    }

    _failed(e) {
        if (this._isGone)
            return;
        console.warn(`dockster: no recording: ${e.message}`);
        Main.notifyError(_('Couldn’t record the screen'), e.message);
    }

    /** A video that is being made is saved. */
    destroy() {
        this._isGone = true;
        this.stop();
    }
}
