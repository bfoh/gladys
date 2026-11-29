#!/bin/bash
# De Gladys Memorial Lodge — start the site on this Mac.
# Double-click this file. It runs:  npm install  then  npm run dev
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1

pause() { echo; read -n 1 -s -r -p "Press any key to close this window."; echo; }

if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js is not installed on this Mac (the site needs version 20.9 or newer)."
  echo "Install the LTS version from https://nodejs.org, then double-click this file again."
  pause; exit 1
fi

NODE_OK=$(node -e 'const [a,b]=process.versions.node.split(".").map(Number);console.log(a>20||(a===20&&b>=9)?"yes":"no")')
if [ "$NODE_OK" != "yes" ]; then
  echo "Node.js $(node -v) is too old. The site needs 20.9 or newer."
  echo "Install the LTS version from https://nodejs.org, then double-click this file again."
  pause; exit 1
fi

echo "Installing dependencies (first run takes a minute or two)…"
if ! npm install; then
  echo; echo "npm install failed. The messages above say why."
  pause; exit 1
fi

echo
echo "Starting the site. It opens in your browser at http://localhost:3000"
echo "Leave this window open while you look at the site. Press Control+C here to stop it."
echo
( sleep 7; open "http://localhost:3000" ) &
npm run dev
pause
