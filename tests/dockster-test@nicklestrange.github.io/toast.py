# SPDX-License-Identifier: GPL-2.0-or-later
"""A message an app pops up itself, for the part "popups" of the tests: a window that says it is a notification. toast.py NAME"""
import sys

import gi

gi.require_version("Gdk", "3.0")
gi.require_version("Gtk", "3.0")
from gi.repository import Gdk, Gtk  # noqa: E402

window = Gtk.Window(title=sys.argv[1], type_hint=Gdk.WindowTypeHint.NOTIFICATION, decorated=False, accept_focus=False)
window.set_default_size(280, 70)
window.add(Gtk.Label(label=f"A message from {sys.argv[1]}"))
window.show_all()
window.move(500, 200)
Gtk.main()
