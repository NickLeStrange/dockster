// SPDX-License-Identifier: GPL-2.0-or-later
//
// Fly-outs, menus and names in the style of the super theme a dock wears: its <panel> says the colours of what is in
// them, and is a frame round them (superFrame.js). The colour behind stays a plain one (panelSkin.js), so Blur my Shell
// can blur it.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {cssColour} from '../shared/colours.js';
import {frameJobs, PanelFrame} from './superFrame.js';

const FOLDER = GLib.build_filenamev([GLib.get_user_cache_dir(), 'dockster', 'super-themes']);

/** These have a background of their own, and say which colour shows on it: what is in them has that. */
const OWN_GROUND = ['.dockster-note', '.dockster-weather-scene', '.dockster-suggested', '.button:checked', '.icon-button:checked',
    '.dockster-start-new', '.dockster-destructive', '.dockster-trash-full', '.dockster-widget-tile', '.dockster-workspace-tile',
    '.dockster-key', '.dockster-preview-media', '.toggle-switch'];

/** What the keyboard can be on gets an edge. */
const FOCUSED = ['.button', '.icon-button', '.dockster-item', '.dockster-stack-item', '.dockster-start-row', '.dockster-notice',
    '.dockster-round-button', '.dockster-preview'];

/** St has no way to set colours for all that is in something, but a stylesheet. */
function styleOf({ink, accent, accentInk, button, font, colour, round, edge: shown}) {
    const all = classes => classes.map(name => `.dockster-super-panel ${name}`).join(', ');
    const face = cssColour(button ?? ink, button ? 1 : 0.1), edge = cssColour(accent, 0.45 * shown);
    const pointed = cssColour(accent.map((v, i) => v * 0.88 + colour[i] * 0.12), 1); // still like the accent
    const buttons = ['.button', '.icon-button', 'StEntry'];
    return `
.dockster-super-panel, ${all(['.popup-menu-item', 'StLabel', 'StIcon', ...buttons])} { color: ${cssColour(ink, 1)}; }
${all(buttons)} { background-color: ${face}; border: 1px solid ${edge}; }
${all(buttons.map(name => `${name}:hover`))} { background-color: ${cssColour(accent, 0.28)}; }
${all(['.popup-menu-item:hover', '.popup-menu-item:selected', '.dockster-item:hover', '.dockster-item:focus',
        '.dockster-stack-item:hover', '.dockster-preview:hover'])} { background-color: ${cssColour(accent, 0.22)}; }
${all(['.dockster-suggested', '.button:checked', '.icon-button:checked', '.dockster-start-new'])} {
  background-color: ${cssColour(accent, 1)}; color: ${cssColour(accentInk, 1)}; }
${all(['.dockster-suggested:hover', '.dockster-suggested:focus', '.button:checked:hover', '.icon-button:checked:hover'])} {
  background-color: ${pointed}; color: ${cssColour(accentInk, 1)}; }
${all(['.dockster-destructive', '.dockster-destructive:hover'])} { background-color: #c01c28; color: #ffffff; }
${all(OWN_GROUND.flatMap(name => [`${name} StLabel`, `${name} StIcon`]))} { color: inherit; }
${all(FOCUSED.map(name => `${name}:focus`))} { box-shadow: inset 0 0 0 2px ${cssColour(accent, 1)}; }
${all(['.dockster-suggested:focus', '.button:checked:focus', '.icon-button:checked:focus'])} {
  box-shadow: inset 0 0 0 2px ${cssColour(accentInk, 1)}; }
${['', ':hover', ':focus', ':active'].map(state => `.dockster-super-panel .dockster-start-row.dockster-start-drawn${state}`).join(', ')} {
  background-color: transparent; }
${['', ':hover', ':focus'].map(state => `.dockster-super-panel .dockster-note .dockster-note-title${state}`).join(', ')} {
  background-color: transparent; border: none; }
${all(['StLabel.hint-text', '.dockster-stack-note'])} { color: ${cssColour(ink, 0.75)}; }
${all(['.message', '.user-icon'])} { background-color: ${face}; color: ${cssColour(ink, 1)}; }
${all(['.slider'])} { -barlevel-active-background-color: ${cssColour(accent, 1)}; color: ${cssColour(ink, 1)}; }
${all(['.popup-separator-menu-item-separator'])} { background-color: ${shown ? edge : cssColour(ink, 0.14)}; }
${all(['.dockster-bubble-title'])} { color: ${cssColour(accent, 1)}; ${font ? `font-family: ${font};` : ''} }
.dockster-radial-text.dockster-super-panel StLabel { color: ${cssColour(ink, 1)}; ${font ? `font-family: ${font};` : ''} }
.dockster-super-panel .dockster-radial-dot { background-color: ${cssColour(ink, 0.3)}; }
.dockster-super-panel .dockster-radial-dot.dockster-radial-here { background-color: ${cssColour(accent, 1)}; }
.dockster-radial-arrow.dockster-super-panel { background-color: ${cssColour(button ?? colour, 0.95)};
  border: 1px solid ${edge}; }
.dockster-radial-arrow.dockster-super-panel:hover, .dockster-radial-arrow.dockster-super-panel:focus {
  background-color: ${cssColour(accent, 1)}; color: ${cssColour(accentInk, 1)}; }
StLabel.dockster-label { background-color: ${cssColour(colour, 1)}; color: ${cssColour(ink, 1)};
  border: 1px solid ${cssColour(accent, 0.8 * shown)}; border-radius: ${Math.min(round, 12)}px; ${font ? `font-family: ${font};` : ''} }
`;
}

const IN_USE = '#ff7800'; // GNOME's warning that the camera or the microphone is

/** What is written on the top bar, if the theme draws that (superTopBar.js). Its buttons may have their own look. */
function topStyleOf(theme) {
    const style = theme.topBarStyle(), bar = '#uiGroup #panel.dockster-super-top';
    if (!style)
        return '';
    const states = ['', ':hover', ':focus', ':active', ':checked'];
    const buttons = ['.panel-button', '.panel-button.clock-display']
        .flatMap(name => states.map(state => `${bar} ${name}${state}`));
    const clocks = states.map(state => `${bar} .panel-button.clock-display${state} .clock`);
    const clear = theme.topButton('other') ? `${buttons.concat(clocks).join(', ')} { box-shadow: none; }\n` : '';
    // (Ubuntu's sheet has a colour of their own for the icons)
    return `${bar} .panel-button { color: ${cssColour(style.ink, 1)}; }
${bar} .panel-button .system-status-icon { color: ${cssColour(style.ink, 1)} !important; }
${bar} .panel-button .system-status-icon.privacy-indicator { color: ${IN_USE} !important; }
${bar} .panel-button#panelActivities .workspace-dot { background-color: ${cssColour(style.ink, 1)}; }
${clear}`;
}

export class SuperPanels {
    constructor(docks) {
        this._docks = docks;
    }

    /** What panelLook() (panelSkin.js) gives for all that opens, or null: no dock wears a theme with a <panel>. */
    get look() {
        const {skin} = this;
        if (!skin)
            return null;
        const {colour, opacity, glass, round, padding} = this._style;
        return {colour, opacity, glass, gradient: null, radius: round, isChosen: false, dress: {skin, padding}};
    }

    get skin() {
        return this._style ? this.dressed : null;
    }

    /** What a dock wears (superSkin.js), or null: none has a super theme. */
    get dressed() {
        return this._docks.all.find(({skin}) => skin?.on)?.skin ?? null;
    }

    /** SuperTheme.panelStyle() */
    get style() {
        return this._style;
    }

    /** A dock got dressed, or undressed. */
    sync() {
        const skin = this.dressed;
        this._style = skin?.theme.panelStyle() ?? null;
        const css = this._style || skin?.theme.topBar
            ? `${this._style ? styleOf(this._style) : ''}${topStyleOf(skin.theme)}` : null;
        if (css === this._css)
            return;
        this._css = css;
        this._setSheet(css);
        if (this._style)
            frameJobs(skin).forEach(job => skin.pictures.get(job)); // made before the first one opens
    }

    /** The frame is read and cut (superFrame.js), so the first thing that opens needn't wait for it. */
    prepare() {
        const {look} = this;
        if (look)
            new PanelFrame(look.dress).destroy();
    }

    _setSheet(css) {
        const old = this._sheet, theme = St.ThemeContext.get_for_stage(global.stage).get_theme();
        this._sheet = null;
        if (css) {
            const name = GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, css, -1).slice(0, 16);
            this._sheet = Gio.File.new_for_path(GLib.build_filenamev([FOLDER, `panel-${name}.css`]));
            GLib.mkdir_with_parents(FOLDER, 0o700);
            GLib.file_set_contents(this._sheet.get_path(), css);
            theme.load_stylesheet(this._sheet);
        }
        if (old) {
            theme.unload_stylesheet(old);
            old.delete_async(GLib.PRIORITY_LOW, null, null);
        }
    }

    stop() {
        this._style = this._css = null;
        this._setSheet(null);
    }
}
