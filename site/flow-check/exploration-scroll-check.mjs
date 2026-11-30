// TARGETED CHECK — EXPLORATION HALL STUCK ON THE WORKSHOP (owner Oct 24 2026,
// 11:30 EDT): "I walk in there and it stuck on workshop stuff — I can scroll
// up and down the workshop set but I can't scroll up to get into a new [site]
// and I can't do a click down on the sites to actually pick a new site."
//
// Driven at phone size (390×844, real touch events) on a fresh profile
// against a locally served build of THIS tree. The owner's path, twice:
//
//   · JOURNEY A (plain entry via the bottom nav): land in the Exploration
//     room, thumb down the page to the Workshop, then try to come BACK UP
//     to the sites with drags that start on the workshop's own surface —
//     the kit list is what fills his screen there. PASS MARK: the picker
//     comes back into view and a tap on a different site row lands (the
//     destination actually changes).
//   · JOURNEY B (globe Explore arrival): the trip brief heads the landing
//     (565a4db preserved), "To the bench ↓" scrolls to the bench ONCE —
//     then the same escape test from the bench's own surface.
//
// The conviction measurements: window.scrollY deltas across drags that
// start on the kit list (at its top, then at its bottom), the list's
// computed overscroll-behavior, and elementFromPoint hit-tests on the
// picker button and a site row before any tap is trusted.
//
// Run: cd site && bun flow-check/exploration-scroll-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4541);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-explscroll";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/explscroll-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
const testIdText = (id) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); return el ? el.innerText : null; })()`);
const testIdTap = async (id) => {
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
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
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
};
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};
const dismissAssignSheet = async () => {
  if (await hasTestId("escort-popup-defer").catch(() => false)) {
    await testIdTap("escort-popup-defer");
    await sleep(1000);
  }
};
const goGlobe = async () => {
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await findBtn("✕", true).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  const wp = await findBtn("World", true) || await findBtn(/🌍|globe/i);
  if (wp) await tap(page, wp.x, wp.y); else await tap(page, W * 0.91, H * 0.96);
  await sleep(6000);
};
const clearGlobeOverlays = async () => {
  for (let i = 0; i < 3; i++) {
    const has = await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`).catch(() => false);
    if (!has) break;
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
const markerPoint = (id) => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__markers) return null;
  const p = c.__markers.get(${JSON.stringify(id)});
  if (!p) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x + p.x, y: r.y + p.y };
})()`).catch(() => null);
const sheetOpen = () => evaluate(page, `(() => {
  const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3'));
  return el ? { title: el.querySelector('h3').textContent.trim(), text: el.innerText.slice(0, 500) } : null;
})()`);
const openSiteSheet = async (markerId) => {
  await clearGlobeOverlays();
  for (let spin = 0; spin < 12; spin++) {
    const pt = await markerPoint(markerId);
    if (pt) {
      await tap(page, pt.x, pt.y);
      await sleep(900);
      const s = await sheetOpen();
      if (s) return s;
    }
    const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    if (!geo) return null;
    await drag(page, geo.x + geo.w * 0.62, geo.y + geo.h * 0.5, geo.x + geo.w * 0.3, geo.y + geo.h * 0.5);
    await sleep(1200);
  }
  return null;
};

// ---------- the scroll probe ----------
// One measurement of everything this complaint turns on: where the page
// is, where the bench and the picker sit, and the workshop kit list's own
// scroll state + computed overscroll behavior (when a nested list exists).
const probe = () => evaluate(page, `(() => {
  const shelf = document.querySelector('[data-testid="workshop-shelf"]');
  let kit = null, shelfRect = null;
  if (shelf) {
    const sr = shelf.getBoundingClientRect();
    shelfRect = { top: sr.top, bottom: sr.bottom, cx: sr.x + sr.width / 2 };
    const sc = [...shelf.querySelectorAll('div')].find(d => {
      const cs = getComputedStyle(d);
      return (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && d.scrollHeight > d.clientHeight + 4;
    });
    if (sc) {
      const r = sc.getBoundingClientRect();
      const cs = getComputedStyle(sc);
      kit = { top: r.top, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2,
        scrollTop: sc.scrollTop, scrollHeight: sc.scrollHeight, clientHeight: sc.clientHeight,
        overscrollY: cs.overscrollBehaviorY, overflowY: cs.overflowY };
    }
  }
  const ws = document.getElementById('exp-workshop');
  const pk = document.querySelector('[data-testid="site-picker-button"]');
  const pkR = pk ? pk.getBoundingClientRect() : null;
  return {
    scrollY: window.scrollY,
    docH: document.documentElement.scrollHeight,
    kit, shelfRect,
    workshopTop: ws ? ws.getBoundingClientRect().top : null,
    picker: pkR ? { top: pkR.top, bottom: pkR.bottom, cy: pkR.y + pkR.height / 2, text: pk.textContent.trim().slice(0, 80) } : null,
  };
})()`);
const hitAt = (x, y) => evaluate(page, `(() => {
  const el = document.elementFromPoint(${JSON.stringify(x)}, ${JSON.stringify(y)});
  if (!el) return "none";
  const tag = el.tagName.toLowerCase();
  const id = el.getAttribute && el.getAttribute('data-testid');
  const inShelf = !!el.closest('[data-testid="workshop-shelf"]');
  const inPickerBtn = !!el.closest('[data-testid="site-picker-button"]');
  return tag + (id ? '#' + id : '') + (inShelf ? ' (in workshop shelf)' : '') + (inPickerBtn ? ' (picker button)' : '') + ' "' + (el.textContent || '').trim().slice(0, 40) + '"';
})()`);
const dragDownFrom = async (x, y, dy = 260) => { await drag(page, x, y, x, y + dy); await sleep(300); };
const dragUpFrom = async (x, y, dy = 260) => { await drag(page, x, y, x, y - dy); await sleep(300); };
// The surface the owner's thumb actually lands on at the bench: the kit
// list's centre when a nested list exists, else the shelf panel's centre.
const benchPoint = (p) => p.kit ? { x: p.kit.cx, y: Math.max(80, Math.min(H - 120, p.kit.cy)) }
  : p.shelfRect ? { x: p.shelfRect.cx, y: Math.max(80, Math.min(H - 120, (Math.max(p.shelfRect.top, 0) + Math.min(p.shelfRect.bottom, H)) / 2)) }
  : { x: W / 2, y: H / 2 };
const kitToTop = async () => {
  for (let i = 0; i < 12; i++) {
    const p = await probe();
    if (!p.kit || p.kit.scrollTop <= 0) return p;
    const bp = benchPoint(p);
    await dragDownFrom(bp.x, bp.y, 240);
  }
  return probe();
};
const kitToBottom = async () => {
  for (let i = 0; i < 14; i++) {
    const p = await probe();
    if (!p.kit || p.kit.scrollTop >= p.kit.scrollHeight - p.kit.clientHeight - 2) return p;
    const bp = benchPoint(p);
    await dragUpFrom(bp.x, bp.y, 240);
  }
  return probe();
};
// Thumb DOWN the page (finger up) until the bench heads the view.
const goDownToBench = async () => {
  for (let i = 0; i < 16; i++) {
    const p = await probe();
    if (p.workshopTop !== null && p.workshopTop <= 170 && p.workshopTop > -600) return p;
    await dragUpFrom(W / 2, H * 0.68, 300);
  }
  return probe();
};
// THE ESCAPE TEST — from the bench, drag DOWN (the come-back-up gesture)
// starting on the bench's own dominant surface, kit list parked at its top.
// A free page answers with scrollY; a trapped one does not move at all.
const escapeTest = async (label) => {
  await dismissCard();
  const pre = await probe();
  if (!pre.shelfRect) throw new Error(`escape test (${label}) ran with no workshop shelf on the page — wrong surface`);
  const top = await kitToTop();
  const bp = benchPoint(top);
  const hit = await hitAt(bp.x, bp.y);
  const y0 = (await probe()).scrollY;
  for (let i = 0; i < 4; i++) await dragDownFrom(bp.x, bp.y, 260);
  const y1 = (await probe()).scrollY;
  const moved = y0 - y1;
  return { moved, y0, y1, hit, kit: top.kit ? { overscrollY: top.kit.overscrollY, scrollTop: top.kit.scrollTop } : null, label };
};
// THE PASS MARK — from the bench, by touch alone: bring the destination
// picker back into view (drags start on the bench surface, the way the
// owner thumbs), tap it open (hit-test first), tap a DIFFERENT site row,
// and prove the destination changed.
// Wait until the page's scroll position holds still across two reads —
// a drag's fling momentum outlives the fixed sleeps on a loaded box, and
// a rect measured mid-fling is a lie by the time the tap lands (run 4's
// A.5 tapped the picker's measured centre and hit the intro paragraph:
// the page had coasted on past).
const waitScrollSettled = async () => {
  let last = null;
  for (let i = 0; i < 12; i++) {
    const y = await evaluate(page, `window.scrollY`);
    if (last !== null && Math.abs(y - last) < 2) return y;
    last = y;
    await sleep(450);
  }
  return last;
};
const tapNewSiteFromBench = async () => {
  const pre = await probe();
  if (!pre.shelfRect) return { ok: false, why: "no workshop shelf on the page — wrong surface for the pass mark" };
  // The pass mark starts FROM THE BENCH by definition — walk back down
  // to it first (the escape tests leave the page mid-room, and starting
  // there once overshot the picker clean past the top of the page).
  await goDownToBench();
  await dismissCard();
  // Navigate to the picker in whichever direction it lies: from the
  // bench it sits above (drag down, page rises); if a fling overshoots,
  // it can end below the fold (drag up, page settles back down).
  for (let i = 0; i < 16; i++) {
    const p = await probe();
    if (p.picker && p.picker.top > 56 && p.picker.bottom < H - 56) break;
    const bp = benchPoint(p);
    if (p.picker && p.picker.top >= 56) await dragUpFrom(bp.x, bp.y, 260);
    else await dragDownFrom(bp.x, bp.y, 260);
  }
  // Tap the picker ONLY where the button owns its centre point: the
  // sticky OriginBackBar rides the top band and can cover a picker that
  // sits high in the view (run 7's B.4 hit "← Back to World" there).
  // If something else owns the centre, shift the page a touch and retry.
  let before = null, opened = false, lastHit = "";
  for (let tries = 0; tries < 6 && !opened; tries++) {
    await waitScrollSettled();
    const p = await probe();
    if (!p.picker) return { ok: false, why: "no site picker button on the page" };
    if (!(p.picker.top > 30 && p.picker.bottom < H - 30)) {
      const bp = benchPoint(p);
      if (p.picker.top >= 30) await dragUpFrom(bp.x, bp.y, 200); else await dragDownFrom(bp.x, bp.y, 200);
      continue;
    }
    lastHit = await hitAt(W / 2, p.picker.cy);
    if (!/picker button/.test(lastHit)) {
      if (p.picker.top < 150) await dragUpFrom(W / 2, H * 0.6, 130);
      else await dragDownFrom(W / 2, H * 0.6, 130);
      continue;
    }
    before = p.picker.text;
    await tap(page, W / 2, p.picker.cy);
    await sleep(1000);
    opened = await hasTestId("site-picker-panel");
    if (!opened) lastHit = `tap landed (hit: ${lastHit}) but the panel did not open`;
  }
  if (!opened) return { ok: false, why: `picker could not be tapped open (last hit-test: ${lastHit})` };
  // The room's first-visit tour card re-raises over the lower screen on
  // first entry and stands across the site list — dismiss it before
  // judging the rows (run 6's screenshot: card over rows 2+).
  await dismissCard();
  await sleep(400);
  // The rows are TALL (the yield statement wraps in a narrow column), so
  // the panel's own little window shows barely one at a time — a player
  // scrolls INSIDE the panel to the next site. Do exactly that: drag
  // within the panel's scroller until a non-current row stands fully
  // inside the panel's visible window, then tap it.
  let row = null;
  for (let i = 0; i < 10 && !row; i++) {
    row = await evaluate(page, `(() => {
      const panel = document.querySelector('[data-testid="site-picker-panel"]');
      if (!panel) return null;
      const sc = [...panel.querySelectorAll('div')].find(d => getComputedStyle(d).overflowY === 'auto') || panel;
      const sr = sc.getBoundingClientRect();
      const rows = [...panel.querySelectorAll('[data-testid^="site-row-"]')];
      const r = rows.find(b => { if (b.hasAttribute('aria-current')) return false; const g = b.getBoundingClientRect(); return g.top >= sr.top + 4 && g.bottom <= sr.bottom - 4; });
      if (!r) return null;
      const g = r.getBoundingClientRect();
      return { id: r.getAttribute('data-testid'), x: g.x + g.width / 2, y: g.y + g.height / 2, name: r.textContent.trim().slice(0, 40) };
    })()`);
    if (!row) {
      const pb = await evaluate(page, `(() => { const panel = document.querySelector('[data-testid="site-picker-panel"]'); if (!panel) return null; const sc = [...panel.querySelectorAll('div')].find(d => getComputedStyle(d).overflowY === 'auto') || panel; const r = sc.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
      if (!pb) break;
      await drag(page, pb.cx, pb.cy + 70, pb.cx, pb.cy - 130);
      await sleep(450);
    }
  }
  if (!row) return { ok: false, why: "no other site row could be scrolled into the panel's view" };
  const rowHit = await hitAt(row.x, row.y);
  await tap(page, row.x, row.y);
  await sleep(1000);
  const after = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="site-picker-button"]'); return b ? b.textContent.trim().slice(0, 80) : null; })()`);
  if (await hasTestId("site-picker-panel")) return { ok: false, why: "site list still open after the row tap" };
  if (!after || after === before) return { ok: false, why: `destination did not change (before "${before}", after "${after}", row hit-test: ${rowHit})` };
  return { ok: true, why: `tapped ${row.id} ("${row.name}") — destination now "${after.slice(0, 50)}"; row hit-test: ${rowHit}` };
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const { connect } = await import("node:net");
const portHeld = () => new Promise((resolve) => {
  const s = connect(443, "127.0.0.1");
  s.once("connect", () => { s.destroy(); resolve(true); });
  s.once("error", () => resolve(false));
});
const fetchFrontHtml = () => new Promise((resolve) => {
  import("node:https").then(({ get }) => {
    const req = get({ host: "127.0.0.1", port: 443, path: "/play", servername: WORLD_HOST, headers: { Host: WORLD_HOST }, rejectUnauthorized: false, timeout: 8000 }, (res) => {
      let body = "";
      res.on("data", (d) => { body += d; if (body.length > 400000) req.destroy(); });
      res.on("end", () => resolve(body));
    });
    req.on("error", () => resolve(""));
    req.on("timeout", () => { req.destroy(); resolve(""); });
  }).catch(() => resolve(""));
});
const assetSet = (html) => [...new Set([...html.matchAll(/\/assets\/[\w.-]+\.js/g)].map((m) => m[0]))].sort().join(",");
let tlsProc = null;
{
  const t0 = Date.now();
  while ((await portHeld()) && Date.now() - t0 < 50 * 60 * 1000) {
    console.log("[es] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (!(await portHeld())) {
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
      { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    await sleep(1000);
    if (tlsProc.exitCode !== null) { console.log("[es] first front claim lost the bind race — will re-claim after the build"); tlsProc = null; }
  }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[es] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
let serverProc = null;
const spawnServer = () => {
  serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
    { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
};
const waitUp = async (tries = 60) => {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(`${LOCAL_BASE}/play`); if (r.status < 500) return true; } catch { await sleep(1000); }
  }
  return false;
};
spawnServer();
if (!(await waitUp())) { console.error("[es] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
// Claim + verify the TLS front: MY front, MY backend, proven by chunk
// hashes. Factored out because the box's crews fight over 443 AND over
// the dist servers themselves — a sibling's cleanup killed this run's
// serve-dist mid-flight once (the browser showed the front's own
// "upstream down"). ensureStack() re-proves the whole stack before each
// journey and respawns MY server if it died; it never touches another
// crew's processes beyond releasing my own front on a mismatch.
const claimFront = async (localAssets, minutes = 35) => {
  const deadline = Date.now() + minutes * 60 * 1000;
  while (Date.now() < deadline) {
    if (!tlsProc || tlsProc.exitCode !== null) {
      if (await portHeld()) { await sleep(15000); continue; }
      tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
        { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
      tlsProc.stderr.on("data", (d) => process.stderr.write(d));
      await sleep(1500);
      if (tlsProc.exitCode !== null) { tlsProc = null; await sleep(5000); continue; }
    }
    const frontAssets = assetSet(await fetchFrontHtml());
    if (frontAssets && frontAssets === localAssets) return true;
    console.log("[es] front identity mismatch (foreign tree on 443?) — releasing and re-claiming…");
    try { tlsProc.kill("SIGKILL"); } catch {}
    tlsProc = null;
    await sleep(5000);
  }
  return false;
};
const ensureStack = async () => {
  let ok = false;
  try { const r = await fetch(`${LOCAL_BASE}/api/health`); ok = r.ok; } catch {}
  if (!ok) {
    console.log(`[es] my dist server on ${PORT} is down — respawning it (data dir persists)`);
    try { serverProc?.kill("SIGKILL"); } catch {}
    spawnServer();
    if (!(await waitUp())) throw new Error("dist server respawn never came up");
  }
  const localAssets = assetSet(await (await fetch(`${LOCAL_BASE}/play`)).text());
  const frontAssets = assetSet(await fetchFrontHtml());
  if (!frontAssets || frontAssets !== localAssets) {
    console.log("[es] front lost or foreign — re-claiming before continuing…");
    try { tlsProc?.kill("SIGKILL"); } catch {}
    tlsProc = null;
    if (!(await claimFront(localAssets, 20))) throw new Error("could not re-claim a verified TLS front");
    console.log("[es] stack re-verified mid-run");
  }
};
{
  const localAssets = assetSet(await (await fetch(`${LOCAL_BASE}/play`)).text());
  if (!(await claimFront(localAssets))) { console.error("[es] could not claim a verified TLS front — lab failure, not a product verdict"); serverProc.kill("SIGKILL"); process.exit(2); }
  console.log("[es] TLS front verified: the emulated host serves THIS tree's build");
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[es] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

const ACCOUNT = "ScrollCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const GOOD_PW = "Fl0w!CrewPass";
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readJson = async (p) => JSON.parse(await readFile(p, "utf-8"));
const seedSave = async (mutate) => {
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief();
  await dismissCard();
};

// ---------- Founding ----------
await ensureStack();
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "fresh account signs up and founds a colony", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Scroll Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  const mine = await readJson(savePath).catch(() => null);
  if (!mine?.activeGameId) return fail(`account save not found at ${savePath} — the browser was served a FOREIGN tree (lab contention), not this build`);
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

await step("0.2", "seed: stepped out + stocked stores (hazmat 0 — Journey B's bench shortfall)", async () => {
  await seedSave((st) => {
    Object.assign(st.resources, {
      supplies: 50000, medkit: 2, mechkit: 2, armorkit: 2,
      gas: 40, battery: 40, skmech: 10, shots: 10, alloys: 5, hazmat: 0,
    });
  });
  return pass("save seeded (supplies 50,000; kits 2/2/2; convoy stocked; hazmat 0) and page reloaded");
});

// ---------- Journey A — plain entry via module nav ----------
await step("A.1", "enter Exploration by nav — the room lands ONCE (picker in view), no bench pin", async () => {
  await ensureStack();
  // Poll for the nav door: a post-seed reload can still be settling when
  // the step starts (a loaded box stretches every fixed sleep — run 2 of
  // this check lost the surface exactly there). Dismiss overlays between
  // polls, the way the founding step waits for a known surface.
  let nav = null;
  for (let i = 0; i < 10 && !nav; i++) {
    nav = await findBtn("Exploration", true).catch(() => null) || await findBtn(/Exploration/).catch(() => null);
    if (!nav) { await dismissDebrief(); await dismissCard(); await sleep(2000); }
  }
  if (!nav) return fail("no Exploration nav door after 20s of polling");
  await tap(page, nav.x, nav.y);
  await sleep(4500);
  await dismissAssignSheet();
  const p = await probe();
  if (!p.picker) return fail("Exploration room rendered no site picker");
  const pickerVisible = p.picker.top > -20 && p.picker.bottom < H + 20;
  return pass(`landed at scrollY=${Math.round(p.scrollY)}; picker ${pickerVisible ? "in view" : "out of view (top=" + Math.round(p.picker.top) + ")"}; workshopTop=${Math.round(p.workshopTop ?? -1)}; docH=${p.docH}`,
    undefined);
});
await step("A.2", "thumb DOWN the page to the bench (owner's road in)", async () => {
  const p = await goDownToBench();
  if (p.workshopTop === null) return fail("no #exp-workshop anchor on the page");
  if (!(p.workshopTop <= 200)) return fail(`bench never headed the view after 16 page drags (workshopTop=${Math.round(p.workshopTop)}, scrollY=${Math.round(p.scrollY)})`);
  await screenshot(page, `${SHOTS}/explscroll-a-bench.png`);
  const kitNote = p.kit ? `kit list: ${Math.round(p.kit.clientHeight)}px of ${Math.round(p.kit.scrollHeight)}px content, overscroll-behavior-y=${p.kit.overscrollY}` : "no nested kit scroller";
  return pass(`at the bench (workshopTop=${Math.round(p.workshopTop)}, scrollY=${Math.round(p.scrollY)}); ${kitNote}`);
});
await step("A.3", "ESCAPE UP: drags starting on the bench surface move the PAGE back up", async () => {
  const r = await escapeTest("A");
  if (r.moved >= 150) return pass(`page answered: scrollY ${Math.round(r.y0)} → ${Math.round(r.y1)} (${Math.round(r.moved)}px up) from drags on ${r.hit}`);
  return fail(`page did NOT move: scrollY ${Math.round(r.y0)} → ${Math.round(r.y1)} across 4 drags starting on the bench surface (hit-test: ${r.hit}; kit list at its top${r.kit ? `, overscroll-behavior-y=${r.kit.overscrollY}` : ""})`);
});
await step("A.4", "ESCAPE DOWN: at the kit list's bottom, further drags chain to the page", async () => {
  const bot = await kitToBottom();
  if (!bot.shelfRect) return fail("no workshop shelf on the page — wrong surface");
  if (!bot.kit) return pass("no nested kit scroller exists — nothing can trap the page's downward scroll at the bench");
  const bp = benchPoint(bot);
  const y0 = (await probe()).scrollY;
  for (let i = 0; i < 3; i++) await dragUpFrom(bp.x, bp.y, 260);
  const y1 = (await probe()).scrollY;
  if (y1 - y0 >= 150) return pass(`page chained: scrollY ${Math.round(y0)} → ${Math.round(y1)}`);
  return fail(`no chaining at the list's bottom: scrollY ${Math.round(y0)} → ${Math.round(y1)} (kit scrollTop=${Math.round(bot.kit.scrollTop)}/${Math.round(bot.kit.scrollHeight - bot.kit.clientHeight)}, overscroll-behavior-y=${bot.kit.overscrollY})`);
});
await step("A.5", "PASS MARK: from the bench, reach the sites by touch and TAP a new site — it lands", async () => {
  const r = await tapNewSiteFromBench();
  await screenshot(page, `${SHOTS}/explscroll-a-newsite.png`);
  return r.ok ? pass(r.why) : fail(r.why);
});

// ---------- Journey B — globe Explore arrival + the bench remedy ----------
await step("B.1", "globe → Shattered Academies → Explore → the trip brief HEADS the landing", async () => {
  await ensureStack();
  await goGlobe();
  const sheet = await openSiteSheet("site:shattered-academies");
  if (!sheet) return fail("the Shattered Academies site sheet never opened from its marker");
  // Poll for the sheet's Explore door: under box load the sheet's title
  // can render a beat before its buttons (run 4 found the sheet but not
  // the door that the identical code found in run 1).
  let b = null;
  for (let i = 0; i < 8 && !b; i++) {
    b = await findBtn("Explore", true).catch(() => null) || await findBtn(/Explore/i).catch(() => null);
    if (!b) await sleep(1500);
  }
  if (!b) return fail("site sheet has no Explore button after 12s of polling");
  await tap(page, b.x, b.y);
  await sleep(4000);
  await dismissAssignSheet();
  if (!(await hasTestId("expedition-trip-brief"))) return fail("no trip brief on the Exploration landing");
  const head = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="expedition-trip-brief"]'); const r = el.getBoundingClientRect(); return { top: r.top, scrollY: window.scrollY }; })()`);
  if (!(head.top < H * 0.55)) return fail(`brief does not head the landing (top=${Math.round(head.top)}, scrollY=${Math.round(head.scrollY)})`);
  if (!(await hasTestId("expedition-brief-bench"))) return fail("no To-the-bench button beside the remedy line (hazmat is short)");
  return pass(`brief heads the landing (top=${Math.round(head.top)}px, scrollY=${Math.round(head.scrollY)}); bench remedy offered`);
});
await step("B.2", "'To the bench ↓' — the remedy scroll happens ONCE and lands on the bench", async () => {
  if (!(await testIdTap("expedition-brief-bench"))) return fail("could not tap To-the-bench");
  await sleep(2500);
  const p = await probe();
  if (p.workshopTop === null || !(p.workshopTop > -300 && p.workshopTop <= 220)) {
    return fail(`bench did not head the view after the remedy tap (workshopTop=${Math.round(p.workshopTop ?? -1)}, scrollY=${Math.round(p.scrollY)})`);
  }
  await screenshot(page, `${SHOTS}/explscroll-b-bench.png`);
  return pass(`remedy scroll landed on the bench (workshopTop=${Math.round(p.workshopTop)}, scrollY=${Math.round(p.scrollY)})`);
});
await step("B.3", "ESCAPE UP from the bench after the remedy arrival — the page answers", async () => {
  const r = await escapeTest("B");
  if (r.moved >= 150) return pass(`page answered: scrollY ${Math.round(r.y0)} → ${Math.round(r.y1)} (${Math.round(r.moved)}px up) from drags on ${r.hit}`);
  return fail(`page did NOT move: scrollY ${Math.round(r.y0)} → ${Math.round(r.y1)} across 4 drags starting on the bench surface (hit-test: ${r.hit}; kit list at its top${r.kit ? `, overscroll-behavior-y=${r.kit.overscrollY}` : ""})`);
});
await step("B.4", "PASS MARK (arrival path): reach the sites by touch and TAP a new site — it lands", async () => {
  const r = await tapNewSiteFromBench();
  await screenshot(page, `${SHOTS}/explscroll-b-newsite.png`);
  return r.ok ? pass(r.why) : fail(r.why);
});

console.log(`\n[es] JS exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL");
console.log(`[es] ${results.filter((r) => r.status === "PASS").length} PASS · ${fails.length} FAIL`);
process.exit(fails.length ? 1 : 0);
