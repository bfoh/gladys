#!/usr/bin/env bash
# Builds everything the site serves from the MAGI-2 source clips in media-src/film/.
#
#   public/media/seq/<id>/d/####.webp   desktop, tablet and sideways-phone scroll frames, 1280 wide, 12fps
#   public/media/seq/<id>/m/####.webp   upright-phone scroll frames: cropped to what an upright
#                                       screen shows, sized for it, and two to three times as many
#                                       frames as before, so the film moves with the finger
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
# hero-descent (Kling, 2026-12-06) replaced drone-ascent and hero-vertical as the hero: one clip
# that starts on the high aerial view and ends on the lodge's photograph.
landscape=(hero-descent gate-opens day-to-night)

# The light. The lodge was photographed under cloud, and the client asked for sunshine (2026-12-14): the sky
# gets its blue back, the clouds their white, the walls warmth, and sunlight falls in from the top right.
# Nothing in the picture is moved or painted over.
sun="eq=gamma=1.13:contrast=1.09:saturation=1.28,selectivecolor=blues=0.3 0.06 -0.35 0:cyans=0.25 0.04 -0.3 0:yellows=-0.02 0 0.06 0:whites=-0.03 0 0.02 0,colorbalance=rs=-0.01:bs=0.03:rm=0.035:gm=0.012:bm=-0.03:rh=0.02:bh=-0.012,curves=master='0/0 0.22/0.235 0.6/0.675 1/1'"
ray="exp(-pow(1.9*hypot(X-W*0.92,Y+H*0.06)/(0.8*W),1.35))"
core="exp(-pow(9*hypot(X-W*0.92,Y+H*0.06)/(0.8*W),1.6))"
glow="color=black:s=320x180:d=0.04:r=25,format=gbrp,geq=r='min(255,127*$ray+102*$core)':g='min(255,107*$ray+98*$core)':b='min(255,69*$ray+86*$core)'"
# The evening clip ends on the pink sky with the lamps lit, at 6.2 s, before the night.
evening=6.2
grade() { # clip → a filtergraph from [0] to [lit], at 1920x1080
  local light="[0]split[was][in];[in]$sun,format=gbrp[a];$glow,scale=1920:1080:flags=bicubic,format=gbrp,loop=-1:1[b];[a][b]blend=all_mode=screen:shortest=1"
  if [ "$1" = day-to-night ]; then
    # The clip brings its own golden hour: the daylight grade hands over to it.
    echo "$light,format=gbrp[d];[was]eq=gamma=1.1:saturation=1.06,format=gbrp[e];[d][e]blend=all_expr='A*(1-clip((T-0.4)/2,0,1))+B*clip((T-0.4)/2,0,1)',trim=0:$evening[lit]"
  else echo "$light[lit];[was]nullsink"; fi
}
want=("$@")
selected() { [ ${#want[@]} -eq 0 ] && return 0; local x; for x in "${want[@]}"; do [ "$x" = "$1" ] && return 0; done; return 1; }

frames() { # id vf width fps quality outdir
  local id="$1" pre="$2" w="$3" fps="$4" q="$5" out="$6"
  rm -rf "$out"; mkdir -p "$out"
  ff -i "$src/$id.mp4" -filter_complex "$(grade "$id");[lit]${pre}fps=$fps,scale=$w:-2:flags=lanczos" \
     -c:v libwebp -quality "$q" -compression_level 4 "$out/%04d.webp"
  echo "$id → $(basename "$out"): $(ls "$out" | wc -l | tr -d ' ') frames, $(du -sh "$out" | cut -f1)"
}

# Upright phones. A 16:9 frame on an upright screen shows only its middle third, enlarged almost
# twice; these sets keep just that part (a 3:4 crop, or 4:3 for the evening's window) at the size
# the screen draws it. Each frame is about half the bytes, so the sets carry more frames instead:
# about one new picture every 10px of scroll, where 6fps gave one every 25 to 35px.
#   id  crop  size  fps  quality
phone_sets=(
  "hero-descent 810:1080:441:0 540:720 12 62"
  "day-to-night 1440:1080 608:456 25 62"
)
phone() { # id crop size fps quality
  local id="$1" crop="$2" size="$3" fps="$4" q="$5" out="$seq/$1/m"
  rm -rf "$out"; mkdir -p "$out"
  ff -i "$src/$id.mp4" -filter_complex "$(grade "$id");[lit]fps=$fps,crop=$crop,scale=$size:flags=lanczos" \
     -c:v libwebp -quality "$q" -compression_level 4 "$out/%04d.webp"
  echo "$id → m: $(ls "$out" | wc -l | tr -d ' ') frames, $(du -sh "$out" | cut -f1)"
}

for id in "${landscape[@]}"; do
  selected "$id" || continue
  # The arrival clip has a dark line down each side; the light page would show it.
  pre=""; [ "$id" = hero-descent ] && pre="crop=1904:1071:8:4,"
  [ -d "$seq/$id/d" ] && [ -z "${FORCE:-}" ] || frames "$id" "$pre" 1280 "$([ "$id" = day-to-night ] && echo 12.5 || echo 12)" 76 "$seq/$id/d"
done
# gate-opens has no phone set: the gate is desktop-only.
for spec in "${phone_sets[@]}"; do
  set -- $spec
  selected "$1" && phone "$@"
done

if selected stills; then
  mkdir -p "$root/public/media/stills"
  # Two stills from the films as graded here: the lodge in sun, and the last of the evening. (The rooms'
  # stills come from prepare-interior.mjs.)
  still() { ff -ss "$2" -i "$src/$1.mp4" -filter_complex "$(grade "$1" | sed 's/T-0\.4/T+9/g');[lit]crop=1904:1071:8:4,scale=1920:1080:flags=lanczos" -frames:v 1 -q:v 2 "$root/media-src/stills/$3.jpg"; }
  still hero-descent 9.95 sunny
  still day-to-night 6.16 sunset
  for n in sunny sunset; do
    for w in 1920 1280 640; do ff -i "$root/media-src/stills/$n.jpg" -vf "scale=$w:-2:flags=lanczos" -c:v libwebp -quality 78 "$root/public/media/stills/$n-$w.webp"; done
  done
  echo "stills: $(ls "$root/public/media/stills" | wc -l | tr -d ' ') files, $(du -sh "$root/public/media/stills" | cut -f1)"
fi
