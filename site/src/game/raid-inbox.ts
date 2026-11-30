// RAID INBOX — the defender-side filing of cross-server raid messages
// (owner 2026-10-03; extracted from vercel-entry 2026-11-03).
//
// Two messages arrive from an attacker's server:
//   1. raid-incoming — a raid has launched against one of our colonies.
//   2. raid-result   — the battle resolved; loot + report land here.
//
// The HTTP receivers in vercel-entry.ts authenticate (shared secret, fail
// closed) and then call these functions. The delivery layer (raid-delivery)
// ALSO calls them directly when the target colony lives on THIS world —
// a same-world raid files locally, with no HTTP round-trip and no
// dependence on the shared secret (owner 2026-11-03).

import { loadAllSaves, saveAccountSaves } from "./store";
import { checkRaidAlarm, colonyNodeId } from "./satellites";
import { allianceOf } from "./war/alliances";
import { sendMail } from "./mailbox";
import { mailReportFromRaidResult } from "./battle-report-mail";
import type { IncomingRaidPayload, RaidResultPayload } from "./raid-protocol";
import { fileShipJumpArrival, type ShipJumpPayload } from "./ship-jump";

/**
 * File an incoming raid alert into the defender's save.
 * NOTE (owner 2026-10-03): NO mailbox warning. Detection is satellite-only —
 * if the defender has no satellite covering the arrival node, they get
 * nothing. Satellites check worldMap.incomingRaids and raise the alarm.
 */
export async function fileIncomingRaid(
  raid: IncomingRaidPayload,
): Promise<{ delivered: boolean }> {
  const all = await loadAllSaves();
  let delivered = false;
  // Collect saves we touch so the alliance broadcast persists.
  const touched = new Map<string, any>();
  for (const { accountId, saves } of all) {
    for (const [gameId, st] of Object.entries(saves.games || {})) {
      const state = st as any;
      if (state.gameId !== raid.targetColonyId && gameId !== raid.targetColonyId) continue;
      // Found the defender. File the incoming raid alert.
      if (!state.worldMap) state.worldMap = { incomingRaids: [] };
      if (!Array.isArray(state.worldMap.incomingRaids)) state.worldMap.incomingRaids = [];
      // Dedupe by raidId.
      if (!state.worldMap.incomingRaids.some((r: any) => r.raidId === raid.raidId)) {
        state.worldMap.incomingRaids.push({
          raidId: raid.raidId,
          attackerWorldId: raid.attackerWorldId,
          attackerWorldName: raid.attackerWorldName || raid.attackerWorldId,
          attackerNames: raid.attackerNames || [],
          targetColonyId: raid.targetColonyId,
          targetOwnerName: raid.targetOwnerName || "",
          shipCount: raid.shipCount || 0,
          shipClasses: Array.isArray(raid.shipClasses) ? raid.shipClasses : [],
          troopCount: raid.troopCount || 0,
          landsAt: raid.landsAt,
          launchedAt: raid.launchedAt,
          seen: false,
        });
      }
      // NO mailbox warning (owner 2026-10-03). Detection is satellite-only.
      // Satellite klaxon: if the defender's node satellite (stage >= 1)
      // sees the raid, fire the alarm on the defender's state AND every
      // alliance member's state. Blind (stage 0) = nothing.
      colonyNodeId(state);
      const rec = state.worldMap.incomingRaids.find((r: any) => r.raidId === raid.raidId);
      const alarm = rec ? checkRaidAlarm(state, rec, Date.now()) : null;
      if (alarm) {
        state.raidAlarm = alarm;
        rec.alarmFired = true;
        // Alliance-wide: the whole war band hears the klaxon.
        const alliance = allianceOf(state, raid.targetColonyId);
        const memberIds = new Set((alliance?.members ?? []).map((m: any) => m.colonyId));
        memberIds.delete(raid.targetColonyId);
        if (memberIds.size > 0) {
          for (const { accountId: aid2, saves: saves2 } of all) {
            for (const [gid2, st2] of Object.entries(saves2.games || {})) {
              const ms = st2 as any;
              const cid = ms.gameId || gid2;
              if (!memberIds.has(cid)) continue;
              if (!ms.raidAlarm) {
                ms.raidAlarm = JSON.parse(JSON.stringify(alarm));
              }
              // Mark their copy of the raid alarmed too (if they hold one).
              const mrec = ms.worldMap?.incomingRaids?.find((r: any) => r.raidId === raid.raidId);
              if (mrec) mrec.alarmFired = true;
              if (!touched.has(aid2)) touched.set(aid2, saves2);
              memberIds.delete(cid);
            }
            if (memberIds.size === 0) break;
          }
        }
      }
      await saveAccountSaves(accountId, saves);
      delivered = true;
      break;
    }
    if (delivered) break;
  }
  for (const [aid, saves] of touched) await saveAccountSaves(aid, saves);
  return { delivered };
}

/**
 * File a battle result into the defender's save: resolve the alert, stand
 * down the klaxon (defender + allies), deduct what was looted, and send
 * the mailbox battle report.
 */
export async function fileRaidResult(
  result: RaidResultPayload,
): Promise<{ delivered: boolean }> {
  const all = await loadAllSaves();
  let delivered = false;
  for (const { accountId, saves } of all) {
    for (const [gameId, st] of Object.entries(saves.games || {})) {
      const state = st as any;
      if (state.gameId !== result.targetColonyId && gameId !== result.targetColonyId) continue;
      // Mark the incoming alert as resolved.
      if (Array.isArray(state.worldMap?.incomingRaids)) {
        const alert = state.worldMap.incomingRaids.find((r: any) => r.raidId === result.raidId);
        if (alert) {
          alert.resolved = true;
          alert.won = result.won;
          alert.lootTaken = result.lootTaken;
        }
      }
      // The fight is over — stand down the klaxon (defender + allies).
      if (state.raidAlarm?.raidId === result.raidId) state.raidAlarm = null;
      const alliance2 = allianceOf(state, result.targetColonyId);
      const allyIds = new Set((alliance2?.members ?? []).map((m: any) => m.colonyId));
      allyIds.delete(result.targetColonyId);
      const touched2 = new Map<string, any>();
      if (allyIds.size > 0) {
        for (const { accountId: aid3, saves: saves3 } of all) {
          for (const [gid3, st3] of Object.entries(saves3.games || {})) {
            const ms3 = st3 as any;
            const cid3 = ms3.gameId || gid3;
            if (!allyIds.has(cid3)) continue;
            if (ms3.raidAlarm?.raidId === result.raidId) ms3.raidAlarm = null;
            const ar3 = ms3.worldMap?.incomingRaids?.find((r: any) => r.raidId === result.raidId);
            if (ar3) ar3.resolved = true;
            if (!touched2.has(aid3)) touched2.set(aid3, saves3);
            allyIds.delete(cid3);
          }
          if (allyIds.size === 0) break;
        }
        for (const [aid, sv] of touched2) await saveAccountSaves(aid, sv);
      }
      // Apply resource losses (what was looted).
      const loot = result.lootTaken || {};
      if (state.resources) {
        state.resources.supplies = Math.max(0, (state.resources.supplies || 0) - (loot.supplies || 0));
        state.resources.embers = Math.max(0, (state.resources.embers || 0) - (loot.embers || 0));
        state.resources.gas = Math.max(0, (state.resources.gas || 0) - (loot.fuel || 0));
      }
      // Mailbox battle report.
      const names = (result.attackerNames || []).join(", ") || "raiders";
      const outcome = result.won
        ? `They broke through and looted your stores.`
        : `Your defenses held — they were repelled.`;
      sendMail(state, {
        from: "system",
        subject: `⚔️ Raid ${result.won ? "lost" : "repelled"}: ${names}`,
        body: `${outcome} Your losses: ~${result.defenderLosses || 0} troops. Loot taken: ${loot.supplies || 0} supplies, ${loot.embers || 0} embers.`,
        category: "battle",
        sentAt: Date.now(),
        // The Bulge face's structured report, from the payload's own
        // facts (names, losses, loot — the payload carries no troop
        // counts or power, so no pentagon is drawn for raid mail).
        report: mailReportFromRaidResult(result),
      });
      await saveAccountSaves(accountId, saves);
      delivered = true;
      break;
    }
    if (delivered) break;
  }
  return { delivered };
}

/**
 * File a PILOTED SHIP JUMP into the berth colony's save (space
 * follow-ons F3, Nov 9 2026). The berth law: the colony named by
 * berthColonyId must exist on this world AND belong to the pilot's
 * own account — account ids are normalized usernames, and the
 * payload's pilotAccountName carries the sender's account id, so
 * the match is exact. Anything else is a clean refusal
 * (delivered:false with the reason), never a partial filing. A
 * re-delivered jump files once (fileShipJumpArrival dedupes) and
 * still answers delivered — the wire is idempotent.
 */
export async function fileShipJump(
  jump: ShipJumpPayload,
): Promise<{ delivered: boolean; error?: string }> {
  const all = await loadAllSaves();
  for (const { accountId, saves } of all) {
    for (const [gameId, st] of Object.entries(saves.games || {})) {
      const state = st as any;
      if (state.gameId !== jump.berthColonyId && gameId !== jump.berthColonyId) continue;
      if (accountId !== jump.pilotAccountName) {
        return { delivered: false, error: "not_your_colony" };
      }
      if (!state.worldMap) state.worldMap = {};
      fileShipJumpArrival(state, jump);
      sendMail(state, {
        from: "system",
        fromName: "The Berth",
        subject: `🛸 ${jump.ship.name} is inbound from ${jump.originWorldName}`,
        body:
          `${jump.pilot.name} is flying ${jump.ship.name} (${jump.ship.shipClass}) here from your colony on ${jump.originWorldName}. ` +
          `She berths at this colony when her flight lands — the belt stand lists her with a jump-home door.`,
        category: "alert",
        sentAt: Date.now(),
      });
      await saveAccountSaves(accountId, saves);
      return { delivered: true };
    }
  }
  return { delivered: false, error: "no_berth" };
}
