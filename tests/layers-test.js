// SPDX-License-Identifier: GPL-2.0-or-later
//
// Drawings as layers: what can be drawn, and moving, resizing, bending and undoing. gjs -m tests/layers-test.js
import Cairo from 'cairo';
import Gio from 'gi://Gio';
import System from 'system';

const dir = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_child('dockster@nicklestrange.github.io').get_uri();
const {Layers, has} = await import(`${dir}/shared/layers.js`), {ARROWS, DASHES, FILLS, KINDS} = await import(`${dir}/shared/drawingTools.js`);
const {bendTo, courseOf, draw, extent, touches} = await import(`${dir}/shared/drawings.js`);
let failed = 0, changes = 0;
function check(name, ok, detail = '') {
    failed += !ok;
    print(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -- ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}
const near = (a, b, by = 0.6) => a.every((v, i) => Math.abs(v - b[i]) <= by);
const layers = new Layers(() => changes++);
const drag = (kind, ...points) => {
    if (kind)
        layers.setKind(kind);
    const hold = layers.begin(points[0], 4);
    points.slice(1).forEach(point => layers.go(point));
    layers.end();
    return hold;
};

// ---- Each kind can be drawn, is within its extent, and is found again ----
const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, 200, 200), cr = new Cairo.Context(surface);
const base = {colour: [1, 0, 0], width: 5, points: [[40, 120], [160, 60]], text: 'Hi'};
const all = [...KINDS.filter(([kind]) => !['select', 'eraser', 'arrow'].includes(kind)).map(([kind]) => ({...base, kind})), ...ARROWS.map(([style]) => ({...base, kind: 'arrow', style})),
    ...DASHES.map(([dash]) => ({...base, kind: 'line', dash})), ...FILLS.map(([fill]) => ({...base, kind: 'star', fill}))];
const bad = [];
for (const drawing of all) {
    draw(cr, drawing);
    const [l, t, r, b] = extent(cr, drawing), name = `${drawing.kind} ${drawing.style ?? drawing.dash ?? drawing.fill ?? ''}`;
    if (![l, t, r, b].every(Number.isFinite) || r <= l || b <= t || l < 0 || r > 230 || cr.status?.() > 0)
        bad.push([name, l, t, r, b]);
    const at = {text: [45, 112], emoji: [100, 90]}[drawing.kind] ?? (drawing.style === 'curved' ? courseOf(drawing).middle : ['rectangle', 'rounded'].includes(drawing.kind) ? [100, 60]
        : drawing.kind === 'triangle' ? [100, 120] : drawing.kind === 'oval' ? [100, 60] : drawing.kind === 'star' ? [100, 60] : [100, 90]);
    if (!touches(cr, drawing, at, 4) || touches(cr, drawing, [190, 190], 4))
        bad.push([name, 'touches']);
}
check('every tool, arrow and style draws, and is found where it is', !bad.length, bad);
cr.setDash([], 0);
check('thicker is never smaller, for every arrow', ARROWS.every(([style]) => {
    const size = width => (([l, t, r, b]) => (r - l) * (b - t))(extent(cr, {...base, kind: 'arrow', style, width}));
    return size(20) >= size(3);
}), ARROWS.map(([style]) => [3, 20].map(width => extent(cr, {...base, kind: 'arrow', style, width}))));
check('the smallest ones do no harm', ARROWS.every(([style]) => extent(cr, {...base, kind: 'arrow', style, points: [[5, 5], [5, 5]]}).every(Number.isFinite)));
check('filled, a click within counts', touches(cr, {...base, kind: 'oval', fill: 'tint'}, [100, 90], 1) && !touches(cr, {...base, kind: 'oval'}, [100, 90], 1));

// ---- Drawing, choosing, moving ----
layers.setLook({colour: [1, 0, 0]});
drag('rectangle', [20, 20], [60, 50], [100, 80]);
check('a shape is chosen once drawn, with eight handles', layers.selected?.kind === 'rectangle' && layers.handles.length === 8, layers.handles);
check('on its line it moves, whatever the tool', drag(null, [35, 20], [45, 30]) === 'move' && near(layers.items[0].points.flat(), [30, 30, 110, 90]), layers.items[0].points);
check('within it, another can be drawn', drag('arrow', [50, 50], [90, 70]) === 'draw' && layers.items.length === 2);
check('an arrow is held by its ends and its middle', layers.handles.map(h => h.end).join() === 'a,b,middle');
drag(null, [90, 70], [150, 50]);
check('its end goes elsewhere', near(layers.selected.points.flat(), [50, 50, 150, 50]), layers.selected.points);
drag(null, [100, 50], [100, 80]);
check('and its middle bends it', near(courseOf(layers.selected).middle, [100, 80]) && near([bendTo(layers.selected, [100, 50.5])], [0], 0.001), layers.selected);
layers.setKind('select');
check('Select takes the one in front, also from within an outline', drag(null, [60, 85], [60, 85]) === 'move' && layers.selected.kind === 'rectangle' && layers.items.length === 2);
drag(null, [110, 90], [130, 100]);
check('a corner makes it larger', near(layers.selected.points.flat(), [30, 30, 130, 100]), layers.selected.points);
drag(null, [130, 65], [20, 65]);
check('a side can go past the other', near(layers.selected.points.flat(), [30, 30, 20, 100]), layers.selected.points);
layers.undo();
check('undone in one step', near(layers.selected.points.flat(), [30, 30, 130, 100]));
check('beside everything nothing is chosen', drag(null, [190, 190], [191, 191]) === 'none' && !layers.selected);

// ---- Looks ----
layers.select(layers.items[0].id);
const state = layers.state;
[6, 7, 8, 9].forEach(width => layers.setLook({width}));
layers.setLook({dash: 'dashed'});
layers.setLook({fill: 'tint'});
layers.setLook({style: 'block'});
check('another look goes to the chosen one, as far as it has it', layers.selected.width === 9 && layers.selected.dash === 'dashed' && layers.selected.fill === 'tint' && layers.selected.style !== 'block', layers.selected);
layers.undo(), layers.undo(), layers.undo();
check('dragging the slider is undone at once', layers.selected.width === 5 && layers.state === state, layers.selected.width);
layers.redo();
check('and done again', layers.selected.width === 9);
check('which tools have what', has('style', 'arrow') && !has('style', 'line') && has('fill', 'star') && !has('fill', 'pen') && !has('width', 'emoji') && !has('colour', 'eraser'));
layers.unit = 2;
layers.select(layers.items[0].id);
check('thickness is as on the screen', layers.look.width === 4.5, `${layers.look.width}`);
layers.unit = 1;

// ---- Text and emoji ----
layers.setKind('text');
check('for text it asks', layers.begin([20, 180], 4) === 'text');
layers.end();
layers.addText([20, 180], 'Hello');
const [l, t, r, b] = layers.extentOf(layers.selected);
drag(null, [r, t], [l + (r - l) * 2, b - (b - t) * 2]);
const grown = layers.extentOf(layers.selected);
check('text is scaled by a corner, and the one across stays', Math.abs((grown[3] - grown[1]) / (b - t) - 2) < 0.15 && near([grown[0], grown[3]], [l, b], 2), [[l, t, r, b], grown]);
layers.setText(layers.selected, 'Hello there');
check('and can say something else', layers.selected.text === 'Hello there');
layers.addEmoji([100, 100], '😀', 40);
check('an emoji is chosen, to be moved', layers.kind === 'select' && layers.handles.length === 4 && near(layers.selected.points.flat(), [80, 80, 120, 120]));
drag(null, [120, 120], [160, 140]);
const [[x0, y0], [x1, y1]] = layers.selected.points;
check('scaled, it keeps its proportions', near([x0, y0], [80, 80]) && Math.abs(x1 - y1) < 0.01 && x1 > 140 && x1 < 160, layers.selected.points);
drag(null, [x1, y1], [0, 0]);
check('and never gets too small to be held', layers.selected.points[1][0] - 80 > 7, layers.selected.points);
drag(null, [84, 84], [184, 84]);
check('moved', layers.selected.points[0][0] > 170, layers.selected.points);

// ---- Layers ----
const names = () => layers.items.map(({kind}) => kind).join();
check('from the back to the front', names() === 'rectangle,arrow,text,emoji', names());
layers.raise(layers.items[0], 1);
check('one goes further to the front', names() === 'arrow,rectangle,text,emoji', names());
layers.raise(layers.items[3], -99);
check('or all the way back', names() === 'emoji,arrow,rectangle,text', names());
layers.setHidden(layers.items[3], true);
check('hidden, it isn’t shown or found', layers.showing.length === 3 && layers.drawingAt([30, 170], 4)?.kind !== 'text');
layers.setHidden(layers.items[3], false);
layers.select(layers.items[1].id);
layers.duplicate();
check('a copy is beside it, in front, and chosen', names().endsWith('text,arrow') && layers.selected === layers.items[4] && layers.items[4].points[0][0] === layers.items[1].points[0][0] + 16, names());
layers.nudge(1, 0), layers.nudge(10, 0);
layers.undo();
check('the arrow keys move it, and are undone together', layers.items[4].points[0][0] === layers.items[1].points[0][0] + 16);
layers.remove();
check('removed', layers.items.length === 4 && !layers.selected);
drag('eraser', [80, 82], [30, 60], [30, 75]);
check('the eraser takes what it touches', !names().includes('rectangle'), names());
while (layers.canUndo)
    layers.undo();
check('all can be undone', !layers.items.length && layers.state === 0 && changes > 50);
layers.setKind('line');
layers.begin([10, 10], 4);
layers.go([50, 14], true);
layers.end();
check('straight, with Shift', near(layers.items[0].points[1], [50.2, 10]), layers.items[0].points);
layers.destroy();
cr.$dispose();
print(failed ? `${failed} failed` : 'layers: all as it should be');
System.exit(failed ? 1 : 0);
