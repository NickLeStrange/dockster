// SPDX-License-Identifier: GPL-2.0-or-later
//
// Asking for an image, or for music: the desktop's own window for choosing files, which GNOME Shell can only get
// through the portal.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_, N_} from '../shared/language.js';

const PORTAL = 'org.freedesktop.portal.Desktop', REQUEST = 'org.freedesktop.portal.Request';
let waiting = null; // stops listening for the answer

/** Nobody waits for an answer any more: its window goes. */
export function stopChoosing() {
    waiting?.();
}

const IMAGES = [N_('Images'), [[1, 'image/*']]];
const MUSIC = [N_('Music'), [[1, 'audio/*'], ...['mp3', 'wav', 'ogg', 'flac'].map(kind => [0, `*.${kind}`])]];

/** Calls chosen(uri) once there is one, or failed(message) if there is no such window. */
export const chooseImage = (title, chosen, failed) => chooseFile(title, IMAGES, chosen, failed);

/** The same; chosen(null) if the user chose none. */
export const chooseMusic = (title, chosen, failed) => chooseFile(title, MUSIC, chosen, failed, () => chosen(null));

function chooseFile(title, [name, kinds], chosen, failed, cancelled = () => {}) {
    stopChoosing();
    const bus = Gio.DBus.session, token = `dockster${GLib.random_int()}`;
    const path =
        `/org/freedesktop/portal/desktop/request/${bus.get_unique_name().slice(1).replaceAll('.', '_')}/${token}`;
    const id = bus.signal_subscribe(PORTAL, REQUEST, 'Response', path, null, Gio.DBusSignalFlags.NONE,
        (_c, _s, _p, _i, _n, answer) => {
            waiting({isAnswered: true});
            const [response, {uris}] = answer.recursiveUnpack();
            if (response === 0 && uris?.length)
                chosen(uris[0]);
            else
                cancelled();
        });
    waiting = ({isAnswered = false} = {}) => {
        waiting = null;
        bus.signal_unsubscribe(id);
        if (!isAnswered)
            bus.call(PORTAL, path, REQUEST, 'Close', null, null, Gio.DBusCallFlags.NONE, -1, null, null);
    };
    const mine = waiting;
    const options = {
        handle_token: new GLib.Variant('s', token),
        filters: new GLib.Variant('a(sa(us))', [[_(name), kinds]]),
    };
    bus.call(PORTAL, '/org/freedesktop/portal/desktop', 'org.freedesktop.portal.FileChooser', 'OpenFile',
        new GLib.Variant('(ssa{sv})', ['', title, options]), null, Gio.DBusCallFlags.NONE, -1, null, (_bus, result) => {
            try {
                bus.call_finish(result);
            } catch (e) {
                if (waiting === mine) {
                    waiting({isAnswered: true});
                    failed(e.message);
                }
            }
        });
}
