// TARGETED CHECK — BEACHHEAD SLICE 1, THE SATELLITE READ (owner ruling
// Oct 22 2026): satellites show a bunker OCCUPIED (and whose) plus its
// size/capacity and OUTSIDE DEFENSES — the garrison COUNT of another
// holder stays unknown, even mid-attack. Driven at phone size
// (390×844, touch) on a fresh profile against a locally served build
// of the current tree, house method (same boot as squad-check.mjs):
// land → found → Barracks muster (4 each of bulwark / reaver / longeye
// / warden on parallel queues, 16 bodies) → Beachhead page → tap-scan
// the canvas until a Chorus-held bunker's sheet opens → assert the
// sheet shows size + capacity + the holder's name + the defenses line
// and NONE of the seeded G3 counts ("6 bulwark" / "3 longeye" /
// "2 thunder" / "2 warden", nor a 13-strong garrison figure) →
// tap-scan to an EMPTY bunker, garrison it with 2 bulwarks through
// the real orders UI → assert the sheet then shows the own troop line
// and the "{n} / {cap} inside" line → tap-scan to an empty OUTPOST
// (holds 12), attempt a 14-strong garrison order → assert the server's
// capacity refusal line appears. 0 JS exceptions throughout.
//
// The tap-scan: bunkers sit on a 10-column × 5-row node grid per
// sector pair (layout v2); the scan taps the expected cell centres
// (with ±y probes for the deterministic jitter) and reads the bunker
// panel after each tap — a real tap on the real canvas, never a state
// injection. The panel is closed between probes (it overlays the
// field's lower rows).
// NOTE: no screenshots — Page.captureScreenshot wedges this canvas's
// CDP session outright (run10: the capture timed out and every later
// evaluate hung). Evidence here is panel text, quoted in the notes.
// Run: cd site && bun flow-check/beachhead-slice1-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4524);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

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
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notVerified = (note) => ({ status: "NOT VERIFIED", note });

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
const setInput = (selector, value) => setInputEl(selector, value);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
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

// ---------- boot (house pattern, copied from squad-check.mjs) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[bh1] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[bh1] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[bh1] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[bh1] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "BhCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    // The form is SSR-rendered: inputs set before hydration are reset
    // to React's empty state and the submit silently no-ops (the
    // founding flake of runs 12/14). Set, wait, READ BACK — retry
    // until the values survive a beat, which proves hydration holds
    // them; only then submit.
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
  // The planet/founding sequence can miss on timing (the star map's
  // __planets not yet painted, a claim tap landing early) — run it
  // twice before declaring the road in broken.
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "BhCrew Cradle");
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

// FIRST VISIT walkthrough cards float over the bottom nav (house probes).
const dismissCard = async () => {
  // Find the card's OWN ✕: a ✕ button with a near ancestor whose text
  // carries FIRST VISIT and is card-sized (the app root also contains
  // the card's text — an unbounded ancestor walk taps the wrong ✕ and
  // the card keeps eating nav taps, advancing its tour instead).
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
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};

// ---------- Journey 0.2 — muster a real force (parallel queues) ----------
let musteredTotal = 0;
// Nav taps can be swallowed by a first-visit card landing between the
// dismiss and the tap — retry the whole road (dismiss → tap → check)
// until the target surface actually renders.
const gotoTroops = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-troops");
    await sleep(2000);
    if (await byTestId("troops-tab")) return true;
  }
  return false;
};
let musteredByType = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
// Truth read: the Garrison section itself (aria-labelled), per type.
const garrisonSection = async () => {
  const raw = await evaluate(page, `(() => { const sec = document.querySelector('section[aria-label="Garrison"]'); if (sec) return sec.textContent; const tab = document.querySelector('[data-testid="troops-tab"]'); return tab ? tab.textContent : null; })()`).catch(() => null);
  if (raw === null) return null;
  const totalM = /(\d+) \/ \d+ troops/.exec(raw);
  const by = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
  const byM = /Bulwark(\d+)Reaver(\d+)Longeye(\d+)Thunder(\d+)Warden(\d+)/.exec(raw.replace(/\s+/g, ""));
  if (byM) { by.bulwark = Number(byM[1]); by.reaver = Number(byM[2]); by.longeye = Number(byM[3]); by.thunder = Number(byM[4]); by.warden = Number(byM[5]); }
  return { total: totalM ? Number(totalM[1]) : -1, by, raw: norm(raw) };
};
await step("0.2", "Barracks: muster 4 of every type (20 bodies, parallel queues)", async () => {
  if (!(await gotoTroops())) return fail("troops-tab absent on the Barracks page");
  const before = await garrisonSection();
  if (before && before.total >= 20) { musteredTotal = before.total; musteredByType = before.by; return pass(`garrison already holds ${before.total}`); }
  for (const type of ["bulwark", "reaver", "longeye", "thunder", "warden"]) {
    let started = false;
    for (let attempt = 0; attempt < 2 && !started; attempt++) {
      await dismissCard();
      const ok = await setInput(`document.querySelector('#muster-count-${type}')`, "4");
      if (!ok) return fail(`no muster-count input for ${type}`);
      await sleep(250);
      if (!(await tapTestId(`muster-${type}`))) return fail(`no muster button for ${type}`);
      await sleep(1500);
      started = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="muster-${type}"]'); return !!b && /Training/.test(b.textContent || ''); })()`).catch(() => false);
    }
    if (!started) return fail(`muster for ${type} never showed Training after 2 attempts`);
  }
  // 4 per queue × 30s/troop = ~120s on parallel queues; poll the
  // Garrison section until every queue has landed (total 20). The
  // queues are server-side — if the Barracks page's reads go dark
  // mid-poll (flaky renderer), re-navigate and keep polling; the
  // training continues either way.
  const t0 = Date.now();
  let darkPolls = 0;
  while (Date.now() - t0 < 300000) {
    await sleep(5000);
    const sec = await garrisonSection().catch(() => null);
    if (sec) { musteredTotal = sec.total; musteredByType = sec.by; darkPolls = 0; }
    else if (++darkPolls >= 6) { darkPolls = 0; await gotoTroops().catch(() => {}); }
    if (musteredTotal >= 20) break;
  }
  if (musteredTotal < 2) {
    const head = norm(await bodyText().catch(() => "")).slice(0, 160);
    return fail(`garrison total after muster window: ${musteredTotal}; body head: "${head}"`);
  }
  return pass(`garrison total ${musteredTotal} — by type ${JSON.stringify(musteredByType)} (own-garrison leg needs ≥2 bulwark; over-capacity leg needs ≥15 total)`);
});

// ---------- Beachhead helpers ----------
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) {
      // The beachhead's own first-visit card lands after arrival and
      // overlays the field — clear it before any canvas tap.
      await dismissCard();
      return true;
    }
  }
  return false;
};
const panelText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-bunker-panel"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const closePanel = async () => {
  const btn = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!el) return null;
    const b = el.querySelector('button[aria-label="Close bunker panel"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (btn) { await tap(page, btn.x, btn.y); await sleep(250); }
};
// Canvas geometry + the candidate tap points (layout grid centres,
// ±y probes for the deterministic in-cell jitter).
const scanPoints = async () => {
  const geo = await evaluate(page, `(() => {
    const cs = [...document.querySelectorAll('canvas')];
    const c = cs.find(x => x.clientWidth > 200 && x.clientHeight > 200);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  })()`);
  if (!geo) return null;
  const centres = [];
  const offsets = [];
  // World→screen at fit zoom (the view opens at fit): px = (wx-0.5)*scale + W/2,
  // py = H/2 - (wy-0.5)*scale*ySquash, scale = W*0.98, ySquash = (H/W)*0.86.
  const scale = geo.w * 0.98;
  const ySquash = (geo.h / Math.max(1, geo.w)) * 0.86;
  for (let row = 0; row < 5; row++) {
    const wy = (row + 0.5) / 5;
    const cy = geo.y + geo.h / 2 - (wy - 0.5) * scale * ySquash;
    for (let col = 0; col < 10; col++) {
      const wx = (col + 0.5) / 10;
      const cx = geo.x + (wx - 0.5) * scale + geo.w / 2;
      centres.push({ x: cx, y: cy });
      offsets.push({ x: cx, y: cy - 34 }, { x: cx, y: cy + 34 });
    }
  }
  // Cell centres first (they hit in practice — the pick radius covers
  // most jitter); the ±y probes are the second pass for stubborn cells.
  return [...centres, ...offsets];
};
// Tap-scan until the open panel satisfies pred(panelText); returns the
// panel text or null. Each probe closes the previous panel first.
// Distinct panel texts seen are kept in scanSamples for diagnostics.
let scanSamples = [];
const scanFor = async (pred, maxProbes = 170) => {
  scanSamples = [];
  const pts = await scanPoints();
  if (!pts) return null;
  let n = 0;
  for (const p of pts) {
    if (n++ >= maxProbes) break;
    await closePanel();
    await tap(page, p.x, p.y);
    await sleep(320);
    const txt = await panelText().catch(() => null);
    if (txt && !scanSamples.includes(txt)) scanSamples.push(txt);
    if (txt && pred(txt)) return txt;
  }
  return null;
};
const setPanelCount = async (idx, value) => evaluate(page, `(() => {
  const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
  if (!panel) return false;
  const inputs = [...panel.querySelectorAll('input[type="number"]')];
  const inp = inputs[${idx}];
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const tapPanelBtn = async (reSrc) => {
  const btn = await evaluate(page, `(() => {
    const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!panel) return null;
    const b = [...panel.querySelectorAll('button')].find(x => ${reSrc}.test(x.textContent || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: !!b.disabled, text: (b.textContent || '').trim().slice(0, 60) };
  })()`);
  if (!btn || btn.disabled) return btn;
  await tap(page, btn.x, btn.y);
  return btn;
};

// ---------- Journey 1 — a Chorus bunker reads satellite-honest ----------
let chorusPanel = null;
await step("1.1", "open the Beachhead page", async () => {
  console.log(`[bh1] diagnostic: musteredTotal at beachhead leg = ${musteredTotal}`);
  if (!(await gotoBeachhead())) return fail("beachhead page/view never rendered");
  await sleep(1500);
  return pass("the wide view is on its own page");
});
await step("1.2", "Chorus sheet: size + capacity + holder + defenses, NO seeded counts", async () => {
  chorusPanel = await scanFor((txt) => /The Chorus/.test(txt) && /Held by/.test(txt));
  if (!chorusPanel) return fail(`tap-scan never opened a Chorus-held bunker sheet; panels seen: ${scanSamples.slice(0, 3).join(" || ").slice(0, 300)}`);
  const sizeM = /(Outpost|Bastion|Fortress) bunker — holds (12|24|48)/.exec(chorusPanel);
  if (!sizeM) return fail(`size + capacity line missing: "${chorusPanel.slice(0, 220)}"`);
  if (!/Held by The Chorus \([^)]+\) — garrison strength unknown to satellites\./.test(chorusPanel))
    return fail(`held-by line is not the satellite-honest one: "${chorusPanel.slice(0, 260)}"`);
  if (!/Outside defenses: none visible/.test(chorusPanel))
    return fail(`outside-defenses line missing: "${chorusPanel.slice(0, 260)}"`);
  // THE LEAK CHECK — the seeded G3 Bulwark garrison is 6 bulwark /
  // 3 longeye / 2 thunder / 2 warden = 13 bodies. None of those
  // per-type figures, and no 13-strong garrison figure, may appear.
  // (The orders picker lists the VIEWER's own home counts by type —
  // this probe mustered 4/4/4/0/4, which cannot spell the seed line.)
  for (const leak of ["6 bulwark", "3 longeye", "2 thunder", "2 warden"]) {
    if (chorusPanel.includes(leak)) return fail(`LEAK: sheet shows seeded "${leak}": "${chorusPanel.slice(0, 260)}"`);
  }
  if (/13 \/ \d+ inside/.test(chorusPanel) || /— 13\b/.test(chorusPanel) || /13 bulwark|13 reaver|13 longeye|13 thunder|13 warden/.test(chorusPanel))
    return fail(`LEAK: a 13-strong garrison figure appears: "${chorusPanel.slice(0, 260)}"`);
  return pass(`sheet: "${sizeM[0]}"; held-by reads strength-unknown; defenses line present; no seed counts — panel: "${chorusPanel.slice(0, 200)}"`);
});

// ---------- Journey 2 — garrison an EMPTY bunker with own troops ----------
await step("2.1", "garrison an empty bunker (2 bulwarks) — own counts + inside line show", async () => {
  if (musteredTotal < 2 || musteredByType.bulwark < 2) return fail(`only ${musteredTotal} troops mustered (${musteredByType.bulwark} bulwark) — cannot garrison`);
  const emptyPanel = await scanFor((txt) => /Empty\. Whoever moves troops in/.test(txt));
  if (!emptyPanel) return fail(`tap-scan never opened an empty bunker's sheet; panels seen: ${scanSamples.slice(0, 3).join(" || ").slice(0, 300)}`);
  const sizeM = /(Outpost|Bastion|Fortress) bunker — holds (12|24|48)/.exec(emptyPanel);
  if (!sizeM) return fail(`empty sheet lacks the size line too: "${emptyPanel.slice(0, 200)}"`);
  const cap = Number(sizeM[2]);
  // Orders UI: troop inputs are in TROOP_TYPES order (bulwark first).
  if (!(await setPanelCount(0, "2"))) return fail("bulwark count input absent in the orders panel");
  await sleep(400);
  const btn = await tapPanelBtn("/Garrison/");
  if (!btn) return fail("no Garrison order button in the panel");
  if (btn.disabled) return fail("Garrison button disabled after picking 2 bulwarks");
  // The order round-trips the server; the sheet re-reads held-by-you.
  let after = null;
  for (let i = 0; i < 12; i++) {
    await sleep(1500);
    after = await panelText().catch(() => null);
    if (after && /Held by/.test(after) && /inside/.test(after)) break;
  }
  if (!after) return fail("panel gone after the garrison order");
  if (!/2 bulwark/.test(after)) return fail(`own troop line missing after garrisoning: "${after.slice(0, 260)}"`);
  const insideM = new RegExp(`2 / ${cap} inside`).exec(after);
  if (!insideM) return fail(`"2 / ${cap} inside" line missing: "${after.slice(0, 260)}"`);
  if (/garrison strength unknown/.test(after)) return fail("own garrison must NOT read as strength-unknown");
  return pass(`own sheet shows "2 bulwark" and "2 / ${cap} inside" — panel: "${after.slice(0, 200)}"`);
});

// ---------- Journey 3 — over-capacity order is refused by the server ----------
await step("3.1", "over-capacity garrison into an outpost (holds 12) is refused", async () => {
  // Remaining after Journey 2 spent 2 bulwarks — read off the muster
  // truth table, in TROOP_TYPES order (bulwark, reaver, longeye,
  // thunder, warden). Build an order of 13+ from what actually remains.
  const remainingBy = { ...musteredByType, bulwark: Math.max(0, musteredByType.bulwark - 2) };
  const remaining = Object.values(remainingBy).reduce((a, b) => a + b, 0);
  if (remaining <= 12) return notVerified(`only ${remaining} troops remain after the own-garrison leg — an over-capacity order (>12) cannot be mustered in probe time`);
  const outpostPanel = await scanFor((txt) => /Outpost bunker — holds 12/.test(txt) && /Empty\. Whoever moves troops in/.test(txt));
  if (!outpostPanel) return notVerified(`tap-scan found no EMPTY outpost bunker on this front — the refusal leg has no stage; panels seen: ${scanSamples.slice(0, 2).join(" || ").slice(0, 200)}`);
  const order = ["bulwark", "reaver", "longeye", "thunder", "warden"];
  const picks = order.map((ty) => remainingBy[ty]);
  // Trim from the end until the order is 13..remaining (still > 12).
  let pickTotal = picks.reduce((a, b) => a + b, 0);
  for (let i = picks.length - 1; i >= 0 && pickTotal > 14; i--) {
    const cut = Math.min(picks[i], pickTotal - 14);
    picks[i] -= cut; pickTotal -= cut;
  }
  for (let i = 0; i < picks.length; i++) {
    const okSet = await setPanelCount(i, String(picks[i]));
    if (!okSet) return fail(`troop input #${i} absent in the outpost orders panel`);
    await sleep(120);
  }
  await sleep(400);
  const total = picks.reduce((a, b) => a + b, 0);
  // Verify the UI actually holds the intended order before tapping —
  // a silently dropped input would send a legal under-cap order.
  const uiSum = await evaluate(page, `(() => { const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]'); if (!panel) return -1; return [...panel.querySelectorAll('input[type="number"]')].reduce((a, inp) => a + (Number(inp.value) || 0), 0); })()`);
  if (uiSum !== total) return fail(`orders panel holds ${uiSum} troops, intended ${total} — an input set was dropped`);
  const btn = await tapPanelBtn("/Garrison/");
  if (!btn) return fail("no Garrison order button in the outpost panel");
  if (btn.disabled) return fail(`Garrison button disabled with ${total} troops picked`);
  // The refusal rides the toast (4s) — poll the body for it.
  let seen = "";
  for (let i = 0; i < 14; i++) {
    await sleep(500);
    const t = norm(await bodyText().catch(() => ""));
    if (/holds 12/.test(t) && /would put/.test(t)) { seen = t; break; }
  }
  if (!seen) {
    const afterPanel = await panelText().catch(() => null);
    // Distinguish "tap never fired" from "server refused but the line
    // never rendered": issue a LEGAL 12-order in the same panel. If it
    // lands, the tap path is live and the 14-order was refused by the
    // server — with its line swallowed (the beachhead full-screen
    // branch renders no toast; see the fail note).
    let legalNote = "legal follow-up not attempted";
    try {
      // Trim the 14-order to exactly 12: zero the first non-zero input.
      const trimIdx = picks.findIndex((n) => n > 0);
      if (trimIdx >= 0) {
        await setPanelCount(trimIdx, "0");
        await sleep(300);
        const btn2 = await tapPanelBtn("/Garrison/");
        if (btn2 && !btn2.disabled) {
          for (let i = 0; i < 10; i++) {
            await sleep(1200);
            const p2 = await panelText().catch(() => null);
            if (p2 && /Held by/.test(p2) && /12 \/ 12 inside/.test(p2)) { legalNote = `legal 12-order LANDED in the same panel ("12 / 12 inside") — the tap path is live; the 14-order was refused server-side and its line never rendered`; break; }
            if (i === 9) legalNote = `legal follow-up did not land either; panel: "${(p2 || "").slice(0, 160)}"`;
          }
        } else legalNote = "legal follow-up button missing/disabled";
      }
    } catch (e) { legalNote = `legal follow-up errored: ${String(e.message || e).slice(0, 120)}`; }
    return fail(`no capacity refusal line appeared after ordering ${total} into a 12-cap outpost; panel after the 14-order: "${(afterPanel || "").slice(0, 200)}"; ${legalNote}`);
  }
  const m = /That outpost bunker holds 12 — this order would put (\d+) inside\./.exec(seen);
  if (!m) return fail(`refusal line malformed: "…${seen.slice(Math.max(0, seen.indexOf("That outpost") - 20), seen.indexOf("That outpost") + 90)}"`);
  if (Number(m[1]) !== total) return fail(`refusal names ${m[1]} inside, expected the ordered ${total}`);
  return pass(`server refused in its own words: "${m[0]}"`);
});

// ---------- Exceptions + summary ----------
await step("4.1", "zero JS exceptions across the whole run", async () => {
  return exceptions.length ? fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`) : pass("none thrown");
});

console.log(`\n[bh1] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
try {
  await writeFile("/home/hatch/workspace/bh1-results.txt", results.map((r) => `${r.status} ${r.id} ${r.name} — ${r.note}`).join("\n") + `\nexceptions: ${exceptions.length}\n`);
} catch {}
const fails = results.filter((r) => r.status === "FAIL").length;
const nv = results.filter((r) => r.status === "NOT VERIFIED").length;
console.log(`[bh1] ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS, ${fails} FAIL, ${nv} NOT VERIFIED`);
process.exit(fails ? 1 : 0);
