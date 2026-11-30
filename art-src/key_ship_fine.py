#!/usr/bin/env python3
"""Chroma-key the Scout command ship's FINE turn angles (the 22.5-degree
half-steps that double her rotation set) into game sprites.

Same recipe as key_race_skins.py (the proven key): green -> alpha by
green-dominance, despill, keep the largest connected opaque component,
kill distant semi-transparent strays, crop to the alpha bbox, save
lossless WebP. key_ship.py (the original ship keyer) hardcodes a dead
worktree's paths, so the fine angles key here instead — same math.

Reads  art-src/raw/ship-scout-{backquarter,backsidequarter,sidequarter,frontsidequarter}.webp
Writes site/public/art/vehicles/ship-scout-{angle}.webp
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "..", "site", "public", "art", "vehicles")
ANGLES = ("backquarter", "backsidequarter", "sidequarter", "frontsidequarter")


def key_one(angle: str) -> None:
    img = Image.open(os.path.join(RAW, f"ship-scout-{angle}.webp")).convert("RGB")
    a = np.asarray(img).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    greenness = g - np.maximum(r, b)
    alpha = np.clip((90 - greenness) * 8, 0, 255).astype(np.uint8)
    alpha[greenness < 8] = 255
    alpha[greenness > 100] = 0
    solid = alpha > 200
    structure = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]])
    labels, n = ndimage.label(solid, structure=structure)
    if n > 1:
        counts = np.bincount(labels.ravel())
        counts[0] = 0
        solid = labels == int(counts.argmax())
    near = ndimage.binary_dilation(solid, iterations=6)
    alpha[(alpha <= 200) & ~near] = 0
    alpha[solid] = 255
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
    dest = os.path.join(OUT, f"ship-scout-{angle}.webp")
    cropped.save(dest, "WEBP", lossless=True)
    opaque = float((alpha > 8).mean())
    print(f"ship-scout-{angle}: src {img.size} -> sprite {cropped.size}, opaque {opaque:.2%}")


if __name__ == "__main__":
    for angle in ANGLES:
        key_one(angle)
