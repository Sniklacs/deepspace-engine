// ============================================================================
// VEHICLE HIT POINTS — the one scale (owner rulings, Nov 12 2026).
//
// THE LEDGER: the game's damage has always spoken in designated
// judge units — beachheads.ts's table is the owner's own words:
// God's Eye 250 · Thunder 100 · Trebuchet 75 · Thresher 15/rocket,
// carried in code as 2.50 / 1.00 / 0.75 / 0.15 (a troop's whole hull
// is 1.00). HIT POINTS are that same truth at ×100 — one judge unit
// is 100 points, a troop's whole hull is 100 points — so a number
// means the same thing to a man, a turret, and a machine, and no
// surface ever converts twice.
//
// THE RULED NUMBERS (LAW, the owner's own):
//   · BUGGY = 300 hit points (game/ground/vehicles.ts BUGGY_HP_MAX):
//     a God's Eye direct hit leaves her at 50; the 4th Trebuchet
//     hit / 3rd Thunder hit wrecks her.
//   · SCOUT (the starter command ship) = 500 hit points
//     (game/ground/ship-flight.ts SHIP_HP_MAX): 5 Thunder hits /
//     2 God's Eye hits put her down. A paper bag with eyes.
// Other hull classes (herald/frigate/vanguard/bulwark/fatcat) have
// NO ruled hit points and none are built — the flown command ship
// is the Scout, and raids.ts's abstract soak table is a different
// system's stat, untouched by this ledger.
//
// STORAGE never changed: hull01 fractions ride the save exactly as
// the burn-cascade build left them (game/vehicle-persistence.ts);
// points are a READ (fraction × the ruled max), damage is a DOOR
// (points ÷ the ruled max, in vehicles.ts / ship-flight.ts), and
// the ground judge prices a seated hero's vehicle through the same
// units it prices everything else (ground-fight.ts's exchange).
// ============================================================================

/** Hit points per designated judge unit — the ledger's one scale. */
export const HP_POINTS_PER_JUDGE_UNIT = 100;

/** Judge units → hit points (a Thunder shell: 1.00 → 100). */
export function judgeUnitsToPoints(units: number): number {
  return units * HP_POINTS_PER_JUDGE_UNIT;
}

/** Hit points → judge units (a God's Eye strike: 250 → 2.50). */
export function pointsToJudgeUnits(points: number): number {
  return points / HP_POINTS_PER_JUDGE_UNIT;
}
