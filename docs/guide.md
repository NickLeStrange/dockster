# Using Dockster

The bar of apps at the bottom of the screen: your pinned apps, whatever is running, folders you've pinned, any
[widgets](#widgets) you've switched on, and the **Show Apps** button. It's there on the desktop and in the Activities overview.

![The dock, with the icon under the pointer zoomed](images/dock-zoom.png)

**Contents:** [Opening its settings](#opening-the-docks-settings) · [Using it](#using-it) · [Settings](#settings) ·
[App folders](#app-folders) · [Folders](#folders-on-the-dock) · [Running indicator](#running-indicator) · [Stretching](#stretching-into-a-taskbar) · [Hiding](#hiding) ·
[Minimise effects](#minimise-effects) · [Widgets](#widgets) · [Transparency and blur](#transparency-and-blur) · [Good to know](#good-to-know)

## Opening the dock's settings
1. Right-click an empty part of the dock (between two icons, or beside the first or last one).
2. Choose **Extension Manager** (or **Extensions**).
3. Open the settings of **Dockster** (the gear beside it).

Changes apply at once.

## Using it

| Do this | What happens |
|---|---|
| Click an app that isn't running | It starts |
| Click the app you're using | Its windows minimise |
| Click it again, or any running app you aren't using | Its windows come back, the most recent in front |
| Middle-click an app | A new window |
| Rest the pointer on a running app | Live previews of its windows. Click one to go to it; × or middle-click closes it |
| Rest the pointer on an [app folder](#app-folders) | Live previews of the windows of all its apps |
| Rest the pointer on anything else | Its name |
| Right-click an app | Its menu (below) |
| Right-click an empty part of the dock | The dock's own menu (below) |
| Drag an app from the app grid onto the dock | It's pinned where the gap opens |
| Drag a pinned icon between two others | Changes the order |
| Drag an app onto the middle of another | Puts both in an [app folder](#app-folders) |
| Drag files from the Files app onto a folder on the dock | [Moves or copies](#dropping-files-on-a-folder) them there |
| Click **Show Apps** (the grid of dots) | All your apps |
| Right-click **Show Apps** | Lock, log out, suspend, restart or shut down the PC |

**The dots under an icon** are its windows, up to four, in the icon's own colour. The app you're using has wider,
stronger dots. You can change their [look, side and colour](#running-indicator).

**An app's menu:** its open windows (when it has several), New Window, whatever the app itself offers, then:
- **Pin to Dock** / **Unpin from Dock**: pinned apps stay on the dock when they aren't running. They're the same as
  GNOME's favourites.
- **App Properties:** the app's page in Settings (permissions, notifications, storage).
- **Uninstall…:** asks first. Only there for apps the dock can remove: Flatpak apps (your files in `~/.var/app` are
  kept) and, on atomic Fedora, packages you added with `rpm-ostree` (needs your password and a restart). Remove other
  apps where you got them, such as in your software centre. Apps that are part of the system can't be removed.
- **Quit:** closes all its windows.

**The dock's menu:** your resource manager, Extension Manager, up to five [apps of your own](#dock-menu), **Add Folder to Dock**, and Show Apps.

## Settings

All of these are in the dock's [settings](#opening-the-docks-settings), which have two pages: **Dock**, and **Widgets** for
the [widgets](#widgets).

### Dock
![The Dock section](images/dock-settings-1.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Position | **Bottom**, Left, Right | Which edge of the screen the dock is on |
| Auto-hide | **Smart**, Always, Never | When it gets out of the way. See [Hiding](#hiding) |
| Icon size | **48** (24–96) | In pixels. The dock grows and shrinks with it |
| Float above the edge | **On**, off | On: a small gap between the dock and the edge of the screen. Off: the dock sits right against the edge, with square corners there |
| Stretch when a window is maximised | **On**, off | See [Stretching](#stretching-into-a-taskbar) |
| Show running apps that aren't pinned | **On**, off | Off: only pinned apps are shown, running or not |

![The dock against the edge, not floating](images/dock-against-edge.png)

### Appearance
![The Appearance section](images/dock-settings-2.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Dock colour | **Dark grey**, any colour | The colour of the background. How strong it is depends on *Transparency*. On a light colour, Show Apps, the separators and plain marks turn dark so you can see them. The arrow beside it goes back to dark grey |
| Transparent background | **On**, off | Off: a solid background |
| Transparency | **18%** (0–100%) | 0% is solid, 100% has no background at all. Only while *Transparent background* is on |
| Blur my Shell | **On**, off | Lets the [Blur my Shell](#transparency-and-blur) extension, if you've installed it, blur behind the dock |
| Rounded corners | **50%** (0–100%) | 0% is square, and at 100% the ends of the dock are half circles. The icons at the ends move in as needed, so the space around them stays even. Against the edge of the screen, the corners there stay square |
| Separators | **On**, off | The dividers between your pinned apps, other open apps and folders |
| Separator style | **Thin line**, Faded line, Double line, Short bar, Dots | What they look like |
| Zoom icons | **On**, off | Icons grow under the pointer and their neighbours make room |
| Zoom size | **160%** (110–250%) | How big the icon right under the pointer gets |

### Running indicator
![The Running indicator section](images/dock-settings-3.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Style | **Dots**, Squares, Diamonds, Rings, Dashes, Line, Segments, Outline, Highlight, Glow | What the marks of an open app look like (below) |
| Side of the icon | **Bottom**, Top, Left, Right | Where they are. Outline, Highlight and Glow go all the way round |
| Colour | **Icon's own**, Your colour, Off | Off: plain white, or dark grey on a light dock |
| Your colour | **Blue**, any colour | Used when *Colour* is *Your colour* |
| Progress of tasks | **On**, off | Shows what [apps are busy with](#progress) under their icons and on their previews |

![The ten styles](images/dock-indicators.png)

The first five have a mark for each window, up to four, and Segments cuts its line into as many pieces. The app you're
using has longer or stronger marks.

#### Progress
While an app copies, downloads or exports something, a bar under its icon fills up. If the app only says that it's busy,
a light glides back and forth instead. Both use the *Colour* above, and take the place of marks that are under the icon.

![A bar filling up, and the light of an app that's just busy](images/dock-progress.png)

- **Which apps:** those that report it to the desktop, such as many web browsers for downloads. An app that doesn't
  report it shows nothing, and Dockster can't tell.
- **Files you drop on a folder on the dock:** the folder shows how much has arrived. Small ones are done before a bar
  would appear, and files that replace others of the same name aren't counted.
- **App folders:** the folder shows its apps' progress together, and each app has its own when you open it.

### Show Apps button
![The Show Apps button section](images/dock-settings-4.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| On the left | **Off**, on | On: Show Apps is the first thing on the dock instead of the last (at the top, with the dock on a side) |
| Image | **GNOME's icon**, any image file | **Choose…** picks a picture for the button; the arrow beside it goes back to GNOME's. If you delete the file, GNOME's icon returns |

### Minimise effect
![The Minimise effect section](images/dock-settings-5.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Effect | **Black hole**, Magic lamp, Scale, Spin, Fold, Shatter, GNOME | How windows leave and come back. See [Minimise effects](#minimise-effects) |
| Animation speed | **100%** (25–300%) | How fast the effect plays. 200% is twice as fast, 50% half as fast |
| Animation scale | **100%** (50–200%) | How big its movements are. Lower is calmer, higher is wilder. See [Minimise effects](#minimise-effects) |

### Behaviour
![The Behaviour section](images/dock-settings-6.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Click to minimise | **On**, off | Off: clicking the app you're using leaves its windows alone |
| Window previews on hover | **On**, off | Off: only the app's name appears |
| Preview size | **100%** (50–250%) | How big the previews are. With many windows they shrink, so they all fit on the screen. Also for app folders |
| Previews for the focused app too | **Off**, on | On: previews also for the app you're already using |
| Names on hover | **On**, off | Off: pointing at an app, a folder or Show Apps doesn't show its name |
| Hover delay | **0.35 seconds** (0–2) | How long to rest on an icon before its preview or name appears |

### App folders
![The App folders section](images/dock-settings-7.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| App folders | any you've made | Each [app folder](#app-folders) on the dock is listed here. Type a new name and press the tick, or remove the folder with the button beside it; its apps stay on the dock |

### Folders
![The Folders section](images/dock-settings-8.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Items shown before scrolling | **10** (1–60) | How many files or apps a folder shows at once, in rows of up to five |
| Dropping files on a folder | **Ask each time**, Move, Copy | What happens to [files you drop](#dropping-files-on-a-folder) on a folder on the dock |
| Add Folder… | any folder | Pins it to the dock. Each pinned folder is listed here, with a button to remove it |

### Dock menu
![The Dock menu section](images/dock-settings-9.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Resource manager | **System Monitor**, any app | The app at the top of the dock's own menu. **Change…** opens a searchable list, apps for watching the system first |
| Add App… | any apps, up to five | Puts them in the dock's own menu, for opening them from there. Each is listed here, with a button to remove it |

![Choosing the resource manager](images/dock-resource-manager.png)

## App folders
Several apps can share one icon on the dock.

![An app being dragged onto another](images/dock-drag-onto.png)

- **Make one:** drag an app onto the middle of another. That one swells and gets a coloured frame, and a label says what
  will happen. Let go, and the folder opens so you can type its name.
- **Add more:** drag them onto the folder. There's no limit; past the first rows, scroll for the rest.
- **Use it:** click the folder and its apps fan out above it. They work as on the dock: click, middle-click for a new
  window, right-click for the menu.
- **See its windows:** rest the pointer on the folder for previews of all its apps' windows, each with its app's icon.
- **Rename it:** click its name at the top, or right-click the folder → **Rename…**
- **Take an app out:** drag it from the open folder onto the dock, or right-click it → **Take Out of Folder**. A folder
  with one app left turns back into that app.
- **Take it apart:** right-click the folder → **Separate the Apps**.

![An open app folder](images/dock-app-folder.png)

![Previews of the windows of a folder's apps, each with a bar for what its app is doing](images/dock-folder-previews.png)

**While you drag** anything on the dock, the icons move apart to show where it will go, with a frame in the gap. Let go
away from the dock and nothing changes.

![An icon being moved between two others](images/dock-drag-between.png)

The dots under a folder are the open windows of all its apps, and windows minimise into it. If you turn Dockster off,
its apps are still among GNOME's favourites.

## Folders on the dock
Click a pinned folder and what's in it fans out above it: folders first, then files by name. Click one to open it,
scroll for the rest, or use **Open in Files** at the top. Hidden files aren't shown.

![A folder's contents fanned out above the dock](images/dock-folder.png)

- **Pin one:** right-click an empty part of the dock → **Add Folder to Dock** → Documents, Downloads …, or **Other
  Folder…** for any other.
- **Remove it:** right-click the folder → **Remove from Dock**. The folder itself isn't touched.

### Dropping files on a folder
Drag files or folders from the Files app, or from your desktop, onto a folder on the dock. The folder lights up and a
label says what letting go will do.

![A file being dragged onto a folder on the dock](images/dock-drop-files.png)

- **Choose what happens:** a small menu asks whether to **Move Here** or **Copy Here**. To skip the question, set
  *Dropping files on a folder* in the [settings](#folders) to Move or Copy.
- **Decide as you go:** hold Ctrl as you let go to copy, or Shift to move.
- **Changed your mind?** Press Escape, or let go somewhere else. Afterwards, **Undo** in the Files app takes it back.
- **Dock hidden?** Drag to its edge of the screen and it comes out.

The Files app does the moving and copying, so it also shows the progress and asks before replacing a file of the same
name. Pictures and links dragged from a web page aren't files, so they can't be dropped here.

## Stretching into a taskbar
While a window is maximised, the dock stretches along its whole edge like a taskbar, with the icons in the middle. It
turns back into a dock when you restore, minimise or close that window, and in the overview. A window tiled to half the
screen doesn't stretch it.

With Auto-hide on *Smart*, a maximised window needs the dock's space, so the taskbar is hidden until you push the
pointer against the edge. For a taskbar that's always there, set Auto-hide to **Never**.

## Hiding

| Auto-hide | The dock |
|---|---|
| **Smart** | Stays up until a window needs its space, then slides away |
| **Always** | Is hidden until you ask for it |
| **Never** | Is always there; maximised windows stop where it begins |

To bring a hidden dock back, push the pointer against its edge of the screen. It stays while the pointer, a menu or a
preview is on it. It's always shown in the overview, and always hidden for full-screen apps.

## Minimise effects
A window you minimise goes into its icon on the dock, and comes back out of it when you restore it. *Effect* in the
[settings](#minimise-effect) chooses how, and *Animation scale* how much of it there is:

| Name | The window | A higher animation scale |
|---|---|---|
| **Black hole** | Is pulled in, the nearest side first, stretching into a thin strand that curls round and darkens | Curls further round |
| **Magic lamp** | Is drawn down a smooth funnel into the icon | Stretches further |
| **Scale** | Shrinks straight into the icon. The quickest and calmest | Swells a little first |
| **Spin** | Turns round once as it shrinks into the icon | Turns more: twice round at 200% |
| **Fold** | Folds up like a letter, top over bottom and side over side, and slips into the icon | Lifts further off the screen as it folds |
| **Shatter** | Bursts into tumbling shards that fly into the icon | Flies further apart, tumbling more |
| **GNOME** | GNOME's own plain effect, not aimed at the icon | Not used, and neither is the speed |

You'll see GNOME's plain effect whichever you choose when animations are turned off (Settings → Accessibility), in the
overview, and on computers without 3D acceleration.

## Transparency and blur
The dock's background has the *Dock colour*, as see-through as *Transparency* says.

**Blur my Shell**, a separate extension, can blur behind it instead. If it's installed, turned on, and the *Blur my Shell*
switch here is on, it blurs the dock by **its own** dock settings. If you've picked a *Dock colour*, that goes over the
blur, as see-through as *Transparency* says; otherwise the transparency settings do nothing.

## Widgets
Small extras for the dock. They're all off until you switch them on, on the **Widgets** page of the
[settings](#opening-the-docks-settings).

![Widgets on the dock](images/dock-widgets.png)

- **They sit together** after your folders, before **Show Apps**.
- **Point at one** for more: the full date, how much is in the trash, how much disk space is left.
- **Right-click one** for its menu, to go to its settings or to take it off the dock.
- **If the dock gets too long** for your screen, make the icons smaller, or choose narrower looks such as *Stacked* and
  *Tile*. On a side of the screen every widget is as narrow as an icon.

### Trash
![The Trash section](images/dock-settings-10.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the trash | **Off**, on | A bin on the dock |
| Counts as full from | **5** GB, 1 to 100 | How big the trash gets before it counts as full |

The bin shows whether the trash is **empty**, **has something in it**, or is **full** (with a red mark). Click it to open
the trash, drop files on it to throw them away, or right-click it and choose **Empty Trash…**. Files asks before it
empties anything.

![Empty, with something in it, and full](images/dock-trash.png)

### Calendar
![The Calendar section](images/dock-settings-11.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show a calendar | **Off**, on | Today's date on a calendar's page |
| What it shows | **Day and month**, Day, Weekday and day, Weekday, day and month, Day, month and year, Numbers: day and month, Numbers: day, month and year | How much of the date is on the page |
| Regional format | **Same as GNOME**, or any of almost 300 countries and languages | The language, numerals and order of the date. Type in the list to search it |
| Calendar app | **your PC's calendar app**, any app | What a click opens. Without a calendar app, that's GNOME's calendar in the top bar |

Some countries also count the years differently, and the calendar follows them: Thailand's 2026 is 2569.

### Digital clock
![The Digital clock section](images/dock-settings-12.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show a digital clock | **Off**, on | The time in figures |
| Time format | **Same as the top bar**, 24 hours, 12 hours, 12 hours with AM or PM | How the hours are counted |
| Digital clock look | **Plain**, Card, Stacked, Flip clock, Digital watch | What it looks like |

![The five digital clocks](images/dock-digital-clocks.png)

### Analogue clock
![The Analogue clock section](images/dock-settings-13.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show an analogue clock | **Off**, on | The time with hands |
| Analogue clock look | **Classic**, Numbers, Minimal, Night, Station | What it looks like |
| Second hand | **Off**, on | A red hand that moves every second |

![The five analogue clocks](images/dock-analog-clocks.png)

### System tray
![The System tray section](images/dock-settings-14.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the system tray | **Off**, on | Your quick settings on the dock |
| System tray look | **Tile**, Row, Pill, Volume, Gear | What it looks like |

- **Click it** for the same menu as at the right of the top bar: sound, Wi-Fi, Bluetooth, brightness, power mode, and
  locking or shutting down. It's the top bar's own menu, so anything other extensions add to it is there too.
- **Scroll on it** to turn the volume up or down.
- Icons that apps put beside the clock in the top bar stay there.

![The system tray's menu above the dock](images/dock-tray.png)

### Workspace switcher
![The Workspace switcher section](images/dock-settings-15.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the workspace switcher | **Off**, on | A dot for each workspace, and a long one for the one you're on |

Click a dot to go there, or scroll with the mouse to move along. Right-click for a list of them by name.

### System performance
![The System performance section](images/dock-settings-16.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Processor (CPU) | **Off**, on | How hard the processor is working |
| Memory (RAM) | **Off**, on | How much of the memory your apps use |
| Disk (SSD or HDD) | **Off**, on | How busy your drive is. Point at it for its speed and the space left |
| Graphics card (GPU) | **Off**, on | How hard the graphics card is working |
| Network | **Off**, on | How much comes in and goes out: 1.2M is 1.2 megabytes a second |
| Meter look | **Rings**, Bars, Graphs | What the meters look like |

They're measured every two seconds. All but the network turn red from 90%. Click one to open your
[resource manager](#dock-menu). A graphics card that doesn't report how busy it is shows a dash. For Intel graphics, the
figure is worked out from how long the card has been asleep.

## Good to know
- The zoom and other animations follow GNOME's animation setting: with animations off, icons don't zoom.
- An extension that also animates minimising competes with the dock's. Turn one off, or set *Effect* to **GNOME**.
- With the dock on the left or right and *Float above the edge* off, Blur my Shell can only round all four corners.
