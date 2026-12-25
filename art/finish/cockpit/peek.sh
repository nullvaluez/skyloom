#!/bin/bash
# peek.sh <id>: a layout's shapes, colours, letters and moving parts in the game's own file, without a bake (the shade is guessed). A minute, no graphics slot; it lands in work/peek, for the lab with --peek.
set -o pipefail; cd "$(dirname "$0")/../../.."; export NODE_NO_WARNINGS=1; D=art/finish/cockpit
node scripts/finish/slot.cjs blender -- "C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" --background --factory-startup --python-exit-code 1 --python $D/interior.py -- $1 look 2>&1 | grep --line-buffered -E "^LOG|Error|Traceback|line [0-9]|waiting" && node $D/pack.mjs $1 peek 2>&1 | cut -c1-400
