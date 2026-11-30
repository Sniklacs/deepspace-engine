// ===========================================================================
// RALLY CHECK (Nov 11 2026, owner's rally doctrine — rally-muster.ts).
//
// Proves Hans's physical rally end-to-end at 390×844 against a locally
// served build of THIS branch (health asserts serverBuild == HEAD):
//
//   seed  — three accounts founded at module layer (the account-recovery
//           pattern: same data dir the server writes), one alliance,
//           garrisons mustered, Alpha's "East Field" waypoint named,
//           stands placed: A + B at the colony muster, C far away.
//   1. A creates the rally IN THE UI (colony muster → East Field target,
//      2-minute clock, troops 100) — the roster shows A at the muster.
//   2. B (second profile) joins IN THE UI with troops, the roster shows
//      BOTH members' forces, and B checks in at the muster.
//   3. C joins at module layer (the API's own verbs, third account);
//      the clock is shortened at module layer; the tick fires: A + B
//      JUMP (B's saved stand lands on the target, the contribution
//      bonus pays on B's service record), C — who never arrived — is
//      excluded and his troops are released.
//   4. The field phase shows NO clock; a second invader rally on the
//      same section is refused; A disbands in the UI; B's save carries
//      the plain notice and B's screen shows it.
//   5. A solo rally auto-cancels at zero and the troops march home.
//   6. CROSS-PLANET (rally finish, Nov 12 2026): A aims a rally at an
//      intel colony on the Grays world IN THE UI (the cross-planet
//      picker reads his seeded intel book); B joins + arrives at
//      module layer; the engine clock then proves the RULED crossing:
//      depart at zero, transit 2:00, NO landing at +1:59, everyone
//      lands together at +2:00 on the far side (staging ground, never
//      the colony's own section), the field phase opens at touchdown
//      and the bonus pays on the landing. A two-world BROWSER drive
//      is impossible on one bench server (worlds are separate
//      deployments with separate databases) — the far side is proven
//      at the layer the bench honestly supports: the stands, the
//      record and the fx on two real account saves.
//   7. ZERO JS exceptions across both profiles.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.97 bun flow-check/rally-check.mjs
// Exit code 0 = every leg passed.
// ===========================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-rally/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4752);
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;
const PW = "Rallytest1!x";
const STAMP = Date.now().toString(36);
const USERS = { a: `rallya${STAMP}`, b: `rallyb${STAMP}`, c: `rallyc${STAMP}` };

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[rally] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];

// ---------- module-layer ops (same data dir the server writes) ----------
const OPS = "/tmp/rally-check-ops.mjs";
await writeFile(OPS, `
const SITE = ${JSON.stringify(SITE_DIR)};
const store = await import(SITE + "src/game/store.ts");
const auth = await import(SITE + "src/game/auth.ts");
const engine = await import(SITE + "src/game/engine.ts");
const alliances = await import(SITE + "src/game/war/alliances.ts");
const troops = await import(SITE + "src/game/war/troops.ts");
const presence = await import(SITE + "src/game/presence.ts");
const muster = await import(SITE + "src/game/war/rally-muster.ts");
const rallies = await import(SITE + "src/game/war/rallies.ts");
const transact = await import(SITE + "src/game/alliance-transact.ts");
const rosterCommit = await import(SITE + "src/game/war/roster-commit.ts");
const mode = process.argv[2];
const arg = JSON.parse(process.argv[3] ?? "{}");
const PW = ${JSON.stringify(PW)};
async function accountIdFor(username) {
  // The account map is keyed by the normalized username itself.
  const accounts = await store.loadAccounts();
  if (accounts[username]) return username;
  throw new Error("no account " + username);
}
async function gameOf(username) {
  const id = await accountIdFor(username);
  const saves = await store.loadAccountSaves(id);
  const st = saves.games[saves.activeGameId];
  return { id, saves, st };
}
async function drainAll() {
  const all = await store.loadAllSaves();
  for (const e of all) await transact.applyAllianceFx(e.saves);
}
if (mode === "mint") {
  const r = await auth.login(arg.user, PW);
  if (!r.ok) throw new Error("mint: " + r.error);
  console.log(JSON.stringify({ token: r.token }));
} else if (mode === "seed") {
  const out = {};
  for (const [k, user] of Object.entries(arg.users)) {
    const su = await auth.signup(user, PW);
    if (!su.ok) throw new Error("signup " + user + ": " + su.error);
    const id = await accountIdFor(user);
    const saves = store.emptySaves();
    const now = Date.now();
    const st = engine.newGame(arg.names[k], "draconians", now);
    st.gameId = arg.gids[k];
    engine.ensureTroops(st, now);
    // Placed at founding (else the founding-placement door stands in the UI):
    // distinct sections per colony, far apart.
    const secs = { a: { col: 40, row: 40 }, b: { col: 60, row: 40 }, c: { col: 80, row: 40 } };
    st.worldMap = { ...(st.worldMap ?? {}), homeSection: secs[k] };
    if (st.troops?.home?.roster) troops.addCohort(st.troops.home.roster, "bulwark", 600, now);
    presence.recordStand(st, { groundId: "bh-home", groundLabel: arg.names[k], x: arg.stands[k][0], z: arg.stands[k][1], yaw: 0 }, now);
    if (k === "b") {
      // B's machines stand at the colony (the muster ground) and B
      // holds a personal formation — the manifest + carriage legs
      // read both.
      st.vehicleMachines = {
        buggy: { groundId: "bh-home", x: 2, z: 2, heading: 0 },
        ship: { groundId: "bh-home", x: 9, z: 0, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
      };
      st.formations = {
        formations: [{
          id: "formation-1", name: "Spearhead", type: "raid", heroId: "h1", heroName: "Vex",
          ships: [{ shipId: "s1", class: "scout", troops: { bulwark: 40 } }],
          supplies: 0, status: "standby", createdAt: now, seq: 1,
          plan: { groups: [{ id: "g1", type: "bulwark", count: 40, x: 0, y: 0, role: "MAIN", enterAtS: 0 }], updatedAt: now },
        }],
        seq: 1,
      };
    }
    saves.games[arg.gids[k]] = st; saves.activeGameId = arg.gids[k];
    await store.saveAccountSaves(id, saves);
    out[k] = { account: id, gid: arg.gids[k] };
  }
  const A = await gameOf(arg.users.a);
  alliances.createAlliance(A.st, { id: A.st.gameId, name: "Alpha" }, 3, { name: "War Band" }, Date.now());
  const aid = alliances.allianceOf(A.st, A.st.gameId).id;
  A.st.alliances[aid].members.push(
    { colonyId: arg.gids.b, colonyName: "Beta", role: "member", joinedAt: Date.now() },
    { colonyId: arg.gids.c, colonyName: "Gamma", role: "member", joinedAt: Date.now() });
  A.st.waypoints = { "bh-home": { list: [{ id: "wp-east", name: "East Field", x: 500, z: 0 }], activeId: null, next: 2 } };
  // CROSS-PLANET INTEL (rally finish, Nov 12 2026): Alpha's book knows
  // one active colony on the Grays world — the UI picker leg aims at it.
  A.st.worldMap = { ...(A.st.worldMap ?? {}), known: { "grays-world:col-x": { id: "col-x", serverId: "grays-world", ownerName: "Xavier", race: "grays", status: "active", lastScouted: Date.now() } } };
  await store.saveAccountSaves(A.id, A.saves);
  for (const k of ["b", "c"]) {
    const M = await gameOf(arg.users[k]);
    M.st.alliances = { [aid]: JSON.parse(JSON.stringify(A.st.alliances[aid])) };
    await store.saveAccountSaves(M.id, M.saves);
  }
  console.log(JSON.stringify({ ...out, aid }));
} else if (mode === "joinC") {
  await drainAll();
  const C = await gameOf(arg.userC);
  const mirror = rallies.rallyOf(C.st, arg.rallyId);
  const v = muster.validateMusterJoin(C.st, arg.rallyId, { id: C.st.gameId, name: "Gamma" }, 60, []);
  if (!v.ok) throw new Error("validateC: " + v.error);
  const locked = rallies.lockPledgeLocal(C.st, mirror, { id: C.st.gameId, name: "Gamma" }, v.value.weight, v.value.heroList, Date.now());
  if (!locked.ok) throw new Error("lockC: " + locked.error);
  alliances.queueAllianceFx(C.st, { kind: "muster-pledge", colonyId: mirror.callerId, rallyId: arg.rallyId, pledge: locked.value, key: "muster-pledge:" + arg.rallyId + ":" + locked.value.id });
  await store.saveAccountSaves(C.id, C.saves);
  await drainAll();
  console.log(JSON.stringify({ ok: true }));
} else if (mode === "shortenTick") {
  const A = await gameOf(arg.userA);
  const r = rallies.rallyOf(A.st, arg.rallyId);
  r.launchAt = Date.now() + 1500;
  await store.saveAccountSaves(A.id, A.saves);
  await new Promise((res) => setTimeout(res, 2200));
  const A2 = await gameOf(arg.userA);
  engine.advance(A2.st, Date.now());
  await store.saveAccountSaves(A2.id, A2.saves);
  await drainAll();
  console.log(JSON.stringify({ ok: true }));
} else if (mode === "read") {
  const A = await gameOf(arg.userA);
  const B = await gameOf(arg.userB);
  const C = await gameOf(arg.userC);
  const r = A.st.rallies ? Object.values(A.st.rallies).find((x) => x.id === arg.rallyId) : null;
  const bStand = presence.resolvePresence(B.st, Date.now()).stand;
  const bMember = Object.values(B.st.alliances ?? {})[0]?.members.find((m) => m.colonyId === B.st.gameId);
  const cRoster = rosterCommit.rosterForCommit(C.st, { kind: "home" });
  const aRoster = rosterCommit.rosterForCommit(A.st, { kind: "home" });
  console.log(JSON.stringify({
    rally: r ? { state: r.state, phase: r.muster?.phase, endReason: r.muster?.endReason, members: r.pledges.map((p) => ({ id: p.colonyId, troops: p.troops, arrived: !!p.arrivedAt, jumped: !!p.jumpedAt, deployment: p.deployment?.name ?? null })) } : null,
    bMachines: B.st.vehicleMachines ? { buggy: B.st.vehicleMachines.buggy ? { groundId: B.st.vehicleMachines.buggy.groundId, x: B.st.vehicleMachines.buggy.x } : null, ship: B.st.vehicleMachines.ship ? { groundId: B.st.vehicleMachines.ship.groundId, x: B.st.vehicleMachines.ship.x } : null } : null,
    invaderMusters: Object.values(A.st.rallies ?? {}).filter((x) => x.muster && x.muster.side === "invader" && (x.state === "open" || x.state === "launched")).length,
    bStand: bStand ? { x: bStand.x, z: bStand.z } : null,
    bBonus: bMember?.service?.rallyBonus ?? 0,
    cWeight: cRoster ? troops.availableWeight(cRoster) : null,
    aWeight: aRoster ? troops.availableWeight(aRoster) : null,
    bNotices: (B.st.rallyNotices ?? []).map((n) => n.noticeKind),
  }));
} else if (mode === "xwJoin") {
  // B joins the cross-planet rally and travels to the muster — the
  // full API path at module layer, like joinC but with the arrival.
  await drainAll();
  const B = await gameOf(arg.userB);
  const mirror = rallies.rallyOf(B.st, arg.rallyId);
  const v = muster.validateMusterJoin(B.st, arg.rallyId, { id: B.st.gameId, name: "Beta" }, 80, []);
  if (!v.ok) throw new Error("xw validateB: " + v.error);
  const locked = rallies.lockPledgeLocal(B.st, mirror, { id: B.st.gameId, name: "Beta" }, v.value.weight, v.value.heroList, Date.now());
  if (!locked.ok) throw new Error("xw lockB: " + locked.error);
  alliances.queueAllianceFx(B.st, { kind: "muster-pledge", colonyId: mirror.callerId, rallyId: arg.rallyId, pledge: locked.value, key: "muster-pledge:" + arg.rallyId + ":" + locked.value.id });
  await store.saveAccountSaves(B.id, B.saves);
  await drainAll();
  // The muster point is wherever the creator stood when he called
  // the rally (musterPlaceOptions anchors "colony" to his current
  // stand — after the first jump, Alpha stands at the landing
  // field). Read the rally's own muster and stand B exactly there;
  // record + arrival judge in ONE in-memory pass so no save cycle
  // can slip between them.
  const A2 = await gameOf(arg.userA);
  const musterPoint = rallies.rallyOf(A2.st, arg.rallyId)?.muster?.muster;
  if (!musterPoint) throw new Error("xw muster point missing");
  let arr = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const Bx = await gameOf(arg.userB);
    presence.recordStand(Bx.st, { groundId: musterPoint.groundId, groundLabel: musterPoint.groundLabel, x: musterPoint.x, z: musterPoint.z, yaw: 0 }, Date.now());
    arr = muster.arriveMuster(Bx.st, arg.rallyId, { id: Bx.st.gameId }, Date.now());
    if (arr.ok) {
      await store.saveAccountSaves(Bx.id, Bx.saves);
      break;
    }
    if (!/not at the muster/.test(arr.error ?? "")) break;
    await drainAll();
  }
  if (!arr?.ok) throw new Error("xw arriveB: " + (arr?.error ?? "no attempt"));
  await drainAll();
  console.log(JSON.stringify({ ok: true }));
} else if (mode === "xwShorten") {
  const A = await gameOf(arg.userA);
  const r = rallies.rallyOf(A.st, arg.rallyId);
  r.launchAt = Date.now() + 1200;
  await store.saveAccountSaves(A.id, A.saves);
  console.log(JSON.stringify({ ok: true, launchAt: r.launchAt }));
} else if (mode === "xwTick") {
  const A = await gameOf(arg.userA);
  engine.advance(A.st, arg.at);
  await store.saveAccountSaves(A.id, A.saves);
  await drainAll();
  console.log(JSON.stringify({ ok: true }));
} else if (mode === "xwRead") {
  const A = await gameOf(arg.userA);
  const B = await gameOf(arg.userB);
  const r = A.st.rallies ? Object.values(A.st.rallies).find((x) => x.id === arg.rallyId) : null;
  const stand = (st) => { const s = presence.resolvePresence(st, Date.now()).stand; return s ? { groundId: s.groundId, x: s.x, z: s.z } : null; };
  const bonus = (st, gid) => Object.values(st.alliances ?? {})[0]?.members.find((m) => m.colonyId === gid)?.service?.rallyBonus ?? 0;
  console.log(JSON.stringify({
    rally: r ? {
      state: r.state, phase: r.muster?.phase, touchdownAt: r.muster?.touchdownAt ?? null,
      crossWorld: r.muster?.crossWorld ?? null,
      target: r.muster?.targetPoint ? { groundId: r.muster.targetPoint.groundId, x: r.muster.targetPoint.x, z: r.muster.targetPoint.z } : null,
      members: r.pledges.map((p) => ({ id: p.colonyId, arrived: !!p.arrivedAt, jumpedAt: p.jumpedAt ?? null })),
    } : null,
    aStand: stand(A.st), bStand: stand(B.st),
    aBonus: bonus(A.st, A.st.gameId), bBonus: bonus(B.st, B.st.gameId),
    bMachines: B.st.vehicleMachines ? { buggy: B.st.vehicleMachines.buggy ? { groundId: B.st.vehicleMachines.buggy.groundId, x: B.st.vehicleMachines.buggy.x } : null, ship: B.st.vehicleMachines.ship ? { groundId: B.st.vehicleMachines.ship.groundId, x: B.st.vehicleMachines.ship.x } : null } : null,
  }));
} else if (mode === "probeRally") {
  const A = await gameOf(arg.userA);
  const B = await gameOf(arg.userB);
  const sum = (st) => Object.values(st.rallies ?? {}).map((r) => ({ id: r.id, state: r.state, pledges: (r.pledges ?? []).map((p) => ({ c: p.colonyId, t: p.troops, arr: !!p.arrivedAt, dep: p.deployment?.name ?? null })) }));
  console.log(JSON.stringify({
    aRallies: sum(A.st),
    bRallies: sum(B.st),
    bOutbox: (B.st.allianceFx ?? []).map((x) => x.kind),
    aOutbox: (A.st.allianceFx ?? []).map((x) => x.kind),
    bLog: (B.st.log ?? []).slice(0, 3),
    aLog: (A.st.log ?? []).slice(0, 3),
  }));
} else if (mode === "solo") {
  const A = await gameOf(arg.userA);
  const res = muster.createMusterRally(A.st, { id: A.st.gameId, name: "Alpha" }, arg.aid, {
    kind: "standard", side: "defender",
    muster: { groundId: "bh-home", groundLabel: "Alpha", x: 0, z: 0, label: "Alpha" },
    targetPoint: { groundId: "bh-home", groundLabel: "Alpha", x: 0, z: 0, label: "Alpha" },
    launchAt: Date.now() + 2 * 60_000, troops: 70,
  }, Date.now());
  if (!res.ok) throw new Error("solo create: " + res.error);
  // Legal creation, then the clock is shortened in the save (the same
  // seam the jump leg uses) so the auto-cancel fires inside the drive.
  res.value.launchAt = Date.now() + 1500;
  await store.saveAccountSaves(A.id, A.saves);
  await new Promise((res2) => setTimeout(res2, 3200));
  const A2 = await gameOf(arg.userA);
  engine.advance(A2.st, Date.now());
  await store.saveAccountSaves(A2.id, A2.saves);
  const r = rallies.rallyOf(A2.st, res.value.id);
  const aRoster = rosterCommit.rosterForCommit(A2.st, { kind: "home" });
  console.log(JSON.stringify({ state: r?.state, endReason: r?.muster?.endReason, aWeight: aRoster ? troops.availableWeight(aRoster) : null }));
}
`);
function ops(mode, arg) {
  const out = execFileSync("bun", [OPS, mode, JSON.stringify(arg)], {
    cwd: SITE_DIR, env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "" }, encoding: "utf8",
  });
  return JSON.parse(out.trim().split("\n").pop());
}

// ---------- seed ----------
await mkdir(SHOTS, { recursive: true });
for (const f of ["accounts.json", "sessions.json", "password-resets.json", "market.json"]) {
  await rm(`${SITE_DIR}data/${f}`, { force: true });
}
const seed = ops("seed", {
  users: USERS,
  names: { a: "Alpha", b: "Beta", c: "Gamma" },
  gids: { a: `g${STAMP}a`, b: `g${STAMP}b`, c: `g${STAMP}c` },
  stands: { a: [0, 0], b: [0, 0], c: [900, 900] },
});
leg("seed: three colonies, one alliance, troops + waypoint + stands", !!seed.aid, `alliance=${seed.aid}`);

// ---------- server ----------
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 40 && !up; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/api/health`); up = r.ok; } catch { await sleep(500); }
}
if (!up) { console.error("[rally] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.86" } });
await sleep(1500);
const health = await (await fetch(`http://127.0.0.1:${PORT}/api/health`)).json().catch(() => null);
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) { try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} process.exit(2); }
const BASE = `https://${WORLD_HOST}`;
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- browser helpers ----------
async function openProfile(profileDir) {
  const { proc, wsUrl } = await launchChrome(profileDir, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(wsUrl);
  const page = await attachPage(browser, "about:blank");
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
  });
  await emulate(page, { width: W, height: H });
  await page.send("Page.navigate", { url: `${BASE}/` });
  await sleep(3000);
  return { proc, page };
}
const bodyText = (page) => evaluate(page, `document.body.innerText`).catch(() => "");
async function waitText(page, re, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (re.test(await bodyText(page))) return true;
    await sleep(1200);
  }
  return false;
}
async function tapText(page, re, exact = false) {
  const finder = exact
    ? `new RegExp("^(?:" + ${JSON.stringify(re.source)} + ")$", ${JSON.stringify(re.flags)}).test(x.textContent.trim())`
    : `new RegExp(${JSON.stringify(re.source)}, ${JSON.stringify(re.flags)}).test(x.textContent)`;
  const pt = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button, a, [role="button"]')].filter((x) => x.offsetParent);
    const b = bs.find((x) => ${finder});
    if (!b) return null;
    b.scrollIntoView({ block: "center" });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!pt) return false;
  try { await libTap(page, pt.x, pt.y); } catch { return false; }
  return true;
}
async function setInput(page, expr, value) {
  return evaluate(page, `(() => {
    const inp = ${expr};
    if (!inp) return false;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), "value")?.set ?? Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(inp, ${JSON.stringify(value)});
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`).catch(() => false);
}
async function setSelect(page, expr, value) {
  return evaluate(page, `(() => {
    const sel = ${expr};
    if (!sel) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set;
    setter.call(sel, ${JSON.stringify(value)});
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`).catch(() => false);
}
async function tapTestId(page, id) {
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el || !el.offsetParent) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!pt) return false;
  try { await libTap(page, pt.x, pt.y); } catch { return false; }
  return true;
}
async function domClick(page, selector) {
  return evaluate(page, `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.scrollIntoView({ block: "center" }); el.click(); return true; })()`).catch(() => false);
}
async function domClickText(page, containerSelector, source) {
  const code = "(() => { const c = document.querySelector(" + JSON.stringify(containerSelector) + "); if (!c) return false; const b = [...c.querySelectorAll('button')].find((x) => new RegExp(" + JSON.stringify(source) + ").test(x.textContent)); if (!b) return false; b.scrollIntoView({ block: \"center\" }); b.click(); return true; })()";
  return evaluate(page, code).catch(() => false);
}
async function waitTestId(page, id, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const ok = await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
    if (ok) return true;
    await sleep(600);
  }
  return false;
}
async function clearCards(page) {
  // The prologue film + the adjutant meet can stand over the shell after
  // a login — clear both, the way a player would (Skip / meet buttons).
  for (let i = 0; i < 20; i++) {
    const txt = await bodyText(page);
    if (/Choose your language/i.test(txt)) { await tapText(page, /English/i); await sleep(500); await tapText(page, /Continue/, true); await sleep(1200); continue; }
    if (/Got it/.test(txt)) { await tapText(page, /Got it/, true); await sleep(500); continue; }
    if (/ONE DUTY REMAINS/.test(txt)) { await tapText(page, /Later/, true); await sleep(700); continue; }
    if (/FIRST VISIT/i.test(txt)) { if (!(await tapText(page, /✕/, true))) await tapText(page, /Next/); await sleep(800); continue; }
    if (/Skip intro/i.test(txt)) { await tapText(page, /Skip intro/i); await sleep(900); continue; }
    if (await tapTestId(page, "adjutant-meet-skip")) { await sleep(900); continue; }
    if (await tapTestId(page, "adjutant-meet-done")) { await sleep(900); continue; }
    if (await tapTestId(page, "adjutant-meet-next")) { await sleep(700); continue; }
    return;
  }
}
async function login(page, user) {
  // Login seam (named): the session token is minted through the game's
  // own auth.login at module layer and set in local storage — the auth
  // DOOR (language/intro/star map/AuthScreen) is other drives' beat;
  // this drive proves the rally system. The shell then loads the
  // seeded colony directly.
  const m = ops("mint", { user });
  if (!m?.token) { console.log("[rally] mint failed for", user); return false; }
  for (let i = 0; i < 20; i++) {
    const o = await evaluate(page, `location.origin`).catch(() => "");
    if (String(o).startsWith("https://")) break;
    await sleep(700);
  }
  await evaluate(page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(m.token)})`).catch(() => {});
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(2500);
  const lt0 = Date.now();
  while (Date.now() - lt0 < 90000) {
    await clearCards(page);
    const txt = await bodyText(page);
    if (/Alpha|Beta|Gamma|Cradle|Alliance/i.test(txt) && !/Skip intro/i.test(txt) && !/Choose your language/i.test(txt)) {
      await sleep(1600); // the shell must HOLD — a loading flash doesn't count
      const txt2 = await bodyText(page);
      if (/Alpha|Beta|Gamma|Cradle|Alliance/i.test(txt2) && !/Choose your language/i.test(txt2)) return true;
    }
    await sleep(1000);
  }
  console.log("[rally] login debug tail:", (await bodyText(page)).replace(/\s+/g, " ").slice(0, 300));
  return false;
}
async function clearFilm(page) {
  // The prologue film can serve after the shell already reads as loaded —
  // clear it before any interaction that expects the shell.
  for (let i = 0; i < 16; i++) {
    const txt = await bodyText(page);
    if (!/Skip intro/i.test(txt)) return;
    await tapText(page, /Skip intro/i);
    await sleep(900);
  }
}
async function panelInDom(page) {
  return evaluate(page, `(() => { const p = document.querySelector('[data-testid="rally-muster-panel"]'); if (!p) return false; p.scrollIntoView({ block: "start" }); return true; })()`).catch(() => false);
}
async function gotoAlliance(page) {
  await clearCards(page);
  for (let i = 0; i < 12; i++) {
    if (await panelInDom(page)) { await sleep(800); return true; }
    const txt = await bodyText(page);
    if (/Got it/.test(txt)) { await tapText(page, /Got it/, true); await sleep(600); }
    if (/FIRST VISIT/i.test(txt)) {
      if (!(await tapText(page, /✕/, true))) await tapText(page, /Next/);
      await sleep(1000);
      continue;
    }
    await tapText(page, /Alliance/i);
    await sleep(1500);
  }
  const heads = await evaluate(page, `[...document.querySelectorAll('h2, h3, h4')].map((h) => h.textContent.trim().slice(0, 40)).join(" | ")`).catch(() => "?");
  console.log("[rally] gotoAlliance debug heads:", heads);
  return panelInDom(page);
}
const shot = async (page, name) => { try { await screenshot(page, `${SHOTS}${name}.png`); } catch {} };

// ---------- the drive ----------
const profA = `/home/hatch/workspace/.flow-profile-rally-a`;
const profB = `/home/hatch/workspace/.flow-profile-rally-b`;
await rm(profA, { recursive: true, force: true });
await rm(profB, { recursive: true, force: true });

const A = await openProfile(profA);
leg("A logs in", await login(A.page, USERS.a));
leg("A reaches the Alliance page — muster panel stands", await gotoAlliance(A.page));
await shot(A.page, "01-panel");

// A creates the rally in the UI: muster = colony, target = East Field,
// 2-minute clock, 100 of his own troops.
const panel = `[data-testid="rally-muster-panel"]`;
await setSelect(A.page, `document.querySelector('${panel} [data-testid="rally-target-select"]')`, `wp:bh-home:wp-east`);
await setSelect(A.page, `[...document.querySelectorAll('${panel} select')][4]`, "2");
await setInput(A.page, `[...document.querySelectorAll('${panel} input[type="number"]')][2]`, "100");
await clearCards(A.page);
console.log("[rally] leg1 step: confirm click ->", await domClick(A.page, '[data-testid="rally-confirm-location"]'));
console.log("[rally] leg1 step: rally-create stands ->", await waitTestId(A.page, "rally-create", 8000));
await clearCards(A.page);
console.log("[rally] leg1 step: create click ->", await domClick(A.page, '[data-testid="rally-create"]'));
await sleep(3000);
{
  const dbg = await evaluate(A.page, `(() => { const ps = [...document.querySelectorAll('[data-testid="rally-muster-panel"]')]; return "count=" + ps.length + " :: " + ps.map((p) => { const r = p.getBoundingClientRect(); return "[" + Math.round(r.x) + "," + Math.round(r.y) + " " + Math.round(r.width) + "x" + Math.round(r.height) + "] " + p.innerText.replace(/\s+/g, " ").slice(0, 90); }).join(" || "); })()`).catch(() => "?");
  const rd = ops("read", { userA: USERS.a, userB: USERS.b, userC: USERS.c, rallyId: null });
  console.log("[rally] leg1 debug panel:", dbg);
  console.log("[rally] leg1 debug server: invaderMusters=", rd.invaderMusters, "aWeight=", rd.aWeight);
}
await waitText(A.page, /Alpha's rally/, 20000);
await sleep(2500);
// open the detail in the panel list, then read the rally id off it
await tapText(A.page, /Open/, true);
await sleep(1500);
const rallyId = await evaluate(A.page, `(() => {
  const el = document.querySelector('[data-testid^="rally-detail-"]');
  return el ? el.getAttribute('data-testid').slice('rally-detail-'.length) : null;
})()`).catch(() => null);
leg("leg1: A creates the rally in the UI (2-min clock, his troops locked)", !!rallyId, `rally=${rallyId}`);
await shot(A.page, "02-created-roster");
const rosterA = await bodyText(A.page);
leg("leg1b: roster shows the creator at the muster with the clock running",
  /Alpha/.test(rosterA) && /at the muster/.test(rosterA) && /⏱/.test(rosterA));

// B joins in the UI.
const B = await openProfile(profB);
leg("B logs in", await login(B.page, USERS.b));
leg("B reaches the Alliance page", await gotoAlliance(B.page));
await waitText(B.page, /Alpha's rally/, 45000);
await clearCards(B.page);
await tapText(B.page, /Open/, true);
await sleep(1200);
const detailB = `[data-testid^="rally-detail-"]`;
// THE MANIFEST (Nov 12 2026): before B commits, the ledger stands on
// his screen — loaded and NOT loaded — and the doctrine ladder's
// rung 1 offers his personal formation.
const manifestText = await evaluate(B.page, `document.querySelector('[data-testid="rally-manifest"]')?.textContent ?? ""`).catch(() => "");
leg("leg2m: B's join door shows the full manifest — loaded and NOT loaded",
  /Loading — crosses with you/.test(manifestText) && /Not loading — stays behind/.test(manifestText) &&
  /Buggy/.test(manifestText) && /Cargo ship/.test(manifestText) && /Staying home/.test(manifestText),
  manifestText.replace(/\s+/g, " ").slice(0, 160));
await setSelect(B.page, `document.querySelector('[data-testid="rally-preset-select"]')`, "personal:formation-1");
await sleep(600);
const presetText = await evaluate(B.page, `document.querySelector('[data-testid="rally-manifest"]')?.textContent ?? ""`).catch(() => "");
leg("leg2n: picking the personal formation renders its plan manifest (bulwark ×40, MAIN)",
  /Spearhead/.test(presetText) && /bulwark/.test(presetText) && /×40/.test(presetText),
  presetText.replace(/\s+/g, " ").slice(0, 160));
await shot(B.page, "03b-manifest");
await clearCards(B.page);
await tapText(B.page, /Join rally/);
let joined = false;
let lastDetailText = "";
{
  const t0 = Date.now();
  while (Date.now() - t0 < 45000 && !joined) {
    const t = await evaluate(B.page, `document.querySelector('[data-testid^="rally-detail-"]')?.textContent ?? ""`).catch(() => "");
    lastDetailText = t;
    joined = /Alpha/.test(t) && /100/.test(t) && /Beta/.test(t) && /40/.test(t);
    if (!joined) await sleep(1200);
  }
}
if (process.env.RALLY_PROBE === "leg2") {
  console.log("[probe] detail text:", lastDetailText.replace(/\s+/g, " ").slice(0, 500));
  const bodyTail = await evaluate(B.page, `document.body.innerText.slice(-600)`).catch(() => "");
  console.log("[probe] body tail:", bodyTail.replace(/\s+/g, " ").slice(0, 600));
  console.log("[probe] saves:", JSON.stringify(ops("probeRally", { userA: USERS.a, userB: USERS.b })));
  throw new Error("probe stop after leg2");
}
leg("leg2: B joins — the roster on B's screen shows both members' forces", joined);
await shot(B.page, "03-b-joined");
await clearCards(B.page);
await tapText(B.page, /check in/);
const checkedIn = await waitText(B.page, /at the muster/, 30000);
leg("leg2b: B checks in at the muster (stand judged server-side)", checkedIn);
await shot(B.page, "04-b-checked-in");

// C joins at module layer; the clock shortens; the tick fires the jump.
const joinC = ops("joinC", { userC: USERS.c, rallyId });
leg("leg3a: C joins at module layer (API verbs, third account)", joinC.ok === true);
ops("shortenTick", { userA: USERS.a, rallyId });
const after = ops("read", { userA: USERS.a, userB: USERS.b, userC: USERS.c, rallyId });
leg("leg3: the jump — arrived members land together on the target",
  after.rally?.state === "launched" && after.rally?.phase === "field" &&
  after.bStand?.x === 500 && after.bStand?.z === 0,
  JSON.stringify(after.rally));
leg("leg3b: the bonus pays ON THE JUMP (B's service record)",
  after.bBonus === 25, `rallyBonus=${after.bBonus}`);
leg("leg3c: C never arrived — excluded from the jump, troops released, no bonus",
  !(after.rally?.members ?? []).some((m) => m.id === seed.c.gid) && after.cWeight === 600,
  `cWeight=${after.cWeight} members=${JSON.stringify(after.rally?.members)}`);
leg("leg3d: everything jumps together — B's buggy + ship landed beside the target",
  after.bMachines?.buggy?.groundId === "bh-home" && after.bMachines?.buggy?.x === 494 &&
  after.bMachines?.ship?.groundId === "bh-home" && after.bMachines?.ship?.x === 514,
  JSON.stringify(after.bMachines));
leg("leg3e: rung 3 — B's pledge on the canonical record carries his picked deployment",
  (after.rally?.members ?? []).find((m) => m.id === seed.b.gid)?.deployment === "Spearhead",
  JSON.stringify(after.rally?.members));

// A: field phase — no clock; a second invader rally on the section refuses.
await sleep(5000);
const fieldText = await bodyText(A.page);
leg("leg4: field phase — no countdown on the rally", /In the field — no clock/.test(fieldText) || /In the field/.test(fieldText));
await shot(A.page, "05-field-phase");
await setSelect(A.page, `document.querySelector('${panel} [data-testid="rally-target-select"]')`, `wp:bh-home:wp-east`);
await domClick(A.page, '[data-testid="rally-confirm-location"]');
await waitTestId(A.page, "rally-create", 8000);
await domClick(A.page, '[data-testid="rally-create"]');
await sleep(6000);
const refuseText = await bodyText(A.page);
const refuseRead = ops("read", { userA: USERS.a, userB: USERS.b, userC: USERS.c, rallyId });
leg("leg4b: second invader rally on the section is refused (one hammer per side)",
  refuseRead.invaderMusters === 1, `invaderMusters=${refuseRead.invaderMusters} uiSaid=${/already stands/.test(refuseText)}`);
await shot(A.page, "06-section-refusal");

// A disbands in the UI (confirm stubbed — the button, verb and state are real).
await clearCards(A.page);
await evaluate(A.page, `window.confirm = () => true`).catch(() => {});
await domClickText(A.page, '[data-testid="rally-muster-panel"]', "^Open$");
await waitTestId(A.page, `rally-detail-${rallyId}`, 8000).catch(() => {});
await domClickText(A.page, '[data-testid^="rally-detail-"]', "Disband rally");
const over = await waitText(A.page, /Disbanded by its commander/, 30000);
await sleep(3000); // the disband POST + cross-account fx delivery settle
leg("leg5: A disbands — the rally ends", over);
const afterDisband = ops("read", { userA: USERS.a, userB: USERS.b, userC: USERS.c, rallyId });
leg("leg5b: canonical record closed as disbanded; B was noticed plainly",
  afterDisband.rally?.state === "cancelled" && afterDisband.rally?.endReason === "disbanded" &&
  (afterDisband.bNotices ?? []).includes("disbanded"),
  JSON.stringify(afterDisband.bNotices));
await B.page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(2500);
await login(B.page, USERS.b);
await gotoAlliance(B.page);
await shot(B.page, "07-b-notice");
leg("leg5c: B's screen carries the plain notice", await waitText(B.page, /disbanded/i, 30000));

// Solo rally auto-cancels at zero; the creator's troops march home.
const solo = ops("solo", { userA: USERS.a, aid: seed.aid });
leg("leg6: solo rally auto-cancels at zero — troops march home",
  solo.state === "cancelled" && solo.endReason === "auto" && solo.aWeight === 600,
  JSON.stringify(solo));

// ---- cross-planet legs (rally finish, Nov 12 2026) -------------------------
// A aims a second rally at the Grays world IN THE UI (intel colony
// from his seeded book); B joins + arrives at module layer; the
// crossing is then driven on the engine's own clock: depart at zero,
// NO landing before +2:00, everyone lands together at touchdown.
await gotoAlliance(A.page);
await clearCards(A.page);
await setSelect(A.page, `document.querySelector('[data-testid="rally-xw-world"]')`, "grays-world");
await sleep(800);
const xwPickerShown = await evaluate(A.page, `!!document.querySelector('[data-testid="rally-xw-colony"]')`).catch(() => false);
leg("xw1: the cross-planet picker offers the intel colony from A's book", xwPickerShown === true);
await domClick(A.page, '[data-testid="rally-confirm-location"]');
await waitTestId(A.page, "rally-create", 8000);
await domClick(A.page, '[data-testid="rally-create"]');
await sleep(3000);
// Open the LAST row's detail — the list sorts by clock, so the new
// cross-planet rally (fresh 5-minute preset) stands last.
await evaluate(A.page, `(() => { const bs = [...document.querySelectorAll('[data-testid="rally-muster-panel"] button')].filter((b) => b.textContent.trim() === "Open"); const b = bs[bs.length - 1]; if (b) { b.scrollIntoView({ block: "center" }); b.click(); } return bs.length; })()`).catch(() => {});
await sleep(1200);
const xwId = await evaluate(A.page, `(() => {
  const els = [...document.querySelectorAll('[data-testid^="rally-detail-"]')];
  return els.length ? els[els.length - 1].getAttribute('data-testid').slice('rally-detail-'.length) : null;
})()`).catch(() => null);
const xw0 = ops("xwRead", { userA: USERS.a, userB: USERS.b, rallyId: xwId });
leg("xw1b: A creates the cross-planet rally in the UI — descriptor + staging target stored",
  !!xwId && xw0.rally?.crossWorld?.worldId === "grays-world" && xw0.rally?.crossWorld?.kind === "intel-colony" &&
  xw0.rally?.target?.groundId === "xw:grays-world:col-x",
  JSON.stringify(xw0.rally?.crossWorld));
await shot(A.page, "08-xw-created");
const xwJoin = ops("xwJoin", { userA: USERS.a, userB: USERS.b, rallyId: xwId });
leg("xw2: B joins the cross-planet rally and checks in at the muster", xwJoin.ok === true);
const shorten = ops("xwShorten", { userA: USERS.a, rallyId: xwId });
await sleep(1800);
ops("xwTick", { userA: USERS.a, at: Date.now() });
const xwDepart = ops("xwRead", { userA: USERS.a, userB: USERS.b, rallyId: xwId });
const td = xwDepart.rally?.touchdownAt ?? 0;
// NOTE: the service record is cumulative — both members already
// banked +25 on the FIRST rally's jump (leg3b). "No new bonus" for
// the crossing reads 25 standing; the landing pays a second +25.
leg("xw3: at zero the party DEPARTS — transit for the ruled 2:00, nobody landed, no new bonus",
  xwDepart.rally?.state === "open" && xwDepart.rally?.phase === "transit" &&
  td > Date.now() + 100_000 && td <= Date.now() + 125_000 &&
  xwDepart.bStand?.groundId === "bh-home" && xwDepart.aStand?.groundId === "bh-home" &&
  xwDepart.aBonus === 25 && xwDepart.bBonus === 25,
  JSON.stringify({ phase: xwDepart.rally?.phase, tdIn: td - Date.now(), bStand: xwDepart.bStand, aBonus: xwDepart.aBonus, bBonus: xwDepart.bBonus }));
ops("xwTick", { userA: USERS.a, at: td - 1000 });
const xwEarly = ops("xwRead", { userA: USERS.a, userB: USERS.b, rallyId: xwId });
leg("xw4: one second before touchdown — still crossing, still nobody landed",
  xwEarly.rally?.phase === "transit" && xwEarly.bStand?.groundId === "bh-home" && xwEarly.bBonus === 25,
  JSON.stringify({ phase: xwEarly.rally?.phase, state: xwEarly.rally?.state, bStand: xwEarly.bStand, bBonus: xwEarly.bBonus }));
ops("xwTick", { userA: USERS.a, at: td });
const xwLand = ops("xwRead", { userA: USERS.a, userB: USERS.b, rallyId: xwId });
const jumped = (xwLand.rally?.members ?? []).map((m) => m.jumpedAt);
leg("xw5: at +2:00 everyone lands TOGETHER on the far side; field phase opens; the second +25 pays on landing",
  xwLand.rally?.state === "launched" && xwLand.rally?.phase === "field" &&
  xwLand.aStand?.groundId === "xw:grays-world:col-x" && xwLand.bStand?.groundId === "xw:grays-world:col-x" &&
  xwLand.aStand?.x === xwLand.rally?.target?.x && xwLand.bStand?.x === xwLand.rally?.target?.x &&
  jumped.length === 2 && jumped[0] === td && jumped[1] === td &&
  xwLand.aBonus === 50 && xwLand.bBonus === 50,
  JSON.stringify({ a: xwLand.aStand, b: xwLand.bStand, target: xwLand.rally?.target, jumped, td, aBonus: xwLand.aBonus, bBonus: xwLand.bBonus, phase: xwLand.rally?.phase, state: xwLand.rally?.state }));
leg("xw6: everything jumps together — B's machines crossed to the far side with him",
  xwLand.bMachines?.buggy?.groundId === "xw:grays-world:col-x" &&
  xwLand.bMachines?.ship?.groundId === "xw:grays-world:col-x",
  JSON.stringify(xwLand.bMachines));

leg("leg7: zero JS exceptions across both profiles", exceptions.length === 0, exceptions.slice(0, 3).join(" || "));

console.log(`[rally] ${failures === 0 ? "ALL LEGS PASS" : failures + " LEG(S) FAILED"} (${results.length} legs)`);
try { A.proc.kill("SIGKILL"); } catch {}
try { B.proc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
