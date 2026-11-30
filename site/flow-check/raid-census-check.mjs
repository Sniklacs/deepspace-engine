// TARGETED CHECK — REAL PROBE + DISCOVERY (raid-census crew, Nov 3 2026).
// Two local worlds through the REAL vercel-entry handler
// (flow-check/serve-entry.mjs — /api/seed and /api/world-census exist only
// in that wrapper):
//   DEFENDER grays-world    :4612 — seeded with 5 REAL warlord colonies.
//   ATTACKER draconians-world :4611 — seeded; its registry (env) points
//     grays-world at the defender's loopback, like a deployment would.
// Proof chain: direct census calls (auth + payload honesty) → UI login as
// the attacker's seeded warlord → Lab probe card launches at grays-world →
// collect → the World page report must be the DEFENDER's truth
// (5 players / 5 colonies / 0 abandoned) → the attacker's SAVE must hold
// grays-world:testwarlordN entries with the defender's REAL gameIds,
// defenses attached, and NO approxTroops — and setRaidTarget's own
// eligibility rule (active) must read them as targetable.
// Servers run from separate scratch cwds (the store's data follows cwd).
// Only this script's own PIDs are killed.
// Run: cd site && bun flow-check/raid-census-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep, screenshot } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const ROOT = "/home/hatch/workspace/raid-census-drive";
const SHOTS = new URL("./shots-census/", import.meta.url).pathname;
const DEF_PORT = 4612;
const ATK_PORT = 4611;
const DEF_BASE = `http://127.0.0.1:${DEF_PORT}`;
const ATK_BASE = `http://127.0.0.1:${ATK_PORT}`;
const SEED_KEY = "draconian-test-seed-2026";
const RAID_SECRET = "unbound-raid-test-2026"; // the code's current test default on both ends
const PROFILE = "/home/hatch/workspace/.flow-profile-census";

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
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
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

// Tap a button by EXACT text, scrolled to viewport CENTER first. The
// house findBtn scrolls with block:'nearest', which can leave a low
// button at y≈822 of an 844 viewport — under the fixed BottomNav, so
// the tap lands on the nav instead (drive run 8's proven defect).
async function tapExactCenter(text) {
  const pt = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => x.offsetParent && x.textContent.trim() === ${JSON.stringify(text)});
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
}

// Dismiss a FIRST VISIT walkthrough card if one stands on the page (it
// mounts per page on a fresh account and covers the surface under it).
// The card carries its own ✕ — tap it until the card is gone.
async function dismissFirstVisit() {
  for (let i = 0; i < 5; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) return;
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!x) return;
    await tap(page, x.x, x.y);
    await sleep(800);
  }
}

// ---------- servers ---------------------------------------------------------
const procs = [];
async function waitUp(base, label, worldId) {
  // NOTE: without DATABASE_URL the entry's health honestly self-reports
  // status "down" / database_not_configured (HTTP 503) — that is the
  // production-shaped truth (a Vercel fs is ephemeral), while locally every
  // route works on the store's filesystem battery. "Up" for this drive =
  // the world answers /api/health AS ITSELF (matching worldId), any status.
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(`${base}/api/health`);
      const j = await r.json().catch(() => null);
      if (j && j.worldId === worldId) return j;
    } catch { /* not yet */ }
    await sleep(1000);
  }
  throw new Error(`${label} never came up`);
}

import { rm } from "node:fs/promises";
// PORT PRE-FLIGHT (drive runs 10–11's lesson): a crashed probe left an
// orphan server holding 4611; the drive's own attacker failed to bind
// and every step silently played against the orphan — whose env was an
// older, wrong-shaped registry. Refuse to start on occupied ports.
for (const p of [DEF_PORT, ATK_PORT]) {
  const taken = await fetch(`http://127.0.0.1:${p}/api/health`).then(() => true).catch(() => false);
  if (taken) { console.error(`[census] port ${p} is already held by another process — kill it first (this drive kills only its own PIDs)`); process.exit(2); }
}
await rm(`${ROOT}/defender/data`, { recursive: true, force: true });
await rm(`${ROOT}/attacker/data`, { recursive: true, force: true });
await mkdir(`${ROOT}/defender`, { recursive: true });
await mkdir(`${ROOT}/attacker`, { recursive: true });
await mkdir(SHOTS, { recursive: true });

// NOTE on cwd: bun resolves the script from SITE_DIR, but the store follows
// process.cwd() — serve-entry.mjs is spawned through a shell that cds into
// the world's scratch dir first, so each world's data stays its own.
function bootWorld2({ port, scratch, env }) {
  const proc = spawn("bash", ["-c", `cd ${JSON.stringify(scratch)} && exec bun ${JSON.stringify(SITE_DIR + "flow-check/serve-entry.mjs")} ${port}`], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...env },
  });
  procs.push(proc);
  proc.stdout.on("data", (d) => process.stdout.write(d));
  proc.stderr.on("data", (d) => process.stderr.write(d));
  return proc;
}

let censusPayload = null;
try {
  // ---------- defender ----------
  bootWorld2({
    port: DEF_PORT, scratch: `${ROOT}/defender`,
    env: { WORLD_ID: "grays-world", WORLD_NAME: "The Gray Enclaves", RACE_LOCK: "grays", WORLD_TAGLINE: "Drive-local defender world." },
  });
  const defHealth = await waitUp(DEF_BASE, "defender", "grays-world");
  console.log(`[census] defender health: ${JSON.stringify(defHealth).slice(0, 160)}`);

  await step("D1", "defender seeds 5 real colonies (store-layer seed; endpoint seed is Neon-only)", async () => {
    // The endpoint seed writes raw Neon SQL and refuses without a
    // DATABASE_URL — asserted here so the gap stays documented by the
    // drive itself (field-logged by the census crew).
    const r = await fetch(`${DEF_BASE}/api/seed?key=${SEED_KEY}`, { method: "POST" });
    const j = await r.json();
    if (j.ok || j.error !== "no database") return fail(`endpoint seed answered unexpectedly: ${JSON.stringify(j).slice(0, 120)}`);
    const out = execFileSync("bash", ["-c",
      `cd ${JSON.stringify(`${ROOT}/defender`)} && WORLD_ID=grays-world bun ${JSON.stringify(SITE_DIR + "flow-check/seed-local.mjs")}`],
      { encoding: "utf8", timeout: 120000 });
    const planted = JSON.parse(out.trim().split("\n").pop());
    if (!planted.ok || planted.colonies !== 5) return fail(`seed-local said ${out.slice(0, 200)}`);
    return pass("endpoint seed refused locally (no database — known gap); store-layer seed planted 5 real colonies");
  });

  await step("D2", "census refuses a wrong secret", async () => {
    const r = await fetch(`${DEF_BASE}/api/world-census`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: "wrong-secret" }),
    });
    if (r.status !== 403) return fail(`status ${r.status}, wanted 403`);
    return pass("403 forbidden");
  });

  await step("D3", "census answers the defender's truth, clean", async () => {
    const r = await fetch(`${DEF_BASE}/api/world-census`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: RAID_SECRET }),
    });
    if (r.status !== 200) return fail(`status ${r.status}: ${(await r.text()).slice(0, 160)}`);
    const envelope = await r.json();
    censusPayload = envelope.census; // the wrapper's { ok, census } envelope, like its sibling raid routes
    if (!censusPayload) return fail(`no census in envelope: ${JSON.stringify(envelope).slice(0, 160)}`);
    if (censusPayload.worldId !== "grays-world") return fail(`worldId ${censusPayload.worldId}`);
    if (censusPayload.holderCount !== 5 || censusPayload.colonies.length !== 5) {
      return fail(`holders=${censusPayload.holderCount} colonies=${censusPayload.colonies.length}`);
    }
    const ids = censusPayload.colonies.map((c) => c.gameId).sort();
    const want = ["testwarlord1", "testwarlord2", "testwarlord3", "testwarlord4", "testwarlord5"];
    if (JSON.stringify(ids) !== JSON.stringify(want)) return fail(`ids ${ids.join(",")}`);
    const raw = JSON.stringify(censusPayload);
    for (const bad of ["approxTroops", "supplies", "embers", "depot", "\"resources\"", "loot"]) {
      if (raw.includes(bad)) return fail(`payload leaks ${bad}`);
    }
    const c0 = censusPayload.colonies[0];
    if (!c0.defenses || typeof c0.defenses.turretTotal !== "number") return fail("no defenses on first colony");
    return pass(`5 real colonies, holderCount 5, defenses present, no depot/headcount keys anywhere`);
  });

  // ---------- attacker ----------
  bootWorld2({
    port: ATK_PORT, scratch: `${ROOT}/attacker`,
    env: {
      WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
      WORLD_TAGLINE: "Drive-local attacker world.", DEBUG_WORLD: "true",
      // ServerEntry shape is { worldId, url, raceLock } — serverUrlFor
      // matches on worldId. (Drive run 9 shipped { id, ... } entries and
      // the collect honestly refused with "didn't answer": the registry
      // resolved nothing. The fail-closed refusal proved itself live.)
      WORLD_REGISTRY_JSON: JSON.stringify([
        { worldId: "draconians-world", url: ATK_BASE, raceLock: "draconians" },
        { worldId: "grays-world", url: DEF_BASE, raceLock: "grays" },
      ]),
    },
  });
  const atkHealth = await waitUp(ATK_BASE, "attacker", "draconians-world");
  console.log(`[census] attacker health: ${JSON.stringify(atkHealth).slice(0, 160)}`);

  await step("A1", "attacker seeds its own warlords", async () => {
    const out = execFileSync("bash", ["-c",
      `cd ${JSON.stringify(`${ROOT}/attacker`)} && WORLD_ID=draconians-world bun ${JSON.stringify(SITE_DIR + "flow-check/seed-local.mjs")}`],
      { encoding: "utf8", timeout: 120000 });
    const planted = JSON.parse(out.trim().split("\n").pop());
    if (!planted.ok || planted.colonies !== 5) return fail(`seed-local said ${out.slice(0, 200)}`);
    return pass("attacker seeded with 5 warlords (probes + scout tech on each)");
  });

  // ---------- browser: the probe through the real UI ----------
  const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await emulate(page, { width: 390, height: 844, dpr: 2 });
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
    if (msg.method === "Page.javascriptDialogOpening") {
      page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  });
  try {
    await page.send("Page.navigate", { url: `${ATK_BASE}/play` });
    await sleep(6000);

    await step("B0", "browser is on the LOCAL attacker build", async () => {
      const probe = await evaluate(page, `(async () => {
        try { const h = await (await fetch('/api/health')).json(); return h.worldId; } catch { return null; }
      })()`, true).catch(() => null);
      if (probe !== "draconians-world") return fail(`in-page health worldId=${probe}`);
      return pass("in-page /api/health says draconians-world");
    });

    await step("B1", "log in as the seeded attacker warlord", async () => {
      let t = await bodyText();
      // Landing door, if it stands in the way.
      if (/Tap to enter/i.test(t)) {
        const door = await findBtn(/Tap to enter/i);
        if (door) { await tap(page, door.x, door.y); await sleep(2500); t = await bodyText(); }
      }
      if (/Choose your language/i.test(t)) {
        const en = await findBtn(/English/i);
        if (en) { await tap(page, en.x, en.y); await sleep(600); }
        const cont = await findBtn(/Continue/i);
        if (cont) { await tap(page, cont.x, cont.y); await sleep(2000); t = await bodyText(); }
      }
      if (/Create an account|Sign Up/i.test(t)) {
        const tab = await findBtn("Log In", true);
        if (tab) { await tap(page, tab.x, tab.y); await sleep(800); }
      }
      await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, "testwarlord1");
      await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "test1234");
      await sleep(600);
      // The submit is the wide button under the form; log candidates first.
      const cands = await evaluate(page, `(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => ({ text: b.textContent.trim().slice(0, 40), w: Math.round(b.getBoundingClientRect().width), y: Math.round(b.getBoundingClientRect().y) })))()`);
      console.log(`[census] login candidates: ${JSON.stringify(cands).slice(0, 400)}`);
      const submit = await evaluate(page, `(() => {
        const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
        const b = bs[bs.length - 1];
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
      })()`);
      if (!submit) return fail("no wide enter/login submit found");
      await tap(page, submit.x, submit.y);
      await sleep(5000);
      t = await bodyText();
      // STRICT (run 2 lesson: a loose /Cradle/ match false-passed on the
      // auth surface while the account didn't exist yet). In-game means
      // the shell's BottomNav stands (Lab button present) and no auth
      // error is showing.
      const authErr = norm(t).match(/Incorrect password|No colony with that name/);
      if (authErr) return fail(`login refused: ${authErr[0]}`);
      const labNav = await findBtn(/^Lab$/);
      if (!labNav) { await screenshot(page, `${SHOTS}/00-login-stuck.png`); return fail(`no Lab nav after login; saw: ${norm(t).slice(0, 200)}`); }
      return pass(`in game (${submit.text}); shell nav stands`);
    });

    // Dismiss standing floats so they never cover a control (adjutant card,
    // debrief, walkthrough) — best effort, each is optional.
    for (const re of [/^Skip/i, /Not now/i, /Later/i, /Dismiss/i]) {
      const b = await findBtn(re);
      if (b) { await tap(page, b.x, b.y); await sleep(700); }
    }

    await step("B2", "Lab probe card: launch at grays-world", async () => {
      const lab = await findBtn(/^Lab$/);
      if (!lab) return fail("no Lab nav");
      await tap(page, lab.x, lab.y);
      await sleep(2500);
      await dismissFirstVisit();
      // The Lab opens on its Deploy sub-tab; the probe card lives in the
      // Research sub-tab's tree. Match the tab EXACTLY — a loose /Research/
      // also matches the Lab journal button and taps the wrong door
      // (drive run 6's defect, proven by a side probe).
      if (!await tapExactCenter("🌳 Research")) return fail("no Research sub-tab in the Lab");
      await sleep(2000);
      const anchorThere = await evaluate(page, `!!document.querySelector('#lab-scout-probes')`);
      if (!anchorThere) { await screenshot(page, `${SHOTS}/00-lab-diag.png`); return fail("research view never mounted after the centered tab tap"); }
      // The probe card sits at the bottom of the research tree (anchor
      // #lab-scout-probes) — scroll it into view before reading the page.
      await evaluate(page, `(() => { document.querySelector('#lab-scout-probes')?.scrollIntoView({ block: 'center' }); return !!document.querySelector('#lab-scout-probes'); })()`);
      await sleep(1200);
      let t = await bodyText();
      if (!/Scout Probes/i.test(t)) {
        const heads = await evaluate(page, `(() => [...document.querySelectorAll('h2, h3')].map(h => h.textContent.trim().slice(0, 40)).join(' | '))()`);
        return fail(`Lab shows no Scout Probes card; sections: ${heads}; text: ${norm(t).slice(0, 160)}`);
      }
      if (!/Probes ready:\s*5/.test(t)) return fail(`probe count not 5: ${norm(t).match(/Probes ready:[^·]*/)?.[0]}`);
      const ok = await setInputEl(`[...document.querySelectorAll('input')].find(i => /Target planet/i.test(i.placeholder || ''))`, "grays-world");
      if (!ok) return fail("no target-planet input");
      await sleep(400);
      if (!await tapExactCenter("Launch")) return fail("no Launch button");
      await sleep(2500);
      t = await bodyText();
      if (!/In flight/i.test(t) || !/grays-world/.test(t)) return fail(`no inflight row for grays-world: ${norm(t).slice(0, 240)}`);
      await screenshot(page, `${SHOTS}/01-probe-inflight.png`);
      return pass("probe in flight to grays-world");
    });

    await step("B3", "probe returns; Collect takes the real report", async () => {
      const t0 = Date.now();
      let ready = false;
      while (Date.now() - t0 < 120000 && !ready) {
        ready = await evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => b.offsetParent && b.textContent.trim() === 'Collect'))()`);
        if (!ready) await sleep(4000);
      }
      if (!ready) return fail("Collect never appeared within 120s");
      await screenshot(page, `${SHOTS}/02-probe-ready.png`);
      if (!await tapExactCenter("Collect")) return fail("Collect vanished before the tap");
      await sleep(3000);
      const t = await bodyText();
      const refusal = norm(t).match(/.{70}(didn't answer|still in flight|not found).{70}/i);
      if (refusal) { console.log(`[census] collect refusal context: …${refusal[0]}…`); return fail(`collect refused: ${refusal[0].slice(0, 160)}`); }
      const card = await evaluate(page, `(() => { const el = document.querySelector('#lab-scout-probes'); return el ? el.innerText.slice(0, 300) : 'card gone'; })()`);
      console.log(`[census] probe card after collect: ${JSON.stringify(card)}`);
      return pass("collected without refusal");
    });

    await step("B4", "World page report is the defender's truth", async () => {
      const world = await findBtn(/^World$/);
      if (!world) return fail("no World nav");
      await tap(page, world.x, world.y);
      await sleep(3000);
      await dismissFirstVisit();
      // The globe is the workstation; reports + colony cards live behind
      // the "Colonies, raids & intel" door (frame-verified).
      const gotIt = await findBtn(/^Got it$/);
      if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
      if (!await tapExactCenter("🗺️ Colonies, raids & intel")) return fail("no Colonies/intel door on the World page");
      await sleep(2500);
      const t = await bodyText();
      const m = norm(t).match(/(\d+) players, (\d+) colonies, (\d+) abandoned/);
      if (!m) { await screenshot(page, `${SHOTS}/03-world-report.png`); return fail(`no scout report line in the intel panel; saw: ${norm(t).slice(0, 300)}`); }
      if (m[1] !== "5" || m[2] !== "5" || m[3] !== "0") return fail(`report says ${m[0]} — not the defender's 5/5/0`);
      await screenshot(page, `${SHOTS}/03-world-report.png`);
      return pass(`report line: "${m[0]}" — matches the seeded defender exactly`);
    });

    await step("B5", "discovered colonies stand on the attacker's map", async () => {
      const t = norm(await bodyText());
      const names = ["Testwarlord1", "Testwarlord2", "Testwarlord3", "Testwarlord4", "Testwarlord5"].filter((n) => t.includes(n));
      await screenshot(page, `${SHOTS}/04-world-known.png`);
      if (names.length < 3) return fail(`only saw ${names.join(",") || "none"} of the discovered warlords in the intel panel`);
      return pass(`intel panel names discovered colonies: ${names.join(", ")}`);
    });
  } finally {
    try { chromeProc.kill("SIGKILL"); } catch {}
  }

  // ---------- save-file truth (the hard evidence) ----------
  await step("S1", "attacker save holds REAL grays entries — targetable, no invented intel", async () => {
    const savePath = `${ROOT}/attacker/data/saves/testwarlord1.json`;
    if (!existsSync(savePath)) return fail(`no save at ${savePath}`);
    const envelope = JSON.parse(await readFile(savePath, "utf8"));
    const st = envelope.games?.["testwarlord1"];
    if (!st) return fail(`save envelope holds no testwarlord1 game: ${Object.keys(envelope.games ?? {}).join(",")}`);
    const wm = st.worldMap;
    if (!wm) return fail("no worldMap in save");
    const rep = wm.reports?.["grays-world"];
    if (!rep || rep.playerCount !== 5 || rep.colonyCount !== 5 || rep.abandonedCount !== 0) {
      return fail(`saved report: ${JSON.stringify(rep)}`);
    }
    const keys = Object.keys(wm.known).filter((k) => k.startsWith("grays-world:"));
    if (keys.length !== 5) return fail(`grays known keys: ${keys.join(",") || "none"}`);
    for (const k of keys) {
      const e = wm.known[k];
      if (e.id !== k.split(":")[1]) return fail(`${k} carries id ${e.id}`);
      if (!e.defenses || typeof e.defenses.turretTotal !== "number") return fail(`${k} has no defenses`);
      if ("approxTroops" in e || "reverb" in e || "loot" in e) return fail(`${k} carries invented intel fields`);
      if (e.status !== "active") return fail(`${k} status ${e.status} — setRaidTarget would refuse it`);
    }
    const anyMock = Object.keys(wm.known).filter((k) => /mock-/.test(k));
    if (anyMock.length) return fail(`mock entries survive in the save: ${anyMock.join(",")}`);
    return pass("5 grays entries: real ids == save ids, defenses attached, status active (targetable), zero approxTroops/reverb/loot, zero mock entries");
  });
} finally {
  for (const p of procs) { try { p.kill("SIGKILL"); } catch {} }
}

const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[census] ${results.length - fails.length}/${results.length} PASS · exceptions: ${exceptions.length}`);
if (exceptions.length) console.log(`[census] first exceptions: ${exceptions.slice(0, 3).join(" | ")}`);
const shotDir = await readdir(SHOTS).catch(() => []);
console.log(`[census] frames: ${shotDir.join(", ")}`);
process.exit(fails.length ? 1 : 0);
