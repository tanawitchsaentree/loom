#!/bin/zsh
# Double-click to open Loom. Builds the screens first if they are missing.
cd "${0:A:h}/console" || exit 1
[ -f dist/console/browser/index.html ] || npx ng build
nohup npx electron . > /tmp/loom.log 2>&1 &
