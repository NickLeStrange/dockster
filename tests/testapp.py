#!/usr/bin/python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Minimal GTK 4 app for the shell test, dark so that it stands out from the white background. Drag from it, and it is
~/drag me.txt that is dragged, or $DOCKSTER_DRAG. Its actions "busy" and "idle" say so to the desktop; "half" says that a task is half
done, under another name than its own. "notify" sends a notification and "clear" takes the last one back; "unread"
says that 120 messages are; "another" opens one more window; "song" and "game" play a sound each, from a process of their own, until "quiet". With "tabs" it has some, as a browser does.
Usage: testapp.py <app-id> [title [tabs]]"""
import math
import os
import struct
import subprocess
import sys
import wave
from pathlib import Path

import gi

gi.require_version("Gtk", "4.0")
gi.require_version("Gdk", "4.0")
from gi.repository import Gdk, Gio, GLib, Gtk, Pango  # noqa: E402

app_id = sys.argv[1]
title = sys.argv[2] if len(sys.argv) > 2 else app_id
app = Gtk.Application(application_id=app_id)


def activate(application):
    count = len(application.get_windows())
    name = f"{title} {count + 1}" if count else title
    Gtk.Settings.get_default().props.gtk_application_prefer_dark_theme = True
    win = Gtk.ApplicationWindow(application=application, title=name, default_width=640, default_height=420)
    label = Gtk.Label(label=name)
    files = Gdk.FileList.new_from_list([Gio.File.new_for_path(os.environ.get("DOCKSTER_DRAG", str(Path.home() / "drag me.txt")))])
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


sent, playing = [], []


def bus(method, *args):
    return app.get_dbus_connection().call_sync("org.freedesktop.Notifications", "/org/freedesktop/Notifications",
                                               "org.freedesktop.Notifications", method, *args, None, 0, 5000, None)


def notify(*_args):
    text = GLib.Variant("(susssasa{sv}i)", (title, 0, "", f"Message {len(sent) + 1}", "Hello", [], {}, -1))
    sent.append(bus("Notify", text)[0])


def clear(*_args):
    bus("CloseNotification", GLib.Variant("(u)", (sent.pop(),)))


def unread(*_args):
    props = {"count": GLib.Variant("x", 120), "count-visible": GLib.Variant("b", True)}
    app.get_dbus_connection().emit_signal(None, "/test", "com.canonical.Unity.LauncherEntry", "Update",
                                          GLib.Variant("(sa{sv})", (f"application://{app_id}.desktop", props)))


def play(name, tone):
    path = f"/tmp/{name}.wav"
    with wave.open(path, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(8000)
        out.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(i / 8000 * tone * math.tau))) for i in range(8000 * 120)))
    playing.append(subprocess.Popen(["sh", "-c", f"pw-play -P '{{media.name=\"{name}\"}}' '{path}'; true"], start_new_session=True))


def quiet(*_args):
    while playing:
        subprocess.run(["pkill", "-s", str(playing.pop().pid)], check=False)


for name, does in {"notify": notify, "clear": clear, "another": lambda *_: activate(app), "unread": unread, "quiet": quiet,
                   "song": lambda *_: play("A song", 440), "game": lambda *_: play("A game", 330)}.items():
    action = Gio.SimpleAction(name=name)
    action.connect("activate", does)
    app.add_action(action)
for name, does in {"busy": lambda *_: app.mark_busy(), "idle": lambda *_: app.unmark_busy(), "half": half}.items():
    action = Gio.SimpleAction(name=name)
    action.connect("activate", does)
    app.add_action(action)
app.connect("activate", activate)
app.run([sys.argv[0]])
