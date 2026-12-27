// SPDX-License-Identifier: GPL-2.0-or-later
//
// The video on a browser's page, through what browsers tell assistive tools (assistive.js), for picture in picture
// (pip.js).
//
// A browser can take the video itself out of its page into a window of its own, but only it can do that. So its own
// button for it is pressed: in Firefox's address bar, or in the panel with what plays of Chromium and its kin. Where
// there is none, the browser still says where on the page the video is.

import GLib from 'gi://GLib';

const FIREFOX = 'picture-in-picture-button'; // the button's id
const CHROMIUM = 'MediaToolbarButtonView'; // these are the classes of what is in its windows
const PLAYING = 'MediaItemUIUpdatedView', ACTION = 'MediaActionButton';
const ACTIONS = ['view_10', 'view_11']; // Chromium's numbers for taking a video out, and putting it back
const VIDEO = 107; // Chromium's role for one; Firefox has none
const TRIES = 5, RETRY_MS = 120;
const SHOWING = 25; // of a state
const SMALLEST = 0.02; // of the window: less is no film to watch
const ALL = 1, ANY = 2; // of what is looked for
const MOST = 20; // videos on a page

const area = box => box.width * box.height;

/** What is in both. */
function common(a, b) {
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    return {
        x,
        y,
        width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
        height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
    };
}

export class BrowserVideo {
    constructor(assistive) {
        this._assistive = assistive;
    }

    // ---- In a window of its own ----

    /** Has the browser take the window's video out, or put it back. Returns whether it could be asked. */
    async toggle(window) {
        const bus = this._assistive, [known] = await bus.framesOf([window]);
        if (!known)
            return false;
        const [button] = await bus.retry(() =>
            this._named(known.frame, ({id, class: name}) => id === FIREFOX || name === CHROMIUM), TRIES, RETRY_MS);
        if (!button)
            return false;
        if ((await bus.attributesOf(button)).id === FIREFOX) {
            await bus.press(button);
            return true;
        }
        return this._toggleInPanel(known.frame, button, window);
    }

    _named(object, fits) {
        return this._assistive.find(object, async child => fits(await this._assistive.attributesOf(child)));
    }

    async _toggleInPanel(frame, button, window) {
        const bus = this._assistive;
        const items = () => this._named(frame, ({class: name}) => name === PLAYING);
        let playing = await items();
        const opened = !playing.length;
        if (opened) {
            await bus.press(button);
            playing = await bus.retry(items, TRIES, RETRY_MS);
        }
        const item = await this._itemOf(playing, window);
        const [action] = item ? await this._actionIn(item) : [];
        if (action)
            await bus.press(action);
        if (opened)
            await bus.press(button);
        return Boolean(action);
    }

    /** The panel has what plays in all of its windows. */
    async _itemOf(items, window) {
        const names = await Promise.all(items.map(item => this._assistive.nameOf(item)));
        const title = window.get_title() ?? '';
        return items.find((_item, i) => names[i] && title.includes(names[i])) ?? (items.length === 1 ? items[0] : null);
    }

    _actionIn(item) {
        return this._named(item, ({class: name, id}) => name === ACTION && ACTIONS.includes(id));
    }

    // ---- On its page ----

    /** The largest video that shows: {place()}, which tells where it is, in parts of the window's frame; null: none. */
    async find(window) {
        const bus = this._assistive, [known] = await bus.framesOf([window]);
        if (!known)
            return null;
        const pages = await bus.retry(() => bus.pagesIn(known.frame), TRIES, RETRY_MS);
        const videos = (await Promise.all(pages.map(async page => (await this._videosOn(page)).map(video => ({video,
            page}))))).flat();
        const roles = await Promise.all(videos.map(({video}) => bus.roleOf(video)));
        const makers = videos.map(({video, page}, i) =>
            () => this._placeOf(window, known.frame, page, video, roles[i] === VIDEO));
        const boxes = await Promise.all(makers.map(place => place()));
        const largest = Math.max(0, ...boxes.map(box => box ? area(box) : 0));
        return largest ? {place: makers[boxes.findIndex(box => box && area(box) === largest)]} : null;
    }

    /** The browser looks for them itself: at once, however long the page is. */
    async _videosOn(page) {
        const rule = [[0, 0], ALL, {tag: 'video'}, ANY, [0, 0, 0, 0], ALL, [], ALL, false];
        const [found] = await this._assistive.call(page, 'Collection', 'GetMatches',
            new GLib.Variant('((aiia{ss}iaiiasib)uib)', [rule, ALL, MOST, true])).catch(() => [[]]);
        return found;
    }

    /** null: it doesn't show now, such as after going to another tab. */
    async _placeOf(window, frame, page, video, inChromium) {
        const bus = this._assistive;
        const [all, paper, box, shows] = await Promise.all([bus.placeOf(frame), bus.placeOf(page), bus.placeOf(video),
            bus.hasState(page, SHOWING)]);
        if (!shows || !all.width || !all.height)
            return null;
        const seen = common(box, paper);
        const rect = window.get_frame_rect();
        const buffer = window.get_buffer_rect();
        // Firefox gives its window without the shadow, Chromium with it; and that has the screen's own px on its pages
        // only.
        const k = inChromium
            ? buffer.width / all.width / global.display.get_monitor_scale(window.get_monitor())
            : rect.width / all.width;
        const at = {
            x: (seen.x * k - (rect.x - buffer.x)) / rect.width,
            y: (seen.y * k - (rect.y - buffer.y)) / rect.height,
            width: seen.width * k / rect.width,
            height: seen.height * k / rect.height,
        };
        const part = common(at, {x: 0, y: 0, width: 1, height: 1});
        return area(part) < SMALLEST ? null : part;
    }
}
