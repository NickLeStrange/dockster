#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""A stand-in for GitHub's releases, for the test part "updates". What /tmp/release says it does: a version, then maybe
"damaged", "elsewhere" (another address), "gnome" (not for this one), "slow" or "gone"."""
import hashlib
import http.server
import json
import time
from pathlib import Path

from pack import pack

PORT, SAYS, FILE = 8765, Path("/tmp/release"), Path("/tmp/release.zip")
PAGE = f"http://127.0.0.1:{PORT}/dockster"
NOTES = """See it. For **GNOME 50 and 51**.

### Install or update
- **Not this:** it is how to install it.

### New
- **Widgets from the dock's own menu:** right-click an empty part of the dock and tick the ones you want.
- **Updates:** Dockster tells you when there is a [newer version](https://example.org), and installs it for you.

### Fixed
- **Resource manager:** the one that your PC has is found by itself.
"""


class Releases(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        version, *how = SAYS.read_text().split()
        if "gone" in how:
            self.send_error(404)
        elif self.path == "/latest":
            pack(FILE, **{"version-name": version}, **({"shell-version": ["3"]} if "gnome" in how else {}))
            data = FILE.read_bytes()
            page = "http://127.0.0.1:8765/other" if "elsewhere" in how else PAGE
            self.answer(json.dumps({"tag_name": f"v{version}", "body": NOTES, "assets": [{
                "name": "dockster.zip", "size": len(data), "digest": f"sha256:{hashlib.sha256(data).hexdigest()}",
                "browser_download_url": f"{page}/releases/download/v{version}/dockster.zip"}]}).encode())
        else:
            data = FILE.read_bytes()
            self.answer(data[:-9] + b"x" * 9 if "damaged" in how else data, 0.1 if "slow" in how else 0)

    def answer(self, data, wait=0):
        self.send_response(200)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        for i in range(0, len(data), 50000):
            self.wfile.write(data[i:i + 50000])
            time.sleep(wait)


http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Releases).serve_forever()
