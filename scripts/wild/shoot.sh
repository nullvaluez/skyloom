#!/bin/bash
# shoot.sh <label> <shots> [extra args]: a review run with the forest on, errors printed.
cd "$(dirname "$0")/../.."
node scripts/wild-review.cjs --url=${URL:-http://localhost:3422} --flags=${FLAGS:-WILD_FOREST} --out=.graphics-review/wild/$1 --shots=$2 "${@:3}" 2>&1 | grep -v "Warn\|Repars\|elimin\|trace-w"
node -e "const r=require('./.graphics-review/wild/$1/report.json');for(const e of [...new Set(r.errors)].slice(0,5))console.log('ERR',e.slice(0,1800))"
