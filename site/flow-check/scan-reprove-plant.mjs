// scan-reprove-plant — mid-drive wreck planting (module layer,
// stated): the drive reads the ship's LIVE belt/pocket centre off
// the scan probe, then plants a fresh wreck a fixed offset from
// that stand through the game's own builders + transact — the
// only honest way to place a belt-frame wreck inside range of an
// arrival stand whose rim-crossing point cannot be known ahead.
//   bun flow-check/scan-reprove-plant.mjs <frame:belt|pocket> <x> <z> <beltIndex|->
import { writeFileSync } from "node:fs";

const SITE = new URL("..", import.meta.url).pathname;
const { transactWorldWrecks } = await import(`${SITE}src/game/store.ts`);
const { buildWreck } = await import(`${SITE}src/game/salvage.ts`);

const [frame, xs, zs, beltIdx] = process.argv.slice(2);
const x = Number(xs), z = Number(zs);
const beltIndex = beltIdx === "-" || beltIdx === undefined ? null : Number(beltIdx);
const now = Date.now();
const stamp = `${frame}-${Math.round(x)}-${Math.round(z)}`;

let wreck = null;
for (let i = 0; i < 50 && !wreck; i++) {
  const candidate = buildWreck(
    `wreck-scan-live-${stamp}-${i}`,
    {
      shipName: "Meridian Fall",
      cls: "frigate",
      chorus: false,
      mass: 120,
      gunKind: "chaingun",
      tier: 2,
      toolKind: "mining",
      rack: [
        { type: "resource", id: "supplies", qty: 5 },
        { type: "pack", id: "chaingun", qty: 1 },
      ],
      modifierLines: [["mod-hot-load"]],
      holdEmbers: 12,
      holdAlloys: 0,
    },
    { frame, beltIndex, x, z, ownerId: "another-colony" },
    now,
  );
  if (candidate.items.length >= 3) wreck = candidate;
}
if (!wreck) { console.log(JSON.stringify({ ok: false, why: "no manifest-worthy roll in 50" })); process.exit(1); }
await transactWorldWrecks((file) => {
  file.wrecks = file.wrecks.filter((w) => w.id !== wreck.id);
  file.wrecks.push(wreck);
});
writeFileSync(`${SITE}flow-check/.scan-reprove-planted.json`, JSON.stringify({ wreckId: wreck.id, frame, beltIndex, x, z, items: wreck.items.length }));
console.log(JSON.stringify({ ok: true, wreckId: wreck.id, frame, beltIndex, x, z, items: wreck.items.length }));
