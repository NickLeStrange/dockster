#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Sourced in a sandbox's session: a PipeWire of its own, with a loudspeaker that nobody hears.
pipewire > /tmp/out/pipewire.log 2>&1 & sleep 0.7
wireplumber > /dev/null 2>&1 &
pipewire-pulse > /dev/null 2>&1 & sleep 1.5
pw-cli create-node adapter '{ factory.name=support.null-audio-sink node.name=silent media.class=Audio/Sink object.linger=true audio.position=[FL FR] }' > /dev/null
