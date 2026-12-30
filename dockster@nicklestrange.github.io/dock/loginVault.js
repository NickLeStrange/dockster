// SPDX-License-Identifier: GPL-2.0-or-later
//
// A vault (shared/vault.js) that the login password opens, also after the user got a new one. isSystemPassword is
// systemPassword.js's; the tests have their own.

import {_, N_} from '../shared/language.js';
import {DamagedVault, WrongPassword} from '../shared/vault.js';

export const NOT_YOURS = N_('That isn’t your login password.');

/**
 * Returns what is wrong, or null; 'changed' if this is the login password now, but wasn't when the vault was made;
 * 'damaged' if nothing opens it any more, so that all that is left is to start again.
 */
export async function openWithLogin(vault, password, isSystemPassword) {
    try {
        await vault.unlock(password);
        return null;
    } catch (e) {
        if (e instanceof DamagedVault)
            return await isSystemPassword(password) === false ? _(NOT_YOURS) : 'damaged';
        if (!(e instanceof WrongPassword))
            throw e;
        return await isSystemPassword(password) ? 'changed' : _(NOT_YOURS);
    }
}

/** With the login password there was before; then the one there is now opens it. Save the vault after that. */
export async function openWithOld(vault, old, password) {
    try {
        await vault.unlock(old);
    } catch (e) {
        if (e instanceof WrongPassword)
            return _('That isn’t the password you had before.');
        throw e;
    }
    await vault.changePassword(password);
    return null;
}
