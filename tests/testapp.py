#!/usr/bin/python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Minimal GTK 4 app for the shell test, dark so that it stands out from the white background. Drag from it, and it is
~/drag me.txt that is dragged. Its actions "busy" and "idle" say so to the desktop; "half" says that a task is half
done, under another name than its own. With "tabs" it has some, as a browser does.
Usage: testapp.py <app-id> [title [tabs]]"""
import sys
from pathlib import Path

import gi

gi.require_version("Gtk", "4.0")
gi.require_version("Gdk", "4.0")
from gi.repository import Gdk, Gio, GLib, Gtk, Pango  # noqa: E402

app_id = sys.argv[1]
title = sys.argv[2] if len(sys.argv) > 2 else app_id
app = Gtk.Application(application_id=app_id)


def activate(application):
    Gtk.Settings.get_default().props.gtk_application_prefer_dark_theme = True
    win = Gtk.ApplicationWindow(application=application, title=title, default_width=640, default_height=420)
    label = Gtk.Label(label=title)
    files = Gdk.FileList.new_from_list([Gio.File.new_for_path(str(Path.home() / "drag me.txt"))])
    label.add_controller(Gtk.DragSource(actions=Gdk.DragAction.COPY | Gdk.DragAction.MOVE,
                                        content=Gdk.ContentProvider.new_for_value(files)))
    if "tabs" in sys.argv[3:]:
        book = Gtk.Notebook()
        for name in ("News", "Mail", "A page with a name that is so long that nobody would want it in a menu as it is", *map(str, range(4, 13))):
            book.append_page(Gtk.Label(label=name), Gtk.Label(label=name, width_chars=3, ellipsize=Pango.EllipsizeMode.END))
        win.set_child(book)
    else:
        win.set_child(label)
    win.present()


def half(*_args):
    props = {"progress": GLib.Variant("d", 0.5), "progress-visible": GLib.Variant("b", True)}
    app.get_dbus_connection().emit_signal(None, "/test", "com.canonical.Unity.LauncherEntry", "Update",
                                          GLib.Variant("(sa{sv})", ("application://other-name.desktop", props)))


for name, does in {"busy": lambda *_: app.mark_busy(), "idle": lambda *_: app.unmark_busy(), "half": half}.items():
    action = Gio.SimpleAction(name=name)
    action.connect("activate", does)
    app.add_action(action)
app.connect("activate", activate)
app.run([sys.argv[0]])
