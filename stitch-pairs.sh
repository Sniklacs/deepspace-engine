#!/usr/bin/env bash
# Stitch OLD|NEW side-by-side pairs from the engine-compare drive shots.
# Both frames are cropped to the ground canvas's own box (recorded in
# scene-<tag>.json, CSS px — scaled here by the screenshot's own
# device ratio) so the pair compares scene with scene at the same
# size and place. Full frames stay in the shots dir.
# Usage: bash stitch-pairs.sh [shots-dir] [out-dir]
set -euo pipefail
SHOTS="${1:-$HOME/workspace/engine-wt/site/flow-check/shots-engine-compare}"
OUT="${2:-$HOME/workspace/engine-wt/engine-shots}"
mkdir -p "$OUT"
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
for tag in 390 720; do
  OLD="$SHOTS/old-$tag.png"
  NEW="$SHOTS/new-$tag.png"
  SCENE="$SHOTS/scene-$tag.json"
  [ -f "$OLD" ] && [ -f "$NEW" ] && [ -f "$SCENE" ] || { echo "missing shots for $tag"; continue; }
  read -r CX CY CW CH <<< "$(node -e "
    const s = JSON.parse(require('fs').readFileSync('$SCENE', 'utf8'));
    const { execFileSync } = require('child_process');
    const imgW = Number(execFileSync('ffprobe', ['-v','error','-select_streams','v:0','-show_entries','stream=width','-of','csv=p=0','$OLD']).toString().trim());
    const r = s.canvasRect;
    const sc = imgW / $tag; // screenshot px per CSS px (viewport width = tag)
    console.log(Math.round(r.left * sc), Math.round(r.top * sc), Math.round(r.width * sc), Math.round(r.height * sc));
  ")"
  FS=$(( CW / 20 ))
  ffmpeg -y -v error -i "$OLD" -i "$NEW" -filter_complex "\
[0:v]crop=$CW:$CH:$CX:$CY,drawtext=fontfile=$FONT:text='OLD — software renderer (today)':fontsize=$FS:fontcolor=white:borderw=2:bordercolor=black:x=14:y=14[lo];\
[1:v]crop=$CW:$CH:$CX:$CY,drawtext=fontfile=$FONT:text='NEW — PixiJS / WebGL (GPU)':fontsize=$FS:fontcolor=white:borderw=2:bordercolor=black:x=14:y=14[ln];\
[lo][ln]hstack=inputs=2[out]" -map "[out]" "$OUT/pair-$tag.png"
  echo "stitched $OUT/pair-$tag.png (crop ${CW}x${CH}+${CX}+${CY})"
done
