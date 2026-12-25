#!/bin/bash
# bake.sh <id> [samples] [cpu|hold]: Blender on the card through the line for bakes (slot.cjs), then the file and the picture for the game. 0 samples: does the layout build at all? cpu: a draft on four threads. hold: into work/baked, while a capture runs on what is shipped; `node pack.mjs <id>` ships it. No peek of the same aircraft meanwhile: both write work/<id>.*
set -o pipefail; cd "$(dirname "$0")/../../.."; S=scripts/finish/slot.cjs; D=art/finish/cockpit; export NODE_NO_WARNINGS=1; G="node $S gpu --"; [ "$2" = 0 ] && G=
[ "$3" = cpu ] && G= && export BAKE_CPU=1
$G node $S blender -- "C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" --background --factory-startup --python-exit-code 1 --python $D/interior.py -- $1 ${2:-24} 2>&1 | grep --line-buffered -E "^LOG|Error|Traceback|line [0-9]|waiting" | tee $D/build-$1.log || exit 1
[ "$2" = 0 ] || node $D/pack.mjs $1 $([ "$3" = hold ] && echo baked)
