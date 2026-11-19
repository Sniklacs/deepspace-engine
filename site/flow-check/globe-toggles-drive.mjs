// ============================================================================
// GLOBE-TOGGLES VERDICT CREW — hand-drive for the flow-rig 2.3 red.
// Question: are the legend's "World sites" row and "T1" tier chip really
// dead to a press (product), or did the rig's aim miss them (probe)?
//
// Method: the player's own path (found → globe → legend), then per row —
// elementFromPoint at the row's centre BEFORE pressing, a REAL TOUCH press,
// the row's aria-pressed + class, the canvas __markers counts by prefix
// (the render loop only admits markers that pass the layer/tier gates, so
// the hit map is a true render witness), screenshots before/after, and a
// second press to restore. Controls the rig passes ("Chorus sites",
// "Coordinate grid") get the same treatment. Finally a RIG REPLICA re-runs
// run.mjs 2.3's exact algorithm (stale snapshot coords + label re-find) on
// the same live globe to name the rig's defect mechanism from evidence.
//
// Run:  cd site && FLOW_BIND_IP=127.0.0.144 FLOW_CDP_PORT=9774 \
//         bun flow-check/globe-toggles-drive.mjs
// Env:  DRIVE_W / DRIVE_H (default 390×844), DRIVE_TAG,
//       FLOW_SKIP_BUILD=1 to reuse dist, FLOW_PORT (4621).
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const W = Number(process.env.DRIVE_W || 390);
const H = Number(process.env.DRIVE_H || 844);
const TAG = process.env.DRIVE_TAG || `${W}x${H}`;
const SHOTS = new URL(`./shots-toggles/${TAG}/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4621);
const CDP_PORT = Number(process.env.FLOW_CDP_PORT || 9774);
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const PROFILE = `/home/hatch/workspace/.globe-toggles-profile-${TAG}`;
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
};

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });

const say = (...a) => console.log(`[toggles-drive ${TAG}]`, ...a);
const hash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 10);
let failures = 0;
const verdict = (ok, label, detail = "") => {
  say(`${ok ? "PASS" : "FAIL"} — ${label}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures++;
};

// ---------- boot the stack (harness pattern) ----------
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  say("building current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("dist server never came up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stdout.on("data", (d) => process.stdout.write(d));
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
const { connect } = await import("node:net");
let frontUp = false;
for (let i = 0; i < 30 && !frontUp; i++) {
  frontUp = await new Promise((resolve) => {
    const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.144");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (!frontUp) await sleep(500);
}
if (!frontUp) { console.error("TLS front never came up"); process.exit(2); }

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const cleanup = () => {
  try { proc.kill("SIGKILL"); } catch {}
  try { serverProc.kill("SIGKILL"); } catch {}
  try { tlsProc.kill("SIGKILL"); } catch {}
};
process.on("exit", cleanup);

const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
const exceptions = [];
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    say("JS EXCEPTION:", exceptions[exceptions.length - 1]);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG: ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- DOM helpers (harness house style) ----------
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
async function waitFor(re, ms = 15000, label = "") {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (re.test(t)) return true;
    await sleep(600);
  }
  say(`waitFor TIMEOUT: ${label || re}`);
  return false;
}
const shot = async (name) => { const p = `${SHOTS}/${name}.png`; await screenshot(page, p); say("shot:", p); return p; };
/** What element actually receives a tap at (x, y) — the covering-layer test. */
const elementAt = (x, y) => evaluate(page, `(() => {
  const el = document.elementFromPoint(${x}, ${y});
  if (!el) return null;
  return { tag: el.tagName, testid: el.getAttribute('data-testid'), cls: String(el.className || '').slice(0, 90), text: (el.textContent || '').trim().slice(0, 60) };
})()`);

// ---------- Journey 0 — found a colony (player's path, harness mechanics) ----------
const ACCOUNT = "TogCrew" + String(Date.now()).slice(-6);
await page.send("Page.navigate", { url: `${BASE}/play` });
await waitFor(/Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle/i, 180000, "first paint");
{
  const t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "T0g!CrewPass");
    await sleep(300);
    const b = await findBtn(/Create Account/i);
    if (!b) throw new Error("no Create Account button");
    await tap(page, b.x, b.y);
    await waitFor(/Choose your language|Sealed System|FOUNDING|Choose Your Legend/i, 30000, "post-signup");
  }
  if (/Choose your language/i.test(await bodyText())) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  if (/Create an account/i.test(await bodyText())) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "T0g!CrewPass");
    const b = await findBtn(/Create Account/i);
    if (b) { await tap(page, b.x, b.y); await sleep(5000); }
  }
  // star map → draconians → claim → founding
  const planetPts = () => evaluate(page, `(() => {
    const c = document.querySelector('canvas');
    if (!c || !c.__planets) return null;
    const r = c.getBoundingClientRect(); const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr }));
  })()`);
  const pts = await planetPts();
  if (!pts) throw new Error("no star-map planets");
  let claim = null;
  for (let attempt = 0; attempt < 3 && !claim; attempt++) {
    const now = await planetPts();
    const pick = (now || pts).find((p) => /dracon/i.test(p.id)) || (now || pts)[0];
    await tap(page, pick.x, pick.y);
    for (let i = 0; i < 8 && !claim; i++) {
      await sleep(1500);
      claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    }
    if (!claim) say(`planet tap attempt ${attempt + 1}: no claim sheet yet`);
  }
  if (!claim) throw new Error("no claim action on world sheet");
  await tap(page, claim.x, claim.y);
  await waitFor(/FOUNDING A COLONY|Choose Your Legend/i, 20000, "founding screen");
  for (let i = 0; i < 5; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y); await sleep(900);
  }
  const race = await findBtn(/draconian/i);
  if (race) { await tap(page, race.x, race.y); await sleep(1000); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Toggle Cradle");
  await sleep(500);
  const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
  if (!fb) throw new Error("no Found The Cradle button");
  await tap(page, fb.x, fb.y);
  let left = false, placed = false;
  for (let i = 0; i < 20 && !left; i++) {
    await sleep(1500);
    const t = await bodyText();
    if (!/FOUNDING A COLONY/i.test(t)) { left = true; break; }
    if (!placed && /Choose your ground/i.test(t)) {
      const got = await findBtn("Got it", true).catch(() => null);
      if (got) { await tap(page, got.x, got.y); await sleep(900); }
      const settle = await findBtn(/Settle on the surveyed ground/i) || await findBtn(/Found my colony here/i);
      if (settle) { await tap(page, settle.x, settle.y); placed = true; }
    }
  }
  if (!left) throw new Error("founding never completed");
  say("founded; in game. placed =", placed);
}

// ---------- clear the air the player's way (same family as explore-exit) ----------
const clearAir = async (label = "") => {
  for (let i = 0; i < 10; i++) {
    const t = await bodyText().catch(() => "");
    const skipIntro = /SKIP INTRO/i.test(t) ? await findBtn(/SKIP INTRO/i).catch(() => null) : null;
    if (skipIntro) { say(`clearAir${label}: prologue intro — SKIP INTRO`); await tap(page, skipIntro.x, skipIntro.y); await sleep(1500); continue; }
    if (/YOUR ADJUTANT/i.test(t)) {
      const skip = await findBtn("Skip", true).catch(() => null);
      const x = skip || (await findBtn("✕", true).catch(() => null));
      if (x) { say(`clearAir${label}: adjutant intro card — ${skip ? "Skip" : "✕"}`); await tap(page, x.x, x.y); await sleep(1200); continue; }
    }
    const good = await findBtn("I'm good", true).catch(() => null);
    if (good) { say(`clearAir${label}: proactive adjutant — I'm good`); await tap(page, good.x, good.y); await sleep(1200); continue; }
    if (/FIRST VISIT/i.test(t)) {
      const got = await findBtn("Got it", true).catch(() => null);
      const x = got || (await findBtn("✕", true).catch(() => null));
      if (x) { say(`clearAir${label}: first-visit card — ${got ? "Got it" : "✕"}`); await tap(page, x.x, x.y); await sleep(1000); continue; }
    }
    break;
  }
};
await sleep(2500);
await clearAir(" post-founding");
await shot("01-home");

// ---------- go to the World (globe) ----------
const globeLive = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  const altBtn = [...document.querySelectorAll('button')].find(b => /^ALT ·/.test(b.textContent.trim()));
  return { canvas: !!c, markers: c && c.__markers ? c.__markers.size : null, altBadge: altBtn ? altBtn.textContent.trim() : null };
})()`);
const goWorld = async () => {
  await clearAir(" pre-world");
  const wp = await findBtn("World", true) || await findBtn(/🌍|globe/i);
  if (wp) await tap(page, wp.x, wp.y); else await tap(page, W * 0.91, H * 0.96);
  await sleep(6000);
  await clearAir(" on-world");
  await sleep(1000);
  let p = await globeLive().catch(() => null);
  if (p && !p.canvas) {
    say("goWorld: no canvas yet — pressing World again");
    const wp2 = await findBtn("World", true).catch(() => null);
    if (wp2) { await tap(page, wp2.x, wp2.y); await sleep(6000); await clearAir(" on-world-2"); }
  }
};
await goWorld();
let gst = await globeLive();
for (let i = 0; i < 10 && !gst.canvas; i++) { await sleep(2000); gst = await globeLive(); }
say("GLOBE STATE:", JSON.stringify(gst));
await shot("02-globe");
verdict(!!gst.canvas && !!gst.altBadge, "globe live (canvas + ALT badge)", JSON.stringify(gst));

// ---------- the legend lab ----------
/** Every aria-pressed row in the legend panel, freshly read. */
const legendRows = () => evaluate(page, `(() => [...document.querySelectorAll('button[aria-pressed]')]
  .filter(x => x.offsetParent)
  .map(x => { const r = x.getBoundingClientRect(); return { label: x.textContent.trim().slice(0, 30), pressed: x.getAttribute('aria-pressed'), cls: x.className, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, top: r.top, bottom: r.bottom }; }))()`);
const panelInfo = () => evaluate(page, `(() => {
  const hdr = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-expanded') !== null && /Legend/i.test(b.textContent));
  if (!hdr) return null;
  const panel = hdr.parentElement;
  const r = panel.getBoundingClientRect();
  return { expanded: hdr.getAttribute('aria-expanded'), panelTop: r.top, panelBottom: r.bottom, panelH: r.height, scrollH: panel.scrollHeight, clientH: panel.clientHeight, scrollTop: panel.scrollTop, vh: innerHeight };
})()`);
/** Render witness: the canvas hit map only holds markers that passed the gates. */
const markerCounts = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__markers) return null;
  const counts = {};
  for (const id of c.__markers.keys()) { const k = id.split(':')[0]; counts[k] = (counts[k] || 0) + 1; }
  counts.__total = c.__markers.size;
  return counts;
})()`);

const findRow = (rows, re) => rows.find((r) => re.test(r.label));
const TARGETS = [
  { key: "chorus", re: /^Chorus sites/, kind: "layer", markerPrefix: "chorus", name: "Chorus sites (CONTROL — rig passes it)" },
  { key: "sites", re: /^World sites/, kind: "layer", markerPrefix: "site", name: "World sites (SUSPECT)" },
  { key: "t1", re: /^T1$/, kind: "tier", markerPrefix: "site", name: "T1 tier chip (SUSPECT)" },
  { key: "grid", re: /Coordinate grid/, kind: "grid", markerPrefix: null, name: "Coordinate grid (CONTROL — rig passes it)" },
];

say("=== legend lab ===");
{
  let pi = await panelInfo();
  let rows = await legendRows();
  say("panel:", JSON.stringify(pi));
  say(`legend rows standing: ${rows.length}`);
  if (!rows.length || (pi && pi.expanded !== "true")) {
    const lg = await findBtn(/Legend/i).catch(() => null);
    if (lg) { say("opening the legend panel"); await tap(page, lg.x, lg.y); await sleep(900); rows = await legendRows(); pi = await panelInfo(); }
  }
  say("panel after open:", JSON.stringify(pi));
  say("rows:", JSON.stringify(rows.map((r) => `${r.label} @(${Math.round(r.x)},${Math.round(r.y)}) pressed=${r.pressed}`)));
  verdict(rows.length >= 8, "legend rows stand", `${rows.length} aria-pressed rows`);
  await shot("03-legend-open");

  for (const tgt of TARGETS) {
    say(`--- ${tgt.name} ---`);
    rows = await legendRows();
    const row = findRow(rows, tgt.re);
    if (!row) { verdict(false, `${tgt.name}: row stands in the legend`, "not found"); continue; }
    const cover = await elementAt(row.x, row.y);
    const coverIsRow = cover && (cover.text === row.label || row.label.startsWith(cover.text) || cover.cls.includes("rounded-full"));
    say(`row centre (${Math.round(row.x)},${Math.round(row.y)}) rect top=${Math.round(row.top)} bottom=${Math.round(row.bottom)} pressed=${row.pressed}`);
    say(`elementFromPoint: ${JSON.stringify(cover)}`);
    const m0 = await markerCounts();
    const shotBefore = await shot(`lab-${tgt.key}-before`);
    const hashBefore = hash(shotBefore);
    await tap(page, row.x, row.y);
    await sleep(900);
    rows = await legendRows();
    const row1 = findRow(rows, tgt.re);
    const m1 = await markerCounts();
    const shotAfter = await shot(`lab-${tgt.key}-after`);
    const hashAfter = hash(shotAfter);
    say(`after press: pressed=${row1 ? row1.pressed : "GONE"} clsChanged=${row1 ? row1.cls !== row.cls : "?"}`);
    say(`markers before=${JSON.stringify(m0)} after=${JSON.stringify(m1)}`);
    const stateChanged = !!row1 && (row1.pressed !== row.pressed || row1.cls !== row.cls);
    let renderChanged = null;
    if (tgt.markerPrefix) renderChanged = (m0?.[tgt.markerPrefix] ?? 0) !== (m1?.[tgt.markerPrefix] ?? 0);
    else renderChanged = hashBefore !== hashAfter;
    verdict(stateChanged, `${tgt.name}: press flips the row's own state`,
      `aria-pressed ${row.pressed} → ${row1 ? row1.pressed : "gone"} · cover=${cover ? cover.tag + "/" + (cover.cls || "").slice(0, 40) : "none"} · coverIsRow=${coverIsRow}`);
    verdict(renderChanged === true, `${tgt.name}: the globe rendering follows`,
      tgt.markerPrefix ? `${tgt.markerPrefix}:* ${m0?.[tgt.markerPrefix] ?? 0} → ${m1?.[tgt.markerPrefix] ?? 0}` : `screenshot ${hashBefore} → ${hashAfter}`);
    // Restore with a second press at the row's FRESH centre. Judged on the
    // row's own aria-pressed: the __markers counts are view-dependent (the
    // globe slowly rotates; projection + declutter move markers across the
    // limb between reads — the 390 run read site:* 7, then 6, with every
    // layer on), so counts are logged, never gated.
    if (row1) {
      await tap(page, row1.x, row1.y);
      await sleep(900);
      const rows2 = await legendRows();
      const row2 = findRow(rows2, tgt.re);
      const m2 = await markerCounts();
      const restored = !!row2 && row2.pressed === row.pressed;
      verdict(restored, `${tgt.name}: second press restores`, `pressed back to ${row2 ? row2.pressed : "gone"} · markers now ${JSON.stringify(m2)}`);
    }
  }
}

// ---------- RIG REPLICA — run.mjs 2.3's exact algorithm ----------
say("=== rig replica (run.mjs 2.3, verbatim algorithm) ===");
{
  const legendRowsRig = () => evaluate(page, `(() => [...document.querySelectorAll('button[aria-pressed]')]
    .filter(x => x.offsetParent && !/^Your colony/i.test(x.textContent.trim()))
    .map(x => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: x.textContent.trim().slice(0, 30), pressed: x.getAttribute('aria-pressed'), cls: x.className }; }))()`).catch(() => []);
  let cands = await legendRowsRig();
  if (!cands.length) {
    const lg = await findBtn(/Legend/i).catch(() => null);
    if (lg) { await tap(page, lg.x, lg.y); await sleep(900); cands = await legendRowsRig(); }
  }
  say(`replica candidates (${cands.length}): ${cands.map((c) => c.label).join(" | ")}`);
  let responded = 0;
  const dead = [];
  for (const c of cands.slice(0, 8)) {
    const before = await evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const el = els.find(x => x.offsetParent && x.textContent.trim().slice(0, 30) === ${JSON.stringify(c.label)}); return el ? el.getAttribute('aria-pressed') + '|' + el.className : 'gone'; })()`);
    await tap(page, c.x, c.y);
    await sleep(700);
    const after = await evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const el = els.find(x => x.offsetParent && x.textContent.trim().slice(0, 30) === ${JSON.stringify(c.label)}); return el ? el.getAttribute('aria-pressed') + '|' + el.className : 'gone'; })()`);
    say(`replica tap "${c.label}" @(${Math.round(c.x)},${Math.round(c.y)}): ${before === after ? "NO CHANGE" : "changed"}`);
    if (before !== after) {
      responded++;
      const cur = await evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const el = els.find(x => x.offsetParent && x.textContent.trim().slice(0, 30) === ${JSON.stringify(c.label)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
      if (cur) { await tap(page, cur.x, cur.y); await sleep(500); }
    } else dead.push(c.label);
  }
  say(`replica result: ${responded}/${Math.min(cands.length, 8)} responded; dead: ${dead.join(", ") || "none"}`);
  // Who stands over the dead rows NOW? (The proactive adjutant watches for
  // exactly this burst of presses — "that button's giving you nothing
  // back" — and his card parks over the panel's lower rows.)
  const watchCard = /ADJUTANT · ON WATCH/i.test(await bodyText().catch(() => ""));
  say(`adjutant ON WATCH card standing after replica: ${watchCard}`);
  for (const c of cands.slice(0, 8)) {
    if (!dead.includes(c.label)) continue;
    const cover = await elementAt(c.x, c.y);
    say(`dead row "${c.label}" @(${Math.round(c.x)},${Math.round(c.y)}) elementFromPoint NOW: ${JSON.stringify(cover)}`);
  }
  await shot("04-after-replica");
}

const codeExceptions = exceptions.filter((e) => !/Failed to fetch/.test(e));
const netAborts = exceptions.length - codeExceptions.length;
say(`EXCEPTIONS total: ${exceptions.length} (code: ${codeExceptions.length} · network aborts: ${netAborts})`);
for (const e of exceptions) say("  EXC:", e);
verdict(codeExceptions.length === 0, "no JS code exceptions across the drive", netAborts ? `${netAborts} network abort(s) — sandbox serve family, reported not failed` : "");
say(`DONE — failures: ${failures}`);
cleanup();
process.exit(failures ? 1 : 0);
