# SPDX-License-Identifier: GPL-2.0-or-later
"""The last picture of a video. last-frame.py VIDEO TO.png"""
import sys

import gi

gi.require_version("Gst", "1.0")
gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf, GLib, Gst  # noqa: E402

Gst.init(None)
pipe = Gst.parse_launch("filesrc name=from ! decodebin ! videoconvert ! video/x-raw,format=RGB ! "
                        "appsink name=to sync=false max-buffers=1 drop=true")
pipe.get_by_name("from").set_property("location", sys.argv[1])
pipe.set_state(Gst.State.PLAYING)
message = pipe.get_bus().timed_pop_filtered(20 * Gst.SECOND, Gst.MessageType.EOS | Gst.MessageType.ERROR)
if message and message.type == Gst.MessageType.ERROR:
    sys.exit(str(message.parse_error()))
sample = pipe.get_by_name("to").get_property("last-sample")
size, buffer = sample.get_caps().get_structure(0), sample.get_buffer()
w, h = size.get_value("width"), size.get_value("height")
data = buffer.extract_dup(0, buffer.get_size())
GdkPixbuf.Pixbuf.new_from_bytes(GLib.Bytes.new(data), GdkPixbuf.Colorspace.RGB, False, 8, w, h,
                                len(data) // h).savev(sys.argv[2], "png", [], [])
pipe.set_state(Gst.State.NULL)
