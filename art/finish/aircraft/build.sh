#!/bin/sh
# build.sh <aircraft> <work dir> [views]: shape, atlas and occlusion in Blender, paint, review pictures. Then: node pack.mjs <aircraft> <work dir>
set -e; cd "$(dirname "$0")/../../.."; B="C:/Program Files/Blender Foundation/Blender 5.0/blender.exe"; D=art/finish/aircraft; run() { node scripts/finish/slot.cjs blender -- "$@"; }
run "$B" --background --factory-startup --python $D/build.py -- "$1" "$2" | grep -E "^\[|Error|Traceback|line "
run python $D/$1_paint.py "$2" | grep -E "^\[|Error|Traceback|line "
[ -z "$3" ] || run "$B" --background --factory-startup --python $D/review.py -- "$2" "$3" 1600 20 | grep -E "^rendered|Error|Traceback|line "
