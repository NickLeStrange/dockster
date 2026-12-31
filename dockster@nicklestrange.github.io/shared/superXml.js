// SPDX-License-Identifier: GPL-2.0-or-later
//
// Reads the XML of a super theme: elements, attributes, text and comments, nothing else. What is wrong is told with
// the line it is on, in words for whoever is making the theme.

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
const NAME = '[A-Za-z_][\\w.-]*';
const LARGEST = 1 << 20; // characters
const DEEPEST = 40;
const CDATA = '<![CDATA[';

export class ThemeError extends Error {
    constructor(message, line = 0) {
        super(line ? `Line ${line}: ${message}` : message);
        this.line = line;
        this.what = message;
    }
}

class Element {
    constructor(name, attributes, line) {
        this.name = name;
        this.attributes = attributes;
        this.line = line;
        this.children = [];
        this.text = '';
    }

    get(key, usual = null) {
        return this.attributes.get(key) ?? usual;
    }

    has(key) {
        return this.attributes.has(key);
    }
}

export function readXml(text) {
    if (text.length > LARGEST)
        throw new ThemeError('The theme is larger than 1 MB');
    let at = 0, line = 1, root = null;
    const open = [];
    const fail = message => {
        throw new ThemeError(message, line);
    };
    const take = length => {
        for (const letter of text.slice(at, at + length))
            line += letter === '\n';
        at += length;
    };
    const plain = value => value.replace(/&(#?\w+);?/g, (_all, name) => ENTITIES[name] ?? fail(`“&${name};” isn’t known`));
    const upTo = (end, what) => {
        const found = text.indexOf(end, at);
        if (found < 0)
            fail(`${what} isn’t closed: “${end}” is missing`);
        take(found + end.length - at);
    };
    const tag = new RegExp(`<(${NAME})((?:\\s+${NAME}\\s*=\\s*(?:"[^"<]*"|'[^'<]*'))*)\\s*(/?)>`, 'y');
    while (at < text.length) {
        if (text.startsWith('<!--', at)) {
            upTo('-->', 'A comment');
        } else if (text.startsWith('<?', at)) {
            upTo('?>', 'The first line');
        } else if (text.startsWith(CDATA, at)) { // as it stands: for shaders
            const from = at + CDATA.length, end = text.indexOf(']]>', from);
            if (open.length)
                open.at(-1).text += text.slice(from, Math.max(from, end));
            upTo(']]>', CDATA);
        } else if (text.startsWith('<!', at)) {
            fail('“<!” is only for comments: <!-- like this -->');
        } else if (text.startsWith('</', at)) {
            const name = text.slice(at).match(new RegExp(`^</(${NAME})\\s*>`));
            const last = open.pop();
            if (!name || !last)
                fail('This closes something that isn’t open');
            if (name[1] !== last.name)
                fail(`</${name[1]}> is here, but <${last.name}> from line ${last.line} is still open`);
            take(name[0].length);
        } else if (text[at] === '<') {
            tag.lastIndex = at;
            const found = tag.exec(text);
            if (!found) {
                const near = text.slice(at).split('\n', 1)[0].slice(0, 40);
                fail(`“${near}” isn’t right. Is a quote or a > missing?`);
            }
            const attributes = new Map();
            for (const [, key, value] of found[2].matchAll(new RegExp(`(${NAME})\\s*=\\s*("[^"]*"|'[^']*')`, 'g'))) {
                if (attributes.has(key))
                    fail(`${key} is there twice`);
                attributes.set(key, plain(value.slice(1, -1)));
            }
            const element = new Element(found[1], attributes, line);
            if (open.length)
                open.at(-1).children.push(element);
            else if (root)
                fail(`<${element.name}> comes after the end of the theme`);
            else
                root = element;
            if (!found[3])
                open.push(element);
            if (open.length > DEEPEST)
                fail('Too many elements inside each other');
            take(found[0].length);
        } else {
            const next = text.indexOf('<', at), words = text.slice(at, next < 0 ? undefined : next);
            if (open.length)
                open.at(-1).text += plain(words);
            else if (words.trim())
                fail(`“${words.trim().slice(0, 30)}” is outside the theme`);
            take(words.length);
        }
    }
    if (open.length)
        throw new ThemeError(`<${open.at(-1).name}> is never closed`, open.at(-1).line);
    return root ?? fail('This is empty');
}
