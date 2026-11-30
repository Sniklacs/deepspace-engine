#!/usr/bin/env python3
"""Re-cut the Draconian battle-board unit sprites from the REWORK bodies.

The battle set (public/art/battle/units/) still wore the pre-rework
design family (black plate, lava cracks, grey scales) for every kind.
The rework bodies (public/art/troops/bodies/draconians/, Warden pipeline
+ the Nov 23 pour) are the approved designs — blue scales, black plate,
ember seams. This pass re-cuts the board sprites FROM those bodies:

  · {kind}-front (race set)  <- body front
  · {kind}-back  (race set)  <- body back, for the kinds whose rework
                                back was actually drawn (warden, bulwark,
                                longeye)
  · {kind}.webp  (shared)    <- body front (BattleLegend +
                                BattleControlsBody read the shared flats)

Placement is the standing board convention measured off the outgoing
sprites: figure fitted to 492 of the 512 canvas height, horizontally
centred, feet at y=504. The Longeye's old canvas was 768x256 because
the old painting was a prone sniper; the rework Longeye stands, so she
takes the standard 512x512 board canvas like every other troop (the
renderer draws by natural aspect — unit-sprites.ts).

NOT re-cut, by design (no rework art exists — named gaps, not filled):
  · every kind's SIDE sprite: no rework side was ever drawn. The old
    side files are REMOVED so the board never shows the old design;
    unit-sprites' fallback chain serves the race front in their place.
  · reaver/thunder BACK sprites: backs not drawn for these two (the
    pour's standing state). Old files removed; the chain serves the
    new front.
  · dropship + turret kinds: machines, no rework art — untouched.
"""
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "..", "site", "public", "art")
BODIES = os.path.join(ART, "troops", "bodies", "draconians")
UNITS = os.path.join(ART, "battle", "units")
RACE = os.path.join(UNITS, "draconians")

CANVAS = 512
FIG_H = 492
FEET_Y = 504

KINDS_FRONT = ["warden", "bulwark", "longeye", "reaver", "thunder"]
KINDS_BACK = ["warden", "bulwark", "longeye"]
REMOVE = [f"{k}-side.webp" for k in KINDS_FRONT] + ["reaver-back.webp", "thunder-back.webp"]


def recut(body_path: str, out_path: str) -> None:
    body = Image.open(body_path).convert("RGBA")
    bbox = body.getchannel("A").getbbox()
    fig = body.crop(bbox)
    scale = FIG_H / fig.height
    fig = fig.resize((round(fig.width * scale), FIG_H), Image.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    x = (CANVAS - fig.width) // 2
    y = FEET_Y - FIG_H
    canvas.alpha_composite(fig, (x, y))
    canvas.save(out_path, "WEBP", quality=92, method=6)
    print(f"{os.path.relpath(out_path, ART)}: {canvas.size} fig {fig.size} @ ({x},{y})")


def main() -> None:
    for kind in KINDS_FRONT:
        recut(os.path.join(BODIES, f"{kind}-front.webp"), os.path.join(RACE, f"{kind}-front.webp"))
        recut(os.path.join(BODIES, f"{kind}-front.webp"), os.path.join(UNITS, f"{kind}.webp"))
    for kind in KINDS_BACK:
        recut(os.path.join(BODIES, f"{kind}-back.webp"), os.path.join(RACE, f"{kind}-back.webp"))
    for name in REMOVE:
        p = os.path.join(RACE, name)
        os.remove(p)
        print(f"removed {os.path.relpath(p, ART)} (no rework source — fallback serves the new front)")


if __name__ == "__main__":
    main()
