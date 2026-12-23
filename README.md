# Dockster

A dock for GNOME.

![Dockster, with the icon under the pointer zoomed](docs/images/dock-zoom.png)

- Pinned and running apps, with window previews on hover; click to minimise and restore
- Windows minimise into their icon and come back out of it: black hole, magic lamp, scale, spin, fold or shatter
- Icons zoom under the pointer and make room for each other
- Files: drop them on a folder on the dock to move or copy them there
- Progress: a bar under an app's icon while it copies, downloads or exports
- Widgets: trash, calendar, clocks, system tray, workspaces, and meters for how busy the computer is
- App folders: drop one app on another, and give them a name
- Folders: click one to fan its contents out above the dock
- Hides itself when a window needs the space, or stretches into a taskbar while one is maximised (both can be changed)
- Floats, or sits against the edge of the screen
- Transparency from solid to clear, or blurred by the Blur my Shell extension if you use it
- Show Apps at either end, with your own image if you like
- Rounded corners from square to half circles, and five styles of separators
- Right-click an app for its properties, uninstall, pinning and quit; Show Apps to lock, restart or shut down; the dock
  itself for apps of your choice

Works on GNOME 50 and 51.

## Install

```bash
git clone https://github.com/NickLeStrange/dockster.git
```
```bash
./dockster/install.sh
```

Then log out and back in. It installs for your user only and doesn't need root.

If you use another dock, turn that one off; the installer tells you how.
An extension that also animates minimising competes with Dockster's effects: turn that extension off, or set Minimise
effect to GNOME in Dockster's settings.

## Update

```bash
cd dockster && git pull && ./install.sh
```

Log out and back in. Your settings are kept.

## Settings

Right-click an empty part of the dock, choose Extension Manager (or Extensions), and open Dockster's settings. Every
setting is explained, with pictures, in [the guide](docs/guide.md).

## Remove

```bash
./dockster/install.sh --uninstall
```

## Good to know

- **Uninstall…** in an app's menu removes Flatpak apps, and packages layered with rpm-ostree on atomic Fedora. For
  other apps it isn't there; use your package manager.
- The minimise effects need 3D acceleration and GNOME's animations turned on.

## Developing

How it's built and tested: [docs/development.md](docs/development.md).

## Licence

Copyright © 2026 NickLeStrange. Dockster is free software: you can redistribute it and change it under the terms of the
GNU General Public License, [version 2](LICENSE) or, at your option, any later version. It comes with no warranty.
