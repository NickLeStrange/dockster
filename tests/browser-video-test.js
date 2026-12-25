// SPDX-License-Identifier: GPL-2.0-or-later
//
// Asking browsers for their video (dock/browserVideo.js), with what Firefox and Chromium told about their windows when
// asked for real. gjs -m tests/browser-video-test.js
import GLib from 'gi://GLib';
import System from 'system';

import {Assistive} from '../dockster@nicklestrange.github.io/dock/assistive.js';
import {BrowserVideo} from '../dockster@nicklestrange.github.io/dock/browserVideo.js';
import {isVideoTitle} from '../dockster@nicklestrange.github.io/shared/videoTitles.js';

const DOCUMENT = 95, BUTTON = 43, PANEL = 39, VIDEO = 107;
let bad = 0;
const check = (name, ok, detail = '') => {
    print(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -- ${detail}`}`);
    bad += ok ? 0 : 1;
};

/** A thing in a window: {role, name, id, class, at: [x, y, width, height], shows, press(), videos, inside: [things]}. */
class Pretended extends Assistive {
    constructor(...frames) {
        super();
        this.frames = frames;
    }

    call(object, _iface, method) {
        if (method === 'GetMatches')
            return Promise.resolve([object.videos ?? []]);
        if (method === 'GetChildren')
            return Promise.resolve([[{inside: this.frames}]]); // the apps
        return Promise.reject(new Error(method));
    }

    childrenOf = object => Promise.resolve(object.inside ?? []);
    roleOf = object => Promise.resolve(object.role ?? PANEL);
    nameOf = object => Promise.resolve(object.name ?? '');
    attributesOf = object => Promise.resolve({id: object.id, class: object.class});
    hasState = object => Promise.resolve(object.shows ?? true);
    placeOf = ({at: [x, y, width, height]}) => Promise.resolve({x, y, width, height});
    press = object => Promise.resolve(object.press());
}

const rect = (x, y, width, height) => ({x, y, width, height});
const pageOf = (title, frame, buffer) => ({get_title: () => title, get_frame_rect: () => frame, get_buffer_rect: () => buffer, get_monitor: () => 0});
const inPx = (box, {width, height}) => box && [box.x * width, box.y * height, box.width * width, box.height * height].map(Math.round).join();

async function firefox() {
    const pressed = [], window = pageOf('Film — Mozilla Firefox', rect(160, 13, 1280, 900), rect(134, -10, 1332, 952));
    const button = {role: BUTTON, id: 'picture-in-picture-button', class: 'urlbar-page-action', press: () => pressed.push('own')};
    const film = {at: [146, 288, 640, 360]}, small = {at: [30, 900, 90, 60]}, other = {at: [26, 108, 1200, 800]};
    const behind = {role: DOCUMENT, at: [26, 108, 1280, 815], shows: false, videos: [other]};
    const page = {role: DOCUMENT, at: [26, 108, 1280, 815], videos: [small, film], inside: [{id: 'picture-in-picture-button', press: () => pressed.push('page')}]};
    const frame = {name: 'Film — Mozilla Firefox', at: [26, 23, 1280, 900], inside: [{inside: [page, behind]}, {inside: [{inside: [button]}]}]};
    const bus = new Pretended({name: 'Another window'}, frame), video = new BrowserVideo(bus);
    check('Firefox’s own button is pressed, not one a page made up', await video.toggle(window) && pressed.join() === 'own', pressed);
    const found = await video.find(window), box = await found.place();
    check('the largest video of the tab in front is found, to the pixel', inPx(box, window.get_frame_rect()) === '120,265,640,360', inPx(box, window.get_frame_rect()));
    film.at = [146, 0, 640, 360];
    const cut = await found.place();
    check('scrolled half away, only what is on the page shows', inPx(cut, window.get_frame_rect()) === '120,85,640,252', inPx(cut, window.get_frame_rect()));
    page.shows = false;
    check('in another tab it is nowhere', await found.place() === null);
    button.id = 'other';
    check('without a button nothing is asked', !await video.toggle(window) && pressed.length === 1);
    check('nor of a window that isn’t told about', !await video.toggle(pageOf('Elsewhere')) && await video.find(pageOf('Elsewhere')) === null);
}

async function chromium(scale) {
    const pressed = [], window = pageOf('Film - Chromium', rect(16, 40, 780, 460), rect(0, 30, 812, 502));
    const action = (id, name) => ({role: BUTTON, class: 'MediaActionButton', id, press: () => pressed.push(name)});
    const item = (name, prefix) => ({name, class: 'MediaItemUIUpdatedView', inside: [{inside: [action('view_21', `${prefix}save`), action('view_10', `${prefix}out`)]},
        {inside: [{inside: [action('view_1', `${prefix}pause`)]}]}]});
    const film = {role: VIDEO, at: [136, 327, 640, 360].map(n => n * scale)}, page = {role: DOCUMENT, at: [16, 147, 780, 339].map(n => n * scale), videos: [film]};
    const frame = {name: 'Film - Audio playing - Chromium', at: [0, 0, 812, 502]}, panel = {class: 'MediaDialogView', inside: [item('Music', 'music '), item('Film', '')]};
    const button = {role: BUTTON, class: 'MediaToolbarButtonView', press: () => {
        pressed.push('panel');
        frame.inside = frame.inside.includes(panel) ? frame.inside.filter(thing => thing !== panel) : [...frame.inside, panel];
    }};
    frame.inside = [page, {inside: [button]}];
    globalThis.global = {display: {get_monitor_scale: () => scale}};
    const video = new BrowserVideo(new Pretended(frame));
    check(`Chromium’s panel is opened, this film taken out, and the panel closed (${scale})`, await video.toggle(window) && pressed.join() === 'panel,out,panel', pressed);
    const box = await (await video.find(window)).place();
    check('its page has the screen’s own px, its window hasn’t', inPx(box, window.get_frame_rect()) === '120,317,640,143', inPx(box, window.get_frame_rect()));
    pressed.length = 0;
    frame.inside.push(panel);
    await video.toggle(window);
    check('a panel that was open already stays so', pressed.join() === 'out' && frame.inside.includes(panel), pressed);
    panel.inside.pop();
    panel.inside.push(item('Radio', 'radio '));
    check('with nothing of this window in it, nothing is taken out', !await video.toggle(window) && pressed.length === 1, pressed);
}

for (const title of ['Picture-in-Picture', 'Picture in picture', 'Bild-im-Bild', 'Beeld-in-Beeld', 'Obraz w\u00a0obrazie', 'ピクチャーインピクチャー', 'Картинка в картинке'])
    check(`“${title}” is a browser’s video window`, isVideoTitle(title));
check('a page about it is not, nor one without a title', !isVideoTitle('Picture-in-picture - Wikipedia — Mozilla Firefox') && !isVideoTitle('') && !isVideoTitle(null));

const loop = GLib.MainLoop.new(null, false);
firefox().then(() => chromium(1)).then(() => chromium(1.5)).catch(e => check('no errors', false, `${e} ${e.stack}`)).finally(() => loop.quit());
loop.run();
System.exit(bad ? 1 : 0);
