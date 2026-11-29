#!/usr/bin/env bash
# Turns the MAGI-2 clips in public/media/film/ into scroll sequences and posters.
# Usage: scripts/process-footage.sh <clip-id> [--reverse]
#   e.g. scripts/process-footage.sh drone-ascent --reverse
# Writes:
#   public/media/seq/<id>/1920/0001.webp ...  (desktop, 12fps)
#   public/media/seq/<id>/1280/0001.webp ...  (smaller screens)
#   public/media/film/<id>-first.jpg and <id>-last.jpg  (posters)
set -euo pipefail

id="$1"
reverse="${2:-}"
root="$(cd "$(dirname "$0")/.." && pwd)"
src="$root/public/media/film/$id.mp4"
out="$root/public/media/seq/$id"

[ -f "$src" ] || { echo "missing $src" >&2; exit 1; }

vf_base="fps=12"
[ "$reverse" = "--reverse" ] && vf_base="reverse,fps=12"

for w in 1920 1280; do
  mkdir -p "$out/$w"
  rm -f "$out/$w"/*.webp
  ffmpeg -hide_banner -loglevel error -i "$src" \
    -vf "$vf_base,scale=$w:-2:flags=lanczos" \
    -c:v libwebp -quality 78 -compression_level 4 \
    "$out/$w/%04d.webp"
done

ffmpeg -hide_banner -loglevel error -y -i "$src" -vf "select=eq(n\,0)" -frames:v 1 -q:v 2 "$root/public/media/film/$id-first.jpg"
ffmpeg -hide_banner -loglevel error -y -sseof -0.1 -i "$src" -frames:v 1 -q:v 2 "$root/public/media/film/$id-last.jpg"

echo "$id: $(ls "$out/1920" | wc -l | tr -d ' ') frames"
