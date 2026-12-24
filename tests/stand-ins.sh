#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Sourced in a sandbox's session: programs that write down what they were asked, a word on each line, instead of a
# terminal and the system's password prompt; and two apps, one of which the user could change.
mkdir -p /tmp/bin ~/.local/share/applications
for n in terminal:xdg-terminal-exec pkexec:pkexec; do
    printf '#!/bin/bash\nprintf "%%s\\n" "$@" > /tmp/ran.%s; mv /tmp/ran.%s /tmp/ran-%s\n' "${n%%:*}" "${n%%:*}" "${n%%:*}" > "/tmp/bin/${n##*:}"
done
# shellcheck disable=SC2016
printf '#!/bin/bash\nprintf "%%s\\n" $# "$@" > /tmp/ran.echo; mv /tmp/ran.echo /tmp/ran-echo\n' > /tmp/bin/echo-args
chmod +x /tmp/bin/*
export PATH=/tmp/bin:$PATH
app() { printf '[Desktop Entry]\nType=Application\nName=%s\nExec=%s\nIcon=%s\n' "$2" "$3" "$4" > ~/.local/share/applications/"$1".desktop; }
app org.test.Echo Echo '/tmp/bin/echo-args %U' folder
app org.test.System System '/usr/bin/true "--%%f 100%%" %U' user-home
