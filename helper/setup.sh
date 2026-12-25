#!/bin/bash
# Myflat101 3D setup. Installs Blender for 4K pictures, 360 tours and cutaways, in one folder: "Myflat101 3D" in your home folder.
# To remove everything later, put that folder in the Bin. Running this again carries on where it stopped.
set -eo pipefail
D="${MYFLAT101_HOME:-$HOME/Myflat101 3D}"
BLENDER="${MYFLAT101_BLENDER_URL:-https://download.blender.org/release/Blender5.3/blender-5.3.1-macos-arm64.dmg}"
BLENDER_SUM=06033f8b57a87dc29cd93ad0046cb9b8aabfdcc7f03414bf31d652670da7288f
say() { printf '\n\033[1m%s\033[0m\n' "$1"; }
stop() { printf '\n%s\n\n' "$1"; exit 1; }
trap 'printf "\nSomething went wrong, and setup did not finish.\nCheck the internet connection, then run the same line again. It carries on where it stopped.\n\n"' ERR

[ "$(uname -s)" = Darwin ] && [ "$(uname -m)" = arm64 ] || stop "This needs a Mac with an Apple chip (M1 or newer)."
[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || stop "This needs macOS 14 or newer."

say "Myflat101 3D"
echo "Everything goes into one folder: $D"
echo "It gets Blender, a free program that makes the pictures. About 0.4 GB to download."
echo
WANT="${MYFLAT101_WANT:-}"
[ -n "$WANT" ] || { printf 'Type y and press Return to go ahead, or just Return to stop: '; read -r WANT || true; }
case "$WANT" in y|Y|yes|1) ;; *) trap - ERR; stop "Nothing was installed." ;; esac
if ! xcode-select -p >/dev/null 2>&1; then
  xcode-select --install >/dev/null 2>&1 || true
  trap - ERR; stop "Apple's free developer tools are needed first. Press Install in the window that just opened. When it is done, run the same line again."
fi
NEED=3
FREE=$(( $(df -k "$HOME" | tail -1 | awk '{print $4}') / 1048576 ))
[ "$FREE" -ge "$NEED" ] || { trap - ERR; stop "There is $FREE GB free on this Mac. Please make room for at least $NEED GB."; }
mkdir -p "$D"; cd "$D"

say "Getting Blender"
if [ ! -x Blender.app/Contents/MacOS/Blender ]; then
  mkdir -p tools; sum() { shasum -a 256 tools/blender.dmg 2>/dev/null | cut -d' ' -f1; }
  [ "$(sum)" = "$BLENDER_SUM" ] || curl -fL --progress-bar -C - -o tools/blender.dmg "$BLENDER" || curl -fL --progress-bar -o tools/blender.dmg "$BLENDER"
  if [ "$(sum)" != "$BLENDER_SUM" ]; then rm -f tools/blender.dmg; trap - ERR; stop "The Blender download was damaged. Run the same line again."; fi
  MNT="$(mktemp -d)"; hdiutil attach -quiet -nobrowse -readonly -mountpoint "$MNT" tools/blender.dmg
  rm -rf Blender.part; ditto "$MNT/Blender.app" Blender.part || { hdiutil detach -quiet "$MNT"; false; }
  hdiutil detach -quiet "$MNT"; mv Blender.part Blender.app; rm -f tools/blender.dmg
fi

cat > helper.py <<'MYFLAT101_HELPER'
@@HELPER@@
MYFLAT101_HELPER
cat > render.py <<'MYFLAT101_RENDER'
@@RENDER@@
MYFLAT101_RENDER
cat > "Start Myflat101 3D.command" <<'MYFLAT101_START'
#!/bin/bash
cd "$(dirname "$0")" || exit 1
[ -x engine/.venv/bin/python ] && exec engine/.venv/bin/python helper.py
exec /usr/bin/python3 helper.py
MYFLAT101_START
chmod +x "Start Myflat101 3D.command"
rmdir tools 2>/dev/null || true
trap - ERR

say "All done."
echo "Myflat101 3D is starting in a new window. Go back to Myflat101."
echo "Next time, open \"Start Myflat101 3D\" in the \"Myflat101 3D\" folder in your home folder."
[ "$MYFLAT101_QUIET" = 1 ] || open "Start Myflat101 3D.command"
