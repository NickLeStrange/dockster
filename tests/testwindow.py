#!/usr/bin/python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""A window with most of what apps are made of, to see it in a theme's colours. testwindow.py 4|3 (the version of
GTK) [stays]. With "stays" there is one of it, which goes on without a window until it is told to quit."""
import sys

import gi

version, stays = sys.argv[1], "stays" in sys.argv
gi.require_version("Gtk", f"{version}.0")
if version == "4":
    gi.require_version("Adw", "1")
    from gi.repository import Adw
from gi.repository import Gio, Gtk  # noqa: E402

TEXT = "Written on a page of text."


def four(app):
    window = Adw.ApplicationWindow(application=app, title="An App", default_width=720, default_height=620)
    side, bar = Gtk.ListBox(css_classes=["navigation-sidebar"]), Adw.HeaderBar()
    for name in ("Home", "Pictures", "Music"):
        side.append(Gtk.Label(label=name, xalign=0))
    side.select_row(side.get_row_at_index(0))
    bar.pack_start(Gtk.Button(icon_name="list-add-symbolic"))
    page = Adw.PreferencesPage()
    group = Adw.PreferencesGroup(title="A group", description="What it is about.")
    group.add(Adw.SwitchRow(title="A switch", subtitle="And what it does", active=True))
    group.add(Adw.EntryRow(title="Your name"))
    group.add(Adw.SpinRow.new_with_range(0, 9, 1))
    buttons = Gtk.Box(spacing=8, margin_top=12)
    for name, style in (("Plain", ""), ("Suggested", "suggested-action"), ("Delete", "destructive-action")):
        buttons.append(Gtk.Button(label=name, css_classes=[style] if style else []))
    buttons.append(Gtk.CheckButton(label="Checked", active=True))
    buttons.append(Gtk.LinkButton(label="A link", uri="https://example.org"))
    group.add(buttons)
    group.add(Gtk.ProgressBar(fraction=0.6, margin_top=12))
    text = Gtk.TextView(height_request=90, margin_top=12, left_margin=8, top_margin=8)
    text.get_buffer().set_text(TEXT)
    group.add(text)
    page.add(group)
    content, left = Adw.ToolbarView(content=page), Adw.ToolbarView(content=side)
    content.add_top_bar(bar)
    left.add_top_bar(Adw.HeaderBar())
    window.set_content(Adw.OverlaySplitView(content=content, sidebar=left))
    window.present()


def three(app):
    window = Gtk.ApplicationWindow(application=app, default_width=720, default_height=620)
    bar = Gtk.HeaderBar(title="An Older App", show_close_button=True)
    bar.pack_start(Gtk.Button.new_from_icon_name("list-add-symbolic", Gtk.IconSize.BUTTON))
    window.set_titlebar(bar)
    across, side, stack = Gtk.Box(), Gtk.StackSidebar(), Gtk.Stack()
    page = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12, margin=18)
    stack.add_titled(page, "one", "Home")
    stack.add_titled(Gtk.Label(label="Two"), "two", "Pictures")
    side.set_stack(stack)
    page.add(Gtk.Label(label="Written on the window", xalign=0))
    page.add(Gtk.Entry(text="Your name"))
    buttons = Gtk.Box(spacing=8)
    for name, style in (("Plain", ""), ("Suggested", "suggested-action"), ("Delete", "destructive-action")):
        button = Gtk.Button(label=name)
        button.get_style_context().add_class(style or "plain")
        buttons.add(button)
    buttons.add(Gtk.CheckButton(label="Checked", active=True))
    buttons.add(Gtk.Switch(active=True, valign=Gtk.Align.CENTER))
    buttons.add(Gtk.LinkButton(label="A link", uri="https://example.org"))
    page.add(buttons)
    page.add(Gtk.ProgressBar(fraction=0.6))
    scale = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, 0, 10, 1)
    scale.set_value(4)
    page.add(scale)
    book, text = Gtk.Notebook(), Gtk.TextView(height_request=90)
    text.get_buffer().set_text(TEXT)
    book.append_page(text, Gtk.Label(label="A tab"))
    book.append_page(Gtk.Label(label="Other"), Gtk.Label(label="Another"))
    page.add(book)
    rows = Gtk.ListStore(str, str)
    for name in ("One", "Two", "Three"):
        rows.append([name, "of a list"])
    tree = Gtk.TreeView(model=rows)
    for i, title in enumerate(("Name", "Kind")):
        tree.append_column(Gtk.TreeViewColumn(title, Gtk.CellRendererText(), text=i))
    tree.set_cursor(Gtk.TreePath(1))
    page.add(tree)
    across.add(side)
    across.pack_start(stack, True, True, 0)
    window.add(across)
    window.show_all()


kind = Adw.Application if version == "4" else Gtk.Application
app = kind(application_id=f"io.github.dockster.Window{version}", flags=Gio.ApplicationFlags.NON_UNIQUE if not stays else 0)
app.connect("activate", four if version == "4" else three)
if stays:
    app.connect("startup", lambda app: app.hold())
    quit_it = Gio.SimpleAction(name="quit")
    quit_it.connect("activate", lambda *_: app.quit())
    app.add_action(quit_it)
app.run([])
