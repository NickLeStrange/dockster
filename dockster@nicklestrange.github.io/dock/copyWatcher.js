// SPDX-License-Identifier: GPL-2.0-or-later
//
// Reads what is copied, once an app says that it copied something. What a password manager marks as secret isn't read.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

const {CLIPBOARD} = St.ClipboardType;
const SECRET = 'x-kde-passwordManagerHint';
const [FILES, URIS] = ['x-special/gnome-copied-files', 'text/uri-list'];
const IMAGES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp', 'image/tiff', 'image/svg+xml'];
const WAIT_MS = 120; // apps may say so several times for one copy
const MAX_BYTES = 64 * 1024 * 1024;

const clipboard = () => St.Clipboard.get_default();
export const readText = () => new Promise(resolve => clipboard().get_text(CLIPBOARD, (_c, text) => resolve(text)));
const getContent = type =>
    new Promise(resolve => clipboard().get_content(CLIPBOARD, type, (_c, bytes) => resolve(bytes?.toArray() ?? null)));

/** {kind: 'text', text}, {kind: 'image', type, bytes}, {kind: 'files', action, uris}, or null. */
async function read() {
    const types = clipboard().get_mimetypes(CLIPBOARD);
    if (types.includes(SECRET))
        return null;
    const list = [FILES, URIS].find(type => types.includes(type));
    if (list) {
        const lines = new TextDecoder().decode(await getContent(list) ?? new Uint8Array()).split(/\r?\n/)
            .map(l => l.trim());
        const uris = lines.filter(line => /^[a-z][\w+.-]*:\//i.test(line) && !/^(https?|data|blob|about):/i.test(line));
        if (uris.length)
            return {kind: 'files', action: lines[0] === 'cut' ? 'move' : 'copy', uris};
    }
    if (types.some(type => type.startsWith('text/plain') || type === 'UTF8_STRING' || type === 'STRING')) {
        const text = await readText();
        if (text?.trim())
            return {kind: 'text', text};
    }
    const type = IMAGES.find(t => types.includes(t));
    const bytes = type ? await getContent(type) : null;
    return bytes?.length && bytes.length <= MAX_BYTES ? {kind: 'image', type, bytes} : null;
}

export class CopyWatcher {
    /** copied(what read() gives) */
    constructor(copied) {
        this._selection = global.display.get_selection();
        this._selection.connectObject('owner-changed', (_s, type, source) => {
            if (type === Meta.SelectionType.SELECTION_CLIPBOARD && source)
                this._queue(copied);
        }, this);
    }

    _queue(copied) {
        if (this._id)
            GLib.Source.remove(this._id);
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, WAIT_MS, () => {
            this._id = 0;
            read().then(what => {
                if (what && this._selection)
                    copied(what);
            }).catch(e => console.warn(`dockster: can't read what was copied: ${e.message}`));
            return GLib.SOURCE_REMOVE;
        });
    }

    stop() {
        this._selection.disconnectObject(this);
        this._selection = null;
        if (this._id)
            GLib.Source.remove(this._id);
        this._id = 0;
    }
}

/** On the clipboard again. */
export function putBack(item, bytes) {
    if (item.kind === 'text')
        clipboard().set_text(CLIPBOARD, item.text);
    else if (item.kind === 'image')
        clipboard().set_content(CLIPBOARD, item.type, new GLib.Bytes(bytes));
    else
        clipboard().set_content(CLIPBOARD, URIS,
            new GLib.Bytes(new TextEncoder().encode(`${item.uris.join('\r\n')}\r\n`)));
}

/** A text's fingerprint, or bytes'. */
export function fingerprint(content) {
    return typeof content === 'string' ? GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, content, -1)
        : GLib.compute_checksum_for_bytes(GLib.ChecksumType.SHA256, new GLib.Bytes(content));
}

export const copyText = text => clipboard().set_text(CLIPBOARD, text);
export const nameOf = uri => GLib.filename_display_name(Gio.File.new_for_uri(uri).get_basename() ?? uri);
