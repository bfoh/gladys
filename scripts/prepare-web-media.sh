#!/usr/bin/env bash
# Builds everything the site serves from the MAGI-2 source clips in media-src/film/.
#
#   public/media/seq/<id>/d/####.webp   desktop scroll frames, 1280 wide, 12fps
#   public/media/seq/<id>/m/####.webp   phone scroll frames, 960 wide, 6fps (hero-vertical: 720 wide, 12fps)
#   public/media/loops/lamp-macro.mp4   ping-pong loop for chapter 05
#   public/media/stills/<name>-<w>.webp stills for plates, posters and backgrounds
#
# Usage: scripts/prepare-web-media.sh [clip-id ...]   (no ids = everything)
# Needs ffmpeg with libwebp and libx264.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
src="$root/media-src/film"
seq="$root/public/media/seq"
ff() { ffmpeg -hide_banner -loglevel error -y "$@"; }

# The interior walkthrough (public/media/seq/interior) is built from rendered frames, not a clip:
# see scripts/prepare-interior.mjs.
landscape=(drone-ascent over-the-wall drone-orbit aerial-orbit top-down gate-opens day-to-night)
want=("$@")
selected() { [ ${#want[@]} -eq 0 ] && return 0; local x; for x in "${want[@]}"; do [ "$x" = "$1" ] && return 0; done; return 1; }

frames() { # id vf width fps quality outdir
  local id="$1" pre="$2" w="$3" fps="$4" q="$5" out="$6"
  rm -rf "$out"; mkdir -p "$out"
  ff -i "$src/$id.mp4" -vf "${pre}fps=$fps,scale=$w:-2:flags=lanczos" \
     -c:v libwebp -quality "$q" -compression_level 4 "$out/%04d.webp"
  echo "$id → $(basename "$out"): $(ls "$out" | wc -l | tr -d ' ') frames, $(du -sh "$out" | cut -f1)"
}

for id in "${landscape[@]}"; do
  selected "$id" || continue
  pre=""; [ "$id" = "drone-ascent" ] && pre="reverse,"   # stored so frame 1 is the high aerial
  [ -d "$seq/$id/d" ] && [ -z "${FORCE:-}" ] || frames "$id" "$pre" 1280 12 76 "$seq/$id/d"
  frames "$id" "$pre" 960 6 70 "$seq/$id/m"
done

if selected hero-vertical; then
  frames hero-vertical "" 720 12 74 "$seq/hero-vertical/m"
fi

if selected lamp-macro; then
  mkdir -p "$root/public/media/loops"
  ff -i "$src/lamp-macro.mp4" -filter_complex "[0]split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,scale=1280:-2,format=yuv420p" \
     -c:v libx264 -preset slow -crf 27 -movflags +faststart -an "$root/public/media/loops/lamp-macro.mp4"
  ff -i "$src/lamp-macro.mp4" -frames:v 1 -vf "scale=1280:-2" -c:v libwebp -quality 78 "$root/public/media/loops/lamp-macro.webp"
  echo "lamp-macro loop: $(du -h "$root/public/media/loops/lamp-macro.mp4" | cut -f1)"
fi

if selected stills; then
  mkdir -p "$root/public/media/stills"
  for f in "$root/media-src/stills"/*.jpg; do
    n="$(basename "$f" .jpg)"
    case "$n" in room-*) continue ;; esac   # the retired concept rooms
    for w in 1280 640; do ff -i "$f" -vf "scale=$w:-2:flags=lanczos" -c:v libwebp -quality 78 "$root/public/media/stills/$n-$w.webp"; done
  done
  ff -i "$root/media-src/stills/night.jpg" -vf "scale=1920:-2:flags=lanczos" -c:v libwebp -quality 78 "$root/public/media/stills/night-1920.webp"
  echo "stills: $(ls "$root/public/media/stills" | wc -l | tr -d ' ') files, $(du -sh "$root/public/media/stills" | cut -f1)"
fi
