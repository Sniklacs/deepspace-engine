#!/usr/bin/env python3
"""Chroma-key the per-race Doom Buggy paintings into game sprites.

Same recipe as key_buggy.py (the base buggy's proven key): green ->
alpha by green-dominance, despill, keep the largest connected opaque
component, crop to the alpha bbox, save lossless WebP. The component
labeling rides scipy instead of a hand BFS — same mask, faster.

Usage: python3 key_race_skins.py <race> [<race> ...]
       python3 key_race_skins.py <race>:<angle>[,<angle> ...]  (key only those)
Reads  art-src/raw/{race}-{back,backside,side,frontside,front}.{png,webp}
Writes site/public/art/vehicles/buggy-{race}-{angle}.webp
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "..", "site", "public", "art", "vehicles")
ANGLES = ("back", "backside", "side", "frontside", "front")


def raw_path(race: str, angle: str) -> str:
    for ext in ("png", "webp", "jpg"):
        p = os.path.join(RAW, f"{race}-{angle}.{ext}")
        if os.path.exists(p):
            return p
    raise FileNotFoundError(f"no raw for {race}-{angle}")


def key_one(race: str, angle: str) -> None:
    img = Image.open(raw_path(race, angle)).convert("RGB")
    a = np.asarray(img).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    greenness = g - np.maximum(r, b)
    alpha = np.clip((90 - greenness) * 8, 0, 255).astype(np.uint8)
    alpha[greenness < 8] = 255
    alpha[greenness > 100] = 0
    solid = alpha > 200
    # Largest 4-connected component of the solid mask.
    structure = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]])
    labels, n = ndimage.label(solid, structure=structure)
    if n > 1:
        counts = np.bincount(labels.ravel())
        counts[0] = 0
        solid = labels == int(counts.argmax())
    # Semi-transparent pixels far from the body are painted strays: kill.
    near = ndimage.binary_dilation(solid, iterations=6)
    alpha[(alpha <= 200) & ~near] = 0
    alpha[solid] = 255
    # Despill: clamp green to max(r, b) wherever green dominates.
    out = np.asarray(img).astype(np.int32)
    dom = g > np.maximum(r, b)
    out[..., 1] = np.where(dom, np.maximum(r, b), out[..., 1])
    rgba = np.dstack([out.astype(np.uint8), alpha])
    ys, xs = np.nonzero(alpha > 8)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    pad = 6
    y0 = max(0, y0 - pad); x0 = max(0, x0 - pad)
    y1 = min(rgba.shape[0], y1 + pad + 1); x1 = min(rgba.shape[1], x1 + pad + 1)
    cropped = Image.fromarray(rgba[y0:y1, x0:x1], "RGBA")
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, f"buggy-{race}-{angle}.webp")
    cropped.save(dest, "WEBP", lossless=True)
    opaque = float((alpha > 8).mean())
    print(f"{race}-{angle}: src {img.size} -> sprite {cropped.size}, opaque {opaque:.2%}")


if __name__ == "__main__":
    for token in sys.argv[1:]:
        race, _, only = token.partition(":")
        for angle in (only.split(",") if only else ANGLES):
            key_one(race, angle)
