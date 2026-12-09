#!/bin/zsh
# Double-click once to install Loom. It checks what this Mac needs, installs what it can, then opens Loom.
cd "${0:A:h}" || exit 1
say_done() { echo; read -k1 "?Press any key to close."; exit $1; }
echo "Installing Loom\n"

# 1. Node.js (npm comes with it)
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "Step 1 of 3: Loom needs Node.js 22 or newer."
  echo "The download page opens now. Install the LTS version, then double-click Install Loom again."
  open "https://nodejs.org/en/download"
  say_done 1
fi
echo "Node.js $(node -v) is here."

# 2. Git (Apple's command line tools)
if ! xcode-select -p >/dev/null 2>&1; then
  echo "\nStep 2 of 3: installing Git (Apple's command line tools). Press Install in the window that opens,"
  echo "wait until it finishes, then double-click Install Loom again."
  xcode-select --install
  say_done 1
fi
echo "Git is here."

# 3. Claude Code
CLAUDE=$(command -v claude || ls ~/.local/bin/claude /opt/homebrew/bin/claude /usr/local/bin/claude 2>/dev/null | head -1)
if [ -z "$CLAUDE" ]; then
  echo "\nStep 3 of 3: installing Claude Code."
  curl -fsSL https://claude.ai/install.sh | bash || { echo "Claude Code did not install. Send this window to whoever shared Loom."; say_done 1; }
fi
echo "Claude Code is here."

# Loom itself
echo "\nInstalling Loom's parts (a few minutes the first time)..."
cd console || exit 1
if ! npm install --no-audit --no-fund --loglevel=error || ! npm run pack; then
  echo "\nSomething failed above. Send this window to whoever shared Loom."
  say_done 1
fi
echo "\nDone. Loom is in your Applications folder (~/Applications/Loom.app) and opens now."
echo "Next time, open Loom from the Dock, Launchpad or Spotlight, or double-click Loom.command."
cd .. && ./Loom.command
say_done 0
