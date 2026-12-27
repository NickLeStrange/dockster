// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "music" (extension.js): what is playing, on the dock and in what opens from it (testvideo.py plays).

import GLib from 'gi://GLib';

import {hand} from './desktop.js';
import {items} from './displays.js';

const asked = () => {
    try {
        return new TextDecoder().decode(GLib.file_get_contents('/tmp/video.log')[1]).trim().split('\n');
    } catch {
        return [];
    }
};

export async function musicChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, mouse = hand(sleep), {players} = dock.docks;
    const away = () => mouse.move(m.x + 1500, m.y + 80);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    await away();
    await waitFor(() => players.current?.playing, 9000);
    s.set_boolean('show-music', true);
    const widget = await waitFor(() => dock.widgetFor('show-music'), 3000);
    await sleep(900);
    await test._shot('music-dock');
    const wide = widget.image.width / widget.image.height;
    check('the dock shows what is playing: the cover, title and artist', wide > 3 && widget.labelText === 'The Sea – The Waves', `${wide} ${widget.labelText}`);
    s.set_string('music-shows', 'cover');
    await sleep(500);
    check('or only the cover', Math.abs(widget.image.width / widget.image.height - 1) < 0.1, `${widget.image.width} ${widget.image.height}`);
    s.reset('music-shows');
    s.set_string('position', 'left');
    await sleep(900);
    check('which is all there is room for at the side', Math.abs(widget.image.width / widget.image.height - 1) < 0.1, `${widget.image.width} ${widget.image.height}`);
    s.set_string('position', 'bottom');
    await sleep(900);

    await mouse.click(widget);
    const {bubble} = widget;
    await waitFor(() => bubble?.isOpen && bubble._now.text !== '', 3000);
    await sleep(500);
    await test._shot('music-open');
    check('a click opens the rest', bubble.isOpen && bubble.title.text === 'The Sea' && bubble.artist.text === 'The Waves – On the Shore' && bubble._length.text === '4:00' &&
        /^0:\d\d$/.test(bubble._now.text) && bubble._cover.child.gicon, `${bubble.title.text}; ${bubble.artist.text}; ${bubble._now.text} of ${bubble._length.text}`);
    const before = bubble.slider.value;
    await sleep(2300);
    check('it goes on as the song does', bubble.slider.value > before, `${before} ${bubble.slider.value}`);
    await mouse.click(bubble.play);
    await waitFor(() => !players.current.playing, 3000);
    check('it can be paused, and still shows', asked().includes('PlayPause') && widget.player?.title === 'The Sea' && bubble.play.accessible_name === 'Play');
    await mouse.click(bubble.play);
    const [x, y] = bubble.slider.get_transformed_position(), [w, h] = bubble.slider.get_transformed_size();
    await mouse.move(x + w / 2, y + h / 2);
    await mouse.button('PRESSED');
    await mouse.move(x + w * 0.75, y + h / 2);
    await mouse.button('RELEASED');
    await sleep(1400);
    const seek = asked().findLast(line => line.startsWith('SetPosition'));
    check('the slider takes it elsewhere', seek && Math.abs(Number(seek.split(' ').at(-1)) / 240e6 - 0.75) < 0.06 && bubble.slider.value > 0.65, `${seek}; ${bubble.slider.value}`);
    await mouse.click(bubble.next);
    await waitFor(() => bubble.title.text === 'The Shore', 3000);
    check('and there is a next song, but none before the first', asked().includes('Next') && bubble.title.text === 'The Shore' && widget.labelText.startsWith('The Shore') &&
        !bubble.previous.reactive);
    await mouse.click(widget);
    await waitFor(() => !bubble.isOpen, 2000);
    check('closed, it asks for nothing more', !bubble.isOpen && !bubble._timeoutId);
    const menu = widget.openMenu();
    await sleep(300);
    const labels = items(menu).map(i => i.label?.text).filter(Boolean);
    menu.close(false);
    check('its menu can do the same', labels.includes('Pause') && labels.includes('Next Song'), labels);

    // Nothing plays any more.
    players.all.forEach(player => (player.playing || player.paused) && GLib.spawn_command_line_async('pkill -f testvideo.py'));
    await waitFor(() => !players.current, 5000);
    await sleep(600);
    await test._shot('music-none');
    check('with nothing playing there is a note', widget.labelText === 'Nothing is playing' && Math.abs(widget.image.width / widget.image.height - 1) < 0.1, widget.labelText);
    await mouse.click(widget);
    await sleep(500);
    check('and it says how to use it', bubble._none.visible && !bubble.title.visible);
    widget.bubble.close(false);
}
