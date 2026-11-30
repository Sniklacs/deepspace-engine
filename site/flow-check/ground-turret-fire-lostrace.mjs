// OFFLINE LOS TRACE (ground-turret-fire crew) — build the REAL scene
// from the drive's seeded save and ask losClear which box blocks the
// chaingun's lanes to the diagnostic run's member positions.
import { readFileSync } from "node:fs";

const SITE = "/home/hatch/workspace/ground-turret-fire-wt/site/";
const { buildGroundScene } = await import(`${SITE}src/game/ground/ground-model.ts`);
const { losClear } = await import(`${SITE}src/game/ground/ground-fight.ts`);

const saves = JSON.parse(readFileSync("/home/hatch/workspace/ground-turret-fire-drive/world/data/saves/gtfcrew.json", "utf-8"));
const st = saves.games[saves.activeGameId];
const bh = st.beachheads[0];
const scene = buildGroundScene(bh, "gtfcrew");
console.log(`boxes: ${scene.boxes.length}`);
const turrets = scene.boxes.filter((b) => b.kind === "turret");
for (const t of turrets) console.log(`turret ${t.id} kit=${t.kitKind} at (${t.cx}, ${t.cz}) hw=${t.hw} hd=${t.hd} h=${t.height} bunker=${t.bunkerId}`);
const cg = turrets.find((t) => t.kitKind === "chaingun");
const pl = turrets.find((t) => t.kitKind === "plasma-lance");
const members = [
  [-28.9, 54.5], [-75.4, -3.2], [-66.6, 4.2], [-17.2, 35.6], [21.8, 52.4],
];
const losBoxesFor = (g) => scene.boxes.filter((b) => !(Math.abs(g.cx - b.cx) <= b.hw && Math.abs(g.cz - b.cz) <= b.hd));
for (const [label, g] of [["chaingun", cg], ["plasma", pl]]) {
  for (const [mx, mz] of members) {
    const boxes = losBoxesFor(g);
    const clear = losClear(g.cx, g.cz, mx, mz, boxes);
    let blocker = "";
    if (!clear) {
      for (const b of boxes) {
        if (b.height < 2.0) continue;
        const without = boxes.filter((x) => x !== b);
        if (losClear(g.cx, g.cz, mx, mz, without)) { blocker = `BLOCKED BY ${b.id} kind=${b.kind} kit=${b.kitKind ?? "-"} at (${b.cx}, ${b.cz}) hw=${b.hw} hd=${b.hd} h=${b.height} top=${b.topId ?? "-"}`; break; }
      }
      if (!blocker) blocker = "blocked by a COMBINATION (no single removal clears)";
    }
    console.log(`${label} -> (${mx},${mz}): ${clear ? "CLEAR" : blocker}`);
  }
}
