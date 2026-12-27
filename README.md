<div align="center">

# Dockster

**A taskbar and dock for GNOME that does more than look good.**

Your apps, folders, browser tabs, notes and more, all in one bar at the edge of your screen.

![GNOME 50 and 51](https://img.shields.io/badge/GNOME-50%20%7C%2051-4a86cf?logo=gnome&logoColor=white)
![Licence: GPL-2.0-or-later](https://img.shields.io/badge/licence-GPL--2.0--or--later-blue)
![Wayland](https://img.shields.io/badge/Wayland-ready-3ddc84)
![15 languages](https://img.shields.io/badge/languages-15-9141ac)
![Created with Claude](https://img.shields.io/badge/Created%20with-Claude-d97757?logo=claude&logoColor=white)

[**Download**](https://github.com/NickLeStrange/dockster/releases/latest/download/dockster.zip) ·
[Install](#install) · [Update](#update) · [What it does](#what-it-does) · [Languages](#in-your-language) · [How to use it](docs/guide.md)

![Icons growing under the pointer, windows going into the dock and back out, and a live preview](docs/images/tour.gif)

</div>

## What is it?

Dockster is the bar at the edge of your screen, where you open apps and switch between them. It starts out as a *taskbar*, along the
whole lower edge. Prefer a *dock*, a shorter bar that floats in the middle? That's one click away.

![Dockster as it starts out: a taskbar with the start menu and apps on the left, and the widgets and the clock on the right](docs/images/dock-fresh.png)

It does more than the one you have:

- **It saves you clicks.** Go straight to the browser tab you want. Drop a file into a folder without opening it. See
  which window is which before you switch.
- **It keeps things tidy.** Put apps together in folders, and let the dock slide away when a window needs the room.
- **It shows you more.** The date, the time, which apps want your attention, how busy your computer is.
- **It looks how you like.** Any colour, any size, on any side of the screen. One button puts everything back.
- **It speaks your language.** Dockster comes in [15 languages](#in-your-language), also those read from right to left.
- **It stays out of your computer's way.** Switch off any extra you don't use. With all of
  them on, it used about 1% of one processor core in our tests. Looks that move take more, up to
  about 17% if everything moves, so [choose a few favourites](docs/guide.md#looks-that-move). They stop while a game or a video fills
  the screen.

You change everything in a normal settings window, with an explanation beside each setting and a search to find it.

## Will it work on my computer?

Dockster is for Linux computers with the **GNOME** desktop, **version 50 or 51**. Ubuntu and Fedora use GNOME, among others.

To see your version, open **Settings → System → About** and look for *GNOME Version*.

| GNOME version | Does it work? |
|---|---|
| **51** | ✅ Yes, tested on 51.2 |
| **50** | ✅ Yes, tested on 50.1 |
| 49 and older | ❌ No |

## Install

It takes about five minutes. Dockster is an *extension*: a small add-on for your desktop. You need Dockster itself, and an app
called **Extension Manager** to switch it on.

One or two steps use the **Terminal**, an app where you type commands. Open it from your apps, copy the line below, paste it with
**Ctrl+Shift+V**, and press **Enter**. If it asks for your password, type it; nothing shows while you type, and that's normal.

### 1. Get Extension Manager

The easiest way: open your software centre, search for **Extension Manager**, and install it.

Can't find it there? Paste the line for your system into the Terminal:

| Your system | Paste this |
|---|---|
| Ubuntu, Debian | `sudo apt install gnome-shell-extension-manager` |
| Arch, Manjaro | `sudo pacman -S extension-manager` |
| Fedora and others, with Flatpak | `flatpak install flathub com.mattjakeman.ExtensionManager` |

It's also on [Flathub](https://flathub.org/apps/com.mattjakeman.ExtensionManager).

### 2. Get Dockster

1. **[Download dockster.zip](https://github.com/NickLeStrange/dockster/releases/latest/download/dockster.zip).** Don't open
   or unpack it.
2. Paste this into the Terminal. It expects the file in your Downloads folder:

   ```bash
   gnome-extensions install --force ~/Downloads/dockster.zip
   ```
3. **Log out and back in.** Your desktop only finds new extensions when you log in.

### 3. Switch it on

Open **Extension Manager**, find **Dockster** under *Installed*, and turn on its switch. A taskbar appears at the
bottom of your screen, and GNOME's own bar at the top goes away, as everything on it is now on the taskbar. You can
[have it back](docs/guide.md#hiding-the-top-bar).

**What now?** The guide's [First steps](docs/guide.md#first-steps) show you round in five minutes.

> [!TIP]
> Already using another dock, such as Ubuntu's own? Turn that one off in Extension Manager too, or you'll have two.

<details>
<summary><b>Can I install it from inside Extension Manager?</b></summary>

Not yet. Extension Manager installs what is on [extensions.gnome.org](https://extensions.gnome.org), and Dockster isn't
there yet. Once it's installed, Extension Manager looks after it like any other: on, off, settings and removing it.
</details>

<details>
<summary><b>For developers: install from the source</b></summary>

```bash
git clone https://github.com/NickLeStrange/dockster.git
```
```bash
./dockster/install.sh
```

It installs for you only, doesn't need an administrator, and turns Dockster on. Then log out and back in.
</details>

## Update

Dockster tells you when there's a newer version, and installs it when you say so. **Your settings are kept.**
[See how](docs/guide.md#updating-dockster).

![What's new in the version, with Update Now](docs/images/update-found.png)

You can also do it by hand, the way you installed it:

1. [Download the newest dockster.zip](https://github.com/NickLeStrange/dockster/releases/latest/download/dockster.zip).
2. Paste the same line into the Terminal:

   ```bash
   gnome-extensions install --force ~/Downloads/dockster.zip
   ```
3. Log out and back in.

Is the file called `dockster(1).zip`? Then the old one was still there. Delete both and download it again.

## What it does

### Put apps together in folders

Drag one app onto another, and they share one icon. Give it a name, and add as many apps as you like. Click it to see
them all.

![Dragging Clocks onto Calendar, naming the new folder “Time”, then adding Calculator](docs/images/group.gif)

### Keep an app's windows together

Open an app several times and its windows share one icon, as a stack. Rest the pointer on it to see them all. Stay a second longer, and it
opens up right there on the dock, with an icon and a name for each window: they slide, pop, leap or swirl out, in one of eleven ways. [More about stacks](docs/guide.md#stacks-of-windows)

![Resting the pointer on a stack of three windows: it shows them, spreads out, and a click opens one; then four looks](docs/images/stacks.gif)

Does an app open windows that get an icon of their own, such as an extension's settings from Extension Manager? Put them under the app's
icon once, and Dockster remembers. [More about it](docs/guide.md#windows-that-dont-stay-with-their-app)

![Opening an extension's settings from another app: they get their own icon, are put under the app's icon from the menu, and go there by themselves the next time](docs/images/together.gif)

### Drop files where they belong

Put the folders you use most on the dock, such as Documents. Drop files on one to move or copy them there, or click it to
see what's inside.

![Dragging a picture from Files onto the Pictures folder on the dock and choosing Copy Here](docs/images/files.gif)

### Open a file with the app you want

Drop a file on an app, and the app opens it. Right-click an app for the files you last opened with it.
[More about it](docs/guide.md#opening-a-file-with-an-app)

### Plug in a USB stick

It appears on the dock. Click it to see what's on it, and right-click it to eject it before you unplug it.
[More about drives](docs/guide.md#usb-sticks-and-drives)

### Pin an AppImage

Drag an AppImage from Files onto the dock. It gets its own icon, straight from the file. [More about
AppImages](docs/guide.md#appimages)

![Dragging an AppImage from Files onto the dock, where it gets a place and its own icon](docs/images/appimage.gif)

### Go straight to a browser tab

Right-click your browser, and pick one of its open tabs. It works with Firefox, Chromium and Brave, once you've
[turned it on](docs/guide.md#browser-tabs).

![Right-clicking Firefox and choosing a tab, which opens on that tab](docs/images/tabs.gif)

### Arrange it by dragging

Drag apps, folders and widgets to where you want them. The others make room. Add [separators](docs/guide.md#adding-separators) where you
like, to keep things apart. 
![Dragging icons along the dock while the others make room](docs/images/reorder.gif)

### Remove things, or put them on your desktop

Drag anything off the dock and let go. Remove it, or put it on your desktop: apps, folders, clocks, notes and more. Drag it
back whenever you like. [More about the desktop](docs/guide.md#taking-things-off-the-dock)

![Dragging an app off the dock to remove it, putting an app, a folder and a clock on the desktop, then dragging the app back](docs/images/desktop.gif)

### Put the dock where you like it

At any edge of the screen, in the middle or at either end. Or let it float freely, and drag it wherever you want.
[More about its place](docs/guide.md#choosing-an-edge-of-the-screen)

### Lock it when you're happy

Right-click the dock and choose **Lock the Dock**. Nothing can be moved, added or removed by accident until you
[unlock it](docs/guide.md#locking-the-dock).

![Locking the dock, trying to move an app, then unlocking it and moving the app](docs/images/lock.gif)

### See who has news for you

A small badge on an app's icon shows how many notifications are waiting. Choose its corner, its shape and its colour, or
leave out the number. [More about badges](docs/guide.md#notification-badges)

![Badges counting up on three apps, then moving to each corner and changing shape and colour](docs/images/badges.gif)

### Read and clear your notifications on the dock

Rest the pointer on an app to read what it has to say. Click a notification to go to it, or clear it. A bell can list those of all
your apps. [More about notifications](docs/guide.md#notifications-on-the-dock)

![Resting the pointer on Calendar to see its notifications, clearing one, opening another, then clearing the rest from the bell](docs/images/notifications.gif)

### Find the noisy app, and mute it

A speaker appears on every app that's playing sound. Click it, and only that app goes quiet. [More about
sound](docs/guide.md#sound-from-your-apps)

![Clicking the speaker on a music app to mute it and hear it again; then a notification badge with the speaker beside it](docs/images/mute.gif)

### Turn one app up or down

Rest the pointer on an app that's playing, and drag the slider. Two sounds at once? Each has its own. Too quiet? Go past
100%, where the slider turns orange.

![Turning a music app down, past 100%, and to nothing; then a browser with two sounds, each with its own slider](docs/images/volume.gif)

Even quicker: put the pointer on the app and turn the mouse wheel.

![Turning the mouse wheel on a music app, which gets softer and louder](docs/images/wheel.gif)

### Pause it, right from the icon

Music or a video has a pause sign on its app's icon, and on the small picture of its window. Click it to stop, and again to go on.
[More about it](docs/guide.md#pausing-music-or-a-video)

![Pausing a video with the sign on its icon and letting it go on, then the same with the button on its preview](docs/images/playpause.gif)

### See what's playing

Put the music on your dock: the cover, the song and who it's by. Click it to skip, or to go to another part of the song.
[More about it](docs/guide.md#music)

![The music in some of its looks](docs/images/dock-music-looks.png)

Give it one of sixty looks, let bars dance to the sound, or pin it above your windows so that it's always in view.
[How that works](docs/guide.md#keep-the-music-in-view)

![Pinning the music above a window](docs/images/pinned.gif)

### Zoom in on anything

Hold **Super** and **Ctrl** and turn the mouse wheel: everything on your screen gets larger. Or put the magnifier on your dock and click it.
[More about it](docs/guide.md#magnifier)

![Zooming in with the mouse wheel](docs/images/magnifier.gif)

### For every pair of eyes and hands

The dock follows GNOME's high contrast, works with the keyboard alone, and tells screen readers what's on it.
[More about it](docs/guide.md#easier-to-see-hear-and-reach)

### Leave the mouse alone

Press **Super + Z** (Super is the key with the Windows logo), and everything on your dock gets a number. Press a number to open that
app. Hold it and press **M** to mute the app, or **H** to hide its icon. Other hotkeys hide the dock, open your apps or open the
settings, and you can change them all. [More about the keyboard](docs/guide.md#using-the-keyboard)

![Opening an app by its number, hiding an icon and showing it again, then hiding the whole dock](docs/images/hotkeys.gif)

### Make each app your own

Right-click an app to give it a picture of your own, hide its icon, or open it with special options, in a terminal or as administrator.
Does it hang? Stop it from the same menu. [More about it](docs/guide.md#doing-more-with-an-app)

![Giving the calculator a sum to start with, then opening it](docs/images/ways.gif)

### Add clocks, a calendar and more

*Widgets* are small extras for the dock: a calendar, clocks, the weather, a bin you can drop files on, your sound and Wi-Fi
menu, and meters that show how hard your computer is working. Some are there from the start. Keep only the ones you want.

Every widget has sixty looks, from plain to silly: a clock on a pizza, a calendar held by a bear, a monster for a bin. Forty of them are
themes that all widgets share, so a whole dock can match: techy, gaming, professional, epic, futuristic, cyberpunk, solarpunk, pride,
furry and femboy. [See all themes](docs/guide.md#forty-themes-for-a-whole-dock)

![The forty themes](docs/images/dock-themes.png)

![Widgets appearing on the dock one after another, then changing looks](docs/images/widgets.gif)

Want some life in it? Every look also comes in a kind that moves: fish swim by, the cat blinks, the dragon breathes fire.
[More about looks that move](docs/guide.md#looks-that-move)

![Ten looks that move, on the dock and on the desktop](docs/images/moving.gif)

![Choosing a look for the clock with hands](docs/images/settings-choose-analogue-clock-look.png)

### Your own looks
Nothing you like? Make your own look for any widget, with your own picture, a moving GIF, your colours and your font. No code needed, and
you can share it with others. [How to make one](docs/own-looks.md)

![Making a look for the digital clock](docs/images/settings-look-maker.png)

### Big widgets on your desktop

Drag a widget onto your desktop and it can grow: a whole month, a cuckoo clock, an aquarium with the time in it, or the weather read by
a cat on television. The meters can be a reactor, a boss battle or a neon skyline. [More about larger widgets](docs/guide.md#larger-widgets-on-your-desktop)

![Widgets with larger looks on the desktop](docs/images/dock-desktop-looks.png)

### See the weather

The weather now, in sixty looks. Click it for the next hours and days. It can follow you when you travel, or stay with a city you choose.
It's off until you switch it on. [More about the weather](docs/guide.md#weather)

![Twenty of the weather widget's looks](docs/images/dock-weather.png)

### Alarms and a stopwatch

Click a clock on the dock to set an alarm: once, or every week on the days you choose. Wake up to one of five sounds or your own music,
which can start softly. The stopwatch rings when you've reached your goal. [More about alarms](docs/guide.md#alarms)

![Setting an alarm called “Wake up” for half past seven on weekdays, and the alarm ringing](docs/images/alarm.gif)

### Take a screenshot, and draw on it

Take the whole screen, a window, a rectangle or any shape you draw. Add arrows, circles and words, also
beside the picture, and paste it wherever you like. [More about screenshots](docs/guide.md#screenshots)

![Choosing a part of the screen, drawing a circle and an arrow on it, writing “Look here!” and copying it](docs/images/screenshot.gif)

### A taskbar or a dock

Have a bar along the whole edge, with the start menu in the corner and the clock at the other end, or a plain dock in the middle with
GNOME's own bar at the top. One click turns one into the other, and each keeps its own setup. Put your apps on the left or in the middle, and everything else where you like it.
[More about the taskbar](docs/guide.md#a-taskbar-or-a-dock)

![Turning the dock into a taskbar from its menu, moving the apps and the start menu to the middle, and dragging a widget to the left](docs/images/taskbar.gif)

Open apps glow in the colour of their icon, and a thin button in the corner puts all your windows away and brings them back.

![Clicking three open apps on the taskbar, each glowing in turn; then the button in the corner puts all windows away and brings them back](docs/images/tiles.gif)

### As thin or as roomy as you like
One switch makes the dock or the taskbar skinny. Or set the room around and between the icons yourself.
[More about room](docs/guide.md#room-around-your-icons)

![More and less room between the icons, room above them and at the end, then a skinny dock and a skinny taskbar](docs/images/spacing.gif)

### See what runs in the background
Chat, music and cloud apps that keep going after you close them have their little icons on the dock, with their menus.
Show them side by side, or together in a jam jar or a flying saucer: there are sixty ways. [More about background apps](docs/guide.md#background-apps)

![Three apps' icons appearing on the taskbar by themselves, a click opening the menu of one, and then all of them behind one icon](docs/images/background.gif)

### Tidy your widgets away

Drag one widget onto another, on a dock or a taskbar. Both wait behind a small arrow, and fly out when you click it.
The arrow has eight looks to choose from.
[More about the fly-out](docs/guide.md#widgets-behind-the-arrow)

![Dragging one widget onto another on the dock, which makes an arrow; fanning them out; dragging one back, so that the arrow goes away; then the same on a taskbar](docs/images/flyout.gif)

### On any side of the screen

Bottom, left, right or top. Menus and previews open the right way by themselves. [More about it](docs/guide.md#choosing-an-edge-of-the-screen)

![The dock at the bottom, left, top and right, then at the top with a start menu, without its gap, and as a taskbar](docs/images/top.gif)

### A dock in the middle of the screen

Press **Super + R**, and your apps open in a circle, right where you're looking. Turn the page for your other open apps and your widgets.
Use the mouse, or only the keyboard: the arrow keys go round, and a letter finds an app. Keep your normal dock beside it, or don't see that
at all. [More about the radial dock](docs/guide.md#the-radial-dock)

![Opening the radial dock with Super + R and going round it with the mouse, then with the arrow keys, over to the next page, and typing a letter to find the calculator](docs/images/radial.gif)

It opens in five ways. The first one is sucked back into the middle like dust into a vacuum cleaner.

![The radial dock opening and closing in five ways: vacuum, grow, whirl, fan and pop](docs/images/radialways.gif)

### Keep watching while you do something else

Show a video in a small picture on top of everything, also over games. Drag it where you like, make it any size, and pause, skip or
mute it right there. [More about picture in picture](docs/guide.md#picture-in-picture)

![Opening a video as a small picture from the dock, writing in another window, dragging the picture and making it larger, and using its buttons](docs/images/pip.gif)

### Choose where messages pop up

At the top as usual, or in any corner, just above the dock. The same goes for the volume and brightness bar.
[More about pop-ups](docs/guide.md#choosing-where-messages-pop-up)

![A notification at the top, then in the lower right corner above the taskbar, then at the lower left, and the volume bar in a corner](docs/images/popups.gif)

### Hide the bar at the top

Never see it, only see it when a window fills the screen, or let it move out of the way of your windows. The clock, the notifications and
the Wi-Fi menu can all be on the dock instead. [More about the top bar](docs/guide.md#hiding-the-top-bar)

![The top bar going away when a window covers it, appearing only for a maximised window, and then staying away](docs/images/topbar.gif)

### A start menu, notes, clipboard and passwords

- **[Start menu](docs/guide.md#start-menu):** all your apps from A to Z, and the buttons to log out or switch off.
- **[Sticky notes](docs/guide.md#sticky-notes):** colourful notes with checkboxes, lists, tables and any font. Keep them in their window, or stick them to your desktop.
- **[Clipboard](docs/guide.md#clipboard):** a list of everything you copied, so that you can use it again.
- **[Passwords](docs/guide.md#passwords):** a safe for your passwords, that also makes up strong new ones.

The clipboard and the passwords are locked. Only the password you log in with opens them.

You can go through the start menu with the arrow keys, or just start typing. Its button can have your Linux system's logo, or any
picture you like. Right-click an app in it for more, such as pinning it to the dock.

![Opening the start menu, going through it with the arrow keys, then typing “calc” and pressing Enter](docs/images/startkeys.gif)

Drag its edges to make it as large as you like. It remembers.

![Dragging the start menu wider, so that the apps go in columns, then lower, and closing and opening it](docs/images/resize.gif)

![The start menu button going through a few logos](docs/images/logos.gif)

| Start menu | Sticky notes |
|---|---|
| ![The start menu](docs/images/dock-start-menu.png) | ![The board with sticky notes](docs/images/dock-notes.png) |

| Clipboard | Passwords |
|---|---|
| ![The list of what was copied](docs/images/dock-clipboard.png) | ![Making up a strong password](docs/images/dock-passwords-new.png) |

### On every screen, or just one

Do you use more than one screen? Put a dock on all of them, or on the ones you choose. [More about it](docs/guide.md#several-displays-and-workspaces)

### Safe if your computer breaks

Keep a copy of your whole dock in one locked file, and bring it back on a new computer. [How to make a
backup](docs/guide.md#backups)

### Any colour, or several

One colour, or several that blend into each other. Choose a ready-made mix, or make your own.

![The dock going through its gradients and marks](docs/images/colours.gif)

### Matches the rest of your desktop

Give the dock, the marks and even the icons GNOME's accent colour, or make all icons black and white.
[More about it](docs/guide.md#one-colour-for-everything)

### Solid when it needs to be

See-through on your wallpaper, and solid as soon as a window comes near or fills the screen. In your own colours, or another one.
[More about it](docs/guide.md#a-background-that-turns-solid)

![A window coming near a see-through dock, which turns solid; then a maximised window, with the dock in another colour](docs/images/solid.gif)

### A start menu that matches
Give the start menu, folders and menus the colours of your dock, or their own, as see-through as you like. They can slide, bounce, unroll
or whirl out of the dock. [More about it](docs/guide.md#the-start-menu-and-everything-that-opens)

### Icons that come to life

An icon can pulse, bounce, fill with colour or take off like a rocket while its app starts, and react when you point at it: twenty
ways for each. They can also keep moving all the time, to go with moving widgets. Thirty kinds of marks show which apps are open, from a calm pill to googly eyes that follow your pointer.
[More about it](docs/guide.md#moving-icons)

![An icon that pulses, bounces, takes off like a rocket and bursts into confetti while its app starts; then icons that react to the pointer](docs/images/motions.gif)

![Twenty of the marks, from a pill to a caterpillar](docs/images/dock-marks.png)

### Windows that leave in style

Windows can float down on balloons when they open, or be beamed up by a flying saucer when you close them. There are twenty ways, and
you choose one for each. [More about window animations](docs/guide.md#window-animations)

![A window opening and closing: balloons, flying saucer, portal, zip and ghost](docs/images/windows.gif)

When you put a window away, it goes into its icon on the dock. Choose from sixteen animations, from calm to wild: fire, water,
pixels, confetti, or a window that hops home.

![Flames, water, pixels, confetti and fairy dust](docs/images/magic.gif)

![Hop, jelly, stunt plane, old television and slices](docs/images/antics.gif)

![Black hole, magic lamp, spin, fold and shatter](docs/images/effects.gif)

The dock itself has ten ways to go out of sight and come back.

![The dock going and coming back in five ways: glide, sink, step back, curtain and tilt](docs/images/hiding.gif)

### In your language
Dockster follows the language of your PC, or you choose one of these 15 in its settings:

| | | |
|---|---|---|
| Afrikaans | Arabic (العربية) | Brazilian Portuguese (Português) |
| Dutch (Nederlands) | English (UK) | French (Français) |
| German (Deutsch) | Hebrew (עברית) | Italian (Italiano) |
| Japanese (日本語) | Persian (فارسی) | Russian (Русский) |
| Simplified Chinese (简体中文) | Spanish (Español) | Urdu (اردو) |

Everything changes right away: the dock, its menus and the settings. In Arabic, Hebrew, Persian and Urdu the settings and menus also run
from right to left. The translations were made with AI, so if something reads oddly, please
[tell us](https://github.com/NickLeStrange/dockster/issues). [More about languages](docs/guide.md#dockster-in-your-language)

### And the little things

- **Small live pictures** of an app's windows when you rest the pointer on it
- **A peek at a window**, at its full size, when you rest the pointer on its small picture
- **Icons that wiggle** when an app needs you, also on a hidden dock
- **Window titles** beside the icons on a taskbar, if you like
- **Icons that shrink** when there are too many for your screen
- **Files too** when you search in the start menu
- **Straight to your desktop** when you log in
- **Keep on Top** for a window that should stay in front
- **Progress bars** under apps that tell the desktop how far a task has got. Many browsers don't, Firefox among them
- **A dock that hides** when a window needs the room, or comes near
- **Minimise all windows** of one app, or bring them back, from its menu
- **Centre a window** on the screen from its app's menu
- **A dock that stretches** from edge to edge while a window fills the screen, if you like
- **Icons that grow** under the pointer, by as much as you want
- **Uninstall an app** by right-clicking it
- **A middle click,** a click with Shift or Ctrl, and a mouse wheel that do what you choose
- **Shut down, restart or log out** by right-clicking Show Apps

## Settings

Right-click an empty part of the dock and choose **Dockster Settings…**

| Dock | Look | Widgets |
|---|---|---|
| ![The Dock page](docs/images/settings-page-dock.png) | ![The Look page](docs/images/settings-page-look.png) | ![The Widgets page](docs/images/settings-page-widgets.png) |

| Keys | Apps | Backup |
|---|---|---|
| ![The Keys page](docs/images/settings-page-keys.png) | ![The Apps page](docs/images/settings-page-apps.png) | ![The Backup page](docs/images/settings-page-backup.png) |

The **About** page shows your version, the licence and a link to this page.

## Learn more

- **[How to use Dockster](docs/guide.md):** first steps, every feature, and what to do when something isn't right.
- **[Every setting, explained](docs/settings.md):** a list to look things up in.

## Questions

<details>
<summary><b>I installed it and nothing happened</b></summary>

Log out and back in, then check that Dockster is switched on in Extension Manager. If it says that it isn't compatible, check
your [version of GNOME](#will-it-work-on-my-computer).
</details>

<details>
<summary><b>I see two docks</b></summary>

Your system came with one. Turn it off in Extension Manager; on Ubuntu it's called *Ubuntu Dock*.
</details>

<details>
<summary><b>I don't see the window effects</b></summary>

Check that animations are on in your system's **Settings → Accessibility**. If another extension animates windows too, turn
that one off. They also need a working graphics driver.
</details>

<details>
<summary><b>I changed too much. How do I get back?</b></summary>

In the settings, the bottom of the **Dock** page has **Restore default settings**. You can keep your
folders. For only the colours, use **Default colour** on the **Look** page.
</details>

<details>
<summary><b>Does it send anything anywhere?</b></summary>

Nothing about you. Once a day it asks GitHub whether there's a newer version; you can [switch that off](docs/guide.md#updating-dockster).
If you add the weather, it asks a weather service about the place you chose. As with any website, they see your internet address.
</details>

<details>
<summary><b>Does it read what I copy?</b></summary>

Only if you switch on the clipboard widget. The list stays on your computer, locked with your login password unless you turn
that off. Things on it are removed after a month, or whenever you choose.
</details>

<details>
<summary><b>Are my passwords safe in it?</b></summary>

They're encrypted, which means scrambled so that only your login password can open them, and they never leave your computer
unless you make a backup. Dockster doesn't keep your login password. If you forget it, nobody can open them for you, so keep
your most important passwords somewhere else too.
</details>

<details>
<summary><b>How do I remove it?</b></summary>

Open Extension Manager, click the arrow beside Dockster, and choose **Remove**.
</details>

Something else? [Open an issue](https://github.com/NickLeStrange/dockster/issues) and say which version of GNOME you have.

## For developers

How it's built, tested and recorded: [docs/development.md](docs/development.md). Other extensions can
[add to an app's menu](docs/development.md#adding-to-an-apps-menu-from-another-extension).

## Licence

Copyright © 2026 NickLeStrange. Dockster is free software: you can redistribute it and change it under the terms of the
GNU General Public License, [version 2](LICENSE) or, at your option, any later version. It comes with no warranty.

The logos of Linux systems belong to their owners, and are only there so that you can recognise your own. [Where they come
from](dockster@nicklestrange.github.io/logos/README.md)
