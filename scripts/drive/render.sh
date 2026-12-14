#!/bin/bash
# Renders the drive on a Linux machine with an NVIDIA card. Beside this file: world.py, kit.py, lodge.py, fetch.py, and
# data/ with world.json, track.json, parts.json and parts.bin.
#   render.sh setup            Blender 3.6 and the CC0 assets
#   render.sh d 1-250 96       the wide film;  render.sh m 1-170 96  the upright one
cd "$(dirname "$0")"
case $1 in
setup)
  (apt-get install -y -q libxi6 libxxf86vm1 libxfixes3 libxrender1 libgl1 libegl1 libxkbcommon0 libsm6 libice6 xz-utils webp >/tmp/apt.log 2>&1 || (apt-get update -q >/dev/null 2>&1; apt-get install -y -q libxi6 libxxf86vm1 libxfixes3 libxrender1 libgl1 libegl1 libxkbcommon0 libsm6 libice6 xz-utils webp >/tmp/apt.log 2>&1)) &
  (python3 fetch.py data) &
  wait
  [ -x b/blender ] || { curl -sfL https://mirrors.ocf.berkeley.edu/blender/release/Blender3.6/blender-3.6.23-linux-x64.tar.xz -o b.tar.xz && echo '0e9a18af4d0060b825e9617e24a775f759e0f9f67271c062f3d53a539030af00  b.tar.xz' | sha256sum -c && mkdir -p b && tar xf b.tar.xz -C b --strip-components 1; } || exit 1
  b/blender -b --version | head -1; echo SETUP DONE;;
*) b/blender -b --factory-startup --disable-autoexec --python-exit-code 3 --python world.py -- data out/$1 $1 $2 $3 100 GPU 2>&1 | grep --line-buffered '^\[\|rror';;
esac
