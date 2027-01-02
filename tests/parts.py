#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Which parts of the test in a real GNOME Shell (shell.sh) a change needs: parts.py [--all] [--why] [SINCE]

SINCE: what it is compared with (the last commit). --all: every part. --why: which file needs what.
Prints "host PART" and "container PART", a line each, for run-parts.sh.
A file that no rule below knows is used everywhere (dock.js, item.js): then it is all of them."""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CODE, DRIVER = 'dockster@nicklestrange.github.io/', 'tests/dockster-test@nicklestrange.github.io/'
# All there are, apart from "clicks" and "scales", which are for a closer look (`just test-scales`).
PARTS = ('super super-more super-pictures super-widgets super-readable super-small super-frames super-desktop '
         'super-desktop-back super-apps super-keys super-brings super-fitting super-zoom super-stretch mended '
         'music-more music-bars music-sound separators updates magnifier access effects dock drag files progress '
         'widgets weather calendar mindmaps startup pet pet-care pet-box pet-panel pet-play motion marks moving extras '
         'desktop sound keys apps displays hiding hiding-more hiding-two start notes clipboard passwords backup topbar '
         'notices alarms screenshot recording stacks taskbar popups top pip radial solid flyout grouping settings '
         'media mouse fitting more-apps finding music trim background windows looks motions panels own-looks place '
         'themes themes-two language fresh login login-overview').split()
# After any change to the code: that it starts, shows, hides, can be set, and that what was mended still works.
ALWAYS = 'dock fresh hiding settings mended'
SUPER = ('super super-more super-pictures super-widgets super-readable super-small super-frames super-keys '
         'super-brings super-fitting super-desktop super-desktop-back super-apps super-zoom super-stretch')
# What a file's name is like, in any folder of the code, and the parts about it. All that fit count.
RULES = [
    (r'super\w*|super-themes/.*', SUPER),
    (r'pet\w*', 'pet pet-care pet-box pet-panel pet-play'),
    (r'(music|media|cover|listening|spectrum|pipewire|sound[LP]|pinnedMusic|desktopMusic)\w*',
     'music music-more music-bars music-sound media'),
    (r'(pip|video|browserVideo|browserTabs)\w*', 'pip media'),
    (r'(sounds?|ringing|volumePanel|quiet)', 'sound alarms'),
    (r'(alarm|stopwatch|timekeeper|timeControls|clockPanel)\w*', 'alarms widgets'),
    (r'(weather|cities|desktopWeather)\w*', 'weather widgets desktop'),
    (r'(calendar|desktopCalendars|holidays|dates)\w*', 'calendar widgets desktop'),
    (r'(mind)\w*', 'mindmaps'),
    (r'(note[A-Z]|notes|stickyNotes)\w*', 'notes desktop'),
    (r'(clipboard|copyWatcher)\w*', 'clipboard'),
    (r'(password|vault|openssl|login[VL]|systemPassword)\w*', 'passwords'),
    (r'(startMenu|startIcon|startLooks|fileSearch|recentFiles)\w*', 'start finding'),
    (r'logos/.*', 'start'),
    (r'sounds/.*', 'alarms sound pet'),
    (r'(startup|autostart|userServices)\w*', 'startup login login-overview'),
    (r'(screenshot|camera|region|editor|drawing|recolour|pen|cut|layer|sheet|around)\w*', 'screenshot'),
    (r'(record)\w*', 'recording'),
    (r'(magnifier)\w*', 'magnifier'),
    (r'(stack|folders|trash|drives|contents)\w*', 'stacks files trim'),
    (r'(file|appFiles|copyTargets|progress)\w*', 'files progress'),
    (r'(radial)\w*', 'radial'),
    (r'(solid|glassTile|liquid)\w*', 'solid'),
    (r'(notic|notification|savedNotices|bellLooks|badges)\w*', 'notices marks'),
    (r'(topBar|tray|status)\w*', 'topbar top'),
    (r'(preview|peek|windowWatch)\w*', 'dock windows popups'),
    (r'(menu|dockMenu)\w*', 'apps windows popups'),
    (r'(effect|minimize|playful|flyingWindow|windowEffects|shaderEffect|sparks)\w*', 'effects'),
    (r'(windowGroups|appGroups|matchApp|appImage)\w*', 'grouping apps'),
    (r'(backgroundApps|processes)\w*', 'background'),
    (r'(moreApps|hiddenIcons|fit)', 'more-apps fitting'),
    (r'(separator|ownSeparator)\w*', 'separators'),
    (r'(update|uninstall|about)\w*', 'updates'),
    (r'(backup)\w*', 'backup'),
    (r'(assistive|accessibility|contrast)', 'access'),
    (r'(hotkeys|dockKeys|keys|shortcuts|shellLink)', 'keys'),
    (r'(wheel|clicks|clicking)', 'mouse keys'),
    (r'(workspace)\w*', 'widgets windows'),
    (r'(displays|dockPlace|placement|keptPlace|freeDock|place|standOff|turns)',
     'displays hiding-more hiding-two place taskbar'),
    (r'(autohide|hideAnimations|openClose|overviewEdge)', 'hiding hiding-more hiding-two motion'),
    (r'(drag|pointerDrag|draggedWidget|dragOff|dragOut|widgetDrops|iconDrops|arrangement|putWidget)\w*',
     'drag extras stacks'),
    (r'(iconMotion|idleMotion|hoverMotion|launchMotion|launching|motion|moving|panelMotion|zoom)\w*',
     'motion moving motions extras'),
    (r'(marks|indicator|drawnMarks)\w*', 'marks'),
    (r'(theme|pride|gradients|colours|dockColours|appColours|accent|backdrop|iconTint|iconColour|iconEffects)\w*',
     'themes themes-two looks extras'),
    (r'(ownLooks|ownPictures|look[A-Z]|looks)\w*', 'own-looks looks'),
    (r'(panels?|panelSkin|panelLooks|flyOut|popupPlaces|popup|popups|blur)', 'panels flyout popups'),
    (r'(\w+Looks|clocks|lookClock|\w*[mM]eters|usage|temperature|battery|power|systemMonitors|widgets|widgetNames)',
     'widgets looks'),
    (r'(desktop)\w*', 'desktop'),
    (r'(overviewDash|showApps|showDesktop)', 'dock extras widgets'),
    (r'(chooseImage|confirm|menuApp|perApp|terminals|appOptions)', 'apps windows alarms'),
    (r'(attention|appPictures|windowIcons|iconImage|appIcon)', 'dock looks marks notices super'),
    (r'(ownWindow|store)', 'notes screenshot mindmaps alarms clipboard passwords backup'),
    (r'(shellService)', 'pip popups screenshot'),
    (r'(launcher|places)', 'start files stacks drag widgets'),
    (r'(resizeGrips|floating)', 'start notes pip'),
    (r'(gnomeBackground)', 'topbar'),
    (r'(shaderWarmUp)', SUPER + ' effects'),
    (r'(categories|units)', 'start startup widgets'),
    (r'(pngFile)', 'screenshot mindmaps own-looks super-pictures'),
    (r'(modes|dockSettings)', 'taskbar displays hiding-more hiding-two'),
    (r'icons/.*', 'mindmaps'),
    (r'(play)', 'alarms sound'),
    (r'(language|text|\w+\.json)', 'language'),
    (r'(schemas/.*)', 'backup'),
    (r'(prefs\.js|prefs/.*|window/.*|settings|ownSettings|limits|stylesheet\.css|metadata\.json)',
     ''),  # (ALWAYS is enough)
]


def git(*words):
    done = subprocess.run(['git', '-C', str(ROOT), *words], check=True, capture_output=True, text=True)
    return done.stdout.split('\n')


def driven_by():
    """For each file of the driver, the parts that use it."""
    text = (ROOT / DRIVER / 'extension.js').read_text()
    files = {check: name for names, name in re.findall(r"import \{(.*?)\} from '\./(\w+\.js)'", text)
             for check in names.split(', ')}
    parts = {}
    for condition, body in re.findall(r'if \((.*?)\) \{(.*?)\n        \}', text, re.S):
        names = re.findall(r"'([\w-]+)'", condition) if 'PART' in condition else []
        for check in re.findall(r'await (\w+)\(', body):
            if check in files:
                parts.setdefault(files[check], set()).update(
                    p for p in PARTS if p in names or ('startsWith' in condition and p.startswith(tuple(names))))
    return parts


def parts_for(path):
    """A set of parts, or None for all."""
    if path.startswith(DRIVER):
        name = path.removeprefix(DRIVER)
        return set() if name == 'extension.js' else driven_by().get(name, set(PARTS) if name.endswith('.js') else set())
    if path in ('tests/shell.sh', 'install.sh'):
        return set(ALWAYS.split())
    if not path.startswith(CODE):
        return set()  # the guide, pictures, and what `just lint` has
    inside = path.removeprefix(CODE)
    names = {inside, inside.split('/')[-1], inside.split('/')[-1].removesuffix('.js')}
    fitting = [parts for rule, parts in RULES if any(re.fullmatch(rule, name) for name in names)]
    return {*ALWAYS.split(), *' '.join(fitting).split()} if fitting else None


def main():
    options = {w for w in sys.argv[1:] if w.startswith('--')}
    since = next((w for w in sys.argv[1:] if w not in options), 'HEAD')
    changed = [*git('diff', '--name-only', since), *git('ls-files', '--others', '--exclude-standard')]
    wanted = set(PARTS if '--all' in options else '')
    for path in filter(None, changed):
        parts = parts_for(path)
        if '--why' in options:
            print(f'{path}: {"everything" if parts is None else " ".join(sorted(parts)) or "-"}', file=sys.stderr)
        wanted |= set(PARTS) if parts is None else parts
    for part in PARTS:
        if part in wanted:
            print(f'host {part}\ncontainer {part}')


if __name__ == '__main__':
    main()
