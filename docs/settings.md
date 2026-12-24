# Every setting, explained

A list to look things up in. If you're new to Dockster, start with [How to use Dockster](guide.md).

**To open the settings:** right-click an empty part of the dock and choose **Dockster Settings…**. The gear beside Dockster in
Extension Manager opens them too. Changes show straight away.

The settings have four pages: [Dock](#the-dock-page), [Look](#the-look-page), [Widgets](#the-widgets-page) and
[Backup](#the-backup-page). In the lists below, the choice in **bold** is the one you start with. In brackets is how low and how
high you can go.

## The Dock page

### Dock
Where the dock is, how big it is, and when it hides.

![The Dock section](images/settings-dock.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Lock the dock | **Off**, on | On: nothing on the dock or the desktop can be moved, added or removed. [More about locking](guide.md#locking-the-dock) |
| Position | **Bottom**, Left, Right | Which side of the screen the dock is on |
| Auto-hide | **Smart**, Dodge, Always, Never | When it gets out of the way. [What each one does](guide.md#hiding-the-dock) |
| Dodge distance | **10** pixels (0–300) | For *Dodge*: how near a window may come before the dock hides. A pixel is one of the tiny dots your screen is made of. 0: only when they touch |
| Hide animation | **Slide**, Slide and fade, Fade, Shrink, Bounce | How the dock goes out of sight and comes back |
| Time to hide | **0.20** seconds (0–2) | How long it takes to go out of sight |
| Time to come back | **0.20** seconds (0–2) | How long it takes to appear again |
| Icon size | **48** (24–96) | How big the icons are, in pixels. The dock grows and shrinks with them |
| Float above the edge | **On**, off | On: a small gap between the dock and the edge of the screen. Off: the dock sits right against the edge, with square corners there |
| Stretch when a window is maximised | **On**, off | On: the dock becomes a [taskbar](guide.md#stretching-into-a-taskbar) while a window fills the screen |
| Show running apps that aren't pinned | **On**, off | Off: only pinned apps are shown, running or not |

![The dock right against the edge, with *Float above the edge* off](images/dock-against-edge.png)

### Desktop
What happens when you [drag something off the dock](guide.md#taking-things-off-the-dock), and how big things on your desktop are.

![The Desktop section](images/settings-desktop.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Dragging off the dock | **Ask each time**, Remove it, Put it on the desktop, Nothing | What happens when you drag something away from the dock and let go |
| Size on the desktop | **64** (32–256) | How big the icons and widgets on your desktop are, in pixels |

### Displays and workspaces
For more than one screen, or more than one [workspace](guide.md#words-explained).

![The Displays and workspaces section](images/settings-displays-and-workspaces.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the dock on | **Main display**, All displays, Displays you choose | Which screens have a dock. With the last one, each screen gets a switch |
| Only windows of the same display | **Off**, on | On: each dock shows only the windows on its own screen |
| Only windows of the same workspace | **Off**, on | On: the dock shows only the windows of the workspace you're on |

### Behaviour
What happens when you click, or rest the pointer on something.

![The Behaviour section](images/settings-behaviour.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Click to minimise | **On**, off | On: clicking the app you're using puts its windows away. Off: that does nothing |
| Window previews on hover | **On**, off | On: resting the pointer on an app shows its windows. Off: only its name |
| Preview size | **100%** (50–250%) | How big the previews are. If there are many, they shrink so that they all fit |
| Previews for the focused app too | **Off**, on | On: you also get previews for the app you're using right now |
| Names on hover | **On**, off | Off: pointing at an app, a folder or Show Apps doesn't show its name |
| Hover delay | **0.35 seconds** (0–2) | How long the pointer rests on an icon before anything appears |
| Browser tabs in the menu | **Off**, on | Lists a browser's open tabs in its right-click menu. See [Browser tabs](guide.md#browser-tabs) |

### Show Apps button
The button that opens all your apps.

![The Show Apps button section](images/settings-show-apps-button.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the button | **On**, off | Off: the dock has no Show Apps button. The Super key still opens your apps |
| On the left | **Off**, on | On: Show Apps is the first thing on the dock instead of the last (at the top, if the dock is on a side of the screen) |
| Image | **GNOME's icon**, any image file | **Choose…** picks a picture for the button; the arrow beside it goes back to GNOME's. If you delete the file, GNOME's icon returns |

### App folders
The [app folders](guide.md#app-folders) you've made.

![The App folders section](images/settings-app-folders.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| App folders | any you've made | Each app folder on the dock is listed here. Type a new name and press the tick, or remove the folder with the button beside it; its apps stay on the dock |

### Folders
The [ordinary folders](guide.md#folders-on-the-dock) on your dock.

![The Folders section](images/settings-folders.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Items shown before scrolling | **10** (1–60) | How many files or apps a folder shows at once, in rows of up to five |
| Dropping files on a folder | **Ask each time**, Move, Copy | What happens to [files you drop](guide.md#dropping-files-on-a-folder) on a folder on the dock |
| Add Folder… | any folder | Pins it to the dock. Each pinned folder is listed here, with a button to remove it |

### Dock menu
What's in the menu you get by right-clicking an empty part of the dock.

![The Dock menu section](images/settings-dock-menu.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Resource manager | **System Monitor**, any app | The app at the top of the dock's own menu. **Change…** opens a searchable list, apps for watching the system first |
| Add App… | any apps, up to five | Puts them in the dock's own menu, for opening them from there. Each is listed here, with a button to remove it |

![Choosing the resource manager](images/dock-resource-manager.png)

### Start again
**Restore default settings** puts Dockster back to how it was when you installed it. [What it keeps](guide.md#starting-again)

![The Start again section](images/settings-start-again.png)

## The Look page

### Appearance
Colours, corners, dividers, and icons that grow.

![The Appearance section](images/settings-appearance.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Dock colour | **Dark grey**, any colour | The colour of the background. How strong it is depends on *Transparency*. On a light colour, Show Apps, the separators and plain marks turn dark so you can see them. The arrow beside it goes back to dark grey |
| Gradient | **One colour**, Straight, Mirrored, Round, Diamond, Sweep, Stripes | Several colours instead of one. See [Colours and gradients](guide.md#colours-and-gradients) |
| Gradient colours | **Red to yellow**, two to six of your own | Click a colour to change it. **+** adds one, **−** removes the last. *Ready-made colours* below it has eight to start from |
| Direction | **0**° (0–360) | Which way the colours run: 0° to the right, 90° down. Not for *Round* and *Diamond* |
| Default colour | | **Restore** puts the dock back to its dark grey, without a gradient. Nothing else changes |
| Transparent background | **On**, off | Off: a solid background |
| Transparency | **18%** (0–100%) | 0% is solid, 100% has no background at all. Only while *Transparent background* is on |
| Blur my Shell | **On**, off | Works with the separate *Blur my Shell* extension, if you have it, for a [frosted-glass look](guide.md#colours-and-gradients). With the dock on a side and against the edge, it can only round all four corners |
| Rounded corners | **50%** (0–100%) | 0% is square, and at 100% the ends of the dock are half circles. Where the dock touches the edge of the screen, its corners stay square |
| Separators | **On**, off | The dividers between your pinned apps, other open apps and folders |
| Separator style | **Thin line**, Faded line, Double line, Short bar, Dots | What they look like |
| Zoom icons | **On**, off | Icons grow under the pointer and their neighbours make room |
| Zoom size | **160%** (110–250%) | How big the icon right under the pointer gets |

These appear when you choose a gradient:

![The settings for a gradient](images/settings-gradient-appearance.png)

### Running indicator
The [marks](guide.md#marks-under-the-icons) that show which apps are open.

![The Running indicator section](images/settings-running-indicator.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Style | **Dots**, Squares, Diamonds, Rings, Dashes, Line, Segments, Outline, Highlight, Glow | What the marks look like |
| Side of the icon | **Bottom**, Top, Left, Right | Where they are. Outline, Highlight and Glow go all the way round |
| Colour | **Icon's own**, Your colour, Your gradient, Off | Off: plain white, or dark grey on a light dock |
| Your colour | **Blue**, any colour | Used when *Colour* is *Your colour* |
| Marks' gradient | **Red to yellow**, two to six of your own | Used when *Colour* is *Your gradient*. The colours follow each other along the marks |
| Progress of tasks | **On**, off | Shows what [apps are busy with](guide.md#marks-under-the-icons) under their icons and on their previews |

### Notification badges
The small mark on an app's icon when it has [notifications for you](guide.md#notification-badges).

![The Notification badges section](images/settings-notification-badges.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show notification badges | **On**, off | Off: icons never show that there are notifications |
| What's in it | **A number**, Blank | How many are waiting, or just the shape |
| Place on the icon | **Top right**, Top left, Bottom left, Bottom right, Centre | Where the badge goes |
| Shape | **Round**, Rounded square, Square, Diamond, Triangle, Hexagon, Star | What it looks like |
| Badge colour | **Red**, any colour | The number turns dark or light by itself, so that you can read it |
| Badge size | **38%** (25–60%) | How big badges are next to the icon. This also counts for the speaker |

### App sound
See [which app is making sound](guide.md#sound-from-your-apps), and turn it down or off.

![The App sound section](images/settings-app-sound.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show a speaker on apps that play sound | **On**, off | Click the speaker to mute the app, and again to hear it |
| Speaker's place on the icon | **Bottom right**, Top left, Top right, Bottom left, Centre | In the same place as the notification badge, they sit side by side, the badge first |
| Speaker's shape | **Round**, Rounded square, Square, Diamond, Triangle, Hexagon, Star | What's behind the speaker |
| Speaker's colour | **Dark grey**, any colour | The colour behind the speaker |
| Volume slider | **On**, off | Rest the pointer on an app that's playing sound to [turn it up or down](guide.md#turning-one-app-up-or-down) |
| Allow louder than 100% | **On**, off | On: the slider goes up to 150%, and is orange past 100% |

### Minimise effect
How [windows go into the dock](guide.md#window-animations) and come back out.

![The Minimise effect section](images/settings-minimise-effect.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Effect | **Black hole**, Magic lamp, Scale, Spin, Fold, Shatter, GNOME | How windows leave and come back. [What they look like](guide.md#window-animations) |
| Animation speed | **100%** (25–300%) | How fast the effect plays. 200% is twice as fast, 50% half as fast |
| Animation scale | **100%** (50–200%) | How big its movements are. Lower is calmer, higher is wilder. [What they look like](guide.md#window-animations) |

## The Widgets page
All [widgets](guide.md#widgets) are off until you switch them on here.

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

### Sticky notes
![The Sticky notes section](images/settings-sticky-notes.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show sticky notes | **Off**, on | All your notes under one button, which shows the colours of the first four |

### Clipboard
![The Clipboard section](images/settings-clipboard.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the clipboard | **Off**, on | A list of what you copied since you switched it on |
| Protect it | **On**, off | On: only your login password opens it. Off: no password, but any program on your computer could read it |
| Ask for the password again | **After 5 minutes**, Every time, After a minute, After 15 minutes, After an hour | How soon it locks after you close it. It also locks with your screen |
| Keep texts | **On**, off | Whether copied text goes on the list |
| Keep images | **On**, off | Whether copied pictures go on the list |
| Keep a record of files | **On**, off | Which files and folders you copied, from where, and to where |
| Keep things for | **A month**, An hour, A day, A week, Three months, A year, Always | Older things are removed by themselves |
| How many to keep | **1000**, 50, 200, 5000, All of them | When the list is full, the oldest ones go |

### Passwords
![The Passwords section](images/settings-passwords.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the password manager | **Off**, on | A safe for your passwords |
| Clear the clipboard after copying one | **After 30 seconds**, After 10 seconds, After a minute, After 5 minutes, Never | Takes only the copy off the clipboard. The password itself stays in your list for good |

### Trash
![The Trash section](images/settings-trash.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the trash | **Off**, on | A bin on the dock, in the style of your system's icons |
| Counts as full from | **5** GB, 1 to 100 | How big the trash gets before it counts as full |

### Calendar
![The Calendar section](images/settings-calendar.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show a calendar | **Off**, on | Today's date on a calendar's page |
| What it shows | **Day and month**, Day, Weekday and day, Weekday, day and month, Day, month and year, Numbers: day and month, Numbers: day, month and year | How much of the date is on the page |
| Regional format | **Same as GNOME**, or any of almost 300 countries and languages | The language, numerals and order of the date. Type in the list to search it |
| Calendar app | **your PC's calendar app**, any app | What a click opens. Without a calendar app, that's GNOME's calendar in the top bar |

### Digital clock
![The Digital clock section](images/settings-digital-clock.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show a digital clock | **Off**, on | The time in figures |
| Time format | **Same as the top bar**, 24 hours, 12 hours, 12 hours with AM or PM | How the hours are counted |
| Digital clock look | **Plain**, Card, Stacked, Flip clock, Digital watch | What it looks like |

### Analogue clock
![The Analogue clock section](images/settings-analogue-clock.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show an analogue clock | **Off**, on | The time with hands |
| Analogue clock look | **Classic**, Numbers, Minimal, Night, Station | What it looks like |
| Second hand | **Off**, on | A red hand that moves every second |

### System tray
![The System tray section](images/settings-system-tray.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the system tray | **Off**, on | Your quick settings on the dock |
| System tray look | **Tile**, Row, Pill, Volume, Gear | What it looks like |

### Workspace switcher
![The Workspace switcher section](images/settings-workspace-switcher.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Show the workspace switcher | **Off**, on | Your workspaces on the dock |
| Workspace switcher look | **Dots**, Bars, Numbers, Names, Little screens, One tile | What it looks like. *Little screens* shows your windows on them |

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

## The Backup page
What a [backup](guide.md#backups) is, and how to bring one back.

![The Backup page](images/settings-page-backup.png)

![The Keep a backup section](images/settings-keep-a-backup.png)

| Setting | Choices (default first) | What it does |
|---|---|---|
| Where to keep it | **nowhere**, any folder | Backups go into a folder called *Dockster Backups* there. Best on another drive |
| Backup password | | Protects your backups. You need it to bring one back, and nobody can recover it |
| When your dock changes | **Offer a backup**, Do nothing, Back up by itself | About a minute after you change something. Before you've set backups up, it's offered only once |
| Back up now | | Makes one straight away. The five newest are kept |

### Your backups, export and import
![Export and import](images/settings-export-and-import.png)

- **Your backups** lists the ones there are. Choose one to bring it back.
- **Export…** saves a backup wherever you like, to take with you.
- **Import…** brings back a backup from a file.
- If you change the backup password, older backups keep the one they were made with.
