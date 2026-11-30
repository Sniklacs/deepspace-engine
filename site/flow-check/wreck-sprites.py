# TURRET WRECKS — production pass (Oct 31 2026).
# 1) Normalizes each wreck painting to the intact set's 512x512.
# 2) Derives each wreck SPRITE (clean-alpha cutout, 320 wide) from its
#    painting with the same luminance-key the intact sprites carry:
#    the paintings sit on pure black, so alpha ramps off max-channel
#    luminance (colored glow stays opaque). Validated against the
#    shipped plasma-lance sprite: derived 320x248 vs shipped 320x252.
# Run: python3 flow-check/wreck-sprites.py   (from site/)
import os
import numpy as np
from PIL import Image

KINDS = ["chaingun", "rocket-turret", "longeye-post", "supply-turret",
         "plasma-lance", "emp-turret", "flak-turret", "thunder-turret",
         "targeting-array", "aegis-interceptor", "radar-tower",
         "graviton-turret", "trebuchet"]
BASE = os.path.join(os.path.dirname(__file__), "..", "public", "art", "turrets")

def derive_sprite(painting_path, out_path, width=320):
    im = Image.open(painting_path).convert("RGB")
    a = np.asarray(im).astype(np.float32)
    lum = a.max(axis=2)
    alpha = np.clip((lum - 10) / 50.0, 0, 1) ** 0.9
    rgba = np.dstack([a, alpha * 255]).astype(np.uint8)
    out = Image.fromarray(rgba, "RGBA")
    bbox = out.getbbox()
    if bbox:
        out = out.crop(bbox)
    h = round(out.height * width / out.width)
    out = out.resize((width, h), Image.LANCZOS)
    out.save(out_path, "WEBP", lossless=True)
    return out.size

for kind in KINDS:
    p = os.path.join(BASE, "wrecks", f"{kind}-wreck.webp")
    im = Image.open(p)
    if im.size != (512, 512):
        im.convert("RGB").resize((512, 512), Image.LANCZOS).save(p, "WEBP", quality=92)
    s = os.path.join(BASE, "wrecks", "sprites", f"{kind}-wreck.webp")
    os.makedirs(os.path.dirname(s), exist_ok=True)
    print(kind, "painting 512x512", "sprite", derive_sprite(p, s))
