// SPDX-License-Identifier: GPL-2.0-or-later
//
// The terminals that can open an app (dock/launching.js): the program, its name, and what goes before a command.

import GLib from 'gi://GLib';

const TERMINALS = [
    ['xdg-terminal-exec', 'Your PC’s usual one', []],
    ['ptyxis', 'Ptyxis (Terminal)', ['--new-window', '--']],
    ['kgx', 'Console', ['--']],
    ['gnome-terminal', 'GNOME Terminal', ['--']],
    ['konsole', 'Konsole', ['-e']],
    ['ghostty', 'Ghostty', ['-e']],
    ['kitty', 'kitty', []],
    ['alacritty', 'Alacritty', ['-e']],
    ['foot', 'foot', []],
    ['wezterm', 'WezTerm', ['start', '--']],
    ['tilix', 'Tilix', ['-e']],
    ['xfce4-terminal', 'Xfce Terminal', ['-x']],
    ['xterm', 'XTerm', ['-e']],
];

/** Those this PC has, best first. */
export const terminals = () => TERMINALS.filter(([program]) => GLib.find_program_in_path(program))
    .map(([program, name, before]) => ({program, name, before}));

/** The one to use, or null: there is none. */
export const terminalFor = settings =>
    terminals().find(({program}) => program === settings.get_string('terminal')) ?? terminals()[0] ?? null;
