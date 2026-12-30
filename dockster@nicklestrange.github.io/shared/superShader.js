// SPDX-License-Identifier: GPL-2.0-or-later
//
// Shaders of super themes: the few lines of GLSL in a <shader>, for each point of its box. They come from people the
// user doesn't know, so they are gone through first: no loops, functions or commands to the compiler, and no word that
// isn't known. So no shader can keep the graphics card busy for long, or reach for anything outside its box.

import {ThemeError} from './superXml.js';

const LONGEST = 4000; // characters
const COSTS = {noise: 1, clouds: 4}, MOST_COST = 48; // for each point, on any graphics card
const TYPES = ['float', 'int', 'bool', 'vec2', 'vec3', 'vec4', 'mat2', 'mat3'];
/** What it can use: these are worked out before it, or are functions (dock/superShader.js). */
const GIVEN = ['uv', 'p', 'size', 'time', 'level', 'colour', 'colour2', 'colour3', 'result', 'picture', 'noise', 'clouds',
    'random', 'turned'];
const GLSL = ['if', 'else', 'const', 'true', 'false', 'radians', 'degrees', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan',
    'pow', 'exp', 'log', 'exp2', 'log2', 'sqrt', 'inversesqrt', 'abs', 'sign', 'floor', 'ceil', 'fract', 'mod', 'min',
    'max', 'clamp', 'mix', 'step', 'smoothstep', 'length', 'distance', 'dot', 'cross', 'normalize', 'reflect'];

/** Its lines, or what is wrong with them. */
export function readShader(e) {
    const fail = (message, at = 0) => {
        throw new ThemeError(message, e.line + e.text.slice(0, at).split('\n').length - 1);
    };
    // (comments become spaces, so that what is wrong is still told with its line)
    const code = e.text.replace(/\/\/[^\n]*|\/\*[^]*?\*\//g, all => all.replace(/[^\n]/g, ' '));
    if (!code.trim())
        fail('There is nothing in this <shader>');
    if (code.length > LONGEST)
        fail(`A <shader> has ${LONGEST} characters at most`);
    const odd = code.match(/[^\w\s.,;(){}+\-*/<>=!&|?:]/);
    if (odd)
        fail(`“${odd[0]}” can’t be in a shader`, odd.index);
    let open = 0;
    for (const {0: brace, index} of code.matchAll(/[{}]/g)) {
        open += brace === '{' ? 1 : -1;
        if (open < 0)
            fail('There is a } too many', index);
    }
    if (open)
        fail('A } is missing');
    let cost = 0;
    for (const {0: word, index} of code.matchAll(/\b(noise|clouds)\b/g)) {
        cost += COSTS[word];
        if (cost > MOST_COST)
            fail(`noise can be there ${MOST_COST} times at most, and clouds ${MOST_COST / COSTS.clouds} times`, index);
    }
    const known = new Set([...TYPES, ...GIVEN, ...GLSL]);
    // Numbers and .xyz after something are no names
    const words = code.replace(/(?<![\w.])(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/g, all => ' '.repeat(all.length))
        .replace(/(?<=[\w)]\s*)\.\s*[xyzwrgba]{1,4}\b/g, all => all.replace(/[^\n]/g, ' '));
    let before = '';
    for (const {0: word, index} of words.matchAll(/[A-Za-z_]\w*|[^\s\w]/g)) {
        if (/^\w/.test(word) && !known.has(word)) {
            const isNew = TYPES.includes(before) || before === ',' && isDeclared(words, index);
            if (!isNew || /^(gl|cogl)_|__/.test(word))
                fail(`“${word}” isn’t known in a shader`, index);
            known.add(word);
            if (/^\s*\(/.test(words.slice(index + word.length)))
                fail('A shader can’t have functions of its own', index);
        }
        before = word;
    }
    return code.trimEnd();
}

/** Whether a word after a comma is one of several that are declared together: float a = 1.0, b = 2.0; */
function isDeclared(words, index) {
    const line = words.slice(Math.max(words.lastIndexOf(';', index), words.lastIndexOf('{', index),
        words.lastIndexOf('}', index)) + 1, index);
    let deep = 0;
    for (const letter of line)
        deep += {'(': 1, ')': -1}[letter] ?? 0;
    return !deep && new RegExp(`^\\s*(const\\s+)?(${TYPES.join('|')})\\s+[A-Za-z_]`).test(line);
}
