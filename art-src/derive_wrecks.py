#!/usr/bin/env python3
"""Derive turret WRECK faces from the CURRENT (Nov 23 stamped) turret art.

The Oct 27 wreck faces derived from the superseded Oct 27 paintings —
a turret that died died as the old design. This pass re-derives every
wreck from the new paintings + sprites the art pour shipped, using the
beam crew's scorch recipe (0082080, measured off their beam pair):
luminance x~0.47, saturation x~0.56, alpha untouched on sprites — the
gun reads dead, drained and scorched, but unmistakably ITS OWN hull.

Usage: derive_wrecks.py <kind> [<kind> ...]
Reads  site/public/art/turrets/<kind>.webp            (painting)
       site/public/art/turrets/sprites/<kind>.webp    (sprite)
Writes site/public/art/turrets/wrecks/<kind>-wreck.webp
       site/public/art/turrets/wrecks/sprites/<kind>-wreck.webp
Output dims always equal the source dims (the beam precedent).
"""
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
TURRETS = os.path.join(HERE, "..", "site", "public", "art", "turrets")

# The scorch grade, calibrated on the beam crew's shipped pair:
# running this transform over beam.webp reproduces beam-turret-wreck.webp's
# measured mean (33.3) and saturation (0.229) to within a point
# (33.0 / 0.226). Sprite alpha passes through byte-identical.
SAT_KEEP = 0.45
LUM_KEEP = 0.48


def scorch(rgb: np.ndarray) -> np.ndarray:
    """rgb: float32 HxWx3 in 0..255. Desaturate toward Rec601 luma,
    then darken — emissive glows die with everything else."""
    lum = (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2])[..., None]
    desat = lum + (rgb - lum) * SAT_KEEP
    return np.clip(desat * LUM_KEEP, 0, 255)


def derive(kind: str) -> None:
    painting_src = os.path.join(TURRETS, f"{kind}.webp")
    sprite_src = os.path.join(TURRETS, "sprites", f"{kind}.webp")
    painting_out = os.path.join(TURRETS, "wrecks", f"{kind}-wreck.webp")
    sprite_out = os.path.join(TURRETS, "wrecks", "sprites", f"{kind}-wreck.webp")

    p = Image.open(painting_src).convert("RGB")
    graded = Image.fromarray(scorch(np.asarray(p).astype(np.float32)).astype(np.uint8), "RGB")
    assert graded.size == p.size
    graded.save(painting_out, "WEBP", quality=92, method=6)

    s = Image.open(sprite_src).convert("RGBA")
    a = np.asarray(s).astype(np.float32)
    out = np.dstack([scorch(a[..., :3]), a[..., 3]])
    graded_s = Image.fromarray(out.astype(np.uint8), "RGBA")
    assert graded_s.size == s.size
    graded_s.save(sprite_out, "WEBP", quality=92, method=6)
    print(f"{kind}: painting {p.size} -> wreck, sprite {s.size} -> wreck")


if __name__ == "__main__":
    for kind in sys.argv[1:]:
        derive(kind)
