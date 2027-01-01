set shell := ["bash", "-euo", "pipefail", "-c"]
uuid := "dockster@nicklestrange.github.io"
image := env("DOCKSTER_TEST_IMAGE", "localhost/dockster-test:latest")

default:
    @just --list

# Install Dockster on this PC, or update it (log out and back in afterwards)
install:
    ./install.sh

# Check the code, the uninstaller and the docs (seconds)
lint:
    shellcheck install.sh tests/*.sh
    gjs tests/syntax.js {{uuid}}/*.js {{uuid}}/*/*.js tests/dockster-*@nicklestrange.github.io/*.js
    python3 tests/imports-test.py
    glib-compile-schemas --strict --dry-run {{uuid}}/schemas
    gjs -m tests/uninstall-test.js
    gjs -m tests/pinned-test.js
    gjs -m tests/layout-test.js
    gjs -m tests/vault-test.js
    gjs -m tests/motion-test.js
    gjs -m tests/browser-video-test.js
    tests/backup-test.sh
    gjs -m tests/widgets-test.js
    XDG_CACHE_HOME=$(mktemp -d) gjs -m tests/calendar-test.js
    gjs -m tests/mind-map-test.js
    gjs -m tests/startup-test.js
    gjs -m tests/layers-test.js
    gjs -m tests/pet-test.js
    gjs -m tests/modes-test.js
    gjs -m tests/looks-test.js
    gjs -m tests/own-looks-test.js
    gjs -m tests/super-theme-test.js
    tests/super-pictures-test.sh
    gjs -m tests/language-test.js
    python3 tests/texts.py
    gjs -m tests/window-groups-test.js
    python3 tests/docs-test.py

# Drive the dock in a real GNOME Shell: this PC's and the test image's (needs bubblewrap, podman and `just test-image`)
test: lint test-editor (_run "host super" "container super" "host super-more" "container super-more" "host super-pictures" "container super-pictures" "host super-widgets" "container super-widgets" "host super-readable" "container super-readable" "host super-small" "container super-small" "host super-frames" "container super-frames" "host super-desktop" "container super-desktop" "host super-desktop-back" "container super-desktop-back" "host super-apps" "container super-apps" "host super-keys" "container super-keys" "host mended" "container mended" "host music-more" "container music-more" "host music-bars" "container music-bars" "host music-sound" "container music-sound" "host separators" "container separators" "host updates" "container updates" "host magnifier" "container magnifier" "host access" "container access" "host effects" "container effects" "host dock" "container dock" "host drag" "container drag" "host files" "container files" "host progress" "container progress" "host widgets" "container widgets" "host weather" "container weather" "host calendar" "container calendar" "host mindmaps" "container mindmaps" "host startup" "container startup" "host pet" "container pet" "host pet-care" "container pet-care" "host pet-box" "container pet-box" "host pet-panel" "container pet-panel" "host pet-play" "container pet-play" "host motion" "container motion" "host marks" "container marks" "host moving" "container moving" "host extras" "container extras" "host desktop" "container desktop" "host sound" "container sound" "host keys" "container keys" "host apps" "container apps" "host displays" "container displays" "host hiding" "container hiding" "host hiding-more" "container hiding-more" "host hiding-two" "container hiding-two" "host start" "container start" "host notes" "container notes" "host clipboard" "container clipboard" "host passwords" "container passwords" "host backup" "container backup" "host topbar" "container topbar" "host notices" "container notices" "host alarms" "container alarms" "host screenshot" "container screenshot" "host recording" "container recording" "host stacks" "container stacks" "host taskbar" "container taskbar" "host popups" "container popups" "host top" "container top" "host pip" "container pip" "host radial" "container radial" "host solid" "container solid" "host flyout" "container flyout" "host grouping" "container grouping" "host settings" "container settings" "host media" "container media" "host mouse" "container mouse" "host fitting" "container fitting" "host finding" "container finding" "host music" "container music" "host trim" "container trim" "host background" "container background" "host windows" "container windows" "host looks" "container looks" "host motions" "container motions" "host panels" "container panels" "host own-looks" "container own-looks" "host place" "container place" "host themes" "container themes" "host themes-two" "container themes-two" "host language" "container language" "host fresh" "container fresh" "host login" "container login" "host login-overview" "container login-overview")

# The window to draw on a screenshot in, off-screen in the test image
test-editor:
    mkdir -p output/editor
    podman run --rm --init --network none --security-opt label=disable -v .:/src:ro -v ./output/editor:/out {{image}} bash /src/tests/editor.sh

# The same at display scales from 100 to 200 %
test-scales: (_run "host scales 1,1.25" "container scales 1,1.25" "host scales 1.5,2" "container scales 1.5,2")

# Two at a time, each in a folder of its own in output/
_run +runs:
    #!/usr/bin/env bash
    set -uo pipefail
    mkdir -p output; out=$(mktemp -d output/test.XXXX); echo "$out"
    export DOCKSTER_TEST_IMAGE={{image}} out
    printf '%s\n' {{ replace_regex(runs, '(host|container) (\S+)( [0-9.,]+)?', "'$0'") }} | xargs -P2 -d '\n' -I{} bash -c '
        read -r where part scales <<< "{}"; dir="$out/$where-$part-${scales:-1}"
        DOCKSTER_TEST_PART=$part DOCKSTER_TEST_SCALES=$scales tests/shell.sh $where "$dir" > "$dir.log" 2>&1; code=$?
        grep -E "^FAIL|checks passed" "$dir.log" || tail -5 "$dir.log"; exit $code'

# Build the container with the newest GNOME Shell (downloads Fedora packages)
test-image:
    podman build -t {{image}} -f tests/Containerfile tests

# Take the guide's pictures of the settings window and of the widgets' looks again (needs python3-pillow)
pictures:
    mkdir -p output/pictures
    podman run --rm --init --network none --security-opt label=disable -v .:/src:ro -v ./output/pictures:/out {{image}} bash /src/tests/pictures.sh
    gjs -m tests/look-pictures.js output/pictures
    podman run --rm --network none --security-opt label=disable -v ./tests:/tests:ro -v ./output/pictures/moving:/in/moving -v ./docs/images:/out \
        --entrypoint bash {{image}} /tests/join-gif.sh /in/moving /out/moving.gif
    rm -r output/pictures/moving
    python3 tests/finish-pictures.py output/pictures

# Record the README's GIFs again, two at a time (needs bubblewrap and podman)
gifs +scenes="tour reorder desktop lock group files widgets windows effects colours tabs badges mute volume hotkeys startkeys wheel ways logos startmenu topbar notifications alarm stopwatch screenshot stacks splits resize spaces taskbar flyout popups top pip radial radialways solid together appimage playpause magic antics hiding spacing tiles looks background motions notes peek drives titles nowplaying pinned pet petways petzoomies petcare petplay petexplore petfun petbox ondesktop blur magnifier onecolour onapp":
    #!/usr/bin/env bash
    set -euo pipefail
    mkdir -p output; out=$(realpath "$(mktemp -d output/gifs.XXXX)")
    printf '%s\n' {{scenes}} | xargs -P2 -I{} timeout 90 tests/record.sh {} "$out/{}"
    podman run --rm --network none --security-opt label=disable -v ./tests:/tests:ro -v "$out:/in:rw" -v ./docs/images:/out \
        --entrypoint bash {{image}} -c 'ls /in | xargs -P4 -I{} bash /tests/join-gif.sh /in/{} /out/{}.gif'

# The zip for GitHub releases, in output/
pack: (_pack uuid)

# The zip for extensions.gnome.org: without the logos, which are trademarks
pack-ego: (_pack "ego-" + uuid "--ego")

_pack name *options:
    mkdir -p output
    python3 tests/pack.py {{options}} "output/{{name}}.shell-extension.zip"
