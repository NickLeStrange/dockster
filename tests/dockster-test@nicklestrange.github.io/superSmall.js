// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-small" (extension.js): with small icons on an ordinary screen, what is written on the dock in each
// super theme is still large enough to read.

const LEAST = 10; // px high, the letters with the room they have above and below
const WIDGETS = ['start-menu', 'cpu', 'memory', 'gpu', 'network', 'music', 'notifications', 'digital-clock', 'calendar'];
const SONG = {title: 'A Song with a Rather Long Name', artist: 'The Test Players', cover: '', playing: true};

/** All that is written in it, whatever state it is for. */
const texts = layers => layers.flatMap(layer => layer.kind === 'text' ? [layer] : texts(layer.layers ?? []));

export async function superSmallChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks} = dock;
    const find = key => dock.widgets.find(widget => widget.key === `show-${key}`);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('taskbar', true);
    s.set_int('icon-size', 32);
    s.set_string('music-shows', 'cover-title');
    WIDGETS.forEach(key => s.set_boolean(`show-${key}`, true));
    await waitFor(() => WIDGETS.every(find), 5000);
    Object.defineProperty(find('music'), 'player', {get: () => SONG});
    s.set_boolean('super-themes', true);
    for (const name of ['gravelight', 'teahouse', 'lagoon', 'moongarden']) {
        s.set_string('super-theme', name);
        const {skin} = dock;
        await waitFor(() => skin.name === name && !docks.superLoading.has(dock) && dock.autohide.shown, 20000);
        find('music').refresh();
        await sleep(900);
        const ends = [...skin._ends.values()].flatMap(end => end._holder.get_children());
        ends.forEach(look => look.setState('numbers', true));
        const jobs = [...skin._slots.values()].map(slot => slot._key).filter(Boolean).map(key => JSON.parse(key));
        const written = jobs.flatMap(job => texts(skin.pictures.get(job).layers))
            .filter(({field}) => field !== 'count'); // (badges are drawn otherwise)
        const small = written.filter(({size, h}) => Math.max(size, Math.min(11, h)) < LEAST);
        check(`${name}: all that is written is large enough`, written.length > 2 && !small.length,
            small.map(({field, size, h}) => `${field} ${size.toFixed(1)} in ${h.toFixed(1)}`).join());
        await sleep(300);
        await test._shot(`small-${name}`);
        ends.forEach(look => look.setState('numbers', false));
    }
}
