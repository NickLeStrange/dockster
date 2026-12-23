#!/usr/bin/python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Minimal GTK 4 app for the shell test, dark so that it stands out from the white background. Usage: testapp.py <app-id> [title]"""
import sys

import gi

gi.require_version("Gtk", "4.0")
from gi.repository import Gtk  # noqa: E402

app_id = sys.argv[1]
title = sys.argv[2] if len(sys.argv) > 2 else app_id
app = Gtk.Application(application_id=app_id)


def activate(application):
    Gtk.Settings.get_default().props.gtk_application_prefer_dark_theme = True
    win = Gtk.ApplicationWindow(application=application, title=title, default_width=640, default_height=420)
    win.set_child(Gtk.Label(label=title))
    win.present()


app.connect("activate", activate)
app.run([sys.argv[0]])
