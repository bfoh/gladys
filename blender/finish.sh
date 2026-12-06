#!/usr/bin/env bash
# Camera finish and encode for the interior film: frames/####.jpg -> MP4.
# A light phone-camera look on top of the render: soft highlight glow, a touch more contrast and colour,
# a faint vignette, fine grain and a little sharpening. Usage: finish.sh FRAMES_DIR OUT.mp4 [fps]
set -euo pipefail
in="$1"; out="$2"; fps="${3:-24}"
ffmpeg -hide_banner -loglevel error -y -framerate "$fps" -start_number 0 -i "$in/%04d.jpg" -filter_complex \
"[0]format=gbrp,split[a][b];[b]gblur=sigma=9,curves=all='0/0 0.7/0 1/1'[g];[a][g]blend=all_mode=screen:all_opacity=0.22,\
eq=contrast=1.07:saturation=1.08:brightness=-0.02,vignette=angle=PI/9,noise=alls=3:allf=t+u,unsharp=5:5:0.35,format=yuv420p" \
-c:v libx264 -preset slow -crf 16 -movflags +faststart "$out"
