// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is playing, in one of its looks (shared/musicLooks.js): the drawing, the cover, and the sound as it goes on.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {cssColour, parseColour} from '../shared/colours.js';
import {drawSound, isBehind, WIDE, withSound} from '../shared/musicLooks.js';
import {ownId} from '../shared/ownLooks.js';
import {drawPart, Pen} from '../shared/pen.js';
import {sampleLevels} from '../shared/soundLooks.js';
import {silence} from '../shared/spectrum.js';
import {Cover} from './cover.js';
import {Face} from './face.js';
import {LookPicture} from './lookPicture.js';

/** For one the user made, which says nothing of the sound: at the foot of it, beside the cover if there is room. */
function soundBeside(p, d, ink) {
    const [x, y, size] = this.cover, left = p.width > WIDE / 2 ? x + size + 0.1 : x + 0.05;
    drawSound(p, d, [left, 0.68, Math.max(0.3, p.width - left - 0.12), 0.24], ink, [x, y, size]);
}

/** How strong the sound is now; without leave to listen, an example that stands still. */
export function levelsNow({listening, lookClock, players: {current}}) {
    if (!listening.wanted)
        return sampleLevels();
    return (lookClock.time ? listening.levelsOf(current) : null) ?? silence();
}

/** draw(cr, w, h, levels): how strong the sound is now; again and again while it plays and can be seen. */
export function soundFace(docks, width, height, draw) {
    const {lookClock: clock, players: {current}} = docks;
    const face = new Face(width, height, (cr, w, h) => draw(cr, w, h, levelsNow(docks)));
    if (current?.playing && docks.listening.wanted)
        clock.follow(face, () => face.queue_repaint(), {always: true, isSteady: true});
    return face;
}

/** What a look shows, but for the sound itself: only whether there is room to be left for it. */
export function songData(docks, title, artist = '') {
    const {listening, players: {current}, settings} = docks;
    return {
        title,
        artist,
        playing: Boolean(current?.playing),
        levels: listening.wanted ? silence() : null,
        sound: settings.get_string('music-sound-look'),
    };
}

/** The cover as a label on a record turns with it. */
function onRecord(cover, clock, seconds) {
    cover.set_pivot_point(0.5, 0.5);
    clock.follow(cover, () => (cover.rotation_angle_z = clock.time / seconds % 1 * 360));
    return new St.Bin({child: cover, x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.START});
}

/** size: how high; width: for that; data: from songData(); ink: of what is straight on the dock; clock: if it moves */
export function musicPicture(docks, size, width, {look: chosen, name, data: song, ink, clock}) {
    const data = withSound(chosen, song);
    const isOwn = Boolean(ownId(name));
    const player = docks.players.current;
    const colour = parseColour(chosen.colour ?? '') ?? ink;
    const look = isOwn ? {...chosen, cover: chosen.icon, sound: soundBeside} : chosen;
    const aspect = isOwn ? look.aspect : width, moves = player?.playing ? clock : null;
    const makeCover = px => {
        const cover = new Cover(player, px, look.isRound ? 0.5 : 0.1);
        return moves && look.spins ? onRecord(cover, moves, look.spins) : cover;
    };
    const picture = new LookPicture(size, look, {
        data: () => data,
        ink,
        aspect,
        width,
        clock: moves,
        icons: [{make: makeCover, place: look.cover}],
    });
    picture.style = `color: ${cssColour(colour)};`; // of the note
    if (data.levels) {
        const shape = {...look, aspect};
        const face = soundFace(docks, size * width, size, (cr, w, h, levels) =>
            drawPart(new Pen(cr, w, h, aspect, moves?.time ?? 0), shape, {...data, levels}, ink, 'sound'));
        picture.insert_child_at_index(face, isBehind(data) ? 1 : 2);
    }
    return picture;
}
