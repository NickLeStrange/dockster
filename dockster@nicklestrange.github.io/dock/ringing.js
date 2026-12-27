// SPDX-License-Identifier: GPL-2.0-or-later
//
// Something rings: a message that stays on the screen, also the locked one, with its sound, until the user stops it.

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {_} from '../shared/language.js';
import {SoundPlayer} from './soundPlayer.js';

/** A message without a sound. */
export function tell(title, body) {
    const source = new MessageTray.Source({title: _('Alarms'), iconName: 'alarm-symbolic'});
    Main.messageTray.add(source);
    source.addNotification(new MessageTray.Notification({
        source,
        title,
        body,
        privacyScope: MessageTray.PrivacyScope.SYSTEM,
    }));
}

export class Ringing {
    /** sound, usual, gradual: as in soundPlayer.js; seconds: how long, at most; actions: [[label, callback]] for its
     * buttons besides Stop; ended(alone): it has stopped, alone if nobody did */
    constructor({title, body, sound, usual, gradual, seconds, actions = [], ended}) {
        this._player = new SoundPlayer();
        this._player.play(sound, usual, gradual);
        const source = new MessageTray.Source({title: _('Alarms'), iconName: 'alarm-symbolic'});
        Main.messageTray.add(source);
        this.notification = new MessageTray.Notification({
            source,
            title,
            body,
            iconName: 'alarm-symbolic',
            urgency: MessageTray.Urgency.CRITICAL,
            privacyScope: MessageTray.PrivacyScope.SYSTEM,
        });
        this.notification.addAction(_('Stop'), () => {});
        actions.forEach(([label, callback]) => this.notification.addAction(label, callback));
        this.notification.connect('destroy', () => {
            this._finish();
            ended(Boolean(this._alone));
        });
        source.addNotification(this.notification);
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            this._timeoutId = 0;
            this._alone = true;
            this.stop();
            return GLib.SOURCE_REMOVE;
        });
    }

    get isPlaying() {
        return this._player.playing;
    }

    _finish() {
        this._player.stop();
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
        this.notification = null;
    }

    stop() {
        this.notification?.destroy();
    }
}
