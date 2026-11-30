// FLOAT YIELD CHECK — FLOATS NEVER COVER CONTROLS (owner law,
// Nov 2 2026). Three crews caught Vaskar's appointment card sitting
// on the player's buttons: the ground stick's home, the big-bunker
// card's REPLACE / TAKE OFF / INFO row, the wide view's Defenses
// stack. This drive proves the fix on the living surfaces at
// 390x844, with the appointment GENUINELY DUE the whole time — no
// dismissAdjutant() anywhere (the turret-info drive needed one; that
// workaround is what this build retires):
//
//   A  shell: on the colony page the FULL card stands (its home).
//   B  wide view: the card has folded to its chip; the Defenses
//      stack button is the top element at its own center and opens
//      the Defenses window when tapped.
//   C  bunker picture: chip, not card; at the centers of REPLACE /
//      TAKE OFF (and INFO, on tips carrying the turret-info bundle)
//      the top element is the button itself; REPLACE arms the
//      picker, INFO opens its card where it exists.
//   D  ground view: fresh entry, wait out the late mount, then
//      press the stick at its home (93,736): the top element there
//      is the ground canvas, and the HERO MOVES (probe pose delta).
//
// Journey + seed follow the turret-info drive's proven road (fresh
// account, one real muster to persist the slice, then a dressed
// bastion written into the save).
// Run: FLOW_CDP_PORT=9719 FLOW_PORT=4731 bun flow-check/float-yield-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const { TURRETS } = await import("../src/game/war/beachheads.ts");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-floatyield";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
const SHOTS = new URL("./shots-float-yield/", import.meta.url).pathname;
await mkdir(SHOTS, { recursive: true });
const shot = async (name) => { try { await screenshot(page, `${SHOTS}/${name}`); } catch {} };
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if (r?.status === "FAIL") await shot(`fail-${id}.png`);
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    await shot(`fail-${id}.png`);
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
const setInputEl = (expr, value) => evaluate(page, `(() => {
  const inp = ${expr};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const setInput = (selector, value) => setInputEl(selector, value);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 400), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
/** The top element at a point, named: the float-yield question —
 *  WHO owns this pixel? Returns the top element's testid (its own or
 *  the nearest ancestor's), tag, and whether any Adjutant float or
 *  chip sits anywhere in the stack. */
const topAt = (x, y) => evaluate(page, `(() => {
  const els = document.elementsFromPoint(${x}, ${y});
  const tid = (e) => { let n = e; for (let d = 0; d < 5 && n; d++) { const t = n.getAttribute && n.getAttribute('data-testid'); if (t) return t; n = n.parentElement; } return null; };
  const top = els[0] || null;
  return {
    topTestId: top ? tid(top) : null,
    topTag: top ? top.tagName : null,
    stackHasFloat: els.some(e => { const t = e.getAttribute && e.getAttribute('data-testid'); return t === 'adjutant-appointment-float'; }),
    stackHasChip: els.some(e => { const t = e.getAttribute && e.getAttribute('data-testid'); return t === 'adjutant-appointment-chip'; }),
  };
})()`);
/** The yield state on screen right now. */
const yieldState = () => evaluate(page, `(() => ({
  card: !!document.querySelector('[data-testid="adjutant-appointment-float"]'),
  chip: !!document.querySelector('[data-testid="adjutant-appointment-chip"]'),
}))()`);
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

// ---------- boot (house pattern; the TLS front's 443 is shared —
// wait for a foreign front to free rather than drive their build) --
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9719}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[yield] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[yield] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
{
  const { connect } = await import("node:net");
  const portBusy = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  let waited = 0;
  while ((await portBusy()) && waited < 150000) {
    if (waited === 0) console.log("[yield] port 443 held by another crew's front — waiting for it to free…");
    await sleep(3000); waited += 3000;
  }
  if (await portBusy()) { console.error("[yield] 443 never freed — refusing to drive a foreign build"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[yield] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[yield] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- save seam (the turret-info drive's pattern) ----------
const ACCOUNT = "YieldCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st, saves);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};
const waitSave = async (pred, ms = 45000) => {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < ms) {
    last = await readSave().catch(() => null);
    if (last && pred(activeState(last))) return last;
    await sleep(1500);
  }
  return last;
};

// ---------- canvas probe (the painter's own numbers) ----------
const probeCall = (method, ...args) => evaluate(page, `(() => {
  const c = document.querySelector('[data-testid="beachhead-view"] canvas');
  if (!c || !c.__bhProbe) return null;
  const f = c.__bhProbe[${JSON.stringify(method)}];
  return typeof f === "function" ? f(${args.map((a) => JSON.stringify(a)).join(",")}) : null;
})()`).catch(() => null);
const canvasGeo = async () => evaluate(page, `(() => {
  const cs = [...document.querySelectorAll('canvas')];
  const c = cs.find(x => x.clientWidth > 200 && x.clientHeight > 200);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`);
let seedInfo = null;
const tapGun = async (kind) => {
  const geo = await canvasGeo();
  if (!geo || !seedInfo) return false;
  const pt = await probeCall("gunAt", seedInfo.crowdedId, kind);
  if (!pt) return false;
  await tap(page, geo.x + pt[0], geo.y + pt[1]);
  return true;
};
const panBunkerToCenter = async () => {
  const { drag } = await import("./lib.mjs");
  for (let i = 0; i < 3; i++) {
    const geo = await canvasGeo();
    if (!geo || !seedInfo) return false;
    const bp = await probeCall("bunkerScreen", seedInfo.crowdedId);
    if (!bp) return false;
    const dx = geo.w / 2 - bp[0], dy = geo.h / 2 - bp[1];
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return true;
    await drag(page, geo.x + geo.w / 2, geo.y + geo.h / 2, geo.x + geo.w / 2 + dx, geo.y + geo.h / 2 + dy);
    await sleep(600);
  }
  return true;
};

// ---------- shared UI helpers (house) ----------
// NOTE: no dismissAdjutant here BY DESIGN — see the header. The
// walkthrough/debrief dismissals remain: those cards are their
// surfaces' own teachers, not this law's subject.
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
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const exitBattle = async () => {
  const got = await findBtn("Got it", true).catch(() => null);
  if (got) { await tap(page, got.x, got.y); await sleep(600); }
  if (await byTestId("battle-result-exit")) { await tapTestId("battle-result-exit"); await sleep(2000); return true; }
  if (await byTestId("battle-scene-close")) { await tapTestId("battle-scene-close"); await sleep(2000); return true; }
  const skip = await findBtn(/Skip/i).catch(() => null);
  if (skip) { await tap(page, skip.x, skip.y); await sleep(1500); return true; }
  return false;
};
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await exitBattle();
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) {
      await dismissCard();
      return true;
    }
  }
  return false;
};
const bigOpen = async () => !!(await byTestId("big-bunker"));
const closeBig = async () => {
  if (!(await bigOpen())) return true;
  await tapTestId("big-bunker-close");
  const t0 = Date.now();
  while (Date.now() - t0 < 6000) {
    if (!(await bigOpen())) return true;
    await sleep(500);
  }
  return false;
};
const selectSpotByKind = async (kind) => {
  const want = TURRETS[kind].name;
  const id = await evaluate(page, `(() => {
    const els = [...document.querySelectorAll('[data-testid^="big-spot-"]')].filter(e => !(e.getAttribute('data-testid') || '').includes('naked'));
    const el = els.find(e => (e.getAttribute('aria-label') || '') === ${JSON.stringify(want)});
    return el ? el.getAttribute('data-testid') : null;
  })()`);
  if (!id) return null;
  if (!(await tapTestId(id))) return null;
  await sleep(600);
  const sel = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return !!e && (e.className || '').includes('ring-white'); })()`);
  return sel ? id : null;
};

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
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
      const { drag } = await import("./lib.mjs");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "YieldCrew Cradle");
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

// ---------- Journey 0.15 — one REAL muster order (the persistence trigger) ----------
await step("0.15", "Barracks: one real muster order — the mutation that persists the beachhead slice", async () => {
  let troopsUp = false;
  for (let i = 0; i < 10 && !troopsUp; i++) {
    await dismissCard();
    await tapNav("nav-troops");
    await sleep(2000);
    troopsUp = !!(await byTestId("troops-tab"));
  }
  if (!troopsUp) return fail("troops-tab absent on the Barracks page");
  let started = false;
  for (let attempt = 0; attempt < 2 && !started; attempt++) {
    await dismissCard();
    const ok = await setInput(`document.querySelector('#muster-count-bulwark')`, "2");
    if (!ok) return fail("no muster-count input for bulwark");
    await sleep(250);
    if (!(await tapTestId("muster-bulwark"))) return fail("no muster button for bulwark");
    await sleep(1500);
    started = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="muster-bulwark"]'); return !!b && /Training/.test(b.textContent || ''); })()`).catch(() => false);
  }
  if (!started) return fail("the bulwark muster never showed Training after 2 attempts");
  const landed = await waitSave((st) => (st?.beachheads ?? []).length > 0, 20000);
  if (!landed) return fail("the muster saved, but the beachhead slice still is not in the file");
  return pass("muster order placed through the real UI; the save now carries the beachhead slice");
});

// ---------- Journey 0.2 — the seam: one dressed bastion ----------
await step("0.2", "seed: held bastion — Trebuchet + Double Chaingun + EMP as kit, Thresher fielded", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered for the seed visit");
  const landed = await waitSave((st) => (st?.beachheads ?? []).length > 0);
  if (!landed || !(activeState(landed).beachheads ?? []).length) {
    return fail("the beachhead slice never persisted to the save (waited 45s)");
  }
  const before = await readSave();
  const gameId = before.activeGameId;
  const playerName = activeState(before).playerName ?? ACCOUNT;
  const now = Date.now();
  let picked = null;
  await seedSave((st) => {
    st.resources = { ...(st.resources ?? {}), supplies: 5000, warplate: 500, plasma: 300 };
    st.techsResearched = [...new Set([...(st.techsResearched ?? []), "defense_1", "defense_2", "defense_3", "defense_4", "defense_5"])];
    const bh = (st.beachheads ?? [])[0];
    if (!bh) throw new Error("no beachhead slice in the save");
    const bs = bh.bunkers ?? [];
    const mine = { colonyId: gameId, colonyName: playerName, worldId: gameId };
    const free = (b) => !b.garrison && !b.conversion;
    const nearWorld = (tx, ty) => (a, b) => (Math.abs(a.x - tx) + Math.abs(a.y - ty)) - (Math.abs(b.x - tx) + Math.abs(b.y - ty));
    const fitXY = (b) => ({
      x: (b.x - 0.5) * 382 + 195,
      y: 394 - (b.y - 0.5) * 382 * ((788 / 390) * 0.86),
    });
    const inOpen = (b) => {
      const p = fitXY(b);
      return p.x > 70 && p.x < 385 && p.y > 110 && p.y < 590 && !(p.x < 320 && p.y > 560);
    };
    const crowded = bs.filter((b) => b.size === "fortress" && free(b) && inOpen(b)).sort(nearWorld(0.5, 0.5))[0]
      ?? bs.filter((b) => b.size === "bastion" && free(b) && inOpen(b)).sort(nearWorld(0.5, 0.5))[0]
      ?? bs.filter((b) => b.size === "fortress" && free(b)).sort(nearWorld(0.42, 0.55))[0]
      ?? bs.filter((b) => b.size === "bastion" && free(b)).sort(nearWorld(0.42, 0.55))[0];
    if (!crowded) throw new Error("seed pick failed: no free fortress or bastion");
    crowded.garrison = { owner: mine, parts: [{ type: "bulwark", tier: 1, count: 6 }], committedAt: now - 3600000 };
    crowded.depot = 60;
    crowded.emplaced = [
      { kind: "trebuchet", name: "Trebuchet", readyAt: now - 60000, placedAt: now - 3600000 },
      { kind: "chaingun", name: "Double Chaingun Turret", readyAt: now - 60000, placedAt: now - 3500000 },
      { kind: "emp-turret", name: "EMP Turret", readyAt: now - 60000, placedAt: now - 3400000 },
    ];
    st.turretPacks = {
      packs: { chaingun: 1 },
      building: [],
      fielded: [
        { id: "pt-seed-thresher-1", kind: "rocket-turret", spotId: crowded.id, chair: "bench", status: "live", readyAt: now - 60000 },
      ],
    };
    picked = { crowdedId: crowded.id, crowdedXY: { x: crowded.x, y: crowded.y } };
  });
  seedInfo = picked;
  if (!seedInfo) return fail("seed pick never landed");
  const after = await readSave();
  const st = activeState(after);
  const cb = (st.beachheads ?? []).flatMap((bh) => bh.bunkers ?? []).find((x) => x.id === seedInfo.crowdedId);
  if ((cb?.emplaced ?? []).length !== 3) return fail("the seeded kit did not persist in the save");
  return pass(`bastion ${seedInfo.crowdedId} dressed: 3 kit + 1 fielded`);
});

// ---------- Leg A — the shell: the card stands at home ----------
// The appointment's gate includes placeWalked("cradle") — and the
// road in above walked barracks/beachhead/world but never the
// Cradle itself (its first-visit walk never fired during founding:
// the persisted progress from run 1 reads places=[barracks,
// beachhead, world]). So walk it deliberately, the player's way:
// enter the Colony (the cradle's tab), let its walkthrough fire,
// ✕ it — the ✕ records the place. Only then is the card due.
await step("A", "shell (colony): walk the Cradle, then with the appointment due the FULL card stands — its home surface is unchanged", async () => {
  for (let i = 0; i < 10; i++) {
    await exitBattle();
    if (await tapNav("nav-colony")) await sleep(1800);
    await dismissCard();
    await sleep(800);
    const ys = await yieldState();
    if (ys.card) {
      await shot("a-shell-card.png");
      return pass("adjutant-appointment-float present on the colony page; the appointment is DUE for every leg below");
    }
    await sleep(1200);
  }
  const ys = await yieldState();
  return fail(`the appointment card never stood in the shell (card=${ys.card} chip=${ys.chip}) — due-ness unproven, later legs would be vacuous`);
});

// ---------- Leg B — the wide view: chip + Defenses stack ----------
await step("B", "wide view: chip not card; the Defenses button owns its center and opens its window", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  await sleep(2500); // outlast the float's late mount
  const ys = await yieldState();
  if (ys.card) { await shot("b-card-on-wide.png"); return fail("the FULL appointment card is standing on the wide view"); }
  if (!ys.chip) return fail("no chip on the wide view either — the float vanished instead of yielding");
  const btn = await byTestId("beachhead-defenses-open");
  if (!btn) return fail("no Defenses button on the wide view");
  const top = await topAt(Math.round(btn.x), Math.round(btn.y));
  if (top.stackHasFloat) return fail("the appointment float is in the Defenses button's element stack");
  if (top.topTestId !== "beachhead-defenses-open") return fail(`top element at the Defenses center is ${top.topTag}/${top.topTestId}, not the button`);
  if (!(await tapTestId("beachhead-defenses-open"))) return fail("Defenses tap did not land");
  await sleep(900);
  const win = await byTestId("beachhead-defenses-window");
  if (!win) return fail("the Defenses window never opened after the tap");
  await shot("b-defenses-open.png");
  await tapTestId("beachhead-defenses-open"); // toggle it shut again
  await sleep(600);
  return pass("chip shown, card absent; Defenses button is top at its center and its window opened on tap");
});

// ---------- Leg C — the bunker picture: the action row is the player's ----------
await step("C", "bunker picture: REPLACE / TAKE OFF / INFO own their centers with the appointment due", async () => {
  if (!seedInfo) return fail("no seed");
  if (!(await byTestId("beachhead-view"))) { if (!(await gotoBeachhead())) return fail("beachhead page never rendered"); }
  await sleep(1200);
  await panBunkerToCenter();
  let opened = false;
  for (const kind of ["trebuchet", "chaingun", "emp-turret", "rocket-turret"]) {
    if (!(await tapGun(kind))) continue;
    await sleep(1100);
    if (await bigOpen()) { opened = true; break; }
  }
  if (!opened) {
    const geo = await canvasGeo();
    const bp = geo && (await probeCall("bunkerScreen", seedInfo.crowdedId));
    if (geo && bp) { await tap(page, geo.x + bp[0], geo.y + bp[1]); await sleep(1300); }
  }
  if (!(await bigOpen())) return fail("the big bunker never opened");
  const ys = await yieldState();
  if (ys.card) { await shot("c-card-on-bunker.png"); return fail("the FULL appointment card is standing over the bunker picture"); }
  if (!ys.chip) return fail("no chip over the bunker picture — the float vanished instead of yielding");
  if (!(await selectSpotByKind("trebuchet"))) return fail("could not select the Trebuchet spot in the picture");
  await sleep(500);
  // REPLACE / TAKE OFF stand in this base. INFO joins this row with
  // the turret-info bundle (1f31e6c, still in the pour queue at this
  // base) — where it exists it is held to the same law; where it
  // does not, the note says so rather than failing the row.
  let infoSeen = false;
  for (const id of ["big-replace", "big-takeoff", "big-info"]) {
    const b = await byTestId(id);
    if (!b) {
      if (id === "big-info") continue;
      return fail(`no ${id} in the picture's action row`);
    }
    if (id === "big-info") infoSeen = true;
    const top = await topAt(Math.round(b.x), Math.round(b.y));
    if (top.stackHasFloat) return fail(`the appointment float is in ${id}'s element stack`);
    if (top.topTestId !== id) return fail(`top element at ${id}'s center is ${top.topTag}/${top.topTestId}, not the button`);
  }
  // INFO works (on tips that carry it):
  if (infoSeen) {
    if (!(await tapTestId("big-info"))) return fail("INFO tap did not land");
    await sleep(700);
    if (!(await byTestId("turret-info-card"))) return fail("the info card never opened from INFO");
    await tapTestId("turret-info-close");
    await sleep(500);
  }
  // REPLACE works (arms the picker), then cancel the ghost:
  if (!(await tapTestId("big-replace"))) return fail("REPLACE tap did not land");
  await sleep(700);
  const picker = await byTestId("big-picker");
  if (!picker) return fail("REPLACE never armed the picker");
  await shot("c-action-row.png");
  const cancel = await byTestId("big-ghost-cancel");
  if (cancel) { await tap(page, cancel.x, cancel.y); await sleep(500); }
  await closeBig();
  return pass(`chip shown, card absent; REPLACE / TAKE OFF own their centers; REPLACE armed the picker; ${infoSeen ? "INFO owns its center and opened its card" : "INFO not in this base (lands with the turret-info bundle) — row verbs proven"}`);
});

// ---------- Leg D — the ground: the stick's home is the player's ----------
await step("D", "ground view: fresh entry + late-mount wait, press at the stick's home (93,736) — the hero moves", async () => {
  await closeBig().catch(() => {});
  if (!(await byTestId("beachhead-view"))) { if (!(await gotoBeachhead())) return fail("beachhead page never rendered"); }
  await sleep(1000);
  const door = await byTestId("beachhead-take-ground");
  if (!door) return fail("no Take-the-ground door on the wide view");
  await tap(page, door.x, door.y);
  let probeUp = false;
  for (let i = 0; i < 20 && !probeUp; i++) {
    probeUp = await evaluate(page, `(() => [...document.querySelectorAll('canvas')].some((x) => x.__ground))()`).catch(() => false);
    if (!probeUp) await sleep(1000);
  }
  if (!probeUp) { await shot("d-ground-noprobe.png"); return fail("the ground view never mounted (no __ground probe)"); }
  // The bug's signature was a LATE mount: give the float every
  // chance to arrive and cover the stick, then judge the surface.
  await sleep(6000);
  const ys = await yieldState();
  if (ys.card) { await shot("d-card-on-ground.png"); return fail("the FULL appointment card mounted over the ground view"); }
  if (!ys.chip) return fail("no chip on the ground view — the float vanished instead of yielding");
  const top = await topAt(93, 736);
  if (top.stackHasFloat) return fail("the appointment float is in the element stack at the stick's home (93,736)");
  const poseOf = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); return c ? c.__ground.pose() : null; })()`);
  const p0 = await poseOf();
  if (!p0) return fail("the ground probe reads no pose");
  const { drag } = await import("./lib.mjs");
  // Press at the stick's home and push forward, twice — a real
  // thumb, not a click: down at (93,736), travel up, release.
  await drag(page, 93, 736, 93, 606, 14);
  await sleep(700);
  await drag(page, 93, 736, 93, 606, 14);
  await sleep(700);
  const p1 = await poseOf();
  if (!p1) return fail("the ground probe lost the pose after the press");
  const moved = Math.hypot((p1.x ?? 0) - (p0.x ?? 0), (p1.z ?? 0) - (p0.z ?? 0));
  await shot("d-ground-after-press.png");
  if (!(moved > 0.3)) return fail(`the hero did not move (pose ${JSON.stringify(p0)} → ${JSON.stringify(p1)}, Δ=${moved.toFixed(2)}m) — the press was eaten`);
  // Leave the ground the lawful way.
  if (await byTestId("ground-exit")) { await tapTestId("ground-exit"); await sleep(1500); }
  return pass(`top at (93,736) = ${top.topTag}/${top.topTestId}; hero moved Δ=${moved.toFixed(2)}m under a press at the stick's home`);
});

await step("Z", "exceptions tally", async () => {
  if (exceptions.length) return fail(`${exceptions.length} JS exceptions: ${exceptions.slice(0, 3).join(" ;; ")}`);
  return pass("0 JS exceptions");
});

console.log(`\n[yield] ${results.filter(r => r.status === "PASS").length}/${results.length} PASS`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some(r => r.status === "FAIL") ? 1 : 0);
