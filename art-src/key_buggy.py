#!/usr/bin/env python3
"""Chroma-key the Doom Buggy paintings: green -> alpha, despill, keep the
largest connected opaque component (drops the painted ground line in the
side view), crop to the alpha bbox, save WebP sprites."""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

# Paths ride the script's own home (the original hardcoded a doom-buggy-wt
# worktree that no longer hosts the build — keying there would silently
# sprite the wrong tree).
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = HERE
OUT = os.path.join(HERE, "..", "site", "public", "art", "vehicles")


def largest_component(mask: np.ndarray) -> np.ndarray:
    """Keep only the largest 4-connected True component of mask."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    best = None
    best_size = 0
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if seen[y0, x0]:
            continue
        comp = []
        q = deque([(y0, x0)])
        seen[y0, x0] = True
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if len(comp) > best_size:
            best_size = len(comp)
            best = comp
    out = np.zeros_like(mask)
    if best:
        for y, x in best:
            out[y, x] = True
    return out


def key_one(name: str) -> None:
    img = Image.open(f"{SRC}/buggy-{name}-raw.png").convert("RGB")
    a = np.asarray(img).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # Green dominance: pure key color is (0,255,0)-ish; vehicle greens are
    # olive/desaturated, so require strong saturation dominance.
    greenness = g - np.maximum(r, b)
    alpha = np.clip((90 - greenness) * 8, 0, 255).astype(np.uint8)
    # Solid inside, solid outside.
    alpha[greenness < 8] = 255
    alpha[greenness > 100] = 0
    solid = alpha > 200
    solid = largest_component(solid)
    alpha[~solid & (alpha <= 200)] = np.minimum(alpha[~solid & (alpha <= 200)], alpha[~solid & (alpha <= 200)])
    # Any semi pixel not connected to the body and not near-solid: kill it
    # (stray painted line remnants live far from the body component).
    near = np.zeros_like(solid)
    # dilate the solid mask by 6 px to keep edge fringe attached to the body
    from scipy.ndimage import binary_dilation  # type: ignore
    near = binary_dilation(solid, iterations=6)
    alpha[(alpha <= 200) & ~near] = 0
    alpha[solid] = 255
    # Despill: clamp green to the max of r,b where green dominates.
    out = np.asarray(img).astype(np.int32)
    dom = g > np.maximum(r, b)
    out[..., 1] = np.where(dom, np.maximum(r, b), out[..., 1])
    rgba = np.dstack([out.astype(np.uint8), alpha])
    ys, xs = np.nonzero(alpha > 8)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    pad = 6
    y0 = max(0, y0 - pad); x0 = max(0, x0 - pad)
    y1 = min(rgba.shape[0], y1 + pad); x1 = min(rgba.shape[1], x1 + pad)
    cropped = Image.fromarray(rgba[y0:y1, x0:x1], "RGBA")
    cropped.save(f"{OUT}/buggy-{name}.webp", "WEBP", lossless=True)
    opaque = float((alpha > 8).mean())
    print(f"{name}: src {img.size} -> sprite {cropped.size}, opaque {opaque:.2%}")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for n in sys.argv[1:] or ("back", "backside", "side", "frontside", "front"):
        key_one(n)
    ref = Image.open(os.path.join(HERE, "..", "site", "public", "art", "heroes", "bodies", "hero-ohya-body.webp"))
    print("hero body ref size:", ref.size, ref.mode)
