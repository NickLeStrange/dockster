// SPDX-License-Identifier: GPL-2.0-or-later
//
// Encryption by the system's own OpenSSL program. Passwords and keys go to it through its standard input, never on its
// command line, where other programs could read them.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_async');

const ROUNDS = 600000; // of PBKDF2 for a password: slow on purpose, against guessing
const CIPHER = ['enc', '-aes-256-cbc', '-md', 'sha512', '-pbkdf2', '-pass', 'stdin'];
const PADDING = ['-pkeyopt', 'rsa_padding_mode:oaep', '-pkeyopt', 'rsa_oaep_md:sha256'];

export const encode = text => new TextEncoder().encode(text);
export const decode = bytes => new TextDecoder().decode(bytes);

export function join(...parts) {
    const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        all.set(part, at);
        at += part.length;
    }
    return all;
}

/** Whether this PC has it. */
export const canEncrypt = () => Boolean(GLib.find_program_in_path('openssl'));

async function openssl(args, input) {
    const {STDIN_PIPE, STDOUT_PIPE, STDERR_PIPE} = Gio.SubprocessFlags;
    const process = Gio.Subprocess.new(['openssl', ...args], STDIN_PIPE | STDOUT_PIPE | STDERR_PIPE);
    const [output] = await process.communicate_async(new GLib.Bytes(input), null);
    if (!process.get_successful())
        throw new Error(`OpenSSL can't do “${args[0]}”`);
    return output.toArray();
}

const withPassword = (password, bytes) => join(encode(`${password}\n`), bytes);

/** With a password a person made up. */
export const lock = (password, bytes) => openssl([...CIPHER, '-iter', `${ROUNDS}`], withPassword(password, bytes));
export const unlock = (password, bytes) =>
    openssl([...CIPHER, '-iter', `${ROUNDS}`, '-d'], withPassword(password, bytes));

/** With a random key (randomKey), which can't be guessed. */
export const encrypt = (key, bytes) => openssl([...CIPHER, '-iter', '1'], withPassword(key, bytes));
export const decrypt = (key, bytes) => openssl([...CIPHER, '-iter', '1', '-d'], withPassword(key, bytes));

/** From the system, fit for secrets. */
export function randomBytes(count) {
    const stream = Gio.File.new_for_path('/dev/urandom').read(null);
    const bytes = stream.read_bytes(count, null).toArray();
    stream.close(null);
    return bytes;
}

/** 256 random bits, in hexadecimal. */
export function randomKey() {
    return [...randomBytes(32)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** What proves that the bytes are as they were (hexadecimal, 64 letters). */
export const signature = (key, bytes) =>
    GLib.compute_hmac_for_bytes(GLib.ChecksumType.SHA256, new GLib.Bytes(encode(key)), new GLib.Bytes(bytes));

/** A pair of keys: anyone with the public one can encrypt, only the private one decrypts. */
export async function makeKeys() {
    const secret = await openssl(['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:3072', '-outform',
        'PEM'], new Uint8Array());
    return {secret: decode(secret), open: decode(await openssl(['pkey', '-pubout'], secret))};
}

/** One of the two has to be a file, as there is one standard input: here what isn't secret. */
async function withFile(bytes, run) {
    const [file, stream] = Gio.File.new_tmp('dockster-XXXXXX');
    try {
        stream.output_stream.write_all(bytes, null);
        stream.close(null);
        return await run(file.get_path());
    } finally {
        file.delete(null);
    }
}

export const encryptFor = (openKey, bytes) => withFile(encode(openKey), path =>
    openssl(['pkeyutl', '-encrypt', '-pubin', '-inkey', path, ...PADDING], bytes));
export const decryptWith = (secretKey, bytes) => withFile(bytes, path =>
    openssl(['pkeyutl', '-decrypt', '-inkey', '/dev/stdin', '-in', path, ...PADDING], encode(secretKey)));
