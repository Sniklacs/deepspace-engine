// TARGETED CHECK — THE GROUND RADAR DISC (owner, Nov 2 2026: "some
// kind of a radar or something so I can see where I am on a map
// overall").
//
// Driven at phone size (390x844, real touch events) on a fresh profile
// against a locally served build of THIS tree:
//
//   · seed (the turret-check seam): three bunkers nearest the strip's
//     center — bA mine with a Trebuchet + the Thresher (depot 60),
//     bB mine with a Radar Tower + Plasma Lance (depot 60), bC held by
//     the Chorus with a Chaingun (depot 10) — enemy presence on the
//     glass, inside the Trebuchet's reach.
//   · enter the ground: the DISC stands under the compass, hero at its
//     center, blips colored by holder (mine x2, chorus x1), the cone
//     reading the same heading as the __ground pose's compass truth.
//   · TURN (look drag): the cone tracks the new facing.
//   · OPTICS: select the Trebuchet — its ring stands on the disc and
//     the Chorus bunker's blip is lit in-range.
//   · WINDOW LAW: shrink to the chip; the chip survives a posture
//     change (Kneel); chip tap restores; x closes; the Radar rail tab
//     brings the disc back WITHOUT opening the tower panel.
//   · TAP THE DISC at the door: the wide view opens CENTERED on the
//     hero (the beachhead probe's cam reads his stand, not 0.5/0.5).
//   · RE-ENTER, start the fight: with the tower standing on bB, the
//     fight's contacts appear on the disc as dots.
//   · 0 page exceptions is the bar.
//
// Run: cd site && bun flow-check/ground-radar-check.mjs

import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4623);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-radar";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/godseye-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
  const debrief = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="debrief-close"]');
    if (!b || !b.offsetParent) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (debrief) { await tap(page, debrief.x, debrief.y); await sleep(900); }
};
// The ground probes: __ground (pose/fight, the fps checks' seam) and
// __gvProbe (the optics' own read-only seam).
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const gv = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__gvProbe);
  if (!c) return null;
  const p = c.__gvProbe;
  return (${expr});
})()`);
const fight = () => probe(`g.fight()`);
const optics = () => gv(`p.optics()`);
const members = () => gv(`p.members()`);
const memberHp = async (id) => (await gv(`p.member(${JSON.stringify(id)})`))?.hp01 ?? null;
const memberScreen = (id) => gv(`p.memberScreen(${JSON.stringify(id)})`);
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
async function aimAtNearest() {
  for (let i = 0; i < 4; i++) {
    const f = await fight();
    if (!f) return false;
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) return false;
    const target = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    const p = await probe(`g.pose()`);
    const dyaw = wrapA(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw);
    if (Math.abs(dyaw) < 0.03) return true;
    const dxPx = Math.max(-320, Math.min(320, Math.round(dyaw / 0.0043)));
    await drag(page, 295, 420, 295 + dxPx, 420, 12);
    await sleep(220);
  }
  return true;
}
const holdFire = async (ms) => {
  const pad = await byTestId("ground-fire");
  if (!pad) return false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.x, y: pad.y, id: 7 }] });
  await sleep(ms);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return true;
};
/** A living member whose body is tappable: on screen and NOT under
 *  the shell's own furniture. The judge is elementFromPoint — the
 *  same truth the browser applies to the real tap: the point must
 *  land on the ground's own canvas, not on a button, a panel, or a
 *  rail. (The first drive's targets stood behind the posture
 *  buttons; the second's behind exclusion zones drawn too wide.) */
const pickTappable = async (exclude = []) => {
  const ms = (await members()) ?? [];
  const raw = [];
  for (const m of ms) {
    if (m.state === "dead" || exclude.includes(m.id)) continue;
    const s = await memberScreen(m.id);
    if (!s) continue;
    const [x, y] = s;
    if (x < 12 || x > W - 12 || y < 60 || y > H - 40) continue;
    raw.push({ id: m.id, x, y, hp01: m.hp01, d: Math.hypot(x - W / 2, y - 430) });
  }
  if (!raw.length) return null;
  const clear = await evaluate(page, `(() => {
    const pts = ${JSON.stringify(raw.map((c) => [c.x, c.y]))};
    return pts.map(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      if (!el) return false;
      if (el.closest('button') || el.closest('[data-ground-panel]')) return false;
      return el.tagName === 'CANVAS' || !!el.closest('[data-testid="ground-view"]');
    });
  })()`).catch(() => raw.map(() => false));
  const cands = raw.filter((_, i) => clear[i]);
  cands.sort((a, b) => a.d - b.d);
  return cands[0] ?? null;
};
/** Acquire a tappable target: face the nearest Chorus (which centers
 *  it on open canvas), then pick; members move, so poll a few rounds. */
const acquireTarget = async (exclude = []) => {
  for (let i = 0; i < 5; i++) {
    await aimAtNearest();
    await sleep(350);
    const t = await pickTappable(exclude);
    if (t) return t;
    await sleep(650);
  }
  return null;
};
/** Tap a member's body NOW (re-reads its screen point at tap time). */
const tapMember = async (id) => {
  const s = await memberScreen(id);
  if (!s) return false;
  await tap(page, s[0], s[1]);
  return true;
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
// PROBE FIX (owed-proofs crew, Nov 3): the stock line also fuser-killed
// 443/tcp, which murders sibling crews' TLS fronts (they bind their own
// loopbacks, e.g. 127.0.0.5:443 — fuser matches the port, not the bind).
// This harness's front binds 127.0.0.1:443 itself; scoped kills cover only
// this run's own serve/CDP ports.
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[ground-radar] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ground-radar] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_TLS_BIND || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[ground-radar] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[ground-radar] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "Radar" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};

await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      await sleep(2800);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Radar Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

await step("0.15", "settle the device-side school: the planet claim armed the DOOR battle, which re-serves on every reload until the act reads complete on this device", async () => {
  // The founding flow claimed a world on the star map, which stashes
  // {door:"battle"} in sessionStorage; DoorBattle re-mounts the
  // guided battle over the whole app on EVERY load while the battle
  // act is unfinished in the device progress (localStorage). The
  // seed seam reloads — so the drive settles the school on this
  // throwaway profile exactly as a player who finished the drill
  // would read: every act's lessons recorded, the stash cleared.
  const { TUT_ACTS } = await import("../src/game/tutorial/acts.ts");
  const acts = {};
  for (const a of TUT_ACTS) acts[a.id] = { status: "done", lessons: a.lessons.map((l) => l.id) };
  const progress = JSON.stringify({ v: 1, acts, offerDismissed: true, coach: [], places: [] });
  const ok = await evaluate(page, `(() => {
    try {
      sessionStorage.removeItem("unbound-door-world");
      localStorage.setItem("unbound-tutorial-progress", ${JSON.stringify(progress)});
      localStorage.setItem("unbound-door-prologue-seen", "1");
      localStorage.setItem("unbound-door-first-load", "1");
      return true;
    } catch { return false; }
  })()`);
  if (!ok) return fail("could not write the device tutorial state");
  return pass(`school settled on this profile (${Object.keys(acts).length} acts recorded done; door stash cleared)`);
});

const gotoBeachheadPage = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await byTestId("beachhead-page")) { await dismissCard(); return true; }
  }
  return false;
};

const seedIds = {};
await step("0.2", "seed the seam: bA mine (Trebuchet + Thresher, depot 60), bB mine (Radar Tower + Plasma Lance, depot 60), bC Chorus (Chaingun, depot 10)", async () => {
  if (!(await gotoBeachheadPage())) return fail("beachhead page never rendered");
  const { seedFirstStripBeachhead } = await import("../src/game/war/beachheads.ts");
  await seedSave((st) => {
    if (!st.beachheads?.length) {
      st.beachheads = [seedFirstStripBeachhead({ id: "bh-1", name: "The Ashen Shore", worldId: st.gameId ?? "home", now: Date.now() })];
    }
    const bh = (st.beachheads ?? [])[0];
    if (!bh) throw new Error("no beachhead in the save");
    const owner = { colonyId: st.gameId, colonyName: st.playerName ?? ACCOUNT, worldId: st.gameId ?? "home" };
    const chorus = { colonyId: "chorus", colonyName: "The Chorus", worldId: "chorus" };
    const sorted = [...(bh.bunkers ?? [])].sort(
      (a, b) => Math.hypot(a.x - 0.5, a.y - 0.5) - Math.hypot(b.x - 0.5, b.y - 0.5),
    );
    const [bA, bB, bC] = sorted;
    if (!bA || !bB || !bC) throw new Error("fewer than three bunkers on the strip");
    const garrison = (o) => ({ owner: o, parts: [{ type: "bulwark", tier: 1, count: 1 }], committedAt: Date.now() });
    bA.garrison = garrison(owner);
    bA.conversion = undefined;
    bA.emplaced = [
      { kind: "trebuchet", name: "Trebuchet" },
      { kind: "rocket-turret", name: "Rocket Turret — The Thresher" },
    ];
    bA.depot = 60;
    bB.garrison = garrison(owner);
    bB.conversion = undefined;
    bB.emplaced = [
      { kind: "radar-tower", name: "Radar Tower" },
      { kind: "plasma-lance", name: "Plasma Lance" },
    ];
    bB.depot = 60;
    bC.garrison = garrison(chorus);
    bC.conversion = undefined;
    bC.emplaced = [{ kind: "chaingun", name: "Double Chaingun Turret" }];
    bC.depot = 10;
    seedIds.bA = bA.id; seedIds.bB = bB.id; seedIds.bC = bC.id;
  });
  const saves = await readSave();
  const bh = (activeState(saves).beachheads ?? [])[0];
  const seeded = (bh.bunkers ?? []).filter((b) => (b.emplaced ?? []).length > 0).map((b) => `${b.id}:${(b.emplaced ?? []).map((e) => e.kind).join("+")}@${b.depot}:${b.garrison?.owner?.colonyId === "chorus" ? "chorus" : "mine"}`);
  if (seeded.length < 3) return fail(`seed did not persist: ${seeded.join(" ")}`);
  return pass(`seeded ${seeded.join(" · ")}`);
});

const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await byTestId("beachhead-page")) { await dismissCard(); return true; }
  }
  return false;
};
const gotoGround = async () => {
  if (!(await gotoBeachhead())) return false;
  if (!(await tapTestId("beachhead-take-ground"))) return false;
  await sleep(2200);
  return !!(await byTestId("ground-view"));
};
const exitGround = async () => {
  const back = await findBtn(/Back to the wide view/i).catch(() => null);
  if (back) { await tap(page, back.x, back.y); await sleep(1800); }
};
/** From anywhere: a fresh ground, a fresh fight, hero prone. */
const enterFreshFight = async () => {
  if (await byTestId("ground-view")) await exitGround();
  if (!(await gotoGround())) return false;
  for (let i = 0; i < 3; i++) {
    if (await tapTestId("ground-fight-start")) break;
    await sleep(800);
  }
  await sleep(1000);
  const f = await fight();
  if (!f || f.phase !== "fighting") return false;
  await tapTestId("ground-posture-prone");
  await sleep(300);
  return true;
};
const phaseNow = () => gv(`p.phase()`);
const selectSeat = async (kind) => {
  const o = await optics();
  const seat = o?.seats.find((x) => x.kind === kind);
  if (!seat) return null;
  if (!(await tapTestId(kind === "gods-eye" ? "ground-optics-seat-gods-eye" : `ground-optics-seat-${seat.id}`))) return null;
  await sleep(350);
  const o2 = await optics();
  return o2?.selectedId === seat.id || (kind === "gods-eye" && o2?.selectedId === "gods-eye") ? seat : null;
};

// ---------- Journey 1 — the disc ----------
const discEl = (id) => byTestId(id);
const coneHeading = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="ground-radar-cone"]');
  return el ? Number(el.getAttribute('data-heading')) : null;
})()`);
const blip = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="ground-radar-bunker-${id}"]');
  if (!el) return null;
  return { holder: el.getAttribute('data-holder'), inRange: el.getAttribute('data-in-range') };
})()`);
const compassOf = (yaw) => ((Math.round((yaw * 180) / Math.PI) % 360) + 360) % 360;
const pose = () => probe(`g.pose()`);

const gotoGround2 = async () => {
  if (!(await gotoBeachhead())) return false;
  if (!(await tapTestId("beachhead-take-ground"))) return false;
  await sleep(2200);
  return !!(await byTestId("ground-view"));
};

await step("1.1", "enter the ground: the disc stands, hero centered, blips colored by holder, cone on the compass truth", async () => {
  if (!(await gotoGround2())) return fail("ground view never opened");
  await sleep(600);
  if (!(await discEl("ground-radar-disc"))) return fail("no radar disc under the compass");
  if (!(await discEl("ground-radar-disc-frame"))) return fail("no disc frame (chrome row missing)");
  const a = await blip(seedIds.bA);
  const b = await blip(seedIds.bB);
  const c = await blip(seedIds.bC);
  if (!a || a.holder !== "mine") return fail(`bA blip wrong: ${JSON.stringify(a)}`);
  if (!b || b.holder !== "mine") return fail(`bB blip wrong: ${JSON.stringify(b)}`);
  if (!c || c.holder !== "chorus") return fail(`bC blip wrong: ${JSON.stringify(c)}`);
  const p = await pose();
  if (!p) return fail("__ground pose probe absent");
  const cone = await coneHeading();
  if (cone === null) return fail("no heading cone on the glass");
  if (Math.abs(cone - compassOf(p.yaw)) > 2) return fail(`cone reads ${cone} but the pose's compass truth is ${compassOf(p.yaw)}`);
  await screenshot(page, `${SHOTS}/radar-1-disc.png`);
  return pass(`disc up; bA/bB mine, bC chorus; cone ${cone}° = pose compass ${compassOf(p.yaw)}°; hero stand (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`);
});

await step("1.2", "turn: the cone tracks the hero's new facing", async () => {
  const p0 = await pose();
  if (!p0) return fail("pose unreadable before the turn");
  await drag(page, 300, 520, 190, 520, 14);
  await sleep(700);
  const p1 = await pose();
  const after = await coneHeading();
  if (!p1 || after === null) return fail("pose/cone unreadable after the turn");
  const d = Math.abs(((compassOf(p1.yaw) - compassOf(p0.yaw) + 540) % 360) - 180);
  const turned = Math.min(Math.abs(compassOf(p1.yaw) - compassOf(p0.yaw)), d);
  if (turned < 8) return fail(`the look drag barely turned the hero (${compassOf(p0.yaw)} -> ${compassOf(p1.yaw)})`);
  if (Math.abs(after - compassOf(p1.yaw)) > 3) return fail(`cone ${after} does not track the new facing ${compassOf(p1.yaw)}`);
  await screenshot(page, `${SHOTS}/radar-2-turned.png`);
  return pass(`facing ${compassOf(p0.yaw)}° -> ${compassOf(p1.yaw)}°, cone followed to ${after}°`);
});

await step("1.3", "optics up, Trebuchet selected: its ring stands on the disc and the Chorus blip inside it lights", async () => {
  if (!(await tapTestId("ground-optics-open"))) return fail("no Optics tab on the rail");
  await sleep(600);
  // PROBE FIX (owed-proofs crew, Nov 3): the first tap on the tab
  // intermittently does not toggle (element at the tab's centre at
  // that instant is a SPAN; a second tap lands it — proven run 7:
  // on=false after tap 1, on=true after tap 2, then 10/10). Verify
  // the effect and tap once more, the house poll pattern.
  {
    const o0 = await optics().catch(() => null);
    if (o0 && !o0.on) {
      await tapTestId("ground-optics-open");
      await sleep(600);
    }
  }
  const seat = await selectSeat("trebuchet");
  if (!seat) {
    // DIAG (owed-proofs crew, Nov 3): name WHY — dump the seat list
    // the optics actually offers, so a red says whether the game
    // offered no trebuchet seat or the tap missed it.
    const o = await optics().catch(() => null);
    return fail(`the Trebuchet seat would not select — optics on=${o?.on} selectedId=${o?.selectedId} seats=${JSON.stringify(o?.seats?.map((s) => ({ id: s.id, kind: s.kind, commandable: s.commandable, readyIn: s.readyIn })) ?? null)}`);
  }
  await sleep(600);
  const ring = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="ground-radar-ring"]');
    return el ? { kind: el.getAttribute('data-kind'), r: Number(el.getAttribute('r')) } : null;
  })()`);
  if (!ring) return fail("no range ring on the disc with the Trebuchet selected");
  if (ring.kind !== "trebuchet") return fail(`ring belongs to ${ring.kind}, not the trebuchet`);
  const c = await blip(seedIds.bC);
  if (!c || c.inRange !== "1") return fail(`the Chorus blip inside the reach is not lit: ${JSON.stringify(c)}`);
  await screenshot(page, `${SHOTS}/radar-3-ring.png`);
  return pass(`ring on the glass (r=${ring.r.toFixed(2)} of the rim); the Chorus bunker in reach is lit`);
});

await step("1.4", "window law: shrink to the chip — the chip survives a posture change — restore, close, the rail tab brings it back", async () => {
  if (!(await tapTestId("ground-optics-open"))) return fail("optics tab gone (cleanup)");
  await sleep(300);
  if (!(await tapTestId("ground-radar-min"))) return fail("no shrink handle on the disc");
  await sleep(400);
  if (await discEl("ground-radar-disc")) return fail("the disc still stands after shrink");
  if (!(await discEl("ground-radar-chip"))) return fail("no chip where the disc shrank");
  if (!(await tapTestId("ground-posture-kneel"))) return fail("no Kneel button for the posture leg");
  await sleep(600);
  if (!(await discEl("ground-radar-chip"))) return fail("the chip did not survive the posture change");
  if (await discEl("ground-radar-disc")) return fail("the disc reopened itself on the posture change");
  await screenshot(page, `${SHOTS}/radar-4-chip.png`);
  if (!(await tapTestId("ground-radar-chip"))) return fail("the chip would not restore the disc");
  await sleep(400);
  if (!(await discEl("ground-radar-disc"))) return fail("the disc did not restore from the chip");
  if (!(await tapTestId("ground-radar-close"))) return fail("no close handle on the disc");
  await sleep(400);
  if (await discEl("ground-radar-disc")) return fail("the disc still stands after close");
  if (await discEl("ground-radar-chip")) return fail("a chip remains after close — close must be complete");
  if (!(await tapTestId("ground-radar-open"))) return fail("no Radar rail tab to bring it back");
  await sleep(500);
  if (!(await discEl("ground-radar-disc"))) return fail("the Radar rail tab did not restore the disc");
  if (await byTestId("ground-radar-window")) return fail("restoring the disc also opened the tower panel — the tab must speak for the disc first");
  return pass("chip persists through Kneel; close is complete; the rail tab restores the disc alone");
});

await step("1.5", "tap the disc at the door: the wide view opens centered on the hero", async () => {
  const p = await pose();
  if (!p) return fail("pose unreadable before the tap");
  const nx = p.x / 520 + 0.5;
  const ny = p.z / 320 + 0.5;
  const disc = await discEl("ground-radar-disc");
  if (!disc) return fail("the disc is gone before its own tap test");
  await tap(page, disc.x, disc.y);
  await sleep(2200);
  if (await byTestId("ground-view")) return fail("still on the ground after the disc tap (the hero stands at the door — the exit should complete)");
  if (!(await byTestId("beachhead-page"))) return fail("the wide view never opened");
  const cam = await evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__bhProbe);
    return c ? c.__bhProbe.cam() : null;
  })()`);
  if (!cam) return fail("no __bhProbe cam read on the wide view");
  if (Math.abs(cam.cx - nx) > 0.03 || Math.abs(cam.cy - ny) > 0.03) {
    return fail(`wide view centered on (${cam.cx.toFixed(3)}, ${cam.cy.toFixed(3)}) — the hero stands at (${nx.toFixed(3)}, ${ny.toFixed(3)})`);
  }
  await screenshot(page, `${SHOTS}/radar-5-wide.png`);
  return pass(`wide view centered on the hero's stand (${nx.toFixed(2)}, ${ny.toFixed(2)}) — not the default middle`);
});

await step("1.6", "re-enter, start the fight: the tower's contacts appear on the disc", async () => {
  if (!(await gotoGround2())) return fail("could not re-enter the ground");
  await sleep(400);
  let started = false;
  for (let i = 0; i < 3 && !started; i++) {
    if (await tapTestId("ground-fight-start")) started = true;
    await sleep(800);
  }
  const f = await fight();
  if (!f || f.phase !== "fighting") return fail("the fight never started");
  let seen = 0;
  for (let i = 0; i < 30 && seen === 0; i++) {
    seen = await evaluate(page, `document.querySelectorAll('[data-testid^="ground-radar-contact-"]').length`);
    if (!seen) await sleep(500);
  }
  if (!seen) return fail("no contact dots on the disc though a Radar Tower stands on held ground (bB)");
  await screenshot(page, `${SHOTS}/radar-6-contacts.png`);
  return pass(`${seen} contact dot(s) on the glass — the tower's sense, drawn`);
});

await step("1.9", "no page exceptions across the whole drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`);
  return pass("0 page exceptions");
});


console.log("\n[ground-radar] ===== SUMMARY =====");
for (const r of results) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(5)} ${r.name}`);
console.log(`[ground-radar] exceptions: ${exceptions.length}`);
const failed = results.filter((r) => r.status === "FAIL").length;
console.log(`[ground-radar] ${results.length - failed}/${results.length} steps passed`);
process.exit(failed ? 1 : 0);
