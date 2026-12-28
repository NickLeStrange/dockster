// SPDX-License-Identifier: GPL-2.0-or-later
//
// What Dockster's windows can ask of the dock (dock/shellService.js), as they run outside GNOME Shell.

export const PATH = '/io/github/nicklestrange/dockster';
export const INTERFACE = 'io.github.nicklestrange.dockster.Notes';

/** New: a sticky note with that title, to write in; says its id. Open: shows it. */
export const XML = `<node><interface name="${INTERFACE}">
    <method name="New"><arg type="s" direction="in" name="title"/><arg type="s" direction="out" name="id"/></method>
    <method name="Open"><arg type="s" direction="in" name="id"/></method>
</interface></node>`;
