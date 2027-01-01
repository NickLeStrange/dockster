#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""The list of settings (docs/settings.md) has every one, by its name in the settings window, with its real default; links and pictures exist."""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXTENSION = ROOT / "dockster@nicklestrange.github.io"
TITLES = {
    "super-desktop": "Theme the whole desktop", "super-top-bar": "The top bar", "super-gnome": "GNOME's menus and messages",
    "super-apps": "Apps", "super-apps-flatpak": "Flatpak apps too",
    "super-brings": "Bring its widgets", "super-lower": "Make room for windows", "super-themes": "Use a super theme", "super-theme": "Super theme", "super-widgets": "Widgets wear",
    "language": "Language",
    "show-desktop-opens": "Clicking that button", "icon-motion": "All the time", "looks-pause": "Pause while you point at something",
    "looks-save-battery": "Battery saving",
    "indicator-arrival": "When an app opens", "indicator-motion": "While an app is running",
    "desktop-widget-transparency": "Transparency of widgets", "desktop-panel": "Panel behind widgets", "desktop-panel-colour": "Panel colour",
    "desktop-panel-transparency": "Transparency of the panel", "desktop-blur": "Blur my Shell",
    "start-menu-animation": "Start menu animation", "panels-animation": "Fly-out animation", "panels-speed": "Speed of the start menu and fly-outs",
    "menus-animation": "Dock menu animation", "menus-speed": "Speed of the dock menus",
    "panels-distance": "Distance from the dock or taskbar", "panels-style": "Colours of the start menu and fly-outs", "panels-colour": "Colour of the start menu and fly-outs",
    "panels-fill": "Gradient of the start menu and fly-outs", "panels-gradient-colours": "Gradient colours", "panels-gradient-angle": "Direction",
    "panels-transparency": "Transparency of the start menu and fly-outs", "panels-blur": "Blur my Shell",
    "position": "Position", "dock-alignment": "Alignment", "dock-free": "Free-floating dock", "dock-upright": "Upright",
    "dock-places": "Usual place", "hide-mode": "Auto-hide", "icon-size": "Icon size", "floating": "Float above the edge",
    "stretch": "Stretch when a window is maximised", "show-running": "Show running apps that aren't pinned",
    "transparent": "Transparent background", "transparency": "Transparency", "blur-my-shell": "Blur my Shell",
    "icon-zoom": "Zoom icons", "icon-zoom-size": "Zoom size", "show-apps-first": "On the left",
    "show-apps-image": "Image", "minimize-effect": "Minimising a window", "open-effect": "Opening a window", "close-effect": "Closing a window",
    "effect-speed": "Animation speed", "effect-scale": "Animation scale", "click-in-use": "Clicking the app you're using",
    "show-previews": "Window previews on hover", "preview-focused-app": "Previews for the focused app too",
    "hover-delay": "Time before a name appears", "preview-delay": "Time before previews appear", "contrast": "High contrast",
    "music-look": "Music look", "desktop-music-look": "Music on the desktop", "music-sound": "Show the sound", "music-sound-look": "Look of the sound",
    "music-pinned": "Keep the music above other windows", "music-over-fullscreen": "Above full-screen apps too",
    "show-magnifier": "Show the magnifier", "magnifier-look": "Magnifier look", "magnifier-shape": "What gets larger", "magnifier-start": "Zoom when you switch it on",
    "magnifier-step": "Zoom for each turn of the wheel", "magnifier-most": "Largest zoom", "magnifier-wheel": "Zoom anywhere with the mouse wheel",
    "key-magnifier": "Switch the magnifier on or off", "key-zoom-in": "Zoom in", "key-zoom-out": "Zoom out",
    "meter-shows": "Meters on the dock show", "desktop-meter-shows": "Meters on the desktop show", "stack-windows": "Stack an app's windows", "stack-look": "Look of a stack",
    "stack-spread": "Spread out when you stay on it", "stack-spread-names": "Window names", "stack-spread-effect": "How it spreads out", "stack-spread-delay": "Time before it spreads out", "start-menu-size": "Size", "folders": "Add Folder…", "folder-items": "Items shown before scrolling",
    "look-for-updates": "Look for new versions", "resource-manager": "Resource manager", "menu-apps": "Add App…", "app-groups": "App folders", "corner-roundness": "Rounded corners",
    "separators": "Separators", "separator-style": "Separator style", "preview-size": "Preview size",
    "show-labels": "Names on hover", "dock-colour": "Dock colour",
    "dock-fill": "Gradient", "gradient-colours": "Gradient colours", "gradient-angle": "Direction",
    "indicator-gradient-colours": "Marks' gradient", "browser-tabs": "Browser tabs in the menu", "pip-from-browser": "Use the browser's own video window",
    "indicator-style": "Style",
    "indicator-side": "Side of the icon", "indicator-colour": "Colour", "indicator-custom-colour": "Your colour",
    "locked": "Lock the dock", "drag-off": "Dragging off the dock", "desktop-icon-size": "Size on the desktop",
    "show-badges": "Show notification badges", "badge-content": "What's in it", "badge-place": "Place on the icon", "badge-shape": "Shape",
    "badge-colour": "Badge colour", "badge-size": "Badge size", "show-sound": "Show a speaker on apps that play sound",
    "sound-place": "Speaker's place on the icon", "sound-shape": "Speaker's shape", "sound-colour": "Speaker's colour",
    "show-volume": "Volume slider", "volume-boost": "Allow louder than 100%",
    "show-progress": "Progress of tasks", "drop-action": "Dropping files on a folder",
    "displays": "Show the dock on", "isolate-displays": "Only windows of the same display", "isolate-workspaces": "Only windows of the same workspace",
    "dodge-distance": "Dodge distance", "hide-animation": "Hide animation", "hide-time": "Time to hide", "show-time": "Time to come back",
    "show-apps": "Show the button", "workspaces-look": "Workspace switcher look",
    "show-start-menu": "Show a start menu", "start-menu-replaces": "Use it instead of Show Apps", "start-menu-picture": "Your picture",
    "start-menu-name": "Your name", "start-menu-new": "Point out new apps", "start-menu-categories": "Categories",
    "start-menu-hidden-categories": "Choose categories", "show-notes": "Show sticky notes", "show-startup": "Show startup apps", "startup-look": "Startup apps look", "show-pet": "Show the desktop pet", "pet-look": "Pet button look", "pet-name": "Name", "pet-coat": "Cat", "pet-nature": "Nature",
    "pet-size": "Size of the pet", "pet-climbs": "Climbs on windows", "pet-needs": "Needs food, water and a litter box", "pet-toys": "Toys", "pet-tree": "Cat tree", "pet-box": "Cardboard box", "pet-sounds": "Meows and purrs", "show-mindmaps": "Show mind maps", "mindmaps-look": "Mind maps look",
    "show-clipboard": "Show the clipboard", "clipboard-secure": "Protect it", "clipboard-ask-again": "Ask for the password again",
    "clipboard-text": "Keep texts", "clipboard-images": "Keep images", "clipboard-files": "Keep a record of files",
    "clipboard-keep-hours": "Keep things for", "clipboard-max-items": "How many to keep",
    "show-passwords": "Show the password manager", "passwords-clear-seconds": "Clear the clipboard after copying one",
    "backup-folder": "Where to keep it", "backup-when": "When your dock changes",
    "show-trash": "Show the trash", "trash-full-size": "Counts as full from", "show-calendar": "Show a calendar",
    "show-weather": "Show the weather", "weather-look": "Weather look", "weather-from": "Weather for", "weather-city": "City", "weather-unit": "Temperature in",
    "calendar-shows": "What it shows", "calendar-region": "Regional format", "calendar-app": "Calendar app",
    "calendar-click": "Clicking the calendar opens", "calendar-view": "Opens with", "calendar-holidays": "Public holidays", "calendar-weather": "Weather",
    "calendar-country": "Holidays of",
    "show-digital-clock": "Show a digital clock", "digital-clock-format": "Time format", "digital-clock-look": "Digital clock look",
    "show-analog-clock": "Show an analogue clock", "analog-clock-look": "Analogue clock look", "analog-clock-seconds": "Second hand",
    "show-tray": "Show the system tray", "tray-look": "System tray look", "show-workspaces": "Show the workspace switcher",
    "show-cpu": "Processor (CPU)", "show-memory": "Memory (RAM)", "show-disk": "Disk (SSD or HDD)",
    "key-dock": "Use the dock by keyboard", "key-apps": "Open your apps", "key-toggle-dock": "Hide or show the dock",
    "key-hide-icon": "Hide or show an app's icon", "key-settings": "Open these settings", "dock-keys-style": "Numbers or letters",
    "dock-key-mute": "Key to mute an app", "dock-key-hide": "Key to hide an icon", "middle-click": "Middle click",
    "wheel-on-app": "Turning the wheel on an app", "wheel-on-dock": "Turning the wheel on the dock",
    "shift-click": "Shift and click", "ctrl-click": "Ctrl and click",
    "skip-overview": "Go straight to the desktop", "show-recent-files": "Recent files in the menu",
    "attention-motion": "Wiggle the icon", "attention-reveal": "Show a hidden dock",
    "over-fullscreen": "Over full-screen apps too", "fit-icons": "Make everything fit",
    "shrink-icons": "Make the icons smaller instead", "show-drives": "USB sticks and drives",
    "peek": "Peek at a window", "peek-delay": "Time before you peek",
    "taskbar-titles": "Window titles", "taskbar-title-width": "Width of the titles",
    "show-music": "Show the music", "music-shows": "Music on the dock shows", "start-menu-files": "Find files too",
    "border-width": "Border", "border-colour": "Border colour", "dock-accent": "Use the accent colour",
    "icon-tint": "Colours of icons", "icon-tint-colour": "Your icon colour",
    "app-icons": "Change an app's icon…", "app-arguments": "Add start options…",
    "terminal": "Terminal to use", "hidden-icons": "Hidden icons", "start-menu-icon": "Icon",
    "top-bar": "Show the top bar", "top-bar-distance": "Top bar dodge distance", "show-notices": "List them when you point at the app",
    "clock-opens": "Clicking a clock opens", "alarm-snooze": "Snooze time", "show-notifications": "Show the notification bell",
    "show-screenshot": "Show the camera", "screenshot-edit": "Draw on it afterwards", "key-screenshot": "Take a screenshot",
    "screenshot-around": "Colour of the room around it", "screenshot-around-colour": "Your colour for around it",
    "recording-pointer": "Show the pointer in videos", "key-record": "Record a video of the screen",
    "taskbar": "Turn the dock into a taskbar", "taskbar-apps": "Apps on the taskbar", "taskbar-start": "Start menu on the taskbar",
    "taskbar-tiles": "Highlight open apps", "taskbar-tile-look": "Highlight look", "taskbar-show-desktop": "Show desktop button",
    "skinny-dock": "Skinny dock", "skinny-taskbar": "Skinny taskbar", "item-spacing": "Between the icons", "padding-top": "Above the icons",
    "padding-bottom": "Below the icons", "padding-left": "Left of the icons", "padding-right": "Right of the icons",
    "fly-out-look": "Fly-out look", "notifications-look": "Notification bell look", "show-background-apps": "Show background apps",
    "background-apps-look": "Background apps look", "notifications-at": "Notifications appear", "system-popups-at": "Volume and brightness appear",
    "key-radial": "Open the radial dock", "radial-hold": "How the hotkey works", "radial-animation": "Animation", "radial-time": "Animation time",
    "radial-items": "Icons in the circle", "radial-icon-size": "Icon size in the circle", "radial-dock": "The normal dock",
    "radial-start-menu": "Start menu in the circle", "radial-show-apps": "Show Apps in the circle", "radial-widgets": "Widgets in the circle", "radial-blur": "Blur my Shell in the circle",
    "solid-when": "Turn solid when", "solid-distance": "Distance that counts as near", "solid-fill": "What it turns into", "solid-colour": "Solid colour",
    "solid-opacity": "How solid", "solid-time": "Time to change", "separator-running": "Separator before other open apps",
    "show-media": "Show a play button on apps with music or video", "media-place": "Play button's place on the icon", "media-shape": "Play button's shape",
    "media-colour": "Play button's colour", "group-openers": "Group what an app opens…", "window-groups": "Group what an app opens…",
    "key-pip": "Picture in picture", "pip-only-video": "Show only the video", "pip-skip-unit": "Set skipping in",
    "pip-skip-back": "Skip back", "pip-skip-ahead": "Skip ahead",
    "launch-effect": "When an app starts", "hover-effect": "When you point at an icon",
    "calendar-look": "Calendar look", "trash-look": "Trash look", "start-menu-look": "Start menu look", "notes-look": "Sticky notes look",
    "clipboard-look": "Clipboard look", "passwords-look": "Passwords look", "screenshot-look": "Camera look",
    "desktop-digital-look": "Digital clock on the desktop", "desktop-analog-look": "Analogue clock on the desktop",
    "desktop-calendar-look": "Calendar on the desktop", "desktop-weather-look": "Weather on the desktop",
    "desktop-meter-look": "Meters on the desktop", "desktop-card-look": "Buttons on the desktop",
    "show-gpu": "Graphics card (GPU)", "show-network": "Network", "meter-look": "Meter look",
}
SHOWN = {"same": "Same as on the dock", "classic": "Classic", "gnome": "GNOME", "plain": "Plain", "bottom": "Bottom", "fixed": "Never", "magic-lamp": "Magic lamp", "true": "On", "false": "Off",
         "": "GNOME's icon", "[]": "any", "solid": "One colour", "900": "0.90",
         "#1e1e1e": "Dark grey", "#3584e4": "Blue", "dots": "Dots", "pill": "Pill", "pulse": "Pulse", "slide": "Sliding tile", "app": "Icon's own", "ask": "Ask each time", "day-month": "Day and month", "system": "Same as the top bar", "date": "With the date",
        
         "number": "A number", "top-right": "Top right", "bottom-right": "Bottom right", "circle": "Round", "#e01b24": "Red", "#3d3846": "Dark grey",
         "night": "Night", "row": "Row", "numbers": "Numbers", "ring": "Rings"}
SHOWN_FOR = {"super-theme": "Gravelight", "super-widgets": "The super theme of the dock", "pet-name": "Empty", "pet-coat": "Ginger tabby", "pet-nature": "Playful", "pet-size": "Medium",
             "resource-manager": "The one on your PC", "dock-alignment": "In the middle", "dock-places": "A button", "panels-gradient-angle": "0",  # (the table has the dock's; below that of the panels is what theirs is)
             "desktop-panel-colour": "Dark grey", "panels-colour": "Dark grey", "panels-gradient-colours": "Red to yellow",
             "start-menu-animation": "The usual one", "panels-animation": "The usual one", "menus-animation": "The same as the fly-outs", "panels-style": "The usual ones", "panels-fill": "One colour",
             "show-desktop-opens": "Shows the overview", "icon-motion": "None", "indicator-arrival": "None", "indicator-motion": "None", "language": "Same as this PC", "trash-look": "Same as your icons", "taskbar-tile-look": "Coloured glass", "fly-out-look": "Solid arrow", "notifications-look": "Speech bubble", "background-apps-look": "All in one",
             "radial-dock": "Stays as it is", "solid-when": "A window is maximised", "solid-fill": "The dock's own colours", "solid-time": "0.30", "media-place": "Bottom left", "media-colour": "Blue",
             "group-openers": "none", "window-groups": "none", "radial-widgets": "none", "key-radial": "Super+R", "radial-hold": "Press it", "radial-animation": "Vacuum", "radial-time": "0.50", "key-pip": "Shift+Super+P",
             "pip-skip-unit": "Seconds", "pip-skip-back": "10", "pip-skip-ahead": "10", "taskbar-apps": "On the left", "taskbar-start": "At the far left", "notifications-at": "Bottom right", "system-popups-at": "Bottom right",
             "stack-look": "Staggered", "meter-shows": "How busy it is", "desktop-meter-shows": "How busy it is", "stack-spread-effect": "Slide", "stack-spread-delay": "0.1 seconds", "start-menu-size": "1028 × 620", "key-screenshot": "Shift+Super+S", "key-record": "none", "screenshot-around": "GNOME's own colour", "screenshot-around-colour": "White", "top-bar": "Never shown", "clock-opens": "Alarms and stopwatch",
             "key-dock": "Super+Z", "key-apps": "Super+X", "key-toggle-dock": "Super+B", "key-hide-icon": "Super+I", "key-settings": "Super+Comma",
             "dock-key-mute": "M", "dock-key-hide": "H", "app-icons": "none", "app-arguments": "none", "terminal": "Automatic", "hidden-icons": "none",
             "start-menu-icon": "GNOME's own", "dock-keys-style": "Numbers, then letters", "middle-click": "New window", "contrast": "As in GNOME's settings", "magnifier-shape": "The whole screen", "magnifier-start": "2", "magnifier-step": "0.25", "magnifier-most": "8",
             "music-sound-look": "Bars", "key-magnifier": "none", "key-zoom-in": "none", "key-zoom-out": "none", "click-in-use": "Minimise", "wheel-on-app": "Volume", "shift-click": "Minimise", "ctrl-click": "New window",
             "show-drives": "Those you can unplug", "peek-delay": "0.50", "taskbar-title-width": "140", "music-shows": "Cover and title",
             "border-width": "0", "border-colour": "White", "icon-tint": "Their own colours",
             "displays": "All displays", "dodge-distance": "10", "hide-animation": "Slide and fade", "hide-time": "0.20", "show-time": "0.20", "start-menu-hidden-categories": "all of them",
             "clipboard-ask-again": "After 5 minutes", "clipboard-keep-hours": "A month", "passwords-clear-seconds": "After 30 seconds", "backup-folder": "nowhere", "backup-when": "Offer a backup", "show-apps": "On",
             "gradient-colours": "Red to yellow", "indicator-gradient-colours": "Red to yellow", "calendar-region": "Same as this PC", "calendar-country": "Same as this PC", "calendar-click": "A calendar on the dock", "calendar-view": "Week", "weather-look": "Plain", "weather-from": "Not chosen yet", "weather-city": "none", "weather-unit": "Same as this PC", "calendar-app": "your PC's calendar app"}
INTERNAL = {"super-brought", "pet-in-bed", "pet-state", "pet-places", "own-separators", "mindmaps-pinned", "update-info", "update-state", "update-problem", "update-progress", "update-checked", "update-told", "update-closed", "update-owner", "delays-split", "music-place", "own-looks", "animated-looks", "other-mode", "dock-fly-out", "pip-place", "taskbar-order", "taskbar-places", "stopwatch-goal", "stopwatch-sound", "stopwatch-gradual", "screenshot-mode", "desktop-items", "desktop-groups", "notes-window", "accessibility-was-off", "item-places", "dock-order", "chosen-displays", "start-known-apps", "backup-offered", "backup-due", "data-restored"}  # not the user's to set
bad = []
plain = lambda text: text.replace("’", "'")
prefs = plain("\n".join(f.read_text() for f in sorted((EXTENSION / "prefs").glob("*.js"))))
schema = (EXTENSION / "schemas/org.gnome.shell.extensions.dockster.gschema.xml").read_text()
guide = plain("\n".join((ROOT / f"docs/{name}.md").read_text() for name in ("settings", "guide")))
rows = {c[1].strip(): c[2].strip() for c in (line.split("|") for line in guide.splitlines()) if len(c) > 4}
keys = {k.get("name"): k for k in ET.fromstring(schema.encode()).iter("key") if k.get("name") not in INTERNAL}
if set(keys) != set(TITLES):
    bad.append(f"settings without a title here, or gone: {set(keys) ^ set(TITLES)}")
# Both settings windows are made from prefs/topics.js: every group of settings is there, and every topic in GNOME's window too.
topics = (EXTENSION / "prefs/topics.js").read_text()
for file in sorted((EXTENSION / "prefs").glob("*.js")):
    bad += [f"{file.name}: {g} is under no topic" for g in re.findall(r"^export function (\w+Groups?)\(", file.read_text(), re.M)
            if g != "updateGroups" and not re.search(rf"\b{g}\b", topics.partition("export const WIDGETS")[2])]
paged = re.findall(r"'(\w+)'", " ".join(re.findall(r"\[('\w+'(?:, '\w+')*)\]\]", topics.partition("export const PAGES")[2])))
if sorted(paged) != sorted(re.findall(r"^        id: '(\w+)'", topics, re.M)):
    bad.append("GNOME's settings window doesn't have each topic once")
for key, title in TITLES.items():
    default = keys[key].findtext("default").strip().strip("'")
    cell = rows.get(title, "")
    if title not in prefs:
        bad.append(f"{key}: not called “{title}” in the settings window")
    if not re.match(rf"\**{re.escape(SHOWN_FOR.get(key, SHOWN.get(default, default)))}\b", cell):
        bad.append(f"{key}: the guide says “{cell}”, the default is {default}")
for effects, title in (("MINIMIZE_EFFECTS", "minimising"), ("WINDOW_EFFECTS", "opening and closing")):
    names = re.findall(r"\['[\w-]+', '([^']+)'", prefs.partition(f"const {effects} = ")[2].partition("];")[0])
    bad += [f"{e}: not in the guide's effects for {title}" for e in names if f"| **{e}** |" not in guide] if names else [f"no {effects}"]
choices = {c.get("value") for c in keys["minimize-effect"].iter("choice")} - {"gnome"}
drawn = "".join((EXTENSION / f"dock/{file}").read_text().partition(f"export const {name}")[2]
                for file, name in [("effects.js", "EFFECTS"), ("playfulEffects.js", "PLAYFUL")])
if choices != set(re.findall(r"^    '?([\w-]+)'?: \{", drawn, re.M)):
    bad.append("effects.js and the schema have different effects")
styles = {c.get("value") for c in keys["separator-style"].iter("choice")}
looks = (EXTENSION / "dock/separator.js").read_text().partition("const STYLES")[2]
if styles != set(re.findall(r"^    (\w+): \{", looks, re.M)):
    bad.append("separator.js and the schema have different styles")
marks = {c.get("value") for c in keys["indicator-style"].iter("choice")}
looks = (EXTENSION / "dock/indicators.js").read_text().partition("const STYLES")[2].partition("\n};")[0] + \
    (EXTENSION / "shared/indicatorLooks.js").read_text().partition("const LOOKS")[2].partition("\n};")[0]
names = re.findall(r"\['(\w+)', '([^']+)'", prefs.partition("const INDICATORS")[2].partition("];")[0])
if not marks == set(re.findall(r"^    (\w+): \{", looks, re.M)) == {n[0] for n in names}:
    bad.append("indicators.js, the settings window and the schema have different styles")
bad += [f"{n}: not in the guide's running indicators" for _, n in names if n not in rows.get("Style", "")]
# The widgets' looks and choices: the same in the schema, the settings window and the code that draws them, and in the guide.
motions = (EXTENSION / "shared/iconEffects.js").read_text()
badges, stacks = [(EXTENSION / f).read_text() for f in ("shared/badges.js", "shared/stackLooks.js")]
for key, name, code in [("calendar-shows", "CALENDAR_SHOWS", None), ("digital-clock-format", "TIME_FORMATS", None),
                        ("badge-shape", "BADGE_SHAPES", badges.partition("const SHAPES")[2]), ("sound-shape", "BADGE_SHAPES", None),
                        ("stack-look", "STACK_CHOICES", stacks.partition("export const STACK_LOOKS")[2]),
                        ("stack-spread-effect", "STACK_SPREADS", (EXTENSION / "shared/stackSpread.js").read_text().partition("const SPREADS")[2]),
                        ("badge-place", "BADGE_PLACES", None), ("sound-place", "BADGE_PLACES", None), ("media-place", "BADGE_PLACES", None), ("media-shape", "BADGE_SHAPES", None),
                        ("radial-dock", "RADIAL_DOCKS", None), ("solid-when", "SOLID_WHEN", None), ("solid-fill", "SOLID_FILLS", None), ("badge-content", "BADGE_CONTENTS", None),
                        ("dock-keys-style", "DOCK_KEYS", None), ("middle-click", "APP_CLICKS", None),
                        ("top-bar", "TOP_BAR_MODES", None), ("hide-animation", "HIDE_ANIMATIONS", None), ("minimize-effect", "MINIMIZE_EFFECTS", None),
                        ("taskbar-tile-look", "TILE_LOOKS", None), ("fly-out-look", "FLY_OUT_LOOKS", None),
                        ("taskbar-apps", "TASKBAR_APPS", None), ("taskbar-start", "TASKBAR_START", None),
                        ("notifications-at", "NOTIFICATION_PLACES", None), ("system-popups-at", "SYSTEM_POPUP_PLACES", None), ("clock-opens", "CLOCK_CLICKS", None),
                        ("radial-animation", "RADIAL_ANIMATIONS", (EXTENSION / "shared/radial.js").read_text().partition("RADIAL_ANIMATIONS = ")[2]),
                        ("pip-skip-unit", "SKIP_UNITS", None), ("position", "POSITIONS", None), ("dock-alignment", "ALIGNED_ACROSS", None), ("dock-alignment", "ALIGNED_DOWN", None),
                        ("launch-effect", "LAUNCH_EFFECTS", "    none: {\n" + motions.partition("const LAUNCH")[2].partition("= {")[2]),
                        ("hover-effect", "HOVER_EFFECTS", "    none: {\n" + motions.partition("const HOVER")[2].partition("= {")[2]),
                        ("weather-from", "WEATHER_FROM", None), ("pet-coat", "PET_COATS", (EXTENSION / "shared/petCoats.js").read_text().partition("COATS = ")[2].replace(": coat(", ": {")),
                        ("pet-nature", "PET_NATURES", (EXTENSION / "shared/petMind.js").read_text().partition("NATURES = ")[2]), ("shift-click", "APP_CLICKS", None), ("ctrl-click", "APP_CLICKS", None),
                        ("click-in-use", "CLICKS_IN_USE", None), ("wheel-on-app", "APP_WHEELS", None), ("show-drives", "DRIVE_CHOICES", None),
                        ("music-shows", "MUSIC_SHOWS", None), ("music-sound-look", "SOUND_LOOKS", None), ("magnifier-shape", "MAGNIFIER_SHAPES", None), ("contrast", "CONTRAST_CHOICES", None), ("icon-tint", "ICON_TINTS", None), ("indicator-colour", "INDICATOR_COLOURS", None), ("weather-unit", "WEATHER_UNITS", None),
                        ("show-desktop-opens", "SHOW_DESKTOP_OPENS", None), ("icon-motion", "ICON_MOTIONS", None), ("indicator-motion", "INDICATOR_MOTIONS", None),
                        ("indicator-arrival", "INDICATOR_ARRIVALS", None), ("panels-style", "PANEL_STYLES", None),
                        ("start-menu-animation", "PANEL_MOTIONS", None), ("panels-animation", "PANEL_MOTIONS", None), ("menus-animation", "MENU_MOTIONS", None),
                        ("open-effect", "WINDOW_EFFECTS", None), ("close-effect", "WINDOW_EFFECTS", None)]:
    offered = {c.get("value") for c in keys[key].iter("choice")}
    lists = [name, "PANEL_MOTIONS"] if name == "MENU_MOTIONS" else [name]  # (which has those as well)
    named = [n for one in lists for n in re.findall(r"\['([\w-]+)', '([^']+)'", prefs.partition(f"const {one}")[2].partition("];")[0])]
    drawn = set(re.findall(r"^    (\w+)(?:: \{|\(|: .*=>)", code.partition("\n};")[0], re.M)) if code else offered
    if not offered == {n[0] for n in named} == drawn:
        bad.append(f"{key}: the schema, the settings window and the drawing have different choices")
    bad += [f"{n}: not in the guide's {TITLES[key]}" for _, n in named if n not in rows.get(TITLES[key], "")]
# The looks (looks-test.js has the rest)
looks = (EXTENSION / "prefs/lookNames.js").read_text().replace("’", "'")
for key, names in re.findall(r"^    '([\w-]+)': \{(.*?)\n    \}", looks, re.M | re.S):
    bad += [f"{n}: not in the guide's {TITLES[key]}" for n in re.findall(r": '([^']+)'", names) if n not in rows.get(TITLES[key], "")]
themes = re.findall(r": '([^']+)'", looks.partition("const THEME_NAMES")[2].partition("};")[0])
bad += [f"{n}: not in the guide's themes" for n in themes if f"**{n}**" not in guide] if themes else ["no themes"]
for page in [ROOT / "README.md", *(ROOT / "docs").glob("*.md")]:
    text = page.read_text()
    for target in re.findall(r"\]\(([^)\s]+)\)|(?:src|href)=\"([^\"]+)\"", text):
        target = target[0] or target[1]
        path, _, anchor = target.partition("#")
        to = page.parent / path if path else page
        if re.match(r"https?:", target):
            continue
        heads = [re.sub(r"[^\w\- ]", "", h.lower()).replace(" ", "-") for h in re.findall(r"^#+ (.+)$", to.read_text(), re.M)] \
            if to.suffix == ".md" and to.exists() else []
        if not to.exists() or anchor and anchor not in heads:
            bad.append(f"{page.name}: {target} goes nowhere")
print("\n".join(f"FAIL {b}" for b in bad) or "PASS the docs match the settings, and their links work")
sys.exit(bool(bad))
