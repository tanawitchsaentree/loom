#!/bin/zsh
# Double-click to open Loom. Opens Loom.app (in ~/Applications) when it is there, rebuilding it first when the
# code is newer than the app (after a git pull); otherwise starts Loom straight from the source folder.
ROOT="${0:A:h}"
APP="$HOME/Applications/Loom.app"
if [ -d "$APP" ]; then
  built=$(cat "$APP/Contents/Resources/app/loom-build.txt" 2>/dev/null)
  head=$(git -C "$ROOT" rev-parse HEAD 2>/dev/null)
  if [ -n "$head" ] && [ "$built" != "$head" ]; then
    echo "Loom changed since the app was built. Building it again (about 20 s)..."
    (cd "$ROOT/console" && npm run pack --silent) || echo "Could not rebuild; opening the last Loom.app."
  fi
  open "$APP"
  exit 0
fi
cd "$ROOT/console" || exit 1
[ -f dist/console/browser/index.html ] || npx ng build
nohup npx electron . > /tmp/loom.log 2>&1 &
