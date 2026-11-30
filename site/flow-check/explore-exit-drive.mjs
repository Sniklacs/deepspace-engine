// ============================================================================
// EXPLORE-EXIT CREW — hand-drive for the 3.2 EXIT LAW red + suspects 2.8/2.4.
// Mirrors the flow harness's stack (built dist + tls-front world emulation)
// and the player's own path: found → globe → site sheet → Explore → trip
// brief → press the exits BY TOUCH, with elementFromPoint + JS-exception
// instrumentation so a dead press says WHY it died.
//
// PROOF MODE (post-fix): asserts the whole exploration-exit family —
// the brief stands uncovered, "‹ Back to the globe" works by touch from
// two sites, "← Back to World" works, the ✕ dismisses, and the vetoed
// assignment ask still rises once the brief is gone.
//
// Run:  cd site && bun flow-check/explore-exit-drive.mjs
// Env:  DRIVE_W / DRIVE_H (default 390×844), DRIVE_TAG (shot dir suffix),
//       FLOW_SKIP_BUILD=1 to reuse dist, FLOW_CDP_PORT (9772),
//       FLOW_BIND_IP (127.0.0.142), FLOW_PORT (4619).
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const W = Number(process.env.DRIVE_W || 390);
const H = Number(process.env.DRIVE_H || 844);
const TAG = process.env.DRIVE_TAG || `${W}x${H}`;
const SHOTS = new URL(`./shots-exit/${TAG}/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4619);
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const PROFILE = `/home/hatch/workspace/.explore-exit-profile-${TAG}`;
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
};

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });

const say = (...a) => console.log(`[exit-drive ${TAG}]`, ...a);
const hash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 10);
let failures = 0;
const verdict = (ok, label, detail = "") => {
  say(`${ok ? "PASS" : "FAIL"} — ${label}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures++;
};

// ---------- boot the stack (harness pattern) ----------
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9772}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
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
    const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.142");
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
/** The state probe — one honest snapshot of where the player stands. */
const probe = () => evaluate(page, `(() => {
  const brief = document.querySelector('[data-testid="expedition-trip-brief"]');
  const sheet = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3'));
  const altBtn = [...document.querySelectorAll('button')].find(b => /^ALT ·/.test(b.textContent.trim()));
  const canvases = [...document.querySelectorAll('canvas')].map(c => ({ w: c.width, h: c.height, cw: Math.round(c.getBoundingClientRect().width), ch: Math.round(c.getBoundingClientRect().height) }));
  return {
    brief: !!brief,
    briefTitle: brief ? (brief.querySelector('h3')?.textContent || '').trim() : null,
    sheet: sheet ? (sheet.querySelector('h3')?.textContent || '').trim() : null,
    desk: !!document.querySelector('[data-testid="world-desk"]'),
    assignSheet: !!document.querySelector('.sheet-backdrop'),
    canvases,
    altBadge: altBtn ? altBtn.textContent.trim() : null,
    altExpanded: altBtn ? altBtn.getAttribute('aria-expanded') : null,
    altMenu: [...document.querySelectorAll('[role="menuitem"]')].map(b => b.textContent.trim()),
    backToWorld: !![...document.querySelectorAll('button')].find(b => /Back to World/.test(b.textContent)),
    markers: (() => { const c = document.querySelector('canvas'); return c && c.__markers ? c.__markers.size : null; })(),
  };
})()`);
const shot = async (name) => { const p = `${SHOTS}/${name}.png`; await screenshot(page, p); say("shot:", p); return p; };
/** What element actually receives a tap at (x, y) — the covering-layer test. */
const elementAt = (x, y) => evaluate(page, `(() => {
  const el = document.elementFromPoint(${x}, ${y});
  if (!el) return null;
  return { tag: el.tagName, testid: el.getAttribute('data-testid'), cls: String(el.className || '').slice(0, 80), text: (el.textContent || '').trim().slice(0, 60) };
})()`);
const btnRect = (testid) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${testid}"]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim() };
})()`);

// ---------- Journey 0 — found a colony (player's path, harness mechanics) ----------
const ACCOUNT = "ExitCrew" + String(Date.now()).slice(-6);
await page.send("Page.navigate", { url: `${BASE}/play` });
await waitFor(/Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle/i, 180000, "first paint");
{
  const t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Ex1t!CrewPass");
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Ex1t!CrewPass");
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
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Exit Cradle");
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

// ---------- clear the air the player's way ----------
// A fresh colony's first minutes stack full-screen pieces: the prologue
// intro (SKIP INTRO), the adjutant introduction card (Skip / ✕ — the
// proactive adjutant's "I'm good" card is a different, later card),
// first-visit walkthroughs (Got it / ✕). A player dismisses each in
// turn; so do we, before judging anything underneath.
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
const goWorld = async () => {
  await clearAir(" pre-world");
  const wp = await findBtn("World", true) || await findBtn(/🌍|globe/i);
  if (wp) await tap(page, wp.x, wp.y); else await tap(page, W * 0.91, H * 0.96);
  await sleep(6000);
  await clearAir(" on-world");
  await sleep(1000);
  const p = await probe().catch(() => null);
  if (p && !p.canvases.length) {
    say("goWorld: no canvas yet — pressing World again");
    const wp2 = await findBtn("World", true).catch(() => null);
    if (wp2) { await tap(page, wp2.x, wp2.y); await sleep(6000); await clearAir(" on-world-2"); }
  }
};
await goWorld();
let st = await probe();
for (let i = 0; i < 10 && !st.canvases.length; i++) { await sleep(2000); st = await probe(); }
say("GLOBE STATE:", JSON.stringify(st));
await shot("02-globe");
verdict(st.canvases.length > 0 && !!st.altBadge, "globe live (canvas + ALT badge)", JSON.stringify({ altBadge: st.altBadge, markers: st.markers }));

// ---------- SUSPECT 2.4 — the ALT · band switch, explicit round trip ----------
say("=== 2.4 ALT switch: ORBIT → GROUND → ORBIT ===");
{
  const pickBand = async (label) => {
    // Ensure the menu is OPEN (a prior verdict may have left it either way).
    let p = await probe();
    if (p.altExpanded !== "true") {
      const b = await findBtn(/^ALT ·/);
      if (!b) return false;
      await tap(page, b.x, b.y);
      await sleep(1000);
      p = await probe();
      if (p.altExpanded !== "true") return false;
    }
    const item = await evaluate(page, `(() => {
      const want = ${JSON.stringify(label)};
      const el = [...document.querySelectorAll('[role="menuitem"]')].find(x => x.offsetParent && x.textContent.trim() === want);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!item) return false;
    await tap(page, item.x, item.y);
    // The flight is animated and crosses the bands between — poll the
    // badge until the camera ARRIVES at the picked band (or give up).
    const want = `ALT · ${label} ▾`;
    for (let i = 0; i < 18; i++) {
      await sleep(800);
      const p = await probe();
      if (p.altBadge === want) return true;
    }
    return false;
  };
  const b0 = await findBtn(/^ALT ·/);
  verdict(!!b0, "2.4 ALT badge present", b0 ? b0.text : "none");
  if (b0) {
    await tap(page, b0.x, b0.y);
    await sleep(1000);
    st = await probe();
    verdict(st.altExpanded === "true" && st.altMenu.length === 5, "2.4 badge press opens the band menu", JSON.stringify(st.altMenu));
    await shot("alt-menu");
    // close the menu (badge toggles) so the view-change comparison is honest
    const b1 = await findBtn(/^ALT ·/);
    if (b1) { await tap(page, b1.x, b1.y); await sleep(700); }
    const before = hash(await screenshot(page, `${SHOTS}/alt-before-ground.png`));
    const picked = await pickBand("GROUND");
    st = await probe();
    const after = hash(await screenshot(page, `${SHOTS}/alt-after-ground.png`));
    verdict(picked && st.altBadge === "ALT · GROUND ▾", "2.4 pick GROUND — badge follows", `badge=${st.altBadge}`);
    verdict(before !== after, "2.4 pick GROUND — the view changed");
    const back = await pickBand("ORBIT");
    st = await probe();
    verdict(back && st.altBadge === "ALT · ORBIT ▾", "2.4 pick ORBIT — badge returns", `badge=${st.altBadge}`);
  }
  await shot("03-globe-after-alt");
}

// ---------- SUSPECT 2.8 — tap a live site marker → its sheet ----------
const clearGlobeOverlays = async () => {
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
  const rows = await evaluate(page, `[...document.querySelectorAll('button')].filter(b => b.offsetParent && /Your colony|World sites|Chorus sites/.test(b.textContent)).length`).catch(() => 0);
  if (rows > 0) {
    const lb = await findBtn(/Legend/i).catch(() => null);
    if (lb) { await tap(page, lb.x, lb.y); await sleep(700); }
  }
};
const sheetNow = () => evaluate(page, `(() => {
  const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3'));
  return el ? { title: el.querySelector('h3').textContent.trim(), text: el.innerText.slice(0, 400) } : null;
})()`);
const markerTaps = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__markers) return null;
  const r = c.getBoundingClientRect();
  const rank = (id) => id.startsWith('site:') ? 0 : id.startsWith('chorus:') ? 1 : 2;
  return [...c.__markers.entries()]
    .filter(([id]) => !id.startsWith('sat:'))
    .sort((a, b) => rank(a[0]) - rank(b[0]))
    .map(([id, p]) => ({ id, x: r.x + p.x, y: r.y + p.y }));
})()`).catch(() => null);

say("=== 2.8 site marker → sheet ===");
{
  await clearGlobeOverlays();
  const aimed = await markerTaps();
  say("2.8 markers:", aimed ? `${aimed.length} (${aimed.slice(0, 6).map((m) => m.id).join(", ")}…)` : "NONE (no canvas hit-map)");
  let opened = null;
  if (aimed) {
    const m = aimed.find((x) => x.id === "site:outer-ruins") || aimed[0];
    const cover = await elementAt(m.x, m.y);
    await tap(page, m.x, m.y);
    await sleep(1200);
    opened = await sheetNow();
    say(`2.8 tap ${m.id} elementAt=${JSON.stringify(cover)} → sheet: ${opened ? opened.title : "none"}`);
    if (opened) {
      const c = await findBtn("✕", true).catch(() => null);
      if (c) { await tap(page, c.x, c.y); await sleep(700); }
    }
  }
  verdict(!!opened, "2.8 tapping a live site marker opens its sheet", opened ? opened.title : "no sheet");
  await shot("04-after-marker-taps");
}

// ---------- the brief, and the whole exit family ----------
const SITE_NAMES = { "site:outer-ruins": "Outer Ruins", "site:quantum-facility": "Quantum Research Facility" };
/** Globe → (sheet may already stand from an Origin-Law return) → Explore → brief. */
const enterBrief = async (siteId) => {
  const wantName = SITE_NAMES[siteId];
  let s = await sheetNow();
  if (s && wantName && !s.title.toLowerCase().includes(wantName.toLowerCase())) {
    // A different site's sheet stands (an Origin-Law return left it) —
    // close it and pick the wanted marker instead.
    say(`enterBrief: wrong sheet standing ("${s.title}") — closing it`);
    const c = await findBtn("✕", true).catch(() => null);
    if (c) { await tap(page, c.x, c.y); await sleep(700); }
    s = null;
  }
  if (!s) {
    await goWorld();
    await clearGlobeOverlays();
    const aimed = await markerTaps();
    if (!aimed) { say(`enterBrief(${siteId}): no markers`); return null; }
    if (wantName && !aimed.some((m) => m.id === siteId)) {
      // The wanted site is outside the live hit map at this camera
      // position — take the player's other door: the globe search.
      say(`enterBrief: ${siteId} not in the live marker map — using globe search`);
      await setInput(`document.querySelector('input[type="search"]')`, wantName);
      await sleep(1500);
      const row = await evaluate(page, `(() => {
        const want = ${JSON.stringify(wantName)};
        const el = [...document.querySelectorAll('button, [role="button"], a, li, div')].find(x => x.offsetParent && x.children.length < 6 && (x.textContent || '').trim().startsWith(want));
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: el.textContent.trim().slice(0, 60) };
      })()`);
      if (row) {
        say(`enterBrief: search row "${row.text}"`);
        await tap(page, row.x, row.y);
        for (let i = 0; i < 10 && !s; i++) { await sleep(800); s = await sheetNow(); }
        if (s && !s.title.toLowerCase().includes(wantName.toLowerCase())) s = null;
      }
      if (!s) { say(`enterBrief(${siteId}): search path found no sheet`); return null; }
    }
    const ordered = [...aimed.filter((m) => m.id === siteId), ...aimed.filter((m) => m.id !== siteId)];
    for (const m of s ? [] : ordered.slice(0, 8)) {
      await tap(page, m.x, m.y);
      for (let i = 0; i < 6 && !s; i++) { await sleep(700); s = await sheetNow(); }
      if (s && wantName && !s.title.toLowerCase().includes(wantName.toLowerCase())) {
        say(`enterBrief: tap on ${m.id} opened "${s.title}" instead — closing, continuing`);
        const c = await findBtn("✕", true).catch(() => null);
        if (c) { await tap(page, c.x, c.y); await sleep(700); }
        s = null;
        continue;
      }
      if (s) { say(`enterBrief: sheet "${s.title}" via ${m.id}`); break; }
    }
  }
  if (!s) { say(`enterBrief(${siteId}): no sheet`); return null; }
  // The drive's own in/out circling summons the proactive adjutant —
  // he stands over the sheet's lower half, Explore included. A player
  // dismisses him ("I'm good") before pressing on; so do we.
  await clearAir(" in-enterBrief");
  let p = null;
  for (let attempt = 0; attempt < 2 && !(p && p.brief); attempt++) {
    const b = await findBtn("Explore", true) || await findBtn(/Explore/i);
    if (!b) { say("enterBrief: sheet has no Explore button"); return null; }
    await tap(page, b.x, b.y);
    for (let i = 0; i < 12; i++) { await sleep(800); p = await probe(); if (p.brief) break; }
    if (!(p && p.brief)) { say(`enterBrief: Explore tap ${attempt + 1} — no brief yet; clearing air and retrying`); await clearAir(" in-enterBrief-retry"); }
  }
  if (!p || !p.brief) await shot(`enterbrief-fail-${siteId.replace("site:", "")}`);
  return p && p.brief ? p : null;
};
const waitBriefGone = async () => {
  let p = await probe();
  for (let i = 0; i < 8 && p.brief; i++) { await sleep(800); p = await probe(); }
  return p;
};

say("=== 3.2 the exit family, by touch ===");
for (const siteId of ["site:outer-ruins", "site:quantum-facility"]) {
  const brief = await enterBrief(siteId);
  if (!brief) { verdict(false, `3.2 brief opens for ${siteId}`, "brief never opened"); continue; }
  say(`brief up: "${brief.briefTitle}" (from ${siteId})`);
  await shot(`05-brief-${siteId.replace("site:", "")}`);
  // the fix's core claim: nothing modal stands over the brief
  const btn = await btnRect("expedition-brief-back");
  const cover = btn ? await elementAt(btn.x, btn.y) : null;
  say("elementFromPoint at back button:", JSON.stringify(cover));
  verdict(!!cover && cover.cls !== "sheet-backdrop" && !brief.assignSheet,
    `3.2 brief stands uncovered (${siteId})`,
    `top element: ${cover ? cover.cls || cover.tag : "none"} · assignSheet=${brief.assignSheet}`);
  if (!btn) { verdict(false, `3.2 back button exists (${siteId})`); continue; }
  await tap(page, btn.x, btn.y);
  st = await waitBriefGone();
  say(`after back tap: ${JSON.stringify({ brief: st.brief, sheet: st.sheet, canvases: st.canvases.length })}`);
  await shot(`06-back-to-globe-${siteId.replace("site:", "")}`);
  verdict(!st.brief && st.canvases.length > 0, `3.2 "‹ Back to the globe" leaves by touch (${siteId})`);
  // The brief's h3 may carry a deep-zone suffix (" ☢️") the sheet title lacks.
  verdict(!!st.sheet && brief.briefTitle.replace(/ ☢️$/, "") === st.sheet, `3.2 Origin Law — globe reopens the site's sheet (${siteId})`, `sheet=${st.sheet} vs brief=${brief.briefTitle}`);
}

// ---------- the second door — "← Back to World" ----------
say("=== second door: Back to World ===");
{
  const brief = await enterBrief("site:outer-ruins");
  if (!brief) { verdict(false, "Back to World — brief re-entry", "brief never opened"); }
  else {
    const b = await findBtn(/Back to World/);
    if (!b) verdict(false, "Back to World — the door stands on the brief screen");
    else {
      const cover = await elementAt(b.x, b.y);
      say("elementFromPoint at Back to World:", JSON.stringify(cover));
      await tap(page, b.x, b.y);
      st = await waitBriefGone();
      say(`after Back-to-World tap: ${JSON.stringify({ brief: st.brief, canvases: st.canvases.length })}`);
      await shot("08-after-back-to-world");
      verdict(!st.brief && st.canvases.length > 0, '"← Back to World" leaves by touch → globe');
    }
  }
}

// ---------- the brief's ✕, and the assignment ask rising after ----------
say("=== brief ✕ dismiss + assignment ask ===");
{
  const brief = await enterBrief("site:outer-ruins");
  if (!brief) { verdict(false, "✕ — brief re-entry", "brief never opened"); }
  else {
    const b = await btnRect("expedition-brief-dismiss");
    if (!b) verdict(false, "✕ — the dismiss stands on the brief");
    else {
      await tap(page, b.x, b.y);
      st = await waitBriefGone();
      say(`after ✕: ${JSON.stringify({ brief: st.brief, canvases: st.canvases.length, assignSheet: st.assignSheet })}`);
      await shot("09-after-dismiss");
      verdict(!st.brief && st.canvases.length === 0, "✕ closes the brief, stays in the room");
      // the vetoed ask was not consumed: it rises now, in the room
      let rose = st.assignSheet;
      for (let i = 0; i < 6 && !rose; i++) { await sleep(800); rose = (await probe()).assignSheet; }
      verdict(rose, "assignment ask rises once the brief is gone (veto not consumed)");
      if (rose) {
        const defer = await btnRect("escort-popup-defer");
        if (defer) {
          await tap(page, defer.x, defer.y);
          await sleep(1200);
          st = await probe();
          verdict(!st.assignSheet, "assignment ask defers cleanly via its own door");
        } else verdict(false, "assignment sheet offers its defer door");
      }
    }
  }
}

const codeExceptions = exceptions.filter((e) => !/Failed to fetch/.test(e));
const netAborts = exceptions.length - codeExceptions.length;
say(`EXCEPTIONS total: ${exceptions.length} (code: ${codeExceptions.length} · network aborts in the sandbox server: ${netAborts})`);
for (const e of exceptions) say("  EXC:", e);
verdict(codeExceptions.length === 0, "no JS code exceptions across the drive", netAborts ? `${netAborts} network abort(s) — sandbox serve idle-timeout family, reported not failed` : "");
say(`DONE — failures: ${failures}`);
cleanup();
process.exit(failures ? 1 : 0);
