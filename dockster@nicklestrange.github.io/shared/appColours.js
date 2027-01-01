// SPDX-License-Identifier: GPL-2.0-or-later
//
// The windows of apps in the colours of a super theme, as style sheets that apps read when they start: one for GTK 4,
// which also GNOME's own apps are made with, and one for GTK 3, that of older ones. Only colours: an app's sizes and
// shapes stay its own.

import {cssColour, isLight, mix} from './colours.js';

/** What warns is as GNOME has it on light, and on dark: [behind, as text] */
const WARNING = {
    light: {destructive: ['#e01b24', '#c30000'], success: ['#2ec27e', '#007c3d'], warning: ['#e5a50a', '#905400'],
        error: ['#e01b24', '#c30000']},
    dark: {destructive: ['#c01c28', '#ff938c'], success: ['#26a269', '#78e9ab'], warning: ['#cd9309', '#ffc252'],
        error: ['#c01c28', '#ff938c']},
};

/** Dockster's own windows are left out, as what GTK reads here would stay with them: they follow (window/style.js). */
const NOT_OURS = ':not(.dockster-own)';

const AWAY = 0.12; // so much like the window is a title bar that isn't of the one in use

/** Behind long texts and lists of files: paler paper, or a darker screen */
const viewOf = colour => isLight(colour) ? mix(colour, [255, 255, 255], 0.35) : mix(colour, [0, 0, 0], 0.18);

/** {name: colour} as GNOME's library for apps (libadwaita) knows them, with "-" in its names */
function namesOf({colour, ink, accent, accentInk, accentText, titlebar, titlebarInk, sidebar, sidebarInk, card}) {
    const light = isLight(colour), shade = cssColour([0, 0, 0], light ? 0.1 : 0.3);
    const names = {'accent-bg-color': accent, 'accent-fg-color': accentInk, 'accent-color': accentText};
    const places = {window: [colour, ink], view: [viewOf(colour), ink],
        headerbar: [titlebar, titlebarInk], sidebar: [sidebar, sidebarInk],
        'secondary-sidebar': [mix(sidebar, colour, 0.5), ink], card: [card, ink], dialog: [colour, ink],
        popover: [card, ink], thumbnail: [card, ink]};
    for (const [place, [ground, written]] of Object.entries(places)) {
        names[`${place}-bg-color`] = ground;
        names[`${place}-fg-color`] = written;
    }
    for (const place of ['headerbar', 'sidebar', 'secondary-sidebar']) {
        const ground = names[`${place}-bg-color`];
        names[`${place}-backdrop-color`] = mix(ground, colour, AWAY); // while another window is in use
        names[`${place}-border-color`] = mix(ground, names[`${place}-fg-color`], 0.2);
    }
    const css = Object.fromEntries(Object.entries(names).map(([name, value]) => [name, cssColour(value)]));
    for (const place of ['headerbar', 'sidebar', 'secondary-sidebar', 'card', 'popover'])
        css[`${place}-shade-color`] = shade;
    for (const [kind, [ground, text]] of Object.entries(WARNING[light ? 'light' : 'dark'])) {
        css[`${kind}-bg-color`] = ground;
        css[`${kind}-fg-color`] = '#ffffff';
        css[`${kind}-color`] = text;
    }
    return css;
}

const defined = names => Object.entries(names).map(([name, value]) => `@define-color ${name} ${value};`).join('\n');

/** For GTK 4. Who made their app before there were variables in CSS has the names with "_". */
function sheetFour(style) {
    const names = namesOf(style), old = Object.entries(names).map(([name, value]) => [name.replaceAll('-', '_'), value]);
    const line = cssColour(style.accent, 0.5), place = `window${NOT_OURS} toolbarview > .top-bar`;
    return `${defined(Object.fromEntries(old))}
${defined(oldNames(style))}
:root${NOT_OURS} {
${Object.entries(names).map(([name, value]) => `  --${name}: ${value};`).join('\n')}
}
${place} { background-color: ${names['headerbar-bg-color']}; color: ${names['headerbar-fg-color']};
  box-shadow: inset 0 -1px ${line}; }
${place}:backdrop { background-color: ${names['headerbar-backdrop-color']}; }
`;
}

/** The names older apps, and themes for GTK 3, have for them. */
function oldNames({colour, ink, accent, accentInk, titlebar, card}) {
    const view = viewOf(colour);
    const faint = mix(ink, colour, 0.45);
    const names = {bg: colour, fg: ink, base: view, text: ink, selected_bg: accent, selected_fg: accentInk};
    return Object.fromEntries([
        ...Object.entries(names).flatMap(([name, value]) => ['theme_', 'theme_unfocused_']
            .map(before => [`${before}${name}_color`, cssColour(value)])),
        ['insensitive_bg_color', cssColour(mix(colour, ink, 0.04))], ['insensitive_fg_color', cssColour(faint)],
        ['insensitive_base_color', cssColour(view)], ['borders', cssColour(mix(colour, ink, 0.2))],
        ['unfocused_borders', cssColour(mix(colour, ink, 0.15))], ['content_view_bg', cssColour(view)],
        ['text_view_bg', cssColour(view)], ['headerbar_bg_color', cssColour(titlebar)], ['card_bg_color', cssColour(card)],
    ]);
}

/**
 * For GTK 3. Its themes have most colours written out, so it says what the parts of a window are painted with. Only of
 * windows with a title bar of GTK's: one without may be see-through, as what is drawn over the whole screen, or as the
 * one that a menu with round corners is in.
 */
function sheetThree(style) {
    const {colour, ink, accent, accentInk, accentText, titlebar, titlebarInk, sidebar, sidebarInk, card} = style;
    const view = viewOf(colour);
    const edge = cssColour(mix(colour, ink, 0.22)), faint = cssColour(mix(ink, colour, 0.45));
    const face = mix(colour, ink, 0.1), pointed = mix(colour, ink, 0.17), pressed = mix(colour, ink, 0.25);
    const painted = (ground, written) => `background-color: ${cssColour(ground)}; color: ${cssColour(written)};`;
    const chosen = `${painted(accent, accentInk)} background-image: none;`;
    return `${defined(oldNames(style))}
window.background.csd:not(.popup), window.background.solid-csd:not(.popup), dialog.background {
  ${painted(colour, ink)} }
.view, iconview, treeview.view, textview text, list, list row { ${painted(view, ink)} }
headerbar, .titlebar:not(headerbar) { ${painted(titlebar, titlebarInk)} background-image: none;
  border-color: ${cssColour(accent, 0.5)}; box-shadow: none; }
headerbar:backdrop { ${painted(mix(titlebar, colour, AWAY), titlebarInk)} background-image: none; }
headerbar .title, headerbar .subtitle, headerbar button { color: ${cssColour(titlebarInk)}; }
.sidebar, .sidebar list, .sidebar list row, stacksidebar list, placessidebar list, placessidebar list row {
  ${painted(sidebar, sidebarInk)} }
button { ${painted(face, ink)} background-image: none; border-color: ${edge}; box-shadow: none; text-shadow: none; }
button:hover { ${painted(pointed, ink)} background-image: none; }
button:active, button:checked { ${painted(pressed, ink)} background-image: none; }
button.flat:not(:hover):not(:checked):not(:active), headerbar button:not(:hover):not(:checked):not(:active),
  button.titlebutton { background-color: transparent; border-color: transparent; }
headerbar button:hover, headerbar button:checked, headerbar button:active {
  ${painted(mix(titlebar, titlebarInk, 0.18), titlebarInk)} background-image: none; }
button.suggested-action { ${chosen} }
button.destructive-action { background-color: #c01c28; background-image: none; color: #ffffff; }
button:disabled, label:disabled, entry:disabled { color: ${faint}; }
entry, spinbutton:not(.vertical) { ${painted(view, ink)} background-image: none; border-color: ${edge}; }
entry:focus, spinbutton:focus { border-color: ${cssColour(accent)}; box-shadow: inset 0 0 0 1px ${cssColour(accent)}; }
menu, .menu, .context-menu, popover.background, menubar, .menubar, toolbar, .toolbar, actionbar > revealer > box {
  ${painted(card, ink)} background-image: none; border-color: ${edge}; }
menuitem:hover, menubar > menuitem:hover, modelbutton.flat:hover { ${painted(mix(card, accent, 0.35), ink)} }
frame > border, scrolledwindow, notebook, notebook > header, notebook > stack { border-color: ${edge}; }
notebook > header, notebook > stack:not(:only-child) { ${painted(colour, ink)} }
notebook > header tab { color: ${faint}; }
notebook > header tab:checked { color: ${cssColour(ink)}; box-shadow: inset 0 -3px ${cssColour(accent)}; }
.view:selected, iconview:selected, treeview.view:selected, textview text selection, entry selection, label selection,
  list row:selected, .sidebar list row:selected, placessidebar list row:selected, flowbox flowboxchild:selected,
  calendar:selected { ${chosen} }
switch:checked, check:checked, radio:checked, check:indeterminate, switch:checked slider {
  border-color: ${cssColour(accent)}; }
switch:checked, check:checked, radio:checked, check:indeterminate { ${chosen} }
switch:not(:checked), scale trough, progressbar trough, levelbar trough { background-color: ${cssColour(pressed)};
  background-image: none; border-color: ${edge}; }
scale highlight, progressbar progress, levelbar block.filled { background-color: ${cssColour(accent)};
  background-image: none; border-color: ${cssColour(accent)}; }
scrollbar { background-color: transparent; }
scrollbar slider { background-color: ${cssColour(ink, 0.4)}; }
separator { background-color: ${edge}; }
*:link, button.link, button.link label { color: ${cssColour(accentText)}; }
`;
}

/** The colours in such a sheet for GTK 4, for a window of Dockster's: the lines "--name: colour;" */
export const variablesIn = sheet => sheet.split(`:root${NOT_OURS} {\n`)[1]?.split('\n}')[0] ?? null;

/** {folder in that for settings: its style sheet}. style: SuperTheme.windowStyle() */
export const appSheets = style => ({'gtk-4.0': sheetFour(style), 'gtk-3.0': sheetThree(style)});
