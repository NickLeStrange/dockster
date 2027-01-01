// SPDX-License-Identifier: GPL-2.0-or-later
//
// The colours and shapes of Dockster's own settings window: GNOME's parts, in clothes of its own. In high contrast it
// keeps GNOME's. While a super theme colours apps, they are the theme's, and change with it at once.

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {variablesIn} from '../shared/appColours.js';
import {followSheet, sheetNow} from '../shared/appFiles.js';

const variables = ({back, side, panel, stage, hover, line, text, dim, accent, ink, off}) => `
    --window-bg-color: ${back}; --window-fg-color: ${text};
    --view-bg-color: ${back}; --view-fg-color: ${text};
    --headerbar-bg-color: ${back}; --headerbar-fg-color: ${text}; --headerbar-backdrop-color: ${back};
    --sidebar-bg-color: ${side}; --sidebar-fg-color: ${text}; --sidebar-backdrop-color: ${side};
    --card-bg-color: ${panel}; --card-fg-color: ${text}; --card-shade-color: ${line};
    --dialog-bg-color: ${back}; --dialog-fg-color: ${text};
    --popover-bg-color: ${panel}; --popover-fg-color: ${text};
    --accent-bg-color: ${accent}; --accent-fg-color: ${ink}; --accent-color: ${accent};
    --dockster-stage: ${stage}; --dockster-hover: ${hover}; --dockster-dim: ${dim}; --dockster-off: ${off};`;

const DARK = {back: '#17132b', side: '#110e21', panel: '#241e40', stage: '#1c1734', hover: '#332b58', line: '#352d58',
    text: '#f5f1ff', dim: '#b9b0d3', accent: '#ffc76b', ink: '#241c3c', off: '#5d5480'};
const LIGHT = {back: '#f5f2fb', side: '#ebe5f6', panel: '#ffffff', stage: '#2b2446', hover: '#e6def4', line: '#e9e3f4',
    text: '#241c3c', dim: '#5f5678', accent: '#6b3fc9', ink: '#ffffff', off: '#8d84a3'};

const RULES = `
window.dockster { ${variables(LIGHT)} }
window.dockster.dark { ${variables(DARK)} }
.dockster .page-title { font-size: 1.8em; font-weight: 700; }
.dockster .kind { font-size: 1.2em; font-weight: 700; }
.dockster .dim-label, .dockster .dimmed, .dockster .subtitle, .dockster .description {
    color: var(--dockster-dim); opacity: 1; }
.dockster list.boxed-list, .dockster .card { border-radius: 18px; box-shadow: none; }
.dockster list.boxed-list > row:first-child { border-top-left-radius: 18px; border-top-right-radius: 18px; }
.dockster list.boxed-list > row:last-child { border-bottom-left-radius: 18px; border-bottom-right-radius: 18px; }
.dockster row.activatable:hover { background: var(--dockster-hover); }
.dockster switch:not(:checked) { background: var(--dockster-off); }
.dockster .topics { background: none; padding: 0 10px 10px; }
.dockster .topics > row { border-radius: 12px; padding: 0 14px; min-height: 44px; margin: 1px 0; }
.dockster .topics > row:selected { background: var(--accent-bg-color); color: var(--accent-fg-color);
    font-weight: 600; }
.dockster .topics.searching > row:selected { background: none; color: inherit; font-weight: inherit; }
.dockster .choice { background: var(--card-bg-color); border-radius: 18px; padding: 12px; font-weight: normal; }
.dockster .choice:hover { background: var(--dockster-hover); }
.dockster flowboxchild { background: none; border-radius: 16px; padding: 3px; }
.dockster flowboxchild .look { background: var(--card-bg-color); border-radius: 13px; padding: 6px; margin: 0; }
.dockster flowboxchild:hover .look { background: var(--dockster-hover); }
.dockster .choice:checked, .dockster flowboxchild:selected .look { box-shadow: inset 0 0 0 3px var(--accent-bg-color); }
.scene { border-radius: 18px; color: #ffffff; }

.dockster .maps > row { border-radius: 12px; padding: 8px 14px; margin: 1px 0; }
.dockster .maps { background: none; padding: 0 10px 10px; }
.dockster .maps > row:selected { background: var(--accent-bg-color); color: var(--accent-fg-color); }
.dockster .maps > row:selected .dim-label { color: inherit; }
.colour { min-width: 26px; min-height: 26px; padding: 0; border-radius: 99px; }
.dockster .topic-text { background: var(--card-bg-color); color: var(--card-fg-color); }
.sign { padding: 2px; min-width: 32px; min-height: 32px; font-size: 1.2em; }

.hint { background: rgba(20, 15, 40, 0.85); color: #ffffff; border-radius: 99px; padding: 6px 16px; }
.dockster .widget-card { background: var(--card-bg-color); border-radius: 18px; }
.dockster .widget-card > button { border-radius: 18px 18px 0 0; padding: 0; background: none; font-weight: normal; }
.dockster .widget-card > button:hover { background: var(--dockster-hover); }
.dockster .widget-card .stage { background: var(--dockster-stage); border-radius: 18px 18px 0 0; }
.dockster .found { animation: dockster-found 1.6s ease-out; }
@keyframes dockster-found { from { background: var(--accent-bg-color); } to { background: transparent; } }
`;

// What only these windows have, from the theme's colours
const OF_THEME = `
    --dockster-stage: color-mix(in srgb, var(--window-bg-color) 88%, black);
    --dockster-hover: color-mix(in srgb, var(--card-bg-color) 88%, var(--window-fg-color));
    --dockster-dim: color-mix(in srgb, var(--window-fg-color) 78%, var(--window-bg-color));
    --dockster-off: color-mix(in srgb, var(--window-fg-color) 45%, var(--window-bg-color));`;

let worn = null; // the theme's colours, as in its sheet

const wornColour = name => {
    const colour = new Gdk.RGBA();
    colour.parse(worn.match(new RegExp(`--${name}: ([^;]+);`))[1]);
    return `#${[colour.red, colour.green, colour.blue]
        .map(part => Math.round(part * 255).toString(16).padStart(2, '0')).join('')}`;
};

/** The colours behind what is drawn, and of what is chosen. */
export function drawingColours() {
    const {dark, high_contrast: isPlain} = Adw.StyleManager.get_default();
    if (worn && !isPlain)
        return {back: wornColour('window-bg-color'), accent: wornColour('accent-bg-color')};
    const [plain, own] = dark ? ['#222226', DARK] : ['#fafafb', LIGHT];
    return {back: isPlain ? plain : own.back, accent: isPlain ? '#3584e4' : own.accent};
}

/** Dresses the window, and follows the PC from light to dark and back, and the super theme. */
export function dress(window) {
    window.add_css_class('dockster-own');
    const provider = new Gtk.CssProvider(), ofTheme = new Gtk.CssProvider();
    provider.load_from_string(RULES);
    Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), provider,
        Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), ofTheme,
        Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION + 1);
    const manager = Adw.StyleManager.get_default();
    const sync = () => {
        for (const [name, on] of [['dockster', !manager.high_contrast], ['dark', manager.dark]]) {
            if (on)
                window.add_css_class(name);
            else
                window.remove_css_class(name);
        }
    };
    sync();
    const wear = () => {
        const sheet = sheetNow(), now = sheet && variablesIn(sheet);
        if (now === worn)
            return;
        worn = now;
        ofTheme.load_from_string(worn ? `window.dockster { ${worn}${OF_THEME} }` : '');
    };
    wear();
    window.followed = followSheet(() => GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
        wear();
        return GLib.SOURCE_REMOVE;
    }));
    ['notify::dark', 'notify::high-contrast'].forEach(signal => manager.connect(signal, sync));
}
