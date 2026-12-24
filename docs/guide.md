# Using Dockster

The bar of apps at the bottom of the screen: your pinned apps, whatever is running, folders you've pinned, any
[widgets](#widgets) you've switched on, and the **Show Apps** button. It's there on the desktop and in the Activities overview.

![Icons growing under the pointer, windows pouring into the dock and back out, and a live preview](images/tour.gif)

**Contents:** [Opening its settings](#opening-the-docks-settings) · [Using it](#using-it) · [Settings](#settings) ·
[App folders](#app-folders) · [Folders](#folders-on-the-dock) · [Running indicator](#running-indicator) · [Colours and gradients](#colours-and-gradients) · [Browser tabs](#browser-tabs) · [Moving things](#moving-things-around) · [Several displays](#several-displays-and-workspaces) · [Stretching](#stretching-into-a-taskbar) · [Hiding](#hiding) ·
[Minimise effects](#minimise-effects) · [Widgets](#widgets) · [Transparency and blur](#transparency-and-blur) · [Backups](#backups) · [Starting again](#starting-again) · [Good to know](#good-to-know)

## Opening the dock's settings
1. Right-click an empty part of the dock (between two icons, or beside the first or last one).
2. Choose **Dockster Settings…**

The gear beside Dockster in **Extension Manager** opens the same window.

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
- **Keep on Top:** the window stays above all others, also while you use another one. A tick shows that it's on; choose it
  again to let go. With several windows, choose which.
- **Centre Window:** puts the window in the middle of the display it's on. With several displays, choose which.
- **Move to Workspace:** sends the app's windows to another [workspace](#several-displays-and-workspaces), or a new one.
- **Show On:** choose the displays and workspaces the app is on the dock for. Folders, widgets and Show Apps have this too.
- **Open Tabs:** for browsers. See [Browser tabs](#browser-tabs).
- **Quit:** closes all its windows.

**The dock's menu:** your resource manager, Extension Manager, **Dockster Settings…**, up to five [apps of your own](#dock-menu), **Add Folder to Dock**, and Show Apps.

## Settings

All of these are in the dock's [settings](#opening-the-docks-settings), which have four pages: **Dock** for where it is and what
it does, **Look** for how it looks, **Widgets** for the [widgets](#widgets), and **Backup** for [backups](#backups).

**The Dock page**

### Dock
![The Dock section](images/settings-dock.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Position | **Bottom**, Left, Right | Which edge of the screen the dock is on |
| Auto-hide | **Smart**, Dodge, Always, Never | When it gets out of the way. See [Hiding](#hiding) |
| Dodge distance | **10** pixels (0–300) | With *Dodge*: how near a window may come before the dock hides. 0: only when it touches |
| Hide animation | **Slide**, Slide and fade, Fade, Shrink, Bounce | How the dock goes out of sight and comes back |
| Time to hide | **0.20** seconds (0–2) | How long it takes to go out of sight |
| Time to come back | **0.20** seconds (0–2) | How long it takes to appear again |
| Icon size | **48** (24–96) | In pixels. The dock grows and shrinks with it |
| Float above the edge | **On**, off | On: a small gap between the dock and the edge of the screen. Off: the dock sits right against the edge, with square corners there |
| Stretch when a window is maximised | **On**, off | See [Stretching](#stretching-into-a-taskbar) |
| Show running apps that aren't pinned | **On**, off | Off: only pinned apps are shown, running or not |

![The dock against the edge, not floating](images/dock-against-edge.png)

### Displays and workspaces
![The Displays and workspaces section](images/settings-displays-and-workspaces.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the dock on | **Main display**, All displays, Displays you choose | Which screens have a dock. With the last one, each screen gets a switch |
| Only windows of the same display | **Off**, on | On: each dock shows only the windows on its own screen |
| Only windows of the same workspace | **Off**, on | On: the dock shows only the windows of the workspace you're on |

See [Several displays and workspaces](#several-displays-and-workspaces).

### Behaviour
![The Behaviour section](images/settings-behaviour.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Click to minimise | **On**, off | Off: clicking the app you're using leaves its windows alone |
| Window previews on hover | **On**, off | Off: only the app's name appears |
| Preview size | **100%** (50–250%) | How big the previews are. With many windows they shrink, so they all fit on the screen. Also for app folders |
| Previews for the focused app too | **Off**, on | On: previews also for the app you're already using |
| Names on hover | **On**, off | Off: pointing at an app, a folder or Show Apps doesn't show its name |
| Hover delay | **0.35 seconds** (0–2) | How long to rest on an icon before its preview or name appears |
| Browser tabs in the menu | **Off**, on | Lists a browser's open tabs in its right-click menu. See [Browser tabs](#browser-tabs) |

### Show Apps button
![The Show Apps button section](images/settings-show-apps-button.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the button | **On**, off | Off: the dock has no Show Apps button. The Super key still opens your apps |
| On the left | **Off**, on | On: Show Apps is the first thing on the dock instead of the last (at the top, with the dock on a side) |
| Image | **GNOME's icon**, any image file | **Choose…** picks a picture for the button; the arrow beside it goes back to GNOME's. If you delete the file, GNOME's icon returns |

### App folders
![The App folders section](images/settings-app-folders.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| App folders | any you've made | Each [app folder](#app-folders) on the dock is listed here. Type a new name and press the tick, or remove the folder with the button beside it; its apps stay on the dock |

### Folders
![The Folders section](images/settings-folders.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Items shown before scrolling | **10** (1–60) | How many files or apps a folder shows at once, in rows of up to five |
| Dropping files on a folder | **Ask each time**, Move, Copy | What happens to [files you drop](#dropping-files-on-a-folder) on a folder on the dock |
| Add Folder… | any folder | Pins it to the dock. Each pinned folder is listed here, with a button to remove it |

### Dock menu
![The Dock menu section](images/settings-dock-menu.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Resource manager | **System Monitor**, any app | The app at the top of the dock's own menu. **Change…** opens a searchable list, apps for watching the system first |
| Add App… | any apps, up to five | Puts them in the dock's own menu, for opening them from there. Each is listed here, with a button to remove it |

![Choosing the resource manager](images/dock-resource-manager.png)

### Start again
![The Start again section](images/settings-start-again.png)

See [Starting again](#starting-again).

**The Look page**

### Appearance
![The Appearance section](images/settings-appearance.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Dock colour | **Dark grey**, any colour | The colour of the background. How strong it is depends on *Transparency*. On a light colour, Show Apps, the separators and plain marks turn dark so you can see them. The arrow beside it goes back to dark grey |
| Gradient | **One colour**, Straight, Mirrored, Round, Diamond, Sweep, Stripes | Several colours instead of one. See [Colours and gradients](#colours-and-gradients) |
| Gradient colours | **Red to yellow**, two to six of your own | Click a colour to change it. **+** adds one, **−** removes the last. *Ready-made colours* below it has eight to start from |
| Direction | **0**° (0–360) | Which way the colours run: 0° to the right, 90° down. Not for *Round* and *Diamond* |
| Default colour | | **Restore** puts the dock back to its dark grey, without a gradient. Nothing else changes |
| Transparent background | **On**, off | Off: a solid background |
| Transparency | **18%** (0–100%) | 0% is solid, 100% has no background at all. Only while *Transparent background* is on |
| Blur my Shell | **On**, off | Lets the [Blur my Shell](#transparency-and-blur) extension, if you've installed it, blur behind the dock |
| Rounded corners | **50%** (0–100%) | 0% is square, and at 100% the ends of the dock are half circles. The icons at the ends move in as needed, so the space around them stays even. Against the edge of the screen, the corners there stay square |
| Separators | **On**, off | The dividers between your pinned apps, other open apps and folders |
| Separator style | **Thin line**, Faded line, Double line, Short bar, Dots | What they look like |
| Zoom icons | **On**, off | Icons grow under the pointer and their neighbours make room |
| Zoom size | **160%** (110–250%) | How big the icon right under the pointer gets |

### Running indicator
![The Running indicator section](images/settings-running-indicator.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Style | **Dots**, Squares, Diamonds, Rings, Dashes, Line, Segments, Outline, Highlight, Glow | What the marks of an open app look like (below) |
| Side of the icon | **Bottom**, Top, Left, Right | Where they are. Outline, Highlight and Glow go all the way round |
| Colour | **Icon's own**, Your colour, Your gradient, Off | Off: plain white, or dark grey on a light dock |
| Your colour | **Blue**, any colour | Used when *Colour* is *Your colour* |
| Marks' gradient | **Red to yellow**, two to six of your own | Used when *Colour* is *Your gradient*. The colours run along the marks |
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

### Minimise effect
![The Minimise effect section](images/settings-minimise-effect.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Effect | **Black hole**, Magic lamp, Scale, Spin, Fold, Shatter, GNOME | How windows leave and come back. See [Minimise effects](#minimise-effects) |
| Animation speed | **100%** (25–300%) | How fast the effect plays. 200% is twice as fast, 50% half as fast |
| Animation scale | **100%** (50–200%) | How big its movements are. Lower is calmer, higher is wilder. See [Minimise effects](#minimise-effects) |

## App folders
Several apps can share one icon on the dock.

![Dragging Clocks onto Calendar, naming the new folder “Time”, then adding Calculator](images/group.gif)

![What you see just before letting go](images/dock-drag-onto.png)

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

![Dragging icons along the dock while the others make room](images/reorder.gif)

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

![Dragging a picture from Files onto a folder and choosing Copy Here](images/files.gif)

![The label that says what letting go will do](images/dock-drop-files.png)

- **Choose what happens:** a small menu asks whether to **Move Here** or **Copy Here**. To skip the question, set
  *Dropping files on a folder* in the [settings](#folders) to Move or Copy.
- **Decide as you go:** hold Ctrl as you let go to copy, or Shift to move.
- **Changed your mind?** Press Escape, or let go somewhere else. Afterwards, **Undo** in the Files app takes it back.
- **Dock hidden?** Drag to its edge of the screen and it comes out.

The Files app does the moving and copying, so it also shows the progress and asks before replacing a file of the same
name. Pictures and links dragged from a web page aren't files, so they can't be dropped here.

## Colours and gradients
Everything is under **Appearance** on the settings' **Look** page.

![The dock going through its gradients and marks](images/colours.gif)

- **One colour:** pick a *Dock colour*. If it looks too faint, turn *Transparency* down.
- **Several colours:** choose a kind of *Gradient*, and more settings appear, with a picture of what you're making:

![The settings for a gradient](images/settings-gradient-appearance.png)

| Gradient | What it looks like |
|---|---|
| **Straight** | The colours run into each other from one side to the other |
| **Mirrored** | Starts in the middle and is the same on both sides |
| **Round** | Spreads out from the middle in ovals |
| **Diamond** | Spreads out from the middle in diamonds |
| **Sweep** | Goes round the middle, like the hand of a clock |
| **Stripes** | Each colour is a stripe of its own, without running into the next |

- **For the marks too:** under **Running indicator**, set *Colour* to **Your gradient**.
- **Back to normal:** *Default colour* → **Restore**.

On a light colour or gradient, Show Apps, the separators and plain marks turn dark so you can see them.

## Browser tabs
Right-click your browser on the dock, and **Open Tabs** lists what you have open, with a dot at the tab each window is on.
Click one and the browser comes up on that tab, even if it was minimised.

![Right-clicking Firefox and choosing a tab](images/tabs.gif)

**Turning it on**
1. Right-click your browser on the dock and choose **Show Open Tabs Here…**, then **Turn On**. (Or use *Browser tabs in the
   menu* under **Behaviour** in the settings.)
2. Close the browser and open it again.

**Why it's off to begin with:** browsers only tell other programs about their tabs through GNOME's accessibility support,
the same that screen readers use. So turning this on turns that on for your whole desktop, and some apps may use a little
more power. Dockster only looks when you open the menu, only at the names of the tabs, never at the pages, and nothing
leaves your computer. When you turn it off again, the accessibility setting goes back to how it was.

**Which browsers:** tested with Firefox, Chromium and Brave. GNOME Web doesn't let other programs switch its tabs, and its
menu says so.

## Moving things around
Drag anything on the dock to where you want it: apps, folders, widgets and Show Apps. The others move aside to show where
it will go. Running apps that aren't pinned stay together.

## Several displays and workspaces
- **A dock on each screen:** *Show the dock on* → **All displays**, or choose which. Menus, folders and widgets always open
  on the screen you clicked.
- **Each dock with its own windows:** *Only windows of the same display* and *Only windows of the same workspace*. Previews,
  the marks under icons and app folders follow them too.
- **Something on one screen or workspace only:** right-click an app, folder or widget → **Show On**, and untick the others.
  If the only screen you left ticked is unplugged, it shows everywhere until that screen is back.
- **Send an app to another workspace:** right-click it → **Move to Workspace**. Or drag it onto a workspace in the
  [workspace switcher](#workspace-switcher) on the dock.
- **Centre a window:** right-click its app → **Centre Window**.

![The dock with little screens of the workspaces](images/dock-workspaces.png)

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
| **Dodge** | Hides as soon as any window comes near it, as near as *Dodge distance* says, and comes back when the window moves away |
| **Always** | Is hidden until you ask for it |
| **Never** | Is always there; maximised windows stop where it begins |

To bring a hidden dock back, push the pointer against its edge of the screen. It stays while the pointer, a menu or a
preview is on it. It's always shown in the overview, and always hidden for full-screen apps.

*Hide animation* chooses how it goes and comes back, and *Time to hide* and *Time to come back* how fast.

## Minimise effects
A window you minimise goes into its icon on the dock, and comes back out of it when you restore it. *Effect* in the
[settings](#minimise-effect) chooses how, and *Animation scale* how much of it there is:

![Five of the effects](images/effects.gif)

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

![Widgets appearing one after another, then changing looks](images/widgets.gif)

- **They start out together** after your folders, before **Show Apps**. Drag them anywhere else on the dock.
- **Point at one** for more: the full date, how much is in the trash, how much disk space is left.
- **Right-click one** for its menu, to go to its settings or to take it off the dock.
- **If the dock gets too long** for your screen, make the icons smaller, or choose narrower looks such as *Stacked* and
  *Tile*. On a side of the screen every widget is as narrow as an icon.

### Start menu
![The Start menu section](images/settings-start-menu.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show a start menu | **Off**, on | One menu with all your apps, your folders and the power buttons |
| Use it instead of Show Apps | **On**, off | Off: both are on the dock |
| Your picture | **On**, off | The picture you log in with, at the top |
| Your name | **On**, off | Your name, at the top |
| Point out new apps | **On**, off | Marks apps you've just installed as “New” until you open them |
| Categories | **On**, off | A list of kinds of apps, such as Games. Off: only the full list |
| Choose categories | **all of them**, any | Turn off kinds you don't want listed. Searching still finds those apps |

![The start menu](images/dock-start-menu.png)

- **Find an app:** start typing as soon as it's open, and press Enter for the first one. Or scroll; they're from A to Z.
- **Right-click an app** for its menu, or **drag it** onto the dock to pin it.
- **Your picture or name** opens your account in Settings, where you can change them.
- **At the bottom right:** lock, log out, suspend, restart and shut down. You're asked first, except for lock and suspend.

### Sticky notes
![The Sticky notes section](images/settings-sticky-notes.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show sticky notes | **Off**, on | All your notes under one button, which shows the colours of the first four |

Click it and your notes spread out over the screen.

![Sticky notes over the screen](images/dock-notes.png)

- **Add one:** **New Note**. It gets a colour of its own; the dots at the bottom of a note change it.
- **Write:** click the title or the text. It's saved by itself.
- **Delete one:** the bin on the note. **Several:** **Select**, tick them, then **Delete**. **Undo** shows for a few seconds.
- **Close it:** Escape, the ×, or a click beside the notes.

Notes aren't encrypted. Put passwords in the [password manager](#passwords) instead.

### Clipboard
![The Clipboard section](images/settings-clipboard.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the clipboard | **Off**, on | A list of what you copied since you switched it on |
| Protect it | **On**, off | On: it's encrypted, and only your login password opens it. Off: no password, and any program could read it |
| Ask for the password again | **After 5 minutes**, Every time, After a minute, After 15 minutes, After an hour | How soon it locks after you close it. It also locks with your screen |
| Keep texts | **On**, off | |
| Keep images | **On**, off | |
| Keep a record of files | **On**, off | Which files and folders you copied, from where, and to where |
| Keep things for | **A month**, An hour, A day, A week, Three months, A year, Always | Older things are removed by themselves |
| How many to keep | **1000**, 50, 200, 5000, All of them | The oldest make room |

![The clipboard's list](images/dock-clipboard.png)

- **Copy something again:** click it. **Find it:** type a part of it.
- **Remove one:** the × beside it. **Remove many:** choose a kind or search first, then **Clear**.
- **Protected?** The first time, type the password you log in with. While it's locked it keeps collecting, but nothing
  can be read, not even by Dockster. Old things that are due to go are removed when you open it next.
- **Changed your login password?** It asks for the old one once more, then the new one opens it.
- **Protected and unprotected lists are separate.** When you first protect it, the unprotected list moves in. If you turn
  protection off later, the protected list stays locked until you turn it on again.
- **Where files went** is known for folders on the dock, and for folders open in the Files app when you paste. For other
  apps, only where the files came from is shown.
- **Not kept:** what a password manager marks as secret, and passwords you copy from Dockster's own.

### Passwords
![The Passwords section](images/settings-passwords.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the password manager | **Off**, on | A safe for your passwords |
| Clear the clipboard after copying one | **After 30 seconds**, After 10 seconds, After a minute, After 5 minutes, Never | Takes only the copy off the clipboard. The password itself stays in your list for good |

![The password manager](images/dock-passwords.png)

- **Open it:** click it and type the password you log in with. It asks every time, and locks as soon as you close it.
  Everything in it is encrypted, and your passwords stay until you delete them.
- **Add one:** **Add**, say what it's for, add a description if you like, and type the password.
- **Need a new one?** Click **Generate a Strong Password** until you see one you like. When you stop clicking, it's saved
  by itself, as soon as you've said what it's for.
- **Use one:** the copy button beside it, then paste it where you need it.
- **Look at or change one:** click its name. If you change a password, the one before it can still be copied, for when a
  website asks for it.
- **Changed your login password?** It asks for the old one once more, then the new one opens it.

![Adding a password](images/dock-passwords-new.png)

> [!IMPORTANT]
> If your login password was reset and you don't know the old one, nobody can open the safe any more.

### Trash
![The Trash section](images/settings-trash.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the trash | **Off**, on | A bin on the dock, in the style of your system's icons |
| Counts as full from | **5** GB, 1 to 100 | How big the trash gets before it counts as full |

The bin shows whether the trash is **empty**, **has something in it**, or is **full** (with a red mark). Click it to open
the trash, drop files on it to throw them away, or right-click it and choose **Empty Trash…**. Files asks before it
empties anything.

![Empty, with something in it, and full](images/dock-trash.png)

### Calendar
![The Calendar section](images/settings-calendar.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show a calendar | **Off**, on | Today's date on a calendar's page |
| What it shows | **Day and month**, Day, Weekday and day, Weekday, day and month, Day, month and year, Numbers: day and month, Numbers: day, month and year | How much of the date is on the page |
| Regional format | **Same as GNOME**, or any of almost 300 countries and languages | The language, numerals and order of the date. Type in the list to search it |
| Calendar app | **your PC's calendar app**, any app | What a click opens. Without a calendar app, that's GNOME's calendar in the top bar |

Some countries also count the years differently, and the calendar follows them: Thailand's 2026 is 2569.

### Digital clock
![The Digital clock section](images/settings-digital-clock.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show a digital clock | **Off**, on | The time in figures |
| Time format | **Same as the top bar**, 24 hours, 12 hours, 12 hours with AM or PM | How the hours are counted |
| Digital clock look | **Plain**, Card, Stacked, Flip clock, Digital watch | What it looks like |

![The five digital clocks](images/dock-digital-clocks.png)

### Analogue clock
![The Analogue clock section](images/settings-analogue-clock.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show an analogue clock | **Off**, on | The time with hands |
| Analogue clock look | **Classic**, Numbers, Minimal, Night, Station | What it looks like |
| Second hand | **Off**, on | A red hand that moves every second |

![The five analogue clocks](images/dock-analog-clocks.png)

### System tray
![The System tray section](images/settings-system-tray.png)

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
![The Workspace switcher section](images/settings-workspace-switcher.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the workspace switcher | **Off**, on | Your workspaces on the dock |
| Workspace switcher look | **Dots**, Bars, Numbers, Names, Little screens, One tile | What it looks like. *Little screens* shows your windows on them |

Click a workspace to go there, or scroll with the mouse to move along. Right-click for a list of them by name. Drag an app from
the dock onto one to move its windows there.

### System performance
![The System performance section](images/settings-system-performance.png)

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

## Backups
One encrypted file with your whole dock: its settings, folders, pinned apps, sticky notes, clipboard history and
passwords. For when you reinstall your system, or move to another PC.

![The Keep a backup section](images/settings-keep-a-backup.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Where to keep it | **nowhere**, any folder | Backups go into a folder called *Dockster Backups* there. Best on another drive |
| Backup password | | Protects your backups. You need it to bring one back, and nobody can recover it |
| When your dock changes | **Offer a backup**, Do nothing, Back up by itself | About a minute after you change something. Before you've set backups up, it's offered only once |
| Back up now | | Makes one straight away. The five newest are kept |

- **Bring one back:** choose it under **Your backups** and type its password. It replaces what you have now.
- **On a new system:** install Dockster, open **Backup** → **Import…**, and choose the file. Backups go on from there.
- **Export…** saves a single file wherever you like, to take with you.
- **Passwords and a protected clipboard stay locked inside a backup,** with the login password you had when you made it. If
  you have a new one, or another one on a new PC, each asks for the old one once.
- **A changed backup password** counts for new backups. Older ones keep the one they were made with.
- Of very large clipboards, only the newest 200 MB of images are included.

## Starting again
At the bottom of the settings' **Dock** page, **Restore default settings** undoes everything you've changed on the first
three pages. Your notes, clipboard, passwords and backups aren't deleted. It asks first, and you can choose to keep your folders and app folders. Your pinned apps always stay. It can't be
undone.

If it's only the colours you want back, use *Default colour* on the **Look** page.

## Good to know
- The zoom and other animations follow GNOME's animation setting: with animations off, icons don't zoom.
- An extension that also animates minimising competes with the dock's. Turn one off, or set *Effect* to **GNOME**.
- With the dock on the left or right and *Float above the edge* off, Blur my Shell can only round all four corners.
