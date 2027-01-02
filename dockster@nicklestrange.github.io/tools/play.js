#!@GJS@ -m
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Plays a music file again and again until it is stopped: the sound of an alarm. GNOME Shell itself can only play some
// kinds of files, and nothing as long as a song. Run by dock/soundPlayer.js; it ends with the shell.
//   gjs -m play.js URI [gradual]     gradual: from soft to full in a minute

import GLib from 'gi://GLib';
import GioUnix from 'gi://GioUnix?version=2.0';
import Gst from 'gi://Gst?version=1.0';
import System from 'system';

const RISE_MS = 60000, STEP_MS = 250;
const SOFTEST = 0.3; // as the ear hears it, of full

const [uri, how] = ARGV;
const loop = new GLib.MainLoop(null, false);
let code = 0;
Gst.init(null);
const player = Gst.ElementFactory.make('playbin', null);
Gst.util_set_object_arg(player, 'flags', 'audio+soft-volume'); // no pictures of an album
player.uri = uri;
player.volume = how === 'gradual' ? SOFTEST ** 3 : 1;

const bus = player.get_bus();
bus.add_signal_watch();
bus.connect('message::eos', () => player.seek_simple(Gst.Format.TIME, Gst.SeekFlags.FLUSH | Gst.SeekFlags.KEY_UNIT, 0));
bus.connect('message::error', (_bus, message) => {
    printerr(message.parse_error()[0].message);
    code = 1;
    loop.quit();
});
if (how === 'gradual') {
    const start = GLib.get_monotonic_time();
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, STEP_MS, () => {
        const part = Math.min(1, (GLib.get_monotonic_time() - start) / 1000 / RISE_MS);
        player.volume = (SOFTEST + (1 - SOFTEST) * part) ** 3;
        return part < 1;
    });
}
// The other end of this closes when the shell stops, whatever the reason.
new GioUnix.InputStream({fd: 0}).read_bytes_async(1, GLib.PRIORITY_DEFAULT, null, () => loop.quit());
player.set_state(Gst.State.PLAYING);
loop.run();
player.set_state(Gst.State.NULL);
System.exit(code);
