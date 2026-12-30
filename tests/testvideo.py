#!/usr/bin/python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""A window with a video in the middle of a page, for picture in picture: it moves while it plays, lets others control it
(MPRIS) and, with "sound", can be heard. What it was asked goes to /tmp/video.log, how many pictures it drew to /tmp/video.frames.
Usage: testvideo.py [sound|song [NAME]]: one tone, or a little tune with drums"""
import math
import random
import struct
import subprocess
import sys
import wave
from pathlib import Path

import cairo
import gi

gi.require_version("Gtk", "4.0")
from gi.repository import Gio, GLib, Gtk  # noqa: E402

ID, TITLE, SIZE, AT = "io.github.dockster.Video", "The Sea", (480, 270), (60, 90)
XML = """<node><interface name="org.mpris.MediaPlayer2"><property name="Identity" type="s" access="read"/>
<property name="DesktopEntry" type="s" access="read"/></interface>
<interface name="org.mpris.MediaPlayer2.Player"><method name="PlayPause"/><method name="Next"/><method name="Previous"/>
<method name="SetPosition"><arg type="o" direction="in"/><arg type="x" direction="in"/></method><method name="Seek"><arg type="x" direction="in"/></method>
<property name="PlaybackStatus" type="s" access="read"/><property name="Metadata" type="a{sv}" access="read"/>
<property name="CanSeek" type="b" access="read"/><property name="Position" type="x" access="read"/>
<property name="CanGoNext" type="b" access="read"/><property name="CanGoPrevious" type="b" access="read"/></interface></node>"""
app = Gtk.Application(application_id=ID)
NAME = sys.argv[2] if len(sys.argv) > 2 else "Test Video"
state = {"playing": True, "time": 0.0, "frames": 0, "title": TITLE}
LENGTH, COVER, RATE = 240, "/tmp/cover.png", 16000


def log(text):
    with open("/tmp/video.log", "a", encoding="utf-8") as out:
        out.write(f"{text}\n")


def draw(_area, cr, width, height):
    t = state["time"]
    for x in range(0, width, 8):
        for i, colour in enumerate(((0.95, 0.75, 0.45), (0.2, 0.45, 0.75), (0.1, 0.3, 0.55), (0.05, 0.18, 0.38))):
            cr.set_source_rgb(*(c * (0.9 + 0.1 * math.sin(t * 5 + i)) for c in colour))
            top = 0 if not i else height * (0.3 + 0.18 * i) + 14 * math.sin(x / (30 + 12 * i) + t * (3 + i))
            cr.rectangle(x, top, 8, height - top)
            cr.fill()
    cr.set_source_rgb(1, 0.95, 0.8)
    cr.arc(width * (0.2 + 0.6 * ((t / 12) % 1)), height * 0.22, 22, 0, math.tau)
    cr.fill()
    state["frames"] += 1
    Path("/tmp/video.frames").write_text(str(state["frames"]), encoding="utf-8")


def activate(_app):
    Gtk.Settings.get_default().props.gtk_application_prefer_dark_theme = True
    win = Gtk.ApplicationWindow(application=app, title=f"{TITLE} - {NAME}", default_width=800, default_height=560)
    page = Gtk.Fixed()
    page.put(Gtk.Label(label="A page with a video"), AT[0], 40)
    video = Gtk.DrawingArea(content_width=SIZE[0], content_height=SIZE[1])
    video.set_draw_func(draw)
    page.put(video, *AT)
    for i in range(4):
        page.put(Gtk.Label(label=f"Some text beside it, line {i + 1}"), AT[0] + SIZE[0] + 20, AT[1] + i * 30)
    win.set_child(page)

    def pop(*_args):  # as a browser takes its video out, and puts it back
        if state.get("out"):
            state.pop("out").destroy()
            return
        area = Gtk.DrawingArea()
        area.set_draw_func(draw)
        out = state["out"] = Gtk.Window(application=app, title="Picture-in-Picture", child=area, decorated=False,
                                        default_width=SIZE[0], default_height=SIZE[1])
        out.connect("close-request", lambda _window: bool(state.pop("out", None)) and False)
        out.present()

    action = Gio.SimpleAction(name="pop")
    action.connect("activate", pop)
    app.add_action(action)

    def tick(*_args):
        if state["playing"]:
            state["time"] += 1 / 30
            video.queue_draw()
        return True

    GLib.timeout_add(33, tick)
    win.present()


def handle(_bus, _sender, _path, _iface, method, params, invocation):
    log(f"{method} {' '.join(map(str, params.unpack()))}".strip())
    if method == "PlayPause":
        state["playing"] = not state["playing"]
        tell({"PlaybackStatus": status()})
    elif method == "Seek":
        state["time"] += params.unpack()[0] / 1e6
    elif method == "SetPosition":
        state["time"] = params.unpack()[1] / 1e6
    elif method == "Next":
        state.update(title="The Shore", time=0.0)
        tell({"Metadata": metadata()})
    invocation.return_value(None)


def tell(changed):
    app.get_dbus_connection().emit_signal(None, "/org/mpris/MediaPlayer2", "org.freedesktop.DBus.Properties", "PropertiesChanged",
                                          GLib.Variant("(sa{sv}as)", ("org.mpris.MediaPlayer2.Player", changed, [])))


def metadata():
    return GLib.Variant("a{sv}", {
        "xesam:title": GLib.Variant("s", state["title"]), "xesam:artist": GLib.Variant("as", ["The Waves"]),
        "xesam:album": GLib.Variant("s", "On the Shore"), "mpris:length": GLib.Variant("x", LENGTH * 10**6),
        "mpris:artUrl": GLib.Variant("s", f"file://{COVER}"), "mpris:trackid": GLib.Variant("o", "/song/1")})


def status():
    return GLib.Variant("s", "Playing" if state["playing"] else "Paused")


def value(_bus, _sender, _path, _iface, name):
    return {"Identity": GLib.Variant("s", "Test Video"), "DesktopEntry": GLib.Variant("s", ID), "PlaybackStatus": status(),
            "CanSeek": GLib.Variant("b", True), "CanGoNext": GLib.Variant("b", True), "CanGoPrevious": GLib.Variant("b", False),
            "Position": GLib.Variant("x", int(state["time"] * 1e6)), "Metadata": metadata()}[name]


def tone(i):
    return 6000 * math.sin(i / RATE * 440 * math.tau)


def song(i):
    """Half a second a chord: bass and three notes that fade, and a drum on each beat."""
    t, beat = i / RATE, i / RATE % 0.5
    root = (220, 175, 262, 196)[int(t / 2) % 4]
    fades = math.exp(-beat * 5)
    chord = sum(math.sin(t * root * step * math.tau) * loud * fades
                for step, loud in ((0.5, 1), (1, 0.8), (1.26, 0.6), (1.5, 0.6), (3 + int(t * 4) % 3, 0.5), (6, 0.25)))
    return 2600 * chord + 5000 * math.sin(60 * beat * math.tau) * math.exp(-beat * 14) + random.uniform(-2200, 2200) * math.exp(-(t % 0.25) * 30)


def startup(_app):
    cover = cairo.ImageSurface(cairo.FORMAT_ARGB32, 300, 300)
    draw(None, cairo.Context(cover), 300, 300)
    cover.write_to_png(COVER)
    bus = app.get_dbus_connection()
    for interface in Gio.DBusNodeInfo.new_for_xml(XML).interfaces:
        bus.register_object("/org/mpris/MediaPlayer2", interface, handle, value, None)
    Gio.bus_own_name_on_connection(bus, "org.mpris.MediaPlayer2.dockstertest", Gio.BusNameOwnerFlags.NONE, None, None)
    if {"sound", "song"} & set(sys.argv):
        sound = song if "song" in sys.argv else tone
        with wave.open("/tmp/film.wav", "wb") as out:
            out.setparams((1, 2, RATE, 0, "NONE", ""))
            tune = b"".join(struct.pack("<h", int(sound(i))) for i in range(RATE * (40 if sound is song else 200)))
            out.writeframes(tune * (5 if sound is song else 1))
        subprocess.Popen(["pw-play", "-P", f'{{media.name="{TITLE}"}}', "/tmp/film.wav"])


app.connect("startup", startup)
app.connect("activate", activate)
app.run([sys.argv[0]])
