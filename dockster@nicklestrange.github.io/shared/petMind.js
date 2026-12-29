// SPDX-License-Identifier: GPL-2.0-or-later
//
// What goes on in the pet's head. Its needs rise and fall with time and with what is done with it; its mood follows
// from them, and what it does next from its mood, its nature and a bit of chance.

import {FULL} from './petThings.js';

const MINUTE = 60;
/** How long until a full need is empty, in seconds. */
const LASTS = {energy: 40 * MINUTE, fun: 14 * MINUTE, love: 35 * MINUTE};
/** The same for what it only has if it is looked after: food, water, and a visit to the litter box. */
const CARE_LASTS = {food: 150 * MINUTE, water: 110 * MINUTE, relief: 240 * MINUTE};
/** What a meal, a drink and a visit do for it. */
const GIVES = {food: 0.6, water: 0.6, relief: 1};
const DIGESTS = {food: 0.4, water: 0.25}; // how much sooner it has to go after that
const PECKISH = 0.55; // it goes to its bowl
const SLEPT_IN = 8 * MINUTE; // until it is no longer tired
const CALM_IN = 75; // s: until it can be petted as long as before
/** Which of its needs each thing is for. */
const NEED_OF = {food: 'food', water: 'water', litter: 'relief'};
const KEPT = ['energy', 'fun', 'love', 'food', 'water', 'relief']; // until the next time
const [LOW, LOWEST] = [0.3, 0.15];
const WARNS = 0.4; // of its patience: it flicks its tail
const HANGRY = 2.5; // so much sooner it has had enough
const SWATS = 3; // when it is angry, and then it runs
const HAPPY_FOR = 25, CROSS_FOR = 30, WILD_FOR = 9; // s

/** How much love a stroke is, and how much patience it takes. */
const STROKES = {ears: [0.07, 0.06], back: [0.05, 0.075], rump: [0.05, 0.1]};

/** patience: how much more, or less, petting it likes; wild: how likely too much ends in zoomies, and not in anger */
const NATURES = {
    playful: {patience: 1, wild: 0.9, likes: {play: 1.6, hunt: 1.6, zoomies: 2, explore: 1.4, icons: 1.6, ball: 1.6,
        wrestle: 1.6, bring: 1.4, chase: 2}},
    calm: {patience: 1.8, wild: 0.5, likes: {play: 0.6, perch: 1.4, sleep: 1.6, rest: 1.8, wash: 1.4,
        explore: 0.7, icons: 0.6, box: 1.5, wrestle: 0.7, zoomies: 0.3, chase: 0.4}},
    grumpy: {patience: 0.6, wild: 0.2, likes: {play: 0.7, perch: 1.3, scratch: 1.6, rest: 1.4, icons: 1.3, bring: 0.3,
        hunt: 0.7, zoomies: 0.6, chase: 0.4}},
};

const MOOD_OF = {food: 'hungry', water: 'thirsty', litter: 'desperate'};

const between = n => Math.min(1, Math.max(0, n));

export class PetMind {
    /** random(): 0 to 1 */
    constructor(random = Math.random) {
        this._random = random;
        this.nature = 'playful';
        this.energy = 0.8;
        this.fun = 0.6;
        this.love = 0.6;
        this.patience = 1;
        this.hasNeeds = true; // food, water and a litter box
        Object.assign(this, {food: 0.5, water: 0.6, relief: 0.8});
        this.supplies = {food: FULL, water: FULL, litter: 0}; // how full, and how dirty
        this._swats = 0; // since it got angry
        this._passing = null; // a mood that is soon over: {mood, left: s}
    }

    get _nature() {
        return NATURES[this.nature] ?? NATURES.playful;
    }

    /** All that is kept, as numbers by name. */
    get state() {
        const {supplies} = this;
        return {...Object.fromEntries(KEPT.map(name => [name, this[name]])), bowl: supplies.food, drink: supplies.water,
            dirt: supplies.litter};
    }

    set state(kept) {
        KEPT.filter(name => Number.isFinite(kept[name])).forEach(name => (this[name] = between(kept[name])));
        const level = (value, other) => Number.isFinite(value) ? Math.min(FULL, Math.max(0, Math.round(value))) : other;
        this.supplies = {food: level(kept.bowl, FULL), water: level(kept.drink, FULL), litter: level(kept.dirt, 0)};
    }

    /** So many seconds passed. isStuck: it can't walk to its things, so it does without */
    live(seconds, {isAsleep = false, isStuck = false} = {}) {
        this.energy = between(this.energy + (isAsleep ? seconds / SLEPT_IN : -seconds / LASTS.energy));
        const slow = isAsleep ? 0.3 : 1;
        this.fun = between(this.fun - slow * seconds / LASTS.fun);
        this.love = between(this.love - slow * seconds / LASTS.love);
        if (this.hasNeeds && !isStuck)
            Object.entries(CARE_LASTS).forEach(([need, s]) => (this[need] = between(this[need] - slow * seconds / s)));
        this.patience = between(this.patience + seconds / CALM_IN);
        if (this._passing && (this._passing.left -= seconds) <= 0)
            this._passing = null;
    }

    /** It slept for so many seconds, and needed nothing. */
    rest(seconds) {
        this.energy = between(this.energy + seconds / SLEPT_IN);
        this.patience = between(this.patience + seconds / CALM_IN);
        this._passing = null;
    }

    _feel(mood, left) {
        this._passing = {mood, left};
    }

    get mood() {
        if (this._passing)
            return this._passing.mood;
        const [first] = this.hasNeeds ? this._urgent : [];
        if (first)
            return first === 'food' && this.food < LOWEST ? 'hangry' : MOOD_OF[first];
        if (this.energy < LOWEST)
            return 'sleepy';
        if (this.love < LOWEST)
            return 'sad';
        if (this.fun < LOW)
            return 'bored';
        return this.fun < 0.7 && this.energy > 0.5 ? 'playful' : 'content';
    }

    /** Loved, and not bored: 0 to 1 */
    get happiness() {
        return (this.love + this.fun) / 2;
    }

    /** Of its litter box, 0 to 1 */
    get cleanness() {
        return 1 - this.supplies.litter / FULL;
    }

    // ---- What it needs ----

    /** The things it can't do without for much longer, the worst first. */
    get _urgent() {
        return Object.keys(NEED_OF).filter(kind => this[NEED_OF[kind]] < LOW)
            .sort((a, b) => this[NEED_OF[a]] - this[NEED_OF[b]]);
    }

    /** Whether there is something in the bowl, or a clean place in the box. */
    canUse(kind) {
        return kind === 'litter' ? this.supplies.litter < FULL : this.supplies[kind] > 0;
    }

    /** The first thing it needs that the user has to see to, or null. */
    get missing() {
        return this.hasNeeds && this._urgent.find(kind => !this.canUse(kind)) || null;
    }

    /** It needs something badly, so it doesn't sleep on. */
    get isKeptAwake() {
        return this.hasNeeds && this._urgent.length > 0;
    }

    /** Whether it would use that now. */
    wants(kind) {
        return this.hasNeeds && this.canUse(kind) && this[NEED_OF[kind]] < (kind === 'litter' ? LOW : PECKISH);
    }

    /** It ate, drank or went. */
    use(kind) {
        const need = NEED_OF[kind], isRelief = this[need] < LOW;
        this.supplies[kind] += kind === 'litter' ? 1 : -1;
        this[need] = between(this[need] + GIVES[need]);
        this.relief = between(this.relief - (DIGESTS[kind] ?? 0));
        if (isRelief)
            this._feel('happy', HAPPY_FOR);
    }

    /** Whether there is anything to fill, or to clean. */
    needsTending(kind) {
        return kind === 'litter' ? this.supplies.litter > 0 : this.supplies[kind] < FULL;
    }

    /** The user filled a bowl, or cleaned the box. */
    tend(kind) {
        this.supplies[kind] = kind === 'litter' ? 0 : FULL;
    }

    /** For a moment it can't sit still. */
    goWild() {
        this._feel('zoomies', WILD_FOR);
    }

    /** It is stroked there (STROKES). What it makes of that: enjoy, warn, zoomies, angry, or swat if it was. */
    pet(where) {
        if (this.mood === 'angry') {
            if (++this._swats <= SWATS)
                return 'swat';
            this.goWild();
            return 'zoomies';
        }
        const isHangry = this.hasNeeds && this.food < LOWEST, [love, takes] = STROKES[where];
        this.patience = between(this.patience - takes * (isHangry ? HANGRY : 1) / this._nature.patience);
        if (this.patience > 0) {
            this.love = between(this.love + love);
            this.fun = between(this.fun + love / 3);
            this._feel('happy', HAPPY_FOR);
            return this.patience < WARNS ? 'warn' : 'enjoy';
        }
        this.patience = 0.5;
        this._swats = 0;
        const isWild = !isHangry && this._random() < this._nature.wild;
        this._feel(isWild ? 'zoomies' : 'angry', isWild ? WILD_FOR : CROSS_FOR);
        return isWild ? 'zoomies' : 'angry';
    }

    /** It hunted or ran about. */
    played(fun = 0.25) {
        this.fun = between(this.fun + fun);
        this.energy = between(this.energy - 0.03);
    }

    /** Whether it goes after a toy that is thrown for it. */
    wouldPlay() {
        if (['angry', 'hangry', 'desperate', 'sleepy', 'zoomies'].includes(this.mood))
            return false;
        return this._random() < 0.6 * (this._nature.likes.play ?? 1);
    }

    /** What it does with a toy that is thrown for it. */
    gameFor() {
        const [play, bring] = [0.45, this._nature.likes.bring > 1 ? 0.35 : 0.2], at = this._random();
        return at < play ? 'play' : at < play + bring ? 'bring' : 'wrestle';
    }

    /** Whether it goes to see what is new. */
    isCurious() {
        return !['angry', 'hangry', 'desperate', 'sleepy', 'zoomies'].includes(this.mood) && this._random() < 0.6;
    }

    /** What to do next. can: what it could do where it is; isCurious: there is a window it hasn't seen */
    choose(can, {isCurious = false} = {}) {
        const {mood} = this, isNight = this.energy < LOW;
        const wishes = {
            sit: 2, look: 1.5, wash: 1.6, rest: 1.6, stretch: 0.7, stroll: 2.6,
            explore: isCurious ? 8 : 2, down: isCurious ? 0.2 : 0.8,
            sleep: isNight ? 14 : 0.7, hunt: 0.8, zoomies: 0.12, chase: 0.4,
            play: 1.4, wrestle: 1, bring: 0.8, icons: 1.4, ball: 1, box: 1.3, perch: 1.2,
            peep: 3, rummage: 2, unbox: 1, scratch: 0.7,
            eat: 30 * (1 - this.food), drink: 30 * (1 - this.water), toilet: 60, ask: 12,
        };
        const more = {
            sleepy: {sleep: 40, toilet: 3},
            bored: {play: 5, wrestle: 5, bring: 6, icons: 5, ball: 5, box: 3, unbox: 3, scratch: 2.5, hunt: 5,
                explore: 2, look: 2, zoomies: 4, chase: 5},
            playful: {play: 3, wrestle: 3, bring: 2, icons: 3, ball: 3, box: 1.5, hunt: 3, zoomies: 2, explore: 1.5,
                chase: 3},
            sad: {play: 0.4, wrestle: 0.3, icons: 0.4, ball: 0.4, box: 2, bring: 3, rest: 3, sit: 2, hunt: 0.4,
                zoomies: 0, chase: 0},
            angry: {play: 0, wrestle: 0, bring: 0, icons: 0, ball: 0, box: 0, peep: 0, scratch: 3, sit: 4, hunt: 0,
                zoomies: 0, chase: 0, wash: 0},
            hangry: {play: 0, wrestle: 0, bring: 0, icons: 0, ball: 0, box: 0, zoomies: 0, hunt: 0,
                chase: 0, sleep: 0.3, ask: 2},
            hungry: {sleep: 0.5}, thirsty: {sleep: 0.5},
            happy: {rest: 1.5, wash: 1.5}, zoomies: {zoomies: 1000},
        }[mood] ?? {};
        const weights = can.map(what => (wishes[what] ?? 1) * (more[what] ?? 1) * (this._nature.likes[what] ?? 1));
        let at = this._random() * weights.reduce((sum, n) => sum + n, 0);
        return can.find((_what, i) => (at -= weights[i]) < 0) ?? can[0];
    }
}
