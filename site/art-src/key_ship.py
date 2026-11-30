#!/usr/bin/env python3
"""Chroma-key a painted ship elevation (flat #00FF00 ground) into a
tight-cropped RGBA WebP ground sprite — the ship seam's own tool,
rebuilt for the Wave 4 repaint (the original lived outside the repo).

Method: green-dominance soft matte + despill on the fringe, so the
warm amber glows (R >= G) are never eaten and edges carry no green
halo. Usage: key_ship.py <src.png> <out.webp>
"""
import sys
import numpy as np
from PIL import Image


def key(src_path: str, out_path: str) -> None:
    im = Image.open(src_path).convert("RGB")
    a = np.asarray(im).astype(np.float32) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # Green dominance: 0 on the hull, ~1 on the flat green ground.
    dom = g - np.maximum(r, b)
    alpha = 1.0 - np.clip((dom - 0.04) / 0.22, 0.0, 1.0)
    alpha[alpha < 0.06] = 0.0
    # Despill: on any pixel the matte touched, pull green down toward
    # the warmer channels so the fringe carries hull colour, not lawn.
    spill = (dom > 0.02) & (alpha < 0.999)
    warm = np.maximum(r, b)
    g2 = np.where(spill, np.minimum(g, warm + 0.03), g)
    out = np.dstack([r, g2, b, alpha])
    img = Image.fromarray((out * 255).astype(np.uint8), "RGBA")
    bbox = img.getchannel("A").getbbox()
    if bbox is None:
        raise SystemExit("key_ship: nothing survived the key")
    pad = 4
    bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad),
            min(img.width, bbox[2] + pad), min(img.height, bbox[3] + pad))
    img = img.crop(bbox)
    img.save(out_path, "WEBP", quality=92, method=6)
    print(f"{out_path}: {img.size[0]}x{img.size[1]} aspect={img.size[0]/img.size[1]:.2f}")


if __name__ == "__main__":
    key(sys.argv[1], sys.argv[2])
