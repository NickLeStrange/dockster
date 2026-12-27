// SPDX-License-Identifier: GPL-2.0-or-later
//
// A row for a hotkey: shows it, asks for another by pressing it, and says when something else has the same one.

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {iconButton, resetButton} from './rows.js';

const GNOME = ['org.gnome.desktop.wm.keybindings', 'org.gnome.shell.keybindings', 'org.gnome.mutter.keybindings',
    'org.gnome.mutter.wayland.keybindings', 'org.gnome.settings-daemon.plugins.media-keys'];
const {CONTROL_MASK, ALT_MASK, SUPER_MASK, SHIFT_MASK} = Gdk.ModifierType;

/** An accelerator, as comparable. */
function same(accelerator) {
    const [ok, key, mods] = Gtk.accelerator_parse(accelerator);
    return ok && key ? `${Gdk.keyval_to_lower(key)}/${mods}` : null;
}

export function label(accelerator) {
    const [ok, key, mods] = Gtk.accelerator_parse(accelerator);
    return ok && key ? Gtk.accelerator_get_label(key, mods) : '';
}

/** What GNOME itself does with it, or null. */
function usedByGnome(accelerator) {
    const wanted = same(accelerator), source = Gio.SettingsSchemaSource.get_default();
    for (const id of GNOME) {
        const schema = source.lookup(id, true);
        if (!schema)
            continue;
        const settings = new Gio.Settings({settings_schema: schema});
        for (const key of schema.list_keys()) {
            if (schema.get_key(key).get_value_type().dup_string() === 'as' &&
                settings.get_strv(key).some(a => same(a) === wanted))
                return schema.get_key(key).get_summary() || key;
        }
    }
    return null;
}

/** What else has the same hotkey, in words. others: the rest of the dock's, [key, title] */
function conflict(settings, key, others, accelerator) {
    const own = others.find(([other]) =>
        other !== key && settings.get_strv(other).some(a => same(a) === same(accelerator)));
    const name = own ? _(own[1]) : usedByGnome(accelerator);
    if (!name)
        return '';
    return `\n⚠ ${own ? _('Also used by the dock, for “{name}”.', {name}) : _('Also used by GNOME, for “{name}”.', {name})} ${
        _('Only one of them will work.')}`;
}

/** Waits for keys to be pressed. */
function ask(window, title, done) {
    const page = new Adw.StatusPage({
        icon_name: 'preferences-desktop-keyboard-symbolic',
        title: _('Press the new keys'),
        description: _('Hold Super (the Windows key), Ctrl or Alt, and press another key.\n\nBackspace: no hotkey. Escape: leave it as it is.'),
    });
    const view = new Adw.ToolbarView({content: page});
    view.add_top_bar(new Adw.HeaderBar());
    const dialog = new Adw.Window({
        title,
        modal: true,
        transient_for: window,
        default_width: 420,
        default_height: 340,
        content: view,
    });
    const keys = new Gtk.EventControllerKey({propagation_phase: Gtk.PropagationPhase.CAPTURE});
    keys.connect('key-pressed', (_c, keyval, _code, state) => {
        const mods = state & Gtk.accelerator_get_default_mod_mask();
        if (!mods && keyval === Gdk.KEY_Escape) {
            dialog.close();
        } else if (!mods && keyval === Gdk.KEY_BackSpace) {
            done([]);
            dialog.close();
        } else {
            const key = keyval === Gdk.KEY_ISO_Left_Tab ? Gdk.KEY_Tab : Gdk.keyval_to_lower(keyval);
            const function_ = keyval >= Gdk.KEY_F1 && keyval <= Gdk.KEY_F35;
            // One key alone couldn't be typed any more.
            if (Gtk.accelerator_valid(key, mods) && (function_ || mods & (CONTROL_MASK | ALT_MASK | SUPER_MASK))) {
                done([Gtk.accelerator_name(key, mods)]);
                dialog.close();
            } else if (mods & ~SHIFT_MASK || !mods) {
                page.title = _('That doesn’t work alone');
            }
        }
        return Gdk.EVENT_STOP;
    });
    dialog.add_controller(keys);
    dialog.connect('map', () => dialog.get_surface().inhibit_system_shortcuts(null)); // or GNOME acts on them first
    dialog.present();
    return dialog;
}

/** all: as HOTKEYS in choices.js, where the title and the help are from */
export function hotkeyRow(settings, window, key, english, help, all) {
    const title = _(english), row = new Adw.ActionRow({title});
    const change = new Gtk.Button({valign: Gtk.Align.CENTER, tooltip_text: _('Change it')});
    change.connect('clicked', () => ask(window, title, accelerators => settings.set_strv(key, accelerators)));
    const none = iconButton('edit-clear-symbolic', _('No hotkey'), () => settings.set_strv(key, []));
    const reset = resetButton(settings, key);
    [reset, none, change].forEach(button => row.add_suffix(button));
    row.activatable_widget = change;
    const sync = () => {
        const [accelerator] = settings.get_strv(key);
        change.label = accelerator ? label(accelerator) : _('None');
        none.visible = Boolean(accelerator);
        reset.visible = settings.get_user_value(key) !== null;
        row.subtitle = GLib.markup_escape_text(_(help) + (accelerator ? conflict(settings, key, all, accelerator) : ''),
            -1);
    };
    sync();
    all.forEach(([other]) => settings.connect(`changed::${other}`, sync));
    return row;
}
