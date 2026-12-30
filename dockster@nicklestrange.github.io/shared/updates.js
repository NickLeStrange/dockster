// SPDX-License-Identifier: GPL-2.0-or-later
//
// Newer versions of Dockster, from its page on GitHub: whether there is one, fetching it, and putting it in place.
// Nothing is fetched or installed unless the user says so. How far it is stands in the settings, as both GNOME Shell
// and the settings window show it, and either can do it.
//
// This isn't in the package for extensions.gnome.org, which updates extensions itself.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

Gio._promisify(Soup.Session.prototype, 'send_async');
Gio._promisify(Soup.Session.prototype, 'send_and_read_async');
Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async');
Gio._promisify(Gio.OutputStream.prototype, 'write_bytes_async');
Gio._promisify(Gio.OutputStream.prototype, 'close_async');
Gio._promisify(Gio.File.prototype, 'replace_async');
Gio._promisify(Gio.File.prototype, 'load_contents_async', 'load_contents_finish');
Gio._promisify(Gio.Subprocess.prototype, 'wait_check_async');
Gio._promisify(Gio.DBusConnection.prototype, 'call');

const CHUNK = 65536; // bytes
const LARGEST = 64 * 1024 * 1024; // bytes; what is larger is no Dockster
const STEP = 4; // %, between two times it is told how far it is
const TIMEOUT_S = 30;
const MOST_NEWS = 8;

/** How far it is, in the setting `update-state`. */
export const NONE = '';
export const FOUND = 'found';
export const DOWNLOADING = 'downloading';
export const READY = 'ready';
export const INSTALLING = 'installing';
export const INSTALLED = 'installed';
export const FAILED = 'failed';

/** What went wrong, in the setting `update-problem`. */
class Problem extends Error {
    constructor(kind, message = kind) {
        super(message);
        this.kind = kind; // network, missing, broken, gnome or install
    }
}

/** Whether version a, such as 1.10.0, comes after b. */
export function isNewer(a, b) {
    const [left, right] = [a, b].map(version => version.split('.').map(Number));
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
        const more = (left[i] ?? 0) - (right[i] ?? 0);
        if (more)
            return more > 0;
    }
    return false;
}

const plain = text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').trim();
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

/** [what, about it] of each thing in the release's notes, but for how to install it. */
export function newsFrom(notes) {
    return notes.split(/^### /m).slice(1).filter(part => !/^(Install|Good to know)/.test(part))
        .flatMap(part => [...part.matchAll(/^- \*\*(.+?):?\*\*:?\s*(.*)$/gm)])
        .map(([, what, about]) => [plain(what), capital(plain(about))]).slice(0, MOST_NEWS);
}

/** What GitHub says of a release, as far as it matters; null: it isn't one of Dockster's. page: Dockster's on GitHub */
function releaseFrom(answer, page) {
    let release;
    try {
        release = JSON.parse(answer);
    } catch {
        return null;
    }
    const {tag_name: tag, body, assets} = release;
    const version = /^v(\d+(?:\.\d+){1,3})$/.exec(tag ?? '')?.[1];
    const asset = assets?.find(({name}) => name === 'dockster.zip');
    const sum = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? '')?.[1];
    if (!version || !sum || !asset.browser_download_url.startsWith(`${page}/releases/download/`) ||
        !(asset.size > 0 && asset.size <= LARGEST))
        return null;
    return {version, sum, url: asset.browser_download_url, size: asset.size, news: newsFrom(body ?? '')};
}

/** The metadata.json that a package starts with (the first file in a zip). */
function metadataIn(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [method, size, nameSize, extra] = [view.getUint16(8, true), view.getUint32(18, true),
        view.getUint16(26, true), view.getUint16(28, true)];
    const at = 30 + nameSize, name = new TextDecoder().decode(bytes.subarray(30, at));
    if (view.getUint32(0, true) !== 0x04034b50 || name !== 'metadata.json')
        throw new Problem('broken', 'not a package of Dockster');
    let data = bytes.slice(at + extra, at + extra + size);
    if (method) {
        const stream = new Gio.ConverterInputStream({
            base_stream: Gio.MemoryInputStream.new_from_bytes(new GLib.Bytes(data)),
            converter: new Gio.ZlibDecompressor({format: Gio.ZlibCompressorFormat.RAW}),
        });
        data = stream.read_bytes(CHUNK, null).toArray();
    }
    return JSON.parse(new TextDecoder().decode(data));
}

const sumOf = bytes => GLib.compute_checksum_for_bytes(GLib.ChecksumType.SHA256, new GLib.Bytes(bytes));

/** GNOME asks whether to log out. */
export const logOut = () => Gio.DBus.session.call('org.gnome.SessionManager', '/org/gnome/SessionManager',
    'org.gnome.SessionManager', 'Logout', new GLib.Variant('(u)', [0]), null, Gio.DBusCallFlags.NONE, -1, null)
    .catch(e => console.warn(`dockster: ${e.message}`)); // (as when it is called off)

export class Updates {
    /** extension: the Extension or its ExtensionPreferences; shellVersion: GNOME's, such as 50.1 */
    constructor(settings, {metadata, path}, shellVersion) {
        this._settings = settings;
        this._metadata = metadata;
        this._path = path;
        this._shell = shellVersion.split('.')[0];
        this._cancellable = null;
    }

    /** Not where the system has put it, nor where someone works on it. */
    get isPossible() {
        return Boolean(this._metadata.releases) && this._path.startsWith(`${GLib.get_user_data_dir()}/`) &&
            !GLib.file_test(this._path, GLib.FileTest.IS_SYMLINK);
    }

    get version() {
        return this._metadata['version-name'];
    }

    get state() {
        return this._settings.get_string('update-state');
    }

    get problem() {
        return this._settings.get_string('update-problem');
    }

    get progress() {
        return this._settings.get_int('update-progress');
    }

    /** {version, sum, url, size, news}, or null: there is nothing newer. */
    get found() {
        try {
            return JSON.parse(this._settings.get_string('update-info'));
        } catch {
            return null;
        }
    }

    get isBusy() {
        return [DOWNLOADING, INSTALLING].includes(this.state);
    }

    get _file() {
        return Gio.File.new_build_filenamev([GLib.get_user_cache_dir(), 'dockster', 'update.zip']);
    }

    _tell(state, problem = '') {
        this._settings.set_string('update-problem', problem);
        this._settings.set_string('update-state', state);
    }

    _forget() {
        this._drop();
        this._settings.reset('update-info');
        this._tell(NONE);
    }

    _drop() {
        try {
            this._file.delete(null);
        } catch {
            // there is none
        }
    }

    /** The version that is in place now: another than the one that runs, once that has been replaced. */
    _versionInPlace() {
        try {
            const [, bytes] = GLib.file_get_contents(`${this._path}/metadata.json`);
            return JSON.parse(new TextDecoder().decode(bytes))['version-name'];
        } catch {
            return null;
        }
    }

    /**
     * What was left half done, or is done now. isOver: nothing goes on any more; else what is under way may do so in
     * the settings window, as after the screen was locked.
     */
    settle(isOver) {
        if (this.isBusy && !isOver)
            return;
        const {found, state} = this;
        if (!found || !isNewer(found.version, this.version)) {
            if (found || state !== NONE)
                this._forget();
        } else if (this._versionInPlace() === found.version) {
            this._tell(INSTALLED);
        } else if (state !== READY || !this._file.query_exists(null)) {
            this._tell(FOUND);
        }
    }

    _session() {
        return new Soup.Session({user_agent: 'Dockster', timeout: TIMEOUT_S});
    }

    /** Asks GitHub for the newest version. Throws if it can't be reached, or has none. */
    async look() {
        const message = Soup.Message.new('GET', this._metadata.releases);
        const bytes = await this._session().send_and_read_async(message, GLib.PRIORITY_DEFAULT, null);
        this._settings.set_int64('update-checked', GLib.get_real_time() / 1e6); // (no answer: it asks again soon)
        if (message.status_code !== Soup.Status.OK)
            throw new Problem('missing', `GitHub says ${message.status_code}`);
        const release = releaseFrom(new TextDecoder().decode(bytes.toArray()), this._metadata.url);
        if (!release)
            throw new Problem('missing', 'no release of Dockster');
        if (this.isBusy)
            return;
        const {found, state} = this;
        if (!isNewer(release.version, this.version)) {
            if (state !== INSTALLED)
                this._forget();
            return;
        }
        const isKnown = found?.version === release.version && found.sum === release.sum;
        this._settings.set_string('update-info', JSON.stringify(release));
        if (!isKnown || ![READY, INSTALLED].includes(state))
            this._tell(FOUND);
    }

    /** Does the work, and tells how it ended. */
    async _do(during, after, work) {
        if (this.isBusy || this._cancellable || !this.found)
            return; // (or the last one is still being cleared away)
        const cancellable = this._cancellable = new Gio.Cancellable();
        this._settings.set_string('update-owner', Gio.DBus.session.get_unique_name());
        this._tell(during);
        const id = this._settings.connect('changed::update-state', () => {
            if (this.state !== during)
                cancellable.cancel(); // called off, maybe in the other of the two
        });
        try {
            await work(this.found, cancellable);
            this._settings.disconnect(id);
            this._tell(after);
        } catch (e) {
            this._settings.disconnect(id);
            if (during === DOWNLOADING)
                this._drop();
            if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) {
                this._tell(FOUND);
                return;
            }
            console.warn(`dockster: can't update: ${e.message}`);
            this._tell(FAILED, e.kind ?? (during === DOWNLOADING ? 'network' : 'install'));
        } finally {
            this._cancellable = null;
        }
    }

    download() {
        this._settings.set_int('update-progress', 0);
        return this._do(DOWNLOADING, READY, async (found, cancellable) => {
            await this._fetch(found, cancellable);
            await this._verify(found, cancellable);
        });
    }

    async _fetch({url, size}, cancellable) {
        const message = Soup.Message.new('GET', url);
        const input = await this._session().send_async(message, GLib.PRIORITY_DEFAULT, cancellable);
        if (message.status_code !== Soup.Status.OK)
            throw new Problem('missing', `GitHub says ${message.status_code}`);
        GLib.mkdir_with_parents(this._file.get_parent().get_path(), 0o700);
        const output = await this._file.replace_async(null, false, Gio.FileCreateFlags.PRIVATE, GLib.PRIORITY_DEFAULT,
            cancellable);
        let come = 0, told = 0;
        try {
            for (;;) {
                const bytes = await input.read_bytes_async(CHUNK, GLib.PRIORITY_DEFAULT, cancellable);
                if (!bytes.get_size())
                    break;
                come += bytes.get_size();
                if (come > size)
                    throw new Problem('broken', 'more came than was said');
                for (let rest = bytes; rest.get_size();) {
                    const written = await output.write_bytes_async(rest, GLib.PRIORITY_DEFAULT, cancellable);
                    rest = GLib.Bytes.new_from_bytes(rest, written, rest.get_size() - written);
                }
                const progress = Math.floor(come / size * 100);
                if (progress >= told + STEP || come === size)
                    this._settings.set_int('update-progress', told = progress);
            }
        } finally {
            await output.close_async(GLib.PRIORITY_DEFAULT, null);
            input.close_async(GLib.PRIORITY_DEFAULT, null, null);
        }
    }

    /** It is what GitHub said it would be, it is Dockster, and it works with this GNOME. */
    async _verify({sum, version}, cancellable) {
        const [bytes] = await this._file.load_contents_async(cancellable);
        if (sumOf(bytes) !== sum)
            throw new Problem('broken', 'the checksum differs');
        const metadata = metadataIn(bytes);
        if (metadata.uuid !== this._metadata.uuid || metadata['version-name'] !== version)
            throw new Problem('broken', 'not the version it should be');
        if (!metadata['shell-version'].includes(this._shell))
            throw new Problem('gnome', `not for GNOME ${this._shell}`);
    }

    install() {
        return this._do(INSTALLING, INSTALLED, async found => {
            await this._verify(found, null);
            const process = Gio.Subprocess.new(['gnome-extensions', 'install', '--force', this._file.get_path()],
                Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE);
            await process.wait_check_async(null);
            if (this._versionInPlace() !== found.version)
                throw new Problem('install', 'it is not in place');
            this._drop();
        });
    }

    /** Calls off a download, wherever it goes on. */
    cancel() {
        if (this.state === DOWNLOADING)
            this._tell(FOUND);
    }

    /** Ends a download that goes on here; what is being put in place is finished. */
    stop() {
        this._cancellable?.cancel();
    }
}
