<div align="center">

# Dockster

**A dock for GNOME that does more than look good.**

Folders you can drop files on. Apps you can group. Your browser's tabs, a calendar, clocks and system meters,
all within reach of your pointer.

![GNOME 50 and 51](https://img.shields.io/badge/GNOME-50%20%7C%2051-4a86cf?logo=gnome&logoColor=white)
![Licence: GPL-2.0-or-later](https://img.shields.io/badge/licence-GPL--2.0--or--later-blue)
![Wayland](https://img.shields.io/badge/Wayland-ready-3ddc84)

[**Download**](https://github.com/NickLeStrange/dockster/releases/latest/download/dockster.zip) ·
[Install](#install) · [Update](#update) · [What it does](#what-it-does) · [Guide](docs/guide.md)

![Icons growing under the pointer, windows pouring into the dock and back out, and a live preview](docs/images/tour.gif)

</div>

## Why Dockster?

A dock is the thing on your screen you reach for most. Most docks start apps and stop there. Dockster is built around the
small things you do all day:

- **Fewer clicks.** Go straight to the browser tab you want, drop a file into a folder without opening it, see which
  window is which before you switch.
- **Less clutter.** Group apps into named folders, put your favourite folders beside them, and let the dock slide away
  when a window needs the room.
- **More at a glance.** The date, the time, how busy your computer is, and how far that download has got.
- **Yours.** Any colour or gradient, ten kinds of marks, six window animations, any size, three sides of the screen. If you
  don't like what you did, one button puts it all back.
- **Light.** Everything extra is off until you switch it on. With every widget running, it used less than 1% of one
  processor core in our tests.

Every setting has an explanation in plain words. No config files, no commands.

## Which versions of GNOME?

| GNOME | Works? | For example |
|---|---|---|
| **51** | ✅ Yes | Tested on 51.2 |
| **50** | ✅ Yes | Tested on 50.1, on Ubuntu |
| 49 and older | ❌ No | |

Not sure which you have? Open **Settings → System → About** and look for *GNOME Version*.

## Install

You need two things: Dockster, and the **Extension Manager** app to switch it on and change its settings.

### 1. Get Extension Manager

Use the line for your system. If you're not sure, use the last one; it works on all of them that have Flatpak.

| System | Paste this in a terminal |
|---|---|
| Ubuntu, Debian | `sudo apt install gnome-shell-extension-manager` |
| Arch, Manjaro | `sudo pacman -S extension-manager` |
| Fedora and others, with Flatpak | `flatpak install flathub com.mattjakeman.ExtensionManager` |

You can also find it in your software centre by searching for “Extension Manager”, or on
[Flathub](https://flathub.org/apps/com.mattjakeman.ExtensionManager).

### 2. Get Dockster

1. **[Download dockster.zip](https://github.com/NickLeStrange/dockster/releases/latest/download/dockster.zip).** Leave it
   zipped.
2. Open a terminal and paste this. It assumes the file is in your Downloads folder:

   ```bash
   gnome-extensions install --force ~/Downloads/dockster.zip
   ```
3. **Log out and back in.** GNOME only finds new extensions when you log in.

### 3. Switch it on

Open **Extension Manager**, find **Dockster** under *Installed*, and turn on its switch. The gear beside it opens its
settings.

> [!TIP]
> Already using another dock, such as Ubuntu's own? Turn that one off in Extension Manager too, or you'll have two.

<details>
<summary><b>Can I install it from inside Extension Manager?</b></summary>

Not yet. Extension Manager installs what is on [extensions.gnome.org](https://extensions.gnome.org), and Dockster isn't
there yet. It has no button for installing a zip, which is why step 2 needs that one line. Once it's installed, Extension
Manager looks after it like any other extension: on, off, settings and removing it.
</details>

<details>
<summary><b>Install from the source instead</b></summary>

```bash
git clone https://github.com/NickLeStrange/dockster.git
```
```bash
./dockster/install.sh
```

It installs for you only, doesn't need an administrator, and turns Dockster on. Then log out and back in.
</details>

## Update

The same zip updates Dockster, and **your settings are kept**:

1. [Download the newest dockster.zip](https://github.com/NickLeStrange/dockster/releases/latest/download/dockster.zip).
2. Run the same line as before:

   ```bash
   gnome-extensions install --force ~/Downloads/dockster.zip
   ```
3. Log out and back in.

If your browser saved it as `dockster(1).zip` because the old one was still there, delete the old one first.

## What it does

### Put apps together in folders

Drag one app onto another and they share an icon. Give it a name, add as many as you like, and click it to fan them out.
Rest the pointer on it to see the windows of everything inside.

![Dragging Clocks onto Calendar, naming the new folder “Time”, then adding Calculator](docs/images/group.gif)

### Drop files where they belong

Put the folders you use most on the dock. Drag files onto one to move or copy them there; the folder shows the progress.
Click it to fan out what's inside and open a file straight away.

![Dragging a picture from Files onto the Pictures folder on the dock and choosing Copy Here](docs/images/files.gif)

### Go straight to a browser tab

Right-click your browser to see all its open tabs, and pick the one you want. It works even when the browser is minimised.
It's off to begin with: choose **Show Open Tabs Here…** in the menu to turn it on. Tested with Firefox, Chromium and
Brave. [How it works, and what it needs](docs/guide.md#browser-tabs)

![Right-clicking Firefox and choosing a tab, which opens on that tab](docs/images/tabs.gif)

### Arrange it by dragging

Apps, folders and widgets go wherever you want them. The others move aside to show exactly where the one you're holding will
land.

![Dragging icons along the dock while the others make room](docs/images/reorder.gif)

### Widgets for what you check all day

A calendar in your own language and format, digital and analogue clocks in ten looks, a trash you can drop files on, the
system tray, a workspace switcher in six styles, and meters for the processor, memory, disk, graphics card and network.

![Widgets appearing on the dock one after another, then changing looks](docs/images/widgets.gif)

### A start menu, notes, clipboard and passwords

A start menu with all your apps from A to Z, by category or by typing. Sticky notes that spread out over the screen. A
history of everything you copied, and a safe for your passwords that makes up strong ones too. Both are encrypted, and
your login password opens them.
[How they work](docs/guide.md#widgets)

| Start menu | Sticky notes |
|---|---|
| ![The start menu](docs/images/dock-start-menu.png) | ![Sticky notes over the screen](docs/images/dock-notes.png) |

### On every screen, or just one

A dock on all your displays or the ones you choose, each with its own windows if you like. Any app, folder or widget can
be on some screens or workspaces only. [More about it](docs/guide.md#several-displays-and-workspaces)

### Backups

Your whole dock in one encrypted file, offered when you change something. [How to use them](docs/guide.md#backups)

### Any colour, or several

Six kinds of gradients, eight ready-made ones, and your own with up to six colours, for the dock and for the marks under
its icons. Fancy a frosted-glass look? It works with the Blur my Shell extension.

![The dock going through its gradients and marks](docs/images/colours.gif)

### Windows that leave in style

Minimised windows go into their icon and come back out of it: black hole, magic lamp, scale, spin, fold or shatter. Set
the speed and how wild it gets, or keep GNOME's own.

![A window minimising and coming back with five effects](docs/images/effects.gif)

### And the little things

- **Live previews** of an app's windows when you rest the pointer on it, at the size you like
- **Keep on Top** for any window, from its app's menu
- **Progress bars** under apps that are copying, downloading or exporting
- **Hiding your way**: when a window needs the room, or as soon as one comes near, with five animations at any speed
- **Centre a window**, or send an app to another workspace, from its menu
- **Stretches into a taskbar** while a window is maximised, if you like
- **Icons that grow** under the pointer, by as much as you want
- **Right-click an app** for its properties, to pin it, quit it or uninstall it
- **Right-click Show Apps** to lock, log out, suspend, restart or shut down
- **Your own shortcuts** in the dock's menu, including your resource manager

## Settings

Right-click an empty part of the dock and choose **Dockster Settings…**

| Dock | Look | Widgets |
|---|---|---|
| ![The Dock page](docs/images/settings-page-dock.png) | ![The Look page](docs/images/settings-page-look.png) | ![The Widgets page](docs/images/settings-page-widgets.png) |

**[The guide](docs/guide.md)** goes through every feature and every setting, with pictures.

## Questions

<details>
<summary><b>I installed it and nothing happened</b></summary>

Log out and back in, then check that Dockster is switched on in Extension Manager. If it says it isn't compatible, look at
[which versions of GNOME](#which-versions-of-gnome) it works with.
</details>

<details>
<summary><b>I see two docks</b></summary>

Your system came with one. Turn it off in Extension Manager; on Ubuntu it's called *Ubuntu Dock*.
</details>

<details>
<summary><b>I don't see the window effects</b></summary>

They need 3D acceleration, and animations turned on in **Settings → Accessibility**. If another extension animates
minimising too, turn that one off.
</details>

<details>
<summary><b>I changed too much. How do I get back?</b></summary>

In the settings, the bottom of the **Dock** page has **Restore default settings**. You can keep your folders. For just the
colours, use **Default colour** on the **Look** page. If you made a [backup](docs/guide.md#backups), you can bring that back.
</details>

<details>
<summary><b>Does it send anything anywhere?</b></summary>

No. Dockster never uses the network.
</details>

<details>
<summary><b>Does it read what I copy?</b></summary>

Only if you switch on the clipboard widget. What it keeps stays on your computer, encrypted unless you turn that off, and is
removed after a month or whenever you choose.
</details>

<details>
<summary><b>How do I remove it?</b></summary>

Open Extension Manager, click the arrow beside Dockster, and choose **Remove**.
</details>

Something else? [Open an issue](https://github.com/NickLeStrange/dockster/issues) and say which version of GNOME you have.

## Developing

How it's built, tested and recorded: [docs/development.md](docs/development.md). Other extensions can
[add to an app's menu](docs/development.md#adding-to-an-apps-menu-from-another-extension).

## Licence

Copyright © 2026 NickLeStrange. Dockster is free software: you can redistribute it and change it under the terms of the
GNU General Public License, [version 2](LICENSE) or, at your option, any later version. It comes with no warranty.
