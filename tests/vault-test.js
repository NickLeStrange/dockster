#!/usr/bin/env -S gjs -m
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is in a vault can be read with its password, and only so.

import GLib from 'gi://GLib';
import System from 'system';

import {DamagedVault, Vault, WrongPassword} from '../dockster@nicklestrange.github.io/shared/vault.js';

let failed = 0;
const check = (name, ok, detail = '') => {
    print(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -- ${detail}`}`);
    failed += ok ? 0 : 1;
};
const refuses = async (run, kind = Error) => {
    try {
        await run();
        return false;
    } catch (e) {
        return e instanceof kind;
    }
};
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

const loop = new GLib.MainLoop(null, false);
(async () => {
    const password = 'made up, für den Test ✓';
    const vault = await Vault.create(password);
    const every = Uint8Array.from({length: 70000}, (_, i) => (i * 7 + (i >> 8)) & 0xff);
    const tricky = [new Uint8Array(), Uint8Array.of(10), Uint8Array.of(0, 10, 13, 0), every];
    const sealed = await Promise.all(tricky.map(bytes => vault.seal(bytes)));

    const later = new Vault(JSON.parse(JSON.stringify(vault)));
    check('locked, it can’t be read', !later.unlocked && await refuses(() => later.open(sealed[3])));
    const added = await later.seal(every);
    check('locked, things can still be put in', added.length > every.length);
    let wrong = 0;
    for (const guess of ['', 'made up', `${password} `, password.toUpperCase()])
        wrong += await refuses(() => later.unlock(guess), WrongPassword);
    check('other passwords don’t open it', wrong === 4 && !later.unlocked, wrong);
    await later.unlock(password);
    const read = await Promise.all([...sealed, added].map(bytes => later.open(bytes)));
    check('its password does, and everything is as it was', [...tricky, every].every((bytes, i) => same(bytes, read[i])), read.map(r => r.length));

    const text = new TextDecoder('latin1');
    const visible = JSON.stringify(vault) + text.decode(await vault.seal(new TextEncoder().encode('a secret text')));
    check('neither the password nor the content is to be seen', !visible.includes('made up') && !visible.includes('secret text'));
    const twice = [await vault.seal(every), await vault.seal(every)];
    check('the same thing never looks the same', !same(...twice));

    const damaged = added.slice();
    damaged[damaged.length - 100] ^= 1;
    check('a changed file is noticed', await refuses(() => later.open(damaged)));
    await later.changePassword('another one');
    const changed = new Vault(JSON.parse(JSON.stringify(later)));
    check('a changed password: only the new one opens it', await refuses(() => changed.unlock(password), WrongPassword));
    await changed.unlock('another one');
    check('and what was in it is still there', same(await changed.open(added), every));
    changed.lock();
    check('locked again, it can’t be read', await refuses(() => changed.open(added)));
    await changed.unlock('another one');
    const whileOpen = await changed.seal(every);
    changed.lock();
    const whileLocked = await changed.seal(every);
    check('locked, it has no key left in memory', !changed._sealing && !changed._keys.size);
    await changed.unlock('another one');
    check('and all of it can be read later', same(await changed.open(whileOpen), every) && same(await changed.open(whileLocked), every));

    // What is wrong is told apart from a wrong password.
    const broken = {...JSON.parse(JSON.stringify(vault))}, sealedKey = Object.keys(broken).find(key => key === 'secret') ?? 'secret';
    for (const value of [broken[sealedKey].slice(0, 20), GLib.base64_encode(new Uint8Array(64)), undefined]) {
        const why = await new Vault({...broken, [sealedKey]: value}).unlock(password).then(() => null, e => e);
        check('a damaged one says so', why instanceof DamagedVault, why);
    }
    const path = GLib.getenv('PATH');
    GLib.setenv('PATH', '/nowhere', true);
    const missing = await new Vault(broken).unlock(password).then(() => null, e => e);
    GLib.setenv('PATH', path, true);
    check('and without OpenSSL that is what it says', missing?.message.includes('OpenSSL') && !(missing instanceof WrongPassword), missing);
})().catch(e => check('no errors', false, `${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
System.exit(failed ? 1 : 0);
