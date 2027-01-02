// SPDX-License-Identifier: GPL-2.0-or-later
//
// The parts "super-zoom" and "super-stretch" (extension.js): icons of a super theme grow under the pointer, with its
// tall ends going along at their own size; and its dock becomes a taskbar while a window is maximised.

import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const WIDGETS = ['start-menu', 'cpu', 'memory', 'digital-clock'];
const near = (a, b, most = 1) => Math.abs(a - b) <= most;

/** What both parts need: the dock in a theme, and what they ask of it. */
async function begin(test, dock, win, {sleep, waitFor}) {
    const s = dock.settings, {docks, skin} = dock, {monitor: m} = dock, mouse = hand(sleep);
    St.Settings.get().uninhibit_animations();
    const noOverview = async () => {
        if (Main.overview.visible) {
            Main.overview.hide();
            await waitFor(() => !Main.overview.visible, 5000);
        }
    };
    Main.overview.show = () => {}; // (it comes by itself as the test begins, and a dock doesn’t stretch there)
    win.unmaximize();
    win.move_resize_frame(true, m.x + 300, m.y + 80, 700, 400);
    await noOverview();
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', true);
    WIDGETS.forEach(key => s.set_boolean(`show-${key}`, true));
    s.set_boolean('super-themes', true);
    const wear = async name => {
        s.set_string('super-theme', name);
        await sleep(300);
        await waitFor(() => skin.on && skin.name === name && !docks.superLoading.has(dock) && dock.autohide.shown &&
            !skin.pictures.isBusy, 30000);
        await noOverview();
        await sleep(700);
    };
    const away = async () => {
        await mouse.move(m.x + 700, m.y + 200);
        await waitFor(() => !dock.zoom.running && !dock.zoom.strength, 2000);
    };
    const pointAt = async actor => {
        const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
        await mouse.move(x + w / 2, y + h / 2);
        await sleep(100);
        await waitFor(() => !dock.zoom.running && dock.zoom.strength === 1, 2000);
    };
    const boxOf = actor => {
        const [x] = actor.get_transformed_position(), [w] = actor.get_transformed_size();
        return [x, x + w];
    };
    const layers = () => dock.get_parent().get_children().filter(one => one.name?.startsWith('docksterSuper')).length;
    return {s, skin, m, wear, away, pointAt, boxOf, noOverview, layers,
        slots: () => dock.zoomItems.filter(item => item.slot), ends: () => [...skin._ends.values()]};
}

export async function superZoomChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args);
    const {s, skin, wear, away, pointAt, boxOf, slots, ends} = await begin(test, dock, win, {sleep, waitFor});
    for (const name of ['gravelight', 'lagoon', 'moongarden', 'teahouse']) {
        await wear(name);
        const atRest = ends().map(boxOf), firstAtRest = boxOf(slots()[0]), lastAtRest = boxOf(slots().at(-1));
        for (const [where, item] of [['first', slots()[0]], ['middle', slots()[2]], ['last', slots().at(-1)]]) {
            await away();
            await pointAt(item);
            const [left, right] = skin._spread, now = ends().map(boxOf);
            check(`${name}, ${where}: what is pointed at grows, as sharp as before`,
                item.scale_x > 1.3 && item.slot._large.length > 0 && item.slot._large.every(look => look.visible),
                `${item.scale_x}`);
            check(`${name}, ${where}: the ends keep their size, and go along with the bar`,
                ends().every(end => end.scale_x === (end.visible ? 1 : end.scale_x)) &&
                (!skin._reach.left.in || near(now[0][0], atRest[0][0] - left) && near(now[1][0], atRest[1][0] + right)),
                `${JSON.stringify(now)} ${left} ${right}`);
            const [first, last] = [boxOf(slots()[0]), boxOf(slots().at(-1))];
            check(`${name}, ${where}: nothing slides under them`,
                first[0] >= firstAtRest[0] - left - 2 && last[1] <= lastAtRest[1] + right + 2,
                `${first} ${last} ${firstAtRest} ${lastAtRest} ${left} ${right}`);
            const lines = dock.items.separators.filter(line => line.visible);
            const high = line => line.get_transformed_size()[1];
            check(`${name}, ${where}: separators keep their size`, lines.length > 0 &&
                lines.every(line => line.scale_x === 1 && line.scale_y === 1 && near(high(line), line.height, 0.1)),
                lines.map(high).join());
            check(`${name}, ${where}: the bar is drawn out`, skin._barZoom._effect.enabled && left + right > 20);
            await test._shot(`zoom-${name}-${where}`);
        }
        await away();
        check(`${name}: all is as it was`, JSON.stringify(ends().map(boxOf)) === JSON.stringify(atRest) &&
            !skin._barZoom._effect.enabled && slots().every(item => item.scale_x === 1 &&
            item.slot._large.every(look => !look.visible)));
    }
    s.set_boolean('icon-zoom', false);
    await sleep(600);
    await pointAt(slots()[0]).catch(() => {});
    check('switched off, nothing grows', slots()[0].scale_x === 1 && skin._spread.every(px => px === 0));
    s.set_boolean('icon-zoom', true);
    s.set_boolean('taskbar', true);
    await wear('gravelight');
    const before = ends().map(boxOf);
    await pointAt(slots()[1]);
    check('on a taskbar icons grow, and tall ends stay where they are', slots()[1].scale_x > 1.3 &&
        JSON.stringify(ends().map(boxOf)) === JSON.stringify(before) && !skin._barZoom._effect.enabled);
    await test._shot('zoom-taskbar');
    await pointAt(ends()[0]).catch(() => {});
    check('a tall end doesn’t grow', ends()[0].scale_x === 1);
    await away();
    s.set_boolean('taskbar', false);
}

/** Each reflection on the bar: whether it begins where its item stands, as wide as that is now. */
function mirrored(dock) {
    return [...dock.skin._reflections._copies].filter(([, {copy}]) => copy.visible).map(([item, {copy, line}]) => {
        const [x, y] = item.get_transformed_position(), [width] = item.frame.get_transformed_size();
        const [left, top] = copy.get_transformed_position(), [wide] = copy.get_transformed_size();
        const inY = item.frame.get_allocation_box().y1;
        // (upside down: where the copy has its top is the lowest place of it)
        const foot = y + line * item.scale_y, mirror = top - (line - inY) * item.scale_y;
        return {item, isRight: near(wide, width, 2) && near(foot, mirror, 2) &&
            near(left, x + item.frame.get_allocation_box().x1 * item.scale_x, 2), said: [foot, mirror, left, x].join()};
    });
}

async function reflectionChecks(test, dock, {sleep}) {
    const check = (...args) => test._check(...args), wrong = () => mirrored(dock).filter(one => !one.isRight);
    const {skin} = dock;
    check('every icon and widget is mirrored, and no separator', skin._reflections.visible &&
        skin._reflections._copies.size === skin._slots.size && skin._slots.size > 2, `${skin._reflections._copies.size}`);
    check('each right below where it stands', !wrong().length, wrong().map(one => one.said).join(' | '));
    const [item] = [...skin._slots.keys()];
    item.setZoom(1.5);
    item.translation_x = -9;
    await sleep(100);
    check('a reflection grows and moves with its icon', !wrong().length, wrong().map(one => one.said).join(' | '));
    item.setZoom(1);
    item.translation_x = 0;
    const hasGhost = () => [...skin._reflections._copies].some(([one, {copy}]) => copy.visible !== one.mapped);
    const [icon] = dock.icons, at = icon.get_parent().get_children().indexOf(icon), home = icon.get_parent();
    home.remove_child(icon); // as those that go under "More apps" do
    const isLeft = !icon.mapped && skin._reflections._copies.get(icon)?.copy.visible;
    await sleep(300);
    check('what left the dock has none', !isLeft && !hasGhost());
    home.insert_child_at_index(icon, at);
    skin.sync(); // (so does what puts it back)
    await sleep(600);
    check('and it has one again when it is back', !hasGhost() && !wrong().length &&
        skin._reflections._copies.get(icon)?.copy.visible, wrong().map(one => one.said).join(' | '));
}

/** A theme whose bar is glass has the blur behind it, in the shape of its bar; others don’t. */
async function glassChecks(test, dock, win, {wear, isBar, isDock, waitFor, sleep}) {
    const check = (...args) => test._check(...args), {backdrop} = dock.look, {skin} = dock;
    const folder = `${GLib.get_user_data_dir()}/dockster/super-themes`, file = `${folder}/glass-test.xml`;
    check('a solid bar has no blur behind it', !backdrop.visible && skin.glass === null);
    GLib.mkdir_with_parents(folder, 0o700);
    GLib.file_set_contents(file, `<supertheme name="Glass Test"><dock height="120" glass="20">
        <fill w="w" h="h" round="20" fill="#3060a080 #10204040"/></dock>
        <slot for="*"><icon inset="12"/></slot><slot for="widget"><symbol inset="12"/></slot></supertheme>`);
    await wear('glass-test');
    const same = () => {
        const [x, y] = backdrop.get_transformed_position(), rect = dock.placement.shownRect();
        return near(x, rect.x) && near(y, rect.y) && near(backdrop.width, rect.width) && near(backdrop.height, rect.height);
    };
    const now = () => [backdrop.x, backdrop.y, backdrop.width, backdrop.height, JSON.stringify(dock.placement.shownRect()),
        skin.glass].join();
    check('glass has it, just where the bar is', backdrop.visible && same(), now());
    check('with its corners', skin.glass > 5 && skin.glass < 40 && dock.look._glass === skin.glass, now());
    await test._shot('glass-dock');
    win.maximize();
    await waitFor(isBar, 4000);
    await sleep(300);
    check('stretched, it is square and as long as the bar', skin.glass === 0 && dock.look._glass === 0 && same(), now());
    win.unmaximize();
    await waitFor(isDock, 4000);
    await sleep(300);
    check('and a dock of glass again', skin.glass > 5 && same(), now());
    await wear('sea-glass');
    const bar = dock.placement.shownRect(), {unit} = skin;
    check('behind a shelf it is only where the shelf is', backdrop.visible && near(backdrop.y, bar.y + 66 * unit, 2) &&
        near(backdrop.y + backdrop.height, bar.y + bar.height, 2) && near(backdrop.x, bar.x + 28 * unit, 2) &&
        near(backdrop.width, bar.width - 56 * unit, 3), now());
    await reflectionChecks(test, dock, {sleep});
    win.maximize();
    await waitFor(isBar, 4000);
    await sleep(300);
    const long = dock.placement.shownRect();
    check('also when it is stretched, from edge to edge', backdrop.visible && near(backdrop.y, long.y + 66 * unit, 2) &&
        near(backdrop.y + backdrop.height, long.y + long.height, 2) && near(backdrop.x, long.x) &&
        near(backdrop.width, long.width), now());
    check('with its reflections', dock.skin._reflections?.visible && mirrored(dock).every(one => one.isRight));
    win.unmaximize();
    await waitFor(isDock, 4000);
    await wear('gravelight');
    check('a theme without reflections has none', !dock.skin._reflections);
    GLib.unlink(file);
}

export async function superStretchChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args);
    const {s, skin, m, wear, away, pointAt, boxOf, slots, ends, layers} =
        await begin(test, dock, win, {sleep, waitFor});
    const isBar = () => dock.placement.taskbarProgress === 1 && !skin._old && !skin._isMoving;
    const isDock = () => dock.placement.taskbarProgress === 0 && !skin._old && !skin._isMoving;
    for (const name of ['gravelight', 'lagoon', 'moongarden', 'teahouse']) {
        await wear(name);
        const wasAt = boxOf(dock), {docks} = dock;
        let hid = '';
        const watch = setInterval(() => (hid ||= docks.superLoading.has(dock) ? 'loading'
            : skin._bar ? '' : `no bar for a ${skin.layout} of ${dock.placement.shownRect().width} px`), 20);
        const pictures = new Map(slots().filter(item => !skin.theme.differsByLayout(skin._elementFor(item)))
            .map(item => [item, item.slot._looks[0]])), sizes = [];
        const sized = win.connect('size-changed', () => sizes.push(win.get_frame_rect().height));
        win.maximize();
        await waitFor(isBar, 4000);
        await sleep(300);
        win.disconnect(sized);
        check(`${name}: the window got its size once`, new Set(sizes).size === 1, sizes.join());
        check(`${name}: what looks the same there wasn’t made again`, pictures.size > 0 &&
            [...pictures].every(([item, look]) => item.slot._looks[0] === look), `${pictures.size}`);
        const [left, right] = ends().map(boxOf);
        check(`${name}: with a maximised window, it goes from edge to edge`, skin.layout === 'taskbar' &&
            near(boxOf(dock)[0], m.x) && near(boxOf(dock)[1], m.x + m.width), `${boxOf(dock)}`);
        check(`${name}: with its ends in the corners of the screen, all on it`, near(left[0], m.x, 2) &&
            near(right[1], m.x + m.width, 2), `${left} ${right}`);
        const inside = [boxOf(slots()[0])[0], boxOf(slots().at(-1))[1]];
        check(`${name}: and its icons in the middle`, near(inside[0] - m.x, m.x + m.width - inside[1], 12) &&
            inside[0] > left[1], `${inside}`);
        check(`${name}: one bar is left`, layers() === 2, `${layers()}`);
        await test._shot(`stretch-${name}`);
        await pointAt(slots()[1]);
        check(`${name}: icons grow there too, and the ends stay`, slots()[1].scale_x > 1.3 &&
            JSON.stringify(ends().map(boxOf)) === JSON.stringify([left, right]),
            `${ends().map(boxOf)} ${Main.overview.visible} ${win.is_maximized()}`);
        if (skin._smallest('left') < 1) {
            const end = ends()[0], small = boxOf(end), {scale_x: usual} = end;
            await pointAt(end);
            const large = boxOf(end);
            check(`${name}: an end that made room grows as icons do`, end.scale_x > usual * 1.3 &&
                large[0] >= m.x - 1 && large[1] > small[1] && end._large?.every(look => look.visible) !== false,
                `${usual} ${end.scale_x} ${large}`);
            await test._shot(`stretch-${name}-end`);
            await away();
            check(`${name}: and is small again after that`, near(end.scale_x, usual, 0.001) &&
                near(boxOf(end)[0], small[0]), `${end.scale_x} ${boxOf(end)}`);
        }
        await away();
        win.unmaximize();
        await waitFor(isDock, 4000);
        await sleep(300);
        clearInterval(watch);
        check(`${name}: it is a dock again`, skin.layout === 'dock' && near(boxOf(dock)[0], wasAt[0], 2) &&
            near(boxOf(dock)[1], wasAt[1], 2) && layers() === 2, `${boxOf(dock)} ${wasAt} ${layers()}`);
        check(`${name}: and was there all the time`, !hid, hid);
    }
    await glassChecks(test, dock, win, {wear, isBar, isDock, waitFor, sleep});
    // Turned round on its way, again and again
    for (let i = 0; i < 9; i++) {
        if (i % 2)
            win.unmaximize();
        else
            win.maximize();
        await sleep(60 + 45 * i);
    }
    await waitFor(isBar, 4000);
    check('turned round on its way, it ends as it should', isBar() && layers() === 2 && skin.layout === 'taskbar');
    await wear('lagoon');
    check('another theme, while it is stretched', isBar() && skin.layout === 'taskbar' && layers() === 2 && skin._bar);
    s.set_boolean('super-themes', false);
    await sleep(900);
    check('without a theme, the dock itself is stretched', layers() === 0 && dock.placement.taskbarProgress === 1);
    s.set_boolean('super-themes', true);
    await wear('gravelight');
    await waitFor(isBar, 4000);
    check('and with one again', skin.layout === 'taskbar' && layers() === 2);
    s.set_boolean('stretch', false);
    await waitFor(isDock, 4000);
    check('switched off, it is a dock whatever windows do', isDock() && skin.layout === 'dock' && layers() === 2);
    s.set_boolean('stretch', true);
    await waitFor(isBar, 4000);
    check('and switched on, a bar', isBar());
    s.set_boolean('taskbar', true);
    await wear('gravelight');
    win.unmaximize();
    await sleep(900);
    check('a taskbar stays one', skin.layout === 'taskbar' && near(boxOf(dock)[1], m.x + m.width) && layers() === 2);
    s.set_boolean('taskbar', false);
    await wear('gravelight');
    check('and can be a dock after that', isDock() && skin.layout === 'dock' && layers() === 2,
        `${skin.layout} ${layers()} ${dock.placement.taskbarProgress}`);
}
