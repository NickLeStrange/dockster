// SPDX-License-Identifier: GPL-2.0-or-later
//
// Is this the user's login password? GNOME's login service says, asked as the lock screen asks it.

import Gdm from 'gi://Gdm';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gdm.Client.prototype, 'open_reauthentication_channel');
Gio._promisify(Gdm.UserVerifierProxy.prototype, 'call_begin_verification_for_user');

const SERVICE = 'gdm-password';
const WAIT_S = 20;

/**
 * true or false; null if it can't be found out, as where people log in with something other than GNOME's login screen.
 */
export async function isSystemPassword(password) {
    const cancellable = new Gio.Cancellable();
    let verifier = null, timeout = 0;
    try {
        const user = GLib.get_user_name();
        verifier = await new Gdm.Client().open_reauthentication_channel(user, cancellable);
        const answer = new Promise(resolve => {
            timeout = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, WAIT_S, () => {
                timeout = 0;
                resolve(null);
                return GLib.SOURCE_REMOVE;
            });
            let asked = false;
            verifier.connectObject(
                'secret-info-query', (_v, service) => {
                    if (asked) { // again: the first answer was wrong
                        resolve(false);
                        return;
                    }
                    asked = true;
                    verifier.call_answer_query(service, password, cancellable, null);
                },
                'verification-complete', () => resolve(true),
                'conversation-stopped', () => resolve(asked ? false : null),
                'reset', () => resolve(asked ? false : null),
                'service-unavailable', () => resolve(null), cancellable);
        });
        await verifier.call_begin_verification_for_user(SERVICE, user, cancellable);
        return await answer;
    } catch (e) {
        console.warn(`dockster: can't check the login password: ${e.message}`);
        return null;
    } finally {
        if (timeout)
            GLib.Source.remove(timeout);
        verifier?.disconnectObject(cancellable);
        verifier?.call_cancel(null, null);
    }
}
