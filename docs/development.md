# Developing Dockster

The extension is in `dockster@nicklestrange.github.io/`. `dock/` runs in GNOME Shell, `prefs/` and `window/` in the settings windows, and
`shared/` in both, so nothing there may use the libraries of either (`just lint` checks). `tools/` has small programs that
Dockster starts with `gjs`, for what GNOME Shell can't or shouldn't do itself.

| File | What it does |
|---|---|
| `extension.js`, `prefs.js` | Turn the dock on and off, with the API for other extensions; open the settings window |
| **`dock/`** | |
| `solid.js` | The background that turns solid near windows |
| `docks.js`, `displays.js` | A dock for each display, and what they share; which displays there are |
| `places.js`, `windows.js` | The “Show On” menu; centring windows and sending them to workspaces |
| `dock.js`, `arrangement.js` | Puts the contents together; their order, and the area or fly-out each is in |
| `dockItems.js`, `dockWindows.js`, `dockColours.js` | What is on the dock, kept up to date; which windows go with which app; the colours of marks and of what is drawn on the background |
| `fit.js`, `moreApps.js`, `hideAnimations.js` | What happens when there is no room; the button with the apps that don't fit; the ways to hide |
| `dockSettings.js`, `look.js` | What to do when a setting changes; how the background looks |
| `placement.js`, `backdrop.js` | Where the dock is, its size and stretching, and the three areas of a taskbar; its background, in a shape Blur my Shell recognises |
| `freeDock.js` | A dock that isn't at an edge: dragging it, and where it was put |
| `autohide.js`, `overviewDash.js` | When the dock hides; standing in for GNOME's dash in the overview |
| `topBar.js`, `windowWatch.js` | When GNOME's top bar shows; which windows are where, for it and for the dock |
| `item.js`, `popup.js` | What everything clickable on the dock has in common, and all its menus |
| `overlay.js` | Keeping badges and marks right over an icon |
| `appIcon.js`, `showApps.js`, `appGroups.js`, `folders.js` | Apps; Show Apps and the power menu; app folders; pinned folders |
| `apps.js`, `buttons.js`, `iconImage.js`, `iconColour.js` | What a click on an app does; mouse buttons; an icon's picture at two sizes, and its colour |
| `ownPictures.js` | Pictures the user chose, looked up in the background, so that a slow drive never holds up the desktop |
| `accent.js`, `iconTint.js` | GNOME's accent colour; giving all icons one colour |
| `drives.js` | USB sticks and other drives, and ejecting them |
| `stackPicture.js`, `stackRow.js`, `windowIcons.js` | An app with several windows as a stack; the panel of icons over the dock that it spreads out into; an icon for each window on the dock, without stacks |
| `windowGroups.js` | Windows of other apps under one app's icon |
| `resizeGrips.js` | Dragging the start menu larger |
| `stack.js`, `flyOut.js` | What fans out above a folder of either kind; the arrow of a dock or taskbar and the widgets behind it |
| `radialDock.js`, `radial.js`, `radialContents.js`, `radialHost.js` | The radial dock: when it comes; the circle and its pages; what is on it; what its icons take for their dock |
| `pip.js`, `pipWindow.js`, `pipControls.js`, `pipPicture.js` | Picture in picture: when it opens and what it remembers; the picture; its buttons; its icon |
| `browserVideo.js`, `videoWindow.js`, `videoFollower.js` | Having a browser take its video out into a window of its own; looking after that window; where the video is on its page |
| `assistive.js` | What browsers tell assistive tools about their windows (AT-SPI), for tabs and videos |
| `videoFinder.js`, `mediaPlayers.js` | Where the video is in a window; playing, pausing and skipping (MPRIS) |
| `popupPlaces.js` | Where notifications, GNOME's volume bar and apps' own messages appear |
| `iconDrops.js`, `dragPreview.js`, `pinned.js` | Dragging icons; showing where they will go; what is pinned, as lists |
| `fileDrops.js`, `files.js`, `launcher.js` | Files dragged from other apps; reading folders without holding up the desktop; opening files |
| `appImages.js` | Launchers for AppImages dropped on the dock, with what is in the file |
| `menu.js`, `menuApp.js`, `menuWindows.js`, `menuTabs.js`, `menuProperties.js`, `dockMenu.js`, `browserTabs.js`, `uninstall.js` | An app's menu, and its parts; the dock's own; a browser's tabs; uninstalling apps |
| `indicators.js`, `drawnMarks.js`, `progress.js`, `progressBar.js` | The marks of running apps, simple and drawn; what apps are busy with; the bar that shows it |
| `pendingApp.js` | What holds the place of an AppImage that is being added |
| `iconMotion.js`, `launchMotion.js`, `hoverMotion.js` | Moving one icon as an effect says; which icons, while an app starts and under the pointer |
| `previews.js`, `previewCard.js`, `peek.js`, `zoom.js`, `separator.js`, `ownSeparator.js` | Window previews and names; one window's preview; the window itself in its place; icons growing; the dividers; those the user adds |
| `hotkeys.js`, `dockKeys.js`, `startMenuKeys.js` | The hotkeys; numbers on the dock and what they do; the start menu by keyboard |
| `launching.js`, `processes.js`, `confirm.js` | Opening an app with options, in a terminal or as administrator; ending its process; asking first |
| `appPictures.js`, `chooseImage.js`, `hiddenIcons.js` | An app's own or chosen icon; the window to choose a file; what is hidden |
| `clicks.js`, `wheel.js` | What a middle click does, and a click with Shift or Ctrl; the mouse wheel on an app and on the dock |
| `attention.js`, `loginView.js` | Pointing out apps that ask for the user; going straight to the desktop after logging in |
| `notices.js`, `noticeList.js`, `notificationsWidget.js` | An app's notifications; a list of them to open and clear; the bell |
| `minimize.js`, `effects.js`, `playfulEffects.js` | Taking minimising over from GNOME; how each effect looks |
| `openClose.js`, `windowEffects.js` | The same for windows that open and close |
| `flyingWindow.js`, `effectSums.js` | Drawing a window in the pieces of an effect; the sums all effects share |
| `standOff.js` | How far everything that opens from the dock stays from it |
| `panelSkin.js`, `panelMotion.js`, `desktopPanel.js` | The background of what opens from the dock, also for Blur my Shell; how it comes and goes; what widgets on the desktop lie on |
| `steady.js` | Keeps an animation from leaping ahead after a frame that took long, as the first ones after logging in do |
| `glassTile.js`, `showDesktop.js` | What open apps stand on, on a taskbar; the button that shows all windows or puts them away |
| `widgets.js`, `widget.js`, `lookPicture.js`, `ownLooks.js` | The list of widgets; what they have in common; the picture of a look, with icons in it; getting the looks that the user made |
| `lookClock.js`, `battery.js`, `idleMotion.js` | The one beat for all that moves by itself; less often on battery; icons that do |
| `startMenu.js`, `startMenuRow.js`, `startMenuFiles.js`, `power.js` | The start menu; one line in it; the files it finds; locking, logging out and shutting down |
| `fileSearch.js`, `recentFiles.js` | Asking GNOME's Files app for files by name; the files last opened with an app |
| `musicWidget.js`, `musicPicture.js`, `cover.js` | What is playing, on the dock; how it is drawn, and the cover |
| `musicPanel.js`, `musicBubble.js`, `pinnedMusic.js`, `keptPlace.js` | The song with its buttons; above the dock, or over all windows, where the user left it |
| `listening.js` | The sound of the music for its bars, from PipeWire's `pw-record`: only what the player plays, and only while it is seen |
| `magnifier.js`, `magnifierWidget.js` | GNOME's magnifier, switched on and off and told how much; its button |
| `contrast.js` | High contrast: when it is on, and the colours it has |
| `notes.js`, `stickyNotes.js`, `store.js` | Sticky notes: their widget; all of them, on the board and on the desktop; saving what widgets hold |
| `turns.js` | Reading and writing one after the other |
| `noteBoard.js`, `noteCard.js`, `noteTools.js`, `noteMenus.js` | The board; one note; its buttons; its menus and the list of fonts |
| `noteEditor.js`, `noteRows.js`, `noteField.js`, `noteTick.js` | Writing in a note: all of it; its lines and tables; the text of one; its checkboxes |
| `petWidget.js`, `pets.js`, `pet.js`, `petPlans.js`, `petCare.js`, `petToys.js`, `petVoice.js`, `petPicture.js` | The desktop pet: its button; whether and where it is there; the pet itself, which moves and can be petted; what it does, step by step; its bowls, litter box and tree; its toys; its sounds; its pictures |
| `startupWidget.js`, `startupPanel.js`, `startup.js`, `userServices.js` | Startup apps: their widget; what opens above it; what starts with the session and what can be done with it; the services, through systemd |
| `mindMaps.js`, `mindWidget.js`, `mindPanel.js`, `mindDesktop.js` | Mind maps: all there are, for the others; their widget; what opens above it; those on the desktop |
| `shellService.js` | What Dockster's own windows can ask the dock for, over D-Bus: sticky notes |
| `floating.js`, `pointerDrag.js` | A panel that can be moved and made larger; dragging with the pointer |
| `clipboardWidget.js`, `clipboardHistory.js`, `copyWatcher.js`, `copyTargets.js` | The clipboard; what it keeps; reading what is copied; where copied files go |
| `passwordsWidget.js`, `passwordStore.js`, `systemPassword.js`, `controls.js` | The password manager; what it keeps; checking the login password; asking for one |
| `timekeeper.js`, `alarms.js`, `stopwatch.js` | The alarms and stopwatch, which run without a dock too, such as while the screen is locked |
| `ringing.js`, `soundPlayer.js` | Something that rings until it's stopped; playing its sound |
| `clockPanel.js`, `timeControls.js` | What opens above a clock; its number boxes and choices |
| `screenshot.js`, `screenshotPicker.js`, `screenshotWidget.js`, `savedNotices.js` | Taking and saving a screenshot; choosing what to take, or to record; the camera; the messages that something is saved |
| `recorder.js`, `recordingCanvas.js`, `recordingTools.js` | Recording a video, with GNOME's own recorder (`org.gnome.Shell.Screencast`); drawing on the screen meanwhile; the bar for that |
| `backgroundApps.js`, `statusItems.js`, `statusSeeker.js`, `gnomeBackground.js`, `statusMenu.js`, `statusWatcher.js` | The icons of apps that run in the background; what those apps say; finding them; those GNOME knows of; their menus; where they report to (StatusNotifierItem) |
| `superSkin.js`, `superSign.js`, `superPanels.js`, `superBrings.js` | [Super themes](super-themes.md): the bar, slots, orbs and corners of a dock; the look of each widget; the frame and colours of fly-outs; the widgets a theme brings along |
| `superTopBar.js`, `superGnome.js` | GNOME's top bar as a super theme draws it; its style sheet in the theme's colours, and frames for its menus and dialogs |
| `superApps.js`, `superReopen.js` | Keeps the style sheets that give apps the theme's colours, and takes them away again; offers to start open apps again, as they only read those then |
| `progressSign.js` | The small sign that says what Dockster is at, and how far it is: a theme that loads, apps that are reopened |
| `superLoading.js`, `shaderWarmUp.js` | Keeps a dock out of sight until its super theme's pictures are there, and shows how far that is; has each shader made ready meanwhile |
| `superSlot.js`, `superBarZoom.js`, `radialSkin.js` | The slot one thing stands in; the bar while icons zoom, longer but with its ends and middle as drawn; the radial dock in a super theme |
| `superLook.js`, `superMotion.js`, `superShader.js`, `liquid.js`, `sparks.js`, `shaderEffect.js` | Showing one thing of a super theme, with all that moves in it; how it moves; a theme's own shaders; the liquid in orbs; sparks; shaders, in each version of GNOME |
| `quiet.js` | Rest for everything while a window fills a screen |
| `backups.js` | Offering a backup, or making one, after a change |
| `clocks.js`, `trash.js`, `tray.js`, `workspaces.js`, `meters.js`, `usage.js`, `temperature.js` | The widgets, and where the meters' numbers and temperatures come from |
| `calendarPanel.js`, `calendarViews.js`, `calendarEvents.js` | What opens above the calendar; its day, week and month; what is in the user's calendars (GNOME Shell's own source of events, and Evolution Data Server for their places and notes) |
| `weather.js`, `weatherWidget.js`, `weatherPanel.js`, `weatherParts.js` | Keeping the forecast up to date (GWeather, and GeoClue for the location); the weather on the dock; what opens above it; the parts of it that the calendar shows too |
| **`shared/`** | |
| `gradients.js`, `colours.js`, `shapes.js`, `dates.js` | Drawing gradients; colours; rounded boxes; dates as text |
| `dockPlace.js` | The places a dock can be in, for its menu, the settings and `placement.js` |
| `language.js` | Which language to use, and the texts, dates and numbers in it |
| `superXml.js`, `superTheme.js`, `superParts.js`, `superShader.js`, `superPath.js`, `superLight.js`, `superPattern.js`, `superText.js` | Reading a super theme's XML; what it says, and what is wrong with it; parts with settings; which shaders are safe; its shapes, light, bricks and writing |
| `recolour.js` | Puts a super theme's colours in the place of the greys in GNOME's style sheet |
| `appColours.js`, `appFiles.js` | The style sheets for apps in a theme's colours; putting them in the home folder, never over the user's own, and removing them; leave for Flatpak apps to read them |
| `superThemes.js`, `superWidgets.js`, `superPictures.js`, `superLookFile.js` | Which super themes there are; whose look a widget has; having pictures made and keeping them, and looking them over before they are shown (`tools/superForge.js`, a program of its own, draws them) |
| `ownLooks.js` | Looks that the user made: what can be in them, and checking it ([how they are written](own-looks.md)) |
| `looks.js`, `pen.js`, `moving.js` | All looks of the widgets, by their setting; what they are drawn with; which of the chosen ones move |
| `digitalLooks.js`, `analogLooks.js`, `calendarLooks.js`, `meterLooks.js`, `bellLooks.js`, `trashLooks.js`, `trayLooks.js`, `workspaceLooks.js`, `startLooks.js`, `backgroundLooks.js` | The looks of each widget |
| `buttonLooks.js`, `noteLooks.js`, `clipboardLooks.js`, `passwordLooks.js`, `cameraLooks.js` | The looks of the buttons: those they share, and those of each |
| `musicLooks.js`, `desktopMusic.js`, `soundLooks.js`, `magnifierLooks.js` | The looks of the music, on the dock and the desktop, and of its sound; those of the magnifier |
| `spectrum.js` | How strong a sound is from the bass to the treble |
| `themes.js`, `prideThemes.js`, `marks.js`, `themeLooks.js` | The forty themes that every widget has; their signs; how each kind of widget is drawn in a theme |
| `desktopClocks.js`, `desktopDials.js`, `desktopCalendars.js`, `desktopWeather.js`, `desktopMeters.js`, `techMeters.js`, `gameMeters.js`, `desktopCards.js` | The larger looks for the desktop |
| `iconEffects.js`, `iconMotions.js`, `panelMotions.js`, `indicatorLooks.js` | How icons move, also all the time; how what opens comes and goes; how marks are drawn: on the dock and in the settings window |
| `calendarDays.js`, `holidays.js` | Weeks, months and what an event says of itself; public holidays, from date.nager.at |
| `weather.js`, `weatherLooks.js`, `weatherSky.js`, `weatherScenes.js`, `weatherSigns.js`, `cities.js` | A forecast as plain data; its looks; skies, scenes, and the suns and clouds in them; finding a city by its name |
| `region.js` | Which country's dates and measures are this PC's own |
| `modes.js` | A dock's own setup beside the taskbar's, and changing from one to the other |
| `stackLooks.js`, `stackSpread.js`, `arrowLooks.js`, `widgetNames.js` | The looks of a stack of windows; how it splits into icons; the looks of the fly-out's arrow; what each widget is called |
| `lookPictures.js` | Pictures of the looks with something to show, for the settings and for a widget that is dragged from there |
| `draggedWidget.js`, `putWidget.js` | A widget on its way from the settings window to the dock; putting it in its place |
| `windowGroups.js`, `appImage.js` | Which windows go with which app; how an AppImage is made up |
| `radial.js`, `motion.js` | Pages, places and animations of the radial dock; which part of a picture moves |
| `videoTitles.js` | What browsers call the window with a video, in their languages |
| `accessibility.js`, `defaults.js`, `limits.js` | Switching on and off what browsers tell others; restoring the defaults; limits |
| `layout.js`, `categories.js` | Order and places of what is on the dock; kinds of apps |
| `petModel.js`, `petPoses.js`, `petThings.js`, `petToy.js`, `petCoats.js`, `petSigns.js`, `petMind.js`, `petGround.js`, `petLooks.js` | The desktop pet: draws it in pixels; how it is held in each move; all the things it has; how a toy rolls and bounces; its colours; the signs over its head; its needs and moods; what it can stand on; the button's looks |
| `autostart.js`, `units.js`, `startupLooks.js` | Startup apps: the launchers in the autostart folders; what is made of what systemd says; the button's looks |
| `drawings.js`, `layers.js`, `drawingTools.js` | Drawing on a screenshot or on the screen: how each kind of drawing looks; all of them, as layers to be changed; the names and pictures of the tools |
| `watching.js` | Following changes in files and folders; if Linux allows no more of that, all goes on without |
| `mindMap.js`, `mindLayout.js`, `mindDraw.js`, `mindFiles.js`, `mindPins.js` | Mind maps: what one is and how it changes; where each topic goes; drawing it, everywhere the same; their files; which are on the desktop |
| `shellLink.js` | How Dockster's own windows and the dock talk to each other |
| `noteColours.js`, `noteText.js` | Sticky notes: their colours; what is written in them, with its formatting |
| `alarmTimes.js`, `alarmSounds.js` | When an alarm rings next; the built-in sounds |
| `pngFile.js` | Writes a picture, and notices when that fails |
| `storage.js`, `openssl.js`, `vault.js`, `backup.js` | Dockster's own files; encryption with the `openssl` program; vaults that a password opens; backups |
| **`prefs/`** | |
| `topics.js` | All settings by topic: both settings windows are made from it |
| `place.js`, `clicking.js`, `marks.js`, `background.js`, `animations.js`, `themes.js`, `desktop.js`, `widgets.js` | The sections for the dock's place, size and hiding; clicks; the marks of open apps; colours; everything that moves; themes; the desktop and the top bar; each widget |
| `keys.js`, `appOptions.js`, `backup.js`, `updates.js`, `general.js`, `about.js` | The sections for hotkeys and the mouse, single apps, backups, updates, the language and starting again, and about Dockster |
| `taskbar.js`, `popups.js`, `stacks.js`, `badges.js` | The sections for the taskbar, for where messages appear, for window previews and stacks, and for badges, sound and media |
| `solid.js`, `flyOut.js`, `windowGroups.js`, `blur.js` | The sections for the solid background, the widget fly-out and windows that belong together; what the switches for Blur my Shell say |
| `motionPreview.js` | The moving pictures beside the settings for moving icons and marks |
| `radial.js`, `pip.js`, `weather.js`, `hidden.js` | The sections for the radial dock, picture in picture and the weather; the lists of what is hidden, and where |
| `panels.js` | The section for the start menu and fly-outs |
| `folders.js`, `dockButtons.js` | The sections for folders, drives and app folders; for Show Apps and the dock's own menu |
| `lookMaker.js`, `lookRecipe.js`, `ownPictures.js`, `lookFiles.js` | Making a look of one's own: the dialog; what was chosen, as a look; its pictures; keeping and sharing it |
| `lookRow.js`, `lookNames.js` | Choosing a look from a page with all of them; their names |
| `rows.js`, `preview.js`, `colours.js`, `apps.js`, `choices.js` | Kinds of rows; a picture of a look beside its setting; colours and gradients; choosing an app; the names of all choices |
| **`window/`** | |
| `window.js`, `pages.js`, `search.js` | Dockster's own settings window: the topics at the side, its pages, and finding a setting |
| `dockPicture.js`, `dragOut.js` | The example of the dock, which also takes widgets; dragging one out of the window |
| `mindWindow.js`, `mindCanvas.js`, `mindTools.js`, `mindPaper.js` | The mind maps' window; the map in it, to change by mouse and keyboard; its tools; printing, and saving as a PDF or a picture |
| `style.js`, `icons.js` | The colours and shapes of both windows, and icons of their own |
| **`tools/`** | |
| `settings.js`, `mindmaps.js`, `ownSettings.js` | Start the settings window and the mind maps' window; opening Dockster's settings outside GNOME Shell |
| `play.js` | Plays a sound over and over, louder and louder if asked (GStreamer) |
| `editor.js`, `editorWindow.js`, `sheet.js`, `around.js` | Starts the window for drawing on a screenshot (GTK); that window; the picture in it, with room around it; the colour of that room |
| `editorTools.js`, `layerList.js` | Its bars with the tools; its list of layers |
| `cut.js` | Cuts a freeform screenshot out |
| `backup.js` | Makes a backup for the dock |
| **`icons/`** | The icon of the mind maps' window on the dock |
| **`sounds/`** | The sounds: ten for alarms and the stopwatch, five for the cat. `python3 tests/make-sounds.py` calculates them again; it needs `ffmpeg` |

## Testing
`just lint` takes seconds. `just test` installs the dock with its installer and drives it in two headless GNOME Shells:
this PC's, in a sandbox, and the one in a Fedora container (`just test-image` builds it, once). That is every part, about
an hour and a half. `just test-changed` runs only the parts your changes can have an effect on, often in ten to thirty
minutes; `just test-changed v1.8.16` takes all changes since that version. Which file needs which parts is in
`tests/parts.py`: give a new file a rule there. One without a rule is taken as used everywhere, and then every part
runs. `just test-scales` does the same as `just test` at display scales from 100 to 200 %. Results and screenshots are in `output/`. The tests never touch the
session you are in. Try an animation on a PC with 3D acceleration too: the tests draw in software.

## How things are encrypted
The protected clipboard, the passwords and the backups each have a vault (`shared/vault.js`): a pair of RSA keys, of which
the secret one is encrypted with the user's password (AES-256, the key made with 600,000 rounds of PBKDF2). What goes in is
encrypted with a random key (AES-256, signed with HMAC-SHA256) that is sealed with the open key, so things can be put in
while the vault is locked. OpenSSL gets passwords and keys through its standard input, never on its command line. The login
password is checked by GNOME's login service, as on the lock screen (`dock/systemPassword.js`), and isn't kept anywhere.

## Pictures and recordings
- `just pictures` takes the pictures of the settings window.
- `just gifs` records the GIFs. They start from a plain dock (`tests/plain.js`), as the tests do; the scene `fresh` and the
  test part `fresh` start from the real defaults. `tests/dockster-demo@…/extension.js` plays each scene in a headless GNOME Shell, with this
  PC's apps and without its files. The scene with tabs needs Firefox.

## Texts and languages
Every text people see goes through `shared/language.js`: `_('Open {name}', {name})`, `n_('1 item', '{count} items', count)` for numbers, and
`N_('…')` where a text is only written down and translated later. Where one English word needs two translations, say which it is:
`_('workspace|Work')`. GNOME's own way (gettext) can only follow the language of the PC, so the translations are in `translations/`: one
file for each language, with the English texts as keys.

`python3 tests/texts.py` (part of `just lint`) says which texts are missing, no longer used, or have lost one of their `{…}`;
`--list` prints them all. To add a language: a file in `translations/`, and its name in `LANGUAGES` in `shared/language.js`.

## Adding a look for a widget
Add an entry to the widget's file in `shared/`: how wide the picture is for its height, and a function that draws it with a pen
(`shared/pen.js`) in a space 1 high. Then add it to the choices in the schema, its name to `prefs/lookNames.js`, and to
[the settings](settings.md). The dock and the settings window both draw it from there. `just lint` checks that nothing is missing and
that every look can be drawn.

Each look also has to move. The pen has a time for that: `sway()`, `goes()`, `pulse()`, `moving()`, `stream()` and others go by it, and change
nothing when a look stands still. What only rocks as a whole can be named in `rocking()` at the end of the file. Icons in a look move
along with its `floats` or `moves`. `just lint` also checks that every look moves.

## Adding a theme
Add it to `shared/themes.js` (what each part means is at the top), its name to `THEME_NAMES` in `prefs/lookNames.js` and to the guide, and
its choice to the look of every widget in the schema but the meters' for the desktop. All widgets then have it.

## Adding a window effect
A new way for icons to move is an entry in `LAUNCH` or `HOVER` in `shared/iconEffects.js`, and a new mark one in
`shared/indicatorLooks.js`; each also needs its choice in the schema, `prefs/choices.js` and the guide.

An effect is a function in `dock/effects.js` or `dock/playfulEffects.js` from progress (0 to 1) to the pieces of the window to
draw, and specks of colour such as sparks. Add it to `EFFECTS` or `PLAYFUL`,
to the choices in the schema, to `MINIMIZE_EFFECTS` in `prefs/choices.js`, and to [the guide](guide.md#window-animations).
`just test` then checks its shape on every side of the screen and takes pictures of it.

An effect for windows that open and close goes in `WINDOW_EFFECTS` in `dock/windowEffects.js`, and in the same places. It is written for
closing: opening plays it backwards.

## Adding a way for a stack to split
Add it to `SPREADS` in `shared/stackSpread.js`: what each icon is like, from in the stack (0) to in its place (1). Then add it to the choices
in the schema, to `STACK_SPREADS` in `prefs/choices.js`, and to [the guide](guide.md#stacks-of-windows).

## Adding an animation to the radial dock
Add it to `RADIAL_ANIMATIONS` in `shared/radial.js`: where each icon is, and how large the circle, when it has come a part of the way (0
to 1). Then add it to the choices in the schema, to `RADIAL_ANIMATIONS` in `prefs/choices.js`, and to [the guide](guide.md#five-ways-to-open).

## Adding to an app's menu from another extension
```js
const dock = Main.extensionManager.lookup('dockster@nicklestrange.github.io')?.stateObj?.api;
dock?.addMenuProvider({
    id: 'my-extension',
    order: 70, // built in: windows 10, minimise 12, tabs 15, launch 20, picture in picture 39, on-top 40, pin/properties/uninstall 50-60, quit 90
    build(ctx) { // app, windows, icon, dock, menu, addAction(label, callback, options), addItem(item), close()
        if (ctx.windows.length)
            ctx.addAction('Do something', () => doSomething(ctx.app));
    },
});
// in disable(): dock?.removeMenuProvider('my-extension');
```

## Good to know
- GNOME 50 and 51 differ in the names of mouse buttons (`dock/buttons.js`), how a window is maximised, and reduced motion.
- GNOME starts its own minimise animation first; Dockster takes the window over from it. Where GNOME wouldn't animate,
  nothing changes.
- `just pack` makes the zip for releases on GitHub. `just pack-ego` makes the one for extensions.gnome.org, without the logos of
  other projects in `logos/`, which aren't ours to give away there, and without updating itself, which that website does.
- For Dockster to find a release on GitHub (`shared/updates.js`), its tag is the version, such as `v1.7.1`, the same as `version-name`, and
  the zip is attached as `dockster.zip`. What stands under "### New" and the like as `- **What:** about it` is shown as what's new.
- After changing a setting, run `just pictures` and update the guide; `just lint` compares the two.
