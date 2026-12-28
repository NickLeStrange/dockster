#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""A stand-in for the user's systemd, for the test part "startup": a few made-up services. What it is asked to do is
written to /tmp/out/systemd.log, a line each. "stubborn.service" can't be stopped."""
import sys
from pathlib import Path

from gi.repository import Gio, GLib

LOG = Path("/tmp/out/systemd.log")
PATH, USR, OWN = "/org/freedesktop/systemd1", "/usr/lib/systemd/user", "/tmp/home/.config/systemd/user"
STARTS = ["default.target"]
# name: [title, runs, folder, state, wanted by, required by]
UNITS = {
    "music-server.service": ["Music for the whole house", True, USR, "enabled", STARTS, []],
    "pipewire.service": ["PipeWire Multimedia Service", True, USR, "enabled", STARTS, []],
    "pipewire.socket": ["PipeWire Multimedia Sockets", True, USR, "enabled", ["sockets.target"], []],
    "backup.service": ["Nightly backup", False, OWN, "enabled", STARTS, []],
    "stubborn.service": ["Never gives up", True, USR, "enabled", STARTS, []],
    "helper.service": ["Helps with something", True, USR, "static", [], []],
    "unused.service": ["Never used", False, USR, "disabled", [], []],
    "old-sync.service": ["Old sync", False, OWN, "masked", [], []],
    "dbus.service": ["D-Bus User Message Bus", True, USR, "static", [], []],
    "org.gnome.Shell@user.service": ["GNOME Shell", True, USR, "static", [], ["gnome-session@gnome.target"]],
    "app-io.github.dockster.Test@autostart.service": ["Test", True, "/run", "generated", [], []],
    "app-io.github.dockster.Quiet@autostart.service": ["Quiet", True, "/run", "generated", [], []],
}
BEFORE = {name: unit[3] for name, unit in UNITS.items()}
FILES = "<arg type='a(sss)' direction='out'/>"
XML = f"""<node><interface name='org.freedesktop.systemd1.Manager'>
<method name='Subscribe'/><method name='Unsubscribe'/><method name='Reload'/>
<method name='ListUnits'><arg type='a(ssssssouso)' direction='out'/></method>
<method name='ListUnitFilesByPatterns'><arg type='as' direction='in'/><arg type='as' direction='in'/><arg type='a(ss)' direction='out'/></method>
<method name='LoadUnit'><arg type='s' direction='in'/><arg type='o' direction='out'/></method>
<method name='StartUnit'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='o' direction='out'/></method>
<method name='StopUnit'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='o' direction='out'/></method>
<method name='MaskUnitFiles'><arg type='as' direction='in'/><arg type='b' direction='in'/><arg type='b' direction='in'/>{FILES}</method>
<method name='UnmaskUnitFiles'><arg type='as' direction='in'/><arg type='b' direction='in'/>{FILES}</method>
<method name='EnableUnitFiles'><arg type='as' direction='in'/><arg type='b' direction='in'/><arg type='b' direction='in'/><arg type='b' direction='out'/>{FILES}</method>
<method name='DisableUnitFiles'><arg type='as' direction='in'/><arg type='b' direction='in'/>{FILES}</method>
<signal name='JobRemoved'><arg type='u'/><arg type='o'/><arg type='s'/><arg type='s'/></signal>
<signal name='UnitFilesChanged'/></interface>
<interface name='org.freedesktop.systemd1.Unit'>
<property name='Description' type='s' access='read'/><property name='WantedBy' type='as' access='read'/>
<property name='RequiredBy' type='as' access='read'/><property name='CanStop' type='b' access='read'/>
<property name='UnitFileState' type='s' access='read'/></interface></node>"""
MANAGER, UNIT = Gio.DBusNodeInfo.new_for_xml(XML).interfaces
NAMES = list(UNITS)


def path_of(name):
    return f"{PATH}/unit/u{NAMES.index(name)}"


def listed():
    return [(name, title, "loaded", *(("active", "running") if runs else ("inactive", "dead")), "", path_of(name), 0, "", "/")
            for name, (title, runs, *_) in UNITS.items() if runs]


def call(bus, _sender, _path, interface, method, args, invocation):
    args, answer = args.unpack(), None
    if method == "ListUnits":
        answer = GLib.Variant("(a(ssssssouso))", (listed(),))
    elif method == "ListUnitFilesByPatterns":
        answer = GLib.Variant("(a(ss))", ([(f"{folder}/{name}", state) for name, (_, _, folder, state, *_) in UNITS.items()],))
    elif method == "LoadUnit":
        answer = GLib.Variant("(o)", (path_of(args[0]),))
    else:
        with LOG.open("a") as log:
            print(method, *(args[0] if args and isinstance(args[0], list) else args[:1]), file=log)
    if method in ("StartUnit", "StopUnit"):
        if args[0] == "stubborn.service":
            invocation.return_dbus_error("org.freedesktop.systemd1.Failed", "It won't")
            return
        UNITS[args[0]][1] = method == "StartUnit"
        answer = GLib.Variant("(o)", (f"{PATH}/job/1",))
        bus.emit_signal(None, PATH, interface, "JobRemoved", GLib.Variant("(uoss)", (1, f"{PATH}/job/1", args[0], "done")))
    elif method.endswith("UnitFiles"):
        for name in args[0]:
            unit = UNITS[name]
            unit[3] = {"Mask": "masked", "Unmask": "static" if BEFORE[name] == "masked" else BEFORE[name],
                       "Enable": "enabled", "Disable": "disabled"}[method.removesuffix("UnitFiles")]
            if method.startswith(("Mask", "Unmask")):
                unit[2] = OWN if method.startswith("Mask") else USR
        answer = GLib.Variant("(ba(sss))", (True, [])) if method.startswith("Enable") else GLib.Variant("(a(sss))", ([],))
    invocation.return_value(answer)


def value(_bus, _sender, path, _interface, name):
    title, _, _, state, wanted, required = UNITS[NAMES[int(path.rsplit("/u", 1)[1])]]
    return {"Description": GLib.Variant("s", title), "WantedBy": GLib.Variant("as", wanted), "CanStop": GLib.Variant("b", True),
            "RequiredBy": GLib.Variant("as", required), "UnitFileState": GLib.Variant("s", state)}[name]


def ready(bus, _name):
    bus.register_object(PATH, MANAGER, call, None, None)
    for name in NAMES:
        bus.register_object(path_of(name), UNIT, None, value, None)


Gio.bus_own_name(Gio.BusType.SESSION, "org.freedesktop.systemd1", Gio.BusNameOwnerFlags.NONE, ready, None, lambda *_: sys.exit("no name"))
GLib.MainLoop().run()
