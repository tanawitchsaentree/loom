#!/bin/zsh
# Double-click once to install Loom. Then open it with Loom.command.
cd "${0:A:h}/console" || exit 1
if ! command -v node >/dev/null; then
  echo "Loom needs Node.js 22 or newer. Install it from https://nodejs.org, then double-click this file again."
  read -k1 "?Press any key to close."; exit 1
fi
echo "Installing Loom (a few minutes the first time)..."
npm install && npx ng build && echo "\nDone. Double-click Loom.command to open Loom." || echo "\nSomething failed above. Send this window to the person who shared Loom."
read -k1 "?Press any key to close."
