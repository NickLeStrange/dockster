// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pet on the screen: it carries out its plans (petPlans.js) step by step, stands on what is there (petGround.js),
// and can be petted, picked up and dropped. While it moves it follows the frames of the screen; while it sits, a timer
// for the next picture is all there is.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {FEET, HEIGHT, MIDDLE, WIDTH} from '../shared/petModel.js';
import {landing, standingOn} from '../shared/petGround.js';
import {RIM} from '../shared/petThings.js';
import {between, climbed, highOver, into, isSleep, MOVES, RUNS, turning, WALKS} from '../shared/petPoses.js';
import {makeMarks, makePicture, makeSign, PetPictures} from './petPicture.js';
import {canPlay, isCurious, planFor, possible} from './petPlans.js';
import {onDrag} from './pointerDrag.js';

const FALLS = 620; // px of the drawing a second, each second
const [KICK_S, KICKS_UP] = [0.3, 9]; // against a wall: how long, and how many px of the drawing it goes up it
const [TURN_S, BLEND_STEP_S] = [0.24, 0.03]; // to turn round; between two pictures from one move into another
const [PUSH_S, PUSHED] = [0.22, 0.18]; // as it jumps down: until its back feet leave; how far in the pictures that is
const AGAIN_MS = 10 * 60 * 1000; // a window it has been on is of interest again
const REACHES = 0.42; // of a leap at something: its paw is there
const OVER_S = 1.9; // over the rim of its litter box
const LOWEST = FEET + 5; // a paw that reaches further, onto the dock, is in no click's way
const SCRUFF = 27; // px above its feet: where it is held
const STROKE = 34; // px of the drawing the pointer moves over it for one stroke
const PAUSE_MS = 700; // without a stroke: the next is a new one
const LONGEST_S = 0.1; // after a hitch it goes on from where it was
const MARKS_MS = 5000;
const SIGN_MS = 1300, DREAM_MS = 2800, SLEEP_SIGN_S = 3.4; // (one Z at a time: the last is gone by then)
const STEADY = new Set(['stay', 'once', 'walk']); // what needs something to stand on
const IDLE = new Set(['sit', 'look', 'rest', 'wash', 'stroll']);
const {EVENT_PROPAGATE} = Clutter;

export class Pet {
    /** pets: pets.js; layer: the actor to be on; at: {x, y} */
    constructor(pets, layer, {x, y}) {
        Object.assign(this, {mind: pets.mind, x, y, faces: 1});
        this._pets = pets;
        this._layer = layer;
        this._pictures = new PetPictures();
        this._plan = this._step = null;
        this._isFollowing = this._isHeld = false;
        this.isCalled = false; // and not there yet
        this.thrown = null; // the toy it is after
        this.toy = null; // the one it holds
        this._visited = new Map(); // a window's id -> when it was there, ms
        this._windows = null; // the ids of those there are
        this._shown = {move: 'down', index: 0, since: 0, faces: 1};
        this._blend = null; // while it gets from one move into the next: {from, faces, isTurn, lasts, passed, drawn}
        this._pose = null; // as it is drawn now, and which way
        this._drawnFaces = 1;
        this._timerId = 0;
        this._last = GLib.get_monotonic_time();
        this._stroked = {way: 0, at: 0, last: null};
        this._signSince = 0;
        this._signs = new Set();
        this._picture = makePicture();
        this.actor = new St.Widget({reactive: true, track_hover: true}); // only as large as the pet itself
        this.actor.add_child(this._picture);
        layer.add_child(this.actor);
        this._listen();
        this.follow('drop');
    }

    // ---- What its plans ask ----

    get px() {
        return this._pets.px;
    }

    get surfaces() {
        return this._pets.surfacesAt(this.x, this.y);
    }

    get display() {
        return this._pets.displayAt(this.x, this.y);
    }

    /** What it stands on, or null. */
    get on() {
        return standingOn(this.surfaces, this.x, this.y);
    }

    get pointer() {
        return global.get_pointer();
    }

    get canMove() {
        return this._pets.clock.time > 0 && !this._pets.isPaused;
    }

    /** Its toys (petToys.js), or null. */
    get toys() {
        return this._pets.toys;
    }

    /** Its bowls, litter box and tree (petCare.js), or null. */
    get care() {
        return this._pets.care;
    }

    /** The apps on the dock (pets.js). */
    get icons() {
        return this._pets.icons;
    }

    jiggle(icon) {
        this._pets.jiggle(icon);
    }

    set isBeforeDock(value) {
        this._pets.isInFront = value;
    }

    /** sounds/, by name; isAnswer: to something the user did */
    say(sound, isAnswer = false) {
        this._pets.voice.say(sound, isAnswer);
    }

    /** Whether it has been on that window of late. */
    knows({rect}) {
        return Date.now() - (this._visited.get(rect.id) ?? -Infinity) < AGAIN_MS;
    }

    /** It has been there now. */
    note({rect}) {
        this._visited.delete(rect.id); // (the last one is the latest)
        this._visited.set(rect.id, Date.now());
        [...this._visited.keys()].filter(id => !this.knows({rect: {id}})).forEach(id => this._visited.delete(id));
    }

    /** The longer ago it was there, the lower; never: -1 */
    rankOf({rect}) {
        return [...this._visited.keys()].indexOf(rect.id);
    }

    get isAsleep() {
        return isSleep(this._shown.move);
    }

    get isHeld() {
        return this._isHeld;
    }

    tell() {
        this._pets.tell();
    }

    turnTo(x) {
        if (Math.abs(x - this.x) > 1)
            this.faces = x > this.x ? 1 : -1;
    }

    // ---- Its plans ----

    /** (In its box it stands a bit higher than the ground.) */
    get _needsGround() {
        return STEADY.has(this._step?.kind) && !this._step.isInside;
    }

    /** Whatever it did is over. */
    _tidy() {
        this.care?.lower();
        this.isBeforeDock = false;
        if (this.toy)
            this.toys?.release(this.toy, this.x, this.y);
        this.toy = null;
    }

    /** Drops what it did, for this. */
    follow(name) {
        this.doing = name;
        this._tidy();
        this._plan = planFor(this, name);
        this._next();
        this._go();
    }

    _next() {
        for (let tries = 0; tries < 20; tries++) {
            const {value, done} = this._plan.next();
            if (!done) {
                this._begin(value);
                return;
            }
            this._tidy();
            this.doing = this.mind.choose(possible(this), {isCurious: isCurious(this)});
            this._plan = planFor(this, this.doing);
        }
        this._begin({kind: 'stay', move: 'sit', seconds: 2}); // none of its plans had anything to do
    }

    _begin(step) {
        this._step = {...step, passed: 0, fromX: this.x, fromY: this.y, speed: 0};
        if (step.x !== undefined)
            this.turnTo(step.x);
        if (step.faces)
            this.faces = step.faces;
        this._showMove(step.move);
        this._skip();
    }

    /** While nothing may move it is at once where it falls or is called to, and goes nowhere else. */
    _skip() {
        const {kind} = this._step;
        if (this.canMove || ['stay', 'once'].includes(kind))
            return false;
        if (kind === 'fall' || this.isCalled) {
            this._arrive();
        } else {
            this._plan = planFor(this, 'sit');
            this._next();
        }
        return true;
    }

    _arrive() {
        const {kind, x = this.x, y = this.y} = this._step;
        [this.x, this.y] = [x, y];
        if (kind === 'fall')
            this._land(landing(this.surfaces, x, y));
        this._place();
        this._next();
    }

    /** So many seconds passed. */
    _live(seconds) {
        this.mind.live(seconds, {isAsleep: this.isAsleep, isStuck: !this.canMove});
        if (this._blend && (this._blend.passed += seconds) >= this._blend.lasts)
            this._blend = null;
        if (this.isHeld) {
            this._turnPage(seconds);
            this._place();
            return;
        }
        const step = this._step;
        if (this._needsGround && !this.on) { // the window it was on is gone, or the dock came back
            this.follow('drop');
            return;
        }
        if (this._skip())
            return;
        step.passed += seconds;
        const isLast = this._turnPage(seconds * (step.faster ?? 1));
        const isOver = {
            stay: () => step.passed >= step.seconds,
            once: () => isLast || !this.canMove,
            walk: () => this._walk(step, seconds),
            leap: () => this._leap(step),
            dive: () => this._dive(step),
            climb: () => this._climb(step),
            kick: () => this._kick(step),
            over: () => this._stepOver(step),
            fall: () => this._fall(step, seconds),
        }[step.kind]();
        this._place();
        if (this.isAsleep && (this._signSince += seconds) > SLEEP_SIGN_S)
            this.show('sleep', DREAM_MS);
        if (isOver)
            this._next();
    }

    _walk({x, isRunning, faster = 1}, seconds) {
        if (this._blend?.isTurn)
            return false; // first round, then off
        const far = (isRunning ? RUNS : WALKS) * faster * this.px * seconds, left = x - this.x;
        this.x = Math.abs(left) <= far ? x : this.x + Math.sign(left) * far;
        return this.x === x;
    }

    _leap(step) {
        const {fromX, fromY, x, y, passed, faster} = step, {px} = this, up = Math.max(0, fromY - y);
        const t = Math.min(1, passed * faster / (0.38 + Math.hypot(x - fromX, y - fromY) / px / 420));
        if (t > REACHES && step.hits) {
            step.hits();
            step.hits = null;
        }
        const high = step.high * px + up * 0.2;
        this.x = fromX + (x - fromX) * t;
        this.y = fromY + (y - fromY) * t - 4 * high * t * (1 - t);
        if (t > 0.55 && this._shown.move === 'up')
            this._showMove('down');
        return t === 1;
    }

    /** Down from an edge: off with its front paws, gently with its back feet, and then it falls. */
    _dive({fromX, fromY, x, y, passed}) {
        const t = Math.min(1, Math.max(0, passed - PUSH_S) / Math.sqrt(2 * (y - fromY) / this.px / FALLS));
        this.x = fromX + (x - fromX) * t;
        this.y = fromY + (y - fromY) * t * t;
        const far = t ? PUSHED + (1 - PUSHED) * t : PUSHED * passed / PUSH_S;
        this._shown.index = Math.round(far * (MOVES.dive[1].length - 1));
        return t === 1;
    }

    /** Low against the wall, and off. */
    _kick({fromY, passed}) {
        const t = Math.min(1, passed / KICK_S);
        this.y = fromY - KICKS_UP * this.px * t;
        this._shown.index = Math.round(t * (MOVES.kick[1].length - 1));
        return t === 1;
    }

    /** Into its litter box, or out of it. ground: y beside the box */
    _stepOver({x, fromX, ground, isOut, passed}) {
        const t = Math.min(1, passed / OVER_S);
        this.x = fromX + (x - fromX) * t;
        this.y = ground - highOver(t, isOut) * this.px;
        this._shown.index = Math.round(t * (MOVES.stepin[1].length - 1));
        return t === 1;
    }

    _climb({y, fromX, fromY, passed}) {
        if (!this.surfaces.some(({rect}) => rect && (rect.x === fromX || rect.x + rect.width === fromX))) {
            this.follow('drop'); // the window went from under its claws
            return false;
        }
        this.y = Math.max(y, fromY - climbed(passed) * this.px);
        return this.y === y;
    }

    _fall(step, seconds) {
        const ground = landing(this.surfaces, this.x, this.y);
        step.speed += FALLS * this.px * seconds;
        this.y += step.speed * seconds;
        if (this.y < ground.y)
            return false;
        this._land(ground);
        return true;
    }

    _land({y, left, right}) {
        [this.x, this.y] = [Math.min(right, Math.max(left, this.x)), y];
    }

    // ---- What it looks like ----

    _showMove(move) {
        if (this._shown.move !== move || this._shown.faces !== this.faces) {
            const faces = this._drawnFaces, isTurn = faces !== this.faces;
            const lasts = isTurn ? Math.max(TURN_S, into(move)) / (this._step?.faster ?? 1) : into(move);
            this._blend = this._pose && lasts && this.canMove
                ? {from: this._pose, faces, isTurn, lasts, passed: 0, drawn: null} : null;
        }
        if (this._shown.move !== move)
            this._shown = {move, index: 0, since: 0};
        else if (this._step?.kind === 'once')
            Object.assign(this._shown, {index: 0, since: 0});
        this._shown.faces = this.faces;
        this._place();
    }

    /** The next picture, if it is time; says whether the last has been there. */
    _turnPage(seconds) {
        const shown = this._shown, [ms, pictures] = MOVES[shown.move];
        shown.since += seconds * 1000;
        const many = Math.floor(shown.since / ms);
        shown.since -= many * ms;
        const isLast = shown.index + many >= pictures.length;
        if (many && this.canMove)
            shown.index = (shown.index + many) % pictures.length;
        return isLast;
    }

    /** On its way into a move: {content, box, x}, x: how far to the side, in px of the drawing. Drawn now and then. */
    _blended(pose) {
        const blend = this._blend, {from, faces, isTurn, lasts, passed} = blend;
        const step = Math.floor(passed / BLEND_STEP_S);
        if (blend.drawn?.step === step)
            return blend.drawn;
        const t = Math.min(1, passed / lasts), {coat} = this._pets;
        const now = isTurn ? turning(from, pose, t) : {pose: between(from, pose, t), x: 0};
        this._pose = now.pose;
        this._drawnFaces = now.isBefore ? faces : this.faces;
        blend.drawn = {step, x: now.x * faces, ...this._pictures.draw(coat, now.pose, this._drawnFaces < 0)};
        return blend.drawn;
    }

    _place() {
        const {px} = this, {move, index} = this._shown, pose = MOVES[move][1][index];
        if (!this._blend)
            [this._pose, this._drawnFaces] = [pose, this.faces];
        const {content, box, x = 0} = this._blend ? this._blended(pose)
            : this._pictures.get(this._pets.coat, move, index, this.faces < 0);
        const round = n => Math.round(n);
        this._picture.content = content;
        this._picture.set_position(-box.x * px, -box.y * px);
        this._picture.set_size(WIDTH * px, HEIGHT * px);
        this.actor.set_position(round(this.x + (x - MIDDLE + box.x) * px), round(this.y - (FEET - box.y) * px));
        const lowest = this.care?.isInBox() ? FEET - RIM : LOWEST; // below that, a click is for the box
        this.actor.set_size(box.width * px, Math.max(0, Math.min(box.height, lowest - box.y)) * px);
    }

    /** A sign over its head for a moment, which drifts up: petSigns.js */
    show(name, duration = SIGN_MS) {
        this._signSince = 0;
        const {px} = this, sign = makeSign(name, px);
        this._layer.add_child(sign);
        this._signs.add(sign);
        sign.connect('destroy', () => this._signs.delete(sign));
        const [forward] = MOVES[this._shown.move][1][0].head.at, isDream = name === 'sleep';
        sign.set_position(Math.round(this.x + this.faces * forward * px - sign.width / 2),
            this.actor.y - sign.height - 2 * px);
        sign.ease({y: sign.y - (isDream ? 16 : 9) * px, duration, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        if (isDream)
            sign.ease({x: sign.x + this.faces * 7 * px, duration, mode: Clutter.AnimationMode.EASE_IN_OUT_SINE});
        sign.ease({opacity: 0, delay: duration / 2, duration: duration / 2, onComplete: () => sign.destroy()});
    }

    /** Its claws leave marks there for a while. x: px of the drawing before it; up: over its feet */
    mark(x, up) {
        const {px} = this, marks = makeMarks(px);
        this._layer.insert_child_at_index(marks, 0);
        this._signs.add(marks);
        marks.connect('destroy', () => this._signs.delete(marks));
        marks.set_position(Math.round(this.x + this.faces * x * px - marks.width / 2),
            Math.round(this.y - up * px - marks.height / 2));
        marks.ease({opacity: 0, delay: MARKS_MS / 2, duration: MARKS_MS / 2, onComplete: () => marks.destroy()});
    }

    // ---- Time ----

    get _isStill() {
        return !this.canMove || !this._blend && !this.isHeld && ['stay', 'once'].includes(this._step?.kind);
    }

    /** On with it: by the screen's frames while it moves, or else by a timer. */
    _go() {
        if (!this.actor)
            return;
        if (this._timerId)
            GLib.Source.remove(this._timerId);
        this._timerId = 0;
        this._last = GLib.get_monotonic_time();
        const {clock} = this._pets, {mapped} = this.actor, wasFollowing = this._isFollowing;
        this._isFollowing = mapped && !this._isStill;
        if (this._isFollowing) {
            if (!wasFollowing) // (this is a beat at once, which may be the end of it)
                clock.follow(this.actor, () => this._beat(), {always: true, isShort: true, isSteady: true});
            return;
        }
        clock.leave(this.actor);
        if (!mapped || this._pets.isPaused)
            return;
        const [ms] = MOVES[this._shown.move];
        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(20, ms - this._shown.since), () => {
            this._timerId = 0;
            this._beat(ms / 1000 * 2);
            return GLib.SOURCE_REMOVE;
        });
    }

    _beat(longest = LONGEST_S) {
        const now = GLib.get_monotonic_time(), seconds = Math.min(longest, (now - this._last) / 1e6);
        this._last = now;
        if (seconds <= 0)
            return;
        this._live(seconds);
        if (this._isStill || !this._isFollowing)
            this._go();
    }

    /** Asleep where it is, and nothing runs any more, until resume(). */
    pause() {
        this._isHeld = this.isCalled = false;
        this._tidy();
        if (!this.on)
            this._land(landing(this.surfaces, this.x, this.y));
        this._plan = planFor(this, 'wake');
        this._blend = null;
        this._begin({kind: 'stay', move: this.care?.isInBox() ? 'doze' : 'curl', seconds: 1});
        this.actor.reactive = false;
        this._pausedAt = GLib.get_monotonic_time();
        this._go();
    }

    /** It slept well, and wakes up. */
    resume() {
        this.mind.rest((GLib.get_monotonic_time() - this._pausedAt) / 1e6);
        this.actor.reactive = true;
        this.follow(this.on ? 'wake' : 'drop');
    }

    /** Something changed around it. */
    look() {
        if (this._pets.isPaused)
            return;
        if (this._needsGround && !this.isHeld && !this.on)
            this.follow('drop');
        const ids = this.surfaces.filter(({rect}) => rect).map(({rect}) => rect.id), before = this._windows;
        this._windows = new Set(ids);
        if (before && ids.some(id => !before.has(id)) && this._isFree && IDLE.has(this.doing) && this.mind.isCurious())
            this.follow('explore'); // there is a new one
    }

    /** That one was filled, or cleaned: off it goes, if it waited for that. */
    see(kind) {
        if (this._isFree && (kind === 'tree' || kind === 'box' || this.mind.wants(kind)))
            this.follow({food: 'eat', water: 'drink', litter: 'toilet', tree: 'perch', box: 'box'}[kind]);
    }

    /** What it is in is moved. */
    ride(x, y) {
        [this.x, this.y] = [x, y];
        this._place();
    }

    /** The user threw that: after it, if it feels like that. */
    seeToy(toy) {
        if (!this._isFree || !canPlay(this) || !this.mind.wouldPlay())
            return;
        this.thrown = toy;
        this.follow(this.mind.gameFor());
    }

    get _isFree() {
        return Boolean(this._needsGround && !this.isHeld && this.canMove && this.on);
    }

    // ---- The user's hand ----

    _listen() {
        const {actor} = this;
        let pressed = false;
        actor.connect('notify::mapped', () => this._go());
        actor.connect('destroy', () => { // (also at logout, with all that is there)
            if (this._timerId)
                GLib.Source.remove(this._timerId);
            this._timerId = 0;
            this.actor = null;
        });
        actor.connect('button-press-event', (_a, event) => {
            pressed = event.get_button() === Clutter.BUTTON_PRIMARY;
            return EVENT_PROPAGATE;
        });
        actor.connect('button-release-event', (_a, event) => {
            if (pressed && !this.isHeld)
                this._stroke(...event.get_coords());
            pressed = false;
            return EVENT_PROPAGATE;
        });
        actor.connect('motion-event', (_a, event) => {
            if (!pressed)
                this._strokedTo(...event.get_coords());
            return EVENT_PROPAGATE;
        });
        actor.connect('leave-event', () => {
            this._stroked.last = null;
            return EVENT_PROPAGATE;
        });
        onDrag(actor, {
            begun: () => this._take(),
            moved: (_dx, _dy, x, y) => this._carry(x, y),
            ended: () => this._letGo(),
        });
    }

    _strokedTo(x, y) {
        const now = GLib.get_monotonic_time() / 1000, stroked = this._stroked;
        if (!stroked.last || now - stroked.at > PAUSE_MS)
            Object.assign(stroked, {way: 0, last: [x, y]});
        stroked.way += Math.hypot(x - stroked.last[0], y - stroked.last[1]);
        Object.assign(stroked, {last: [x, y], at: now});
        if (stroked.way < STROKE * this.px)
            return;
        stroked.way = 0;
        this._stroke(x, y);
    }

    /** Once over its ears, its back or its behind. */
    _stroke(x) {
        if (['leap', 'dive', 'climb', 'kick', 'over', 'fall'].includes(this._step.kind) || this.doing === 'zoomies' ||
            this._shown.move === 'swat')
            return;
        const forward = (x - this.x) * this.faces / this.px;
        const answer = this.mind.pet(forward > 1 ? 'ears' : forward > -8 ? 'back' : 'rump');
        if (answer === 'enjoy') {
            this.show('heart');
            this._pets.voice.purr();
        } else {
            this._pets.voice.hush();
        }
        if (answer === 'zoomies')
            this.show('surprise');
        if (answer !== 'enjoy' || this._shown.move !== 'enjoy')
            this.follow(answer);
        else
            this._step.passed = 0; // on and on
        this._pets.tell();
    }

    _take() {
        this._isHeld = true;
        this._tidy();
        if (Math.random() < 0.4)
            this.say('mew', true);
        this._showMove('held');
        this._go();
    }

    _carry(x, y) {
        [this.x, this.y] = [x, y + SCRUFF * this.px];
        this._place();
    }

    _letGo() {
        this._isHeld = false;
        this._pets.syncShown();
        const {x, width} = this.display, inside = 12 * this.px;
        this.x = Math.min(x + width - inside, Math.max(x + inside, this.x));
        this.care?.catch(this);
        this.y = Math.min(this.y, landing(this.surfaces, this.x, this.y).y);
        this.follow('drop');
    }

    destroy() {
        [...this._signs].forEach(sign => sign.destroy());
        this.actor?.destroy();
    }
}
