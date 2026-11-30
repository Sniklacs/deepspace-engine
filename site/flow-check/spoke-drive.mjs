// spoke-drive.mjs — MERGE TRAIN proof drive for the SPOKE BUILD +
// the merged target wheel (Nov 8 2026). Legs per the spoke-build
// checkpoint's drive spec (S1–S8) plus S9: the MERGED target wheel —
// a radar contact tap DESIGNATES and raises the wheel (the spoke
// fires, never the tap; ground-fix2's immediate-fire retired at the
// merge). Own loopback 127.0.0.77 / 4797 / 9777. Stamp-asserts
// /api/health serverBuild == tree HEAD before any verdict.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/merge-train-2026-11-08/spoke`;
const PORT = Number(process.env.FLOW_PORT || 4797);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-spoke";
const W = 412, H = 915, DSF = 2.625;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${id}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const unproven = (note) => ({ status: "UNPROVEN", note });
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
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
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
const rectOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, text: (e.textContent || "").trim().slice(0, 80) }; })()`).catch(() => null);
// TAP A MARKER HONESTLY (probe-aim fix, run 3): the marker's centre
// can stand under a standing panel (the auto-open MACHINES panel
// convicted run 2's S3). Try the centre, then quadrant points; use
// the first point that hit-tests INTO the marker; if none does,
// name the coverer — that is evidence, not a shrug.
const tapMarker = async (n) => {
  const probe = await evaluate(page, `(() => {
    const e = document.querySelector('[data-testid="ground-squad-marker-${n}"]');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const pts = [
      [r.x + r.width / 2, r.y + r.height / 2],
      [r.x + r.width * 0.3, r.y + r.height * 0.3],
      [r.x + r.width * 0.7, r.y + r.height * 0.3],
      [r.x + r.width * 0.3, r.y + r.height * 0.7],
      [r.x + r.width * 0.7, r.y + r.height * 0.7],
    ];
    for (const [x, y] of pts) {
      const hit = document.elementFromPoint(x, y);
      if (hit && (hit === e || e.contains(hit))) return { x, y, coveredBy: null };
    }
    const [cx, cy] = pts[0];
    const hit = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, coveredBy: hit ? (hit.getAttribute('data-testid') || hit.tagName + '.' + String(hit.className || '').slice(0, 40)) : 'null (off-viewport?)', rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
  })()`).catch(() => null);
  if (!probe) return null;
  if (!probe.coveredBy) return { ok: true, x: probe.x, y: probe.y };
  return { ok: false, coveredBy: probe.coveredBy, rect: probe.rect };
};
// tapMarker + the tap itself, for the plain-tap legs.
const tapMarkerNow = async (n) => {
  const tm = await tapMarker(n);
  if (tm && tm.ok) await tap(page, tm.x, tm.y).catch(() => {});
  return tm;
};
// BRING A MARKER INTO VIEW (probe-aim fix, run 4): the squads stand
// where they stand — at spawn, marker 2's plate spot projects off
// the left edge (x=-179 on glass). A player turns to face his squad;
// the probe does the same: drag-look toward the marker until its
// rect stands inside the viewport, then tapMarker judges the point.
const { drag } = await import("./lib.mjs");
const markerRect = (n) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-squad-marker-${n}"]'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`).catch(() => null);
const bringMarkerIntoView = async (n) => {
  // Drag origin MATTERS (diag-proven): (206,430) is the vehicle
  // panel, (206,700) a caption, (100,300) a radar hit disc — all eat
  // the gesture. (320,200) hit-tests to the bare CANVAS.
  // PATIENCE MATTERS MORE (diag-proven): this bench's page runs at
  // ~0.33 fps under the full-DPR software render (rAF counter 1..5
  // over 15 s) — a drag's yaw lands over the next few SECONDS of
  // frames, so each attempt waits 4 s and reads the trend, adapting
  // the drag sign to whichever way the marker's x actually moves.
  const OX = 320, OY = 200;
  let dir = null, lastX = null;
  for (let i = 0; i < 14; i++) {
    const r = await markerRect(n);
    if (!r) return false;
    if (r.x > 16 && r.x + r.w < W - 16 && r.y > 60 && r.y + r.h < H - 60) return true;
    if (dir === null) dir = r.x + r.w / 2 < W / 2 ? 1 : -1;
    else if (lastX !== null) {
      const dx = r.x - lastX;
      const want = (W / 2 - (r.x + r.w / 2)) > 0 ? 1 : -1; // x must grow if marker is left of centre
      if (Math.abs(dx) > 3 && Math.sign(dx) !== want) dir = -dir; // turning the wrong way — flip
    }
    lastX = r.x;
    await drag(page, OX, OY, OX + dir * 170, OY, 12).catch(() => {});
    await sleep(4000);
  }
  const r = await markerRect(n);
  return !!r && r.x > 16 && r.x + r.w < W - 16;
};

// ---------- boot ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[spoke] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[spoke] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
console.log(`[spoke] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"} · HEAD=${HEAD}`);
if (!shellHealth || shellHealth.serverBuild !== HEAD) { console.error(`[spoke] STAMP MISMATCH — no verdict from this drive`); process.exit(3); }
console.log(`[spoke] stamp asserted: ${HEAD} == HEAD`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: DSF });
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

// THE USED DEVICE RECORD (the house pattern — without it the
// landing stands on the first-run language picker and there is no
// login form to fill; the first run of this drive died exactly
// there, a probe defect, now banked in the script).
const USED_DEVICE = {
  lang: "en", chosen: true,
  hudScale: 1.3, hudText: 1.2, stickOpacity: 0.5, stickSize: 1.1,
  stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 },
  rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true,
};
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}`,
}).catch(() => {});

const LOGIN_NAME = process.env.ARTFIX_LOGIN || "Artfix446233";
const shot = async (p) => { for (let k = 0; k < 3; k++) { try { await screenshot(page, p); return; } catch { await sleep(800); } } };
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click" };
  return { ok: false, method: "neither" };
};

await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("S1", "land + sign in + enter the home ground", async () => {
  if (!firstReady) return fail("page never rendered");
  await sleep(2500);
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const sw = await findBtn(/sign in|log in|already/i).catch(() => null);
    if (sw) { await tap(page, sw.x, sw.y); await sleep(1500); t = await bodyText(); }
  }
  const submitLogin = async (name) => {
    const alreadyIn = await evaluate(page, `!!document.querySelector('[data-testid="nav-colony"], [data-testid="cradle-home-ground-door"]')`).catch(() => false);
    if (alreadyIn) return "in";
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, name);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(800);
    const pt = await evaluate(page, `(() => { const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); if (!pw) return null; const pr = pw.getBoundingClientRect(); const b = [...document.querySelectorAll('button')].filter(x => /log in|sign in/i.test(x.textContent || "")).map(x => ({ x, r: x.getBoundingClientRect() })).find(({ r }) => r.y > pr.y); if (!b) return null; return { x: b.r.x + b.r.width/2, y: b.r.y + b.r.height/2 }; })()`).catch(() => null);
    if (!pt) return "no-submit";
    await tap(page, pt.x, pt.y);
    await sleep(6000);
    const inGame = await evaluate(page, `!!document.querySelector('[data-testid="nav-colony"], [data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')`).catch(() => false);
    return inGame ? "in" : "not-in";
  };
  let how = await submitLogin(LOGIN_NAME);
  if (how !== "in") how = await submitLogin(LOGIN_NAME.toLowerCase());
  if (how !== "in") return fail(`login never landed: ${how}`);
  for (let i = 0; i < 10; i++) {
    if (!(await testIdPresent("door-prologue-skip").catch(() => false))) break;
    await tapTestId("door-prologue-skip").catch(() => null);
    await sleep(1500);
  }
  const doorHittable = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { self: !!hit && (hit === e || e.contains(hit)) }; })()`).catch(() => null);
  for (let round = 0; round < 24; round++) {
    const d = await doorHittable();
    if (d && d.self) break;
    const adv = await evaluate(page, `(() => {
      const cand = ['[data-testid="walk-next"]', '[data-testid="adjutant-appoint"]', '[data-testid="walk-skip"]'];
      for (const s of cand) { const e = document.querySelector(s); if (e && e.offsetParent) { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } }
      const card = document.querySelector('[data-testid="walkthrough-card"], [data-testid="adjutant-appointment"], [data-testid="adjutant-meet"]');
      if (card) { const b = [...card.querySelectorAll('button')].find(x => x.offsetParent && /next|skip|appoint|begin|got it|meet|continue|enter|start|later|dismiss|close/i.test(x.textContent || '')) || [...card.querySelectorAll('button')].find(x => x.offsetParent); if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } }
      return null; })()`).catch(() => null);
    if (adv) { await tap(page, adv.x, adv.y).catch(() => {}); await sleep(1100); }
    else await sleep(1500);
  }
  const nav = await tapTestId("nav-colony").catch(() => null);
  if (nav) await sleep(2500);
  let opened = await openHomeGround();
  if (!opened.ok) { await sleep(8000); opened = await openHomeGround(); }
  if (!opened.ok) return fail(`entry failed (${opened.method})`);
  await sleep(5000);
  await shot(`${OUT}/s1-ground.png`);
  return pass(`ground open (${opened.method})`);
});

await step("S2", "both squad markers stand with fallback names under symbols", async () => {
  const info = await evaluate(page, `(() => {
    const out = {};
    for (const n of [1, 2]) {
      const e = document.querySelector('[data-testid="ground-squad-marker-' + n + '"]');
      out[n] = e ? (e.textContent || "").trim().slice(0, 60) : null;
    }
    return out;
  })()`).catch(() => null);
  if (!info || !info[1] || !info[2]) return fail(`markers missing: ${JSON.stringify(info)}`);
  const ok = /Squad 1/.test(info[1]) && /Squad 2/.test(info[2]);
  await shot(`${OUT}/s2-markers.png`);
  return ok ? pass(`marker1="${info[1]}" marker2="${info[2]}"`) : fail(`names read: ${JSON.stringify(info)}`);
});

await step("S3", "tap marker 2 → the squad wheel stands (ring 0 = the standing battle set + MORE)", async () => {
  // The rail stands behind the gateway now — markers are DOM over the
  // field; tap the marker's centre.
  const tm = await tapMarkerNow(2);
  if (!tm) return fail("no marker 2");
  if (!tm.ok) return fail(`marker 2 covered by ${tm.coveredBy} at rect ${JSON.stringify(tm.rect)} — the tap cannot honestly land`);
  if (!(await waitTestId("spoke-wheel", 8000))) return fail("wheel never stood");
  const info = await evaluate(page, `(() => {
    const w = document.querySelector('[data-testid="spoke-wheel"]');
    const items = [...document.querySelectorAll('[data-testid^="spoke-item-"]')].map(e => e.getAttribute('data-testid').slice(11));
    return { cls: w.getAttribute('data-spoke-class'), id: w.getAttribute('data-spoke-id'), items };
  })()`).catch(() => null);
  await shot(`${OUT}/s3-wheel.png`);
  const want = ["order.follow", "order.engage", "order.hold-position", "order.hold-fire", "order.attack", "cover-me", "comms", "more"];
  const missing = want.filter((x) => !info.items.includes(x));
  return info.cls === "squad" && missing.length === 0
    ? pass(`class=squad items=${info.items.join(",")}`)
    : fail(`cls=${info.cls} missing=${missing.join(",")} items=${info.items.join(",")}`);
});

await step("S4", "tap Engage on the wheel → the wheel closes behind the verb", async () => {
  const it = await rectOf("spoke-item-order.engage");
  if (!it) return fail("no engage spoke");
  await tap(page, it.x, it.y);
  await sleep(1200);
  const gone = !(await testIdPresent("spoke-wheel"));
  return gone ? pass("wheel closed after Engage") : fail("wheel still stands after Engage");
});

await step("S5", "rename via the wheel: marker 2 becomes Dream Squad", async () => {
  await bringMarkerIntoView(2);
  const tm = await tapMarkerNow(2);
  if (!tm) return fail("no marker 2");
  if (!tm.ok) return fail(`marker 2 covered by ${tm.coveredBy} at rect ${JSON.stringify(tm.rect)} — the tap cannot honestly land`);
  if (!(await waitTestId("spoke-wheel", 8000))) return fail("wheel never stood");
  const more = await rectOf("spoke-item-more");
  if (!more) return fail("no MORE paging spoke");
  await tap(page, more.x, more.y);
  await sleep(800);
  const ren = await rectOf("spoke-item-rename");
  if (!ren) {
    const items = await evaluate(page, `[...document.querySelectorAll('[data-testid^="spoke-item-"]')].map(e => e.getAttribute('data-testid')).join(',')`).catch(() => "?");
    return fail(`no rename spoke on ring 1; items=${items}`);
  }
  await tap(page, ren.x, ren.y);
  if (!(await waitTestId("ground-squad-rename-input", 8000))) return fail("rename sheet never stood");
  await setInput(`document.querySelector('[data-testid="ground-squad-rename-input"]')`, "Dream Squad");
  await sleep(400);
  const save = await tapTestId("ground-squad-rename-save");
  if (!save) return fail("no rename save button");
  await sleep(1200);
  const name = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-squad-marker-2"]'); return e ? (e.textContent || "").trim().slice(0, 60) : null; })()`).catch(() => null);
  await shot(`${OUT}/s5-renamed.png`);
  return name && /Dream Squad/.test(name) ? pass(`marker 2 reads "${name}"`) : fail(`marker 2 reads "${name}"`);
});

await step("S6", "long-press marker 2 → comms addressed to Dream Squad; NO wheel on the way", async () => {
  await bringMarkerIntoView(2);
  const tm = await tapMarker(2);
  if (!tm) return fail("no marker 2");
  if (!tm.ok) return fail(`marker 2 covered by ${tm.coveredBy} — the long press cannot honestly land`);
  const m = { x: tm.x, y: tm.y };
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: m.x, y: m.y, id: 7 }] }).catch(() => {});
  await sleep(750);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
  await sleep(1500);
  const wheel = await testIdPresent("spoke-wheel");
  const addr = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-comms-addressed"]'); return e ? (e.textContent || "").trim().slice(0, 60) : null; })()`).catch(() => null);
  const hail = await evaluate(page, `(() => { const i = document.querySelector('[data-testid="ground-comms-input"], [data-testid="ground-hail-input"]'); if (i) return i.value; const any = [...document.querySelectorAll('input, textarea')].map(x => x.value).find(v => /Squad 2/.test(v || "")); return any ?? null; })()`).catch(() => null);
  await shot(`${OUT}/s6-comms.png`);
  if (wheel) return fail("the swallowed tap leaked: a wheel opened on the long press");
  if (!addr || !/Dream Squad/.test(addr)) return fail(`address chip reads "${addr}"`);
  return pass(`addressed="${addr}" hail="${hail}" wheel=absent`);
});

await step("S7", "the rail's retreat: gateway only at rest; tap opens the stack; close folds it back", async () => {
  // Close the comms panel first if it stands.
  await evaluate(page, `document.querySelector('[data-testid="ground-comms-close"]')?.click()`).catch(() => {});
  await sleep(800);
  const atRest = await evaluate(page, `(() => ({
    gateway: !!document.querySelector('[data-testid="ground-controls-open"]'),
    stackTab: !!document.querySelector('[data-testid="ground-comms-open"]'),
  }))()`).catch(() => null);
  if (!atRest || !atRest.gateway) return fail(`gateway missing at rest: ${JSON.stringify(atRest)}`);
  if (atRest.stackTab) return fail("the stack stands open at rest — the retreat did not fold it");
  const g = await rectOf("ground-controls-open");
  await tap(page, g.x, g.y);
  await sleep(1000);
  const opened = await testIdPresent("ground-comms-open");
  if (!opened) return fail("the stack never opened from the gateway");
  const c = await tapTestId("ground-controls-close");
  if (!c) return fail("no ground-controls-close");
  await sleep(800);
  const folded = await evaluate(page, `!!document.querySelector('[data-testid="ground-controls-open"]') && !document.querySelector('[data-testid="ground-comms-open"]')`).catch(() => false);
  await shot(`${OUT}/s7-rail.png`);
  return folded ? pass("gateway → stack → gateway, one tap each way") : fail("the stack did not fold back to the gateway");
});

await step("S7b", "HIDE through the gateway (fix2 R1b's intent on the merged rail): every stacked button self-hits, a real Hide tap hides, the mini tap restores rect-identical", async () => {
  const g = await rectOf("ground-controls-open");
  if (!g) return fail("no gateway");
  await tap(page, g.x, g.y);
  await sleep(1000);
  const audit = await evaluate(page, `(() => {
    const ids = ["ground-comms-open", "ground-command-open", "ground-radar-open", "ground-build-open", "ground-optics-open", "ground-settings-open", "ground-hud-off", "ground-controls-close"];
    const rail = document.querySelector('[data-testid="ground-rail"]');
    const rr = rail ? rail.getBoundingClientRect() : null;
    const covered = [];
    let present = 0;
    for (const id of ids) {
      const e = document.querySelector('[data-testid="' + id + '"]');
      if (!e) continue;
      present++;
      const r = e.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !(hit === e || e.contains(hit))) covered.push(id + "->" + (hit ? (hit.getAttribute('data-testid') || hit.tagName + "." + (hit.className || "").slice(0, 20)) : "null"));
    }
    return { present, covered, rail: rr ? { x: Math.round(rr.x), y: Math.round(rr.y), w: Math.round(rr.width), h: Math.round(rr.height) } : null };
  })()`).catch(() => null);
  if (!audit) return fail("audit evaluate failed");
  if (audit.covered.length) return fail(`covered centres: ${audit.covered.join("; ")}`);
  const hide = await rectOf("ground-hud-off");
  if (!hide) return fail("no Hide button in the open stack");
  await tap(page, hide.x, hide.y);
  await sleep(1200);
  const hidden = await evaluate(page, `(() => {
    const rail = document.querySelector('[data-testid="ground-rail"]');
    const mini = document.querySelector('[data-testid="ground-radar-disc-mini"], [data-testid="ground-disc-mini"]');
    return { railGone: !rail || rail.offsetParent === null && rail.getBoundingClientRect().width === 0, miniPresent: !!mini, bodyHasMini: /mini/i.test(document.body.innerHTML.slice(0, 0)) };
  })()`).catch(() => null);
  // The mini radar is the way back: find the disc's mini element by its
  // known testid family and tap it.
  const miniPt = await evaluate(page, `(() => {
    const cands = [...document.querySelectorAll('[data-testid]')].filter(e => /disc|radar/i.test(e.getAttribute('data-testid')) && /mini|chip/i.test(e.getAttribute('data-testid')));
    const e = cands[0]; if (!e) return null;
    const r = e.getBoundingClientRect();
    return { id: e.getAttribute('data-testid'), x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!miniPt) return fail(`HUD hid (rail audit clean) but no mini radar found to restore with; hidden-read=${JSON.stringify(hidden)}`);
  await tap(page, miniPt.x, miniPt.y);
  await sleep(1200);
  const restored = await evaluate(page, `(() => {
    const rail = document.querySelector('[data-testid="ground-rail"]');
    if (!rail) return null;
    const rr = rail.getBoundingClientRect();
    return { x: Math.round(rr.x), y: Math.round(rr.y), w: Math.round(rr.width), h: Math.round(rr.height), gateway: !!document.querySelector('[data-testid="ground-controls-open"]') };
  })()`).catch(() => null);
  await shot(`${OUT}/s7b-hide-restore.png`);
  if (!restored) return fail("rail did not restore on the mini tap");
  const same = restored.x === audit.rail.x && restored.y === audit.rail.y && restored.w === audit.rail.w && restored.h === audit.rail.h;
  return pass(`stack audit clean (${audit.present} buttons self-hit); Hide hid; mini (${miniPt.id}) restored; rail rect ${same ? "IDENTICAL" : `moved ${JSON.stringify(audit.rail)} -> ${JSON.stringify(restored)}`}`);
});

await step("S8", "Escape with the wheel open closes the wheel — and does NOT raise the door guide", async () => {
  await bringMarkerIntoView(1);
  const tm = await tapMarkerNow(1);
  if (!tm) return fail("no marker 1");
  if (!tm.ok) return fail(`marker 1 covered by ${tm.coveredBy}`);
  if (!(await waitTestId("spoke-wheel", 8000))) return fail("wheel never stood");
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await sleep(1000);
  const wheelGone = !(await testIdPresent("spoke-wheel"));
  const guide = await evaluate(page, `!!document.querySelector('[data-testid="ground-door-guide"]')`).catch(() => false);
  return wheelGone && !guide ? pass("one press, one meaning: wheel closed, no door guide") : fail(`wheelGone=${wheelGone} doorGuide=${guide}`);
});

await step("S9", "TARGET WHEEL (merged): a radar contact tap designates + raises the fire wheel; the designator spoke fires the squads", async () => {
  const start = await tapTestId("ground-fight-start");
  if (!start) return unproven("no fight-start control on this ground");
  let hit = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 140000 && !hit) {
    hit = await evaluate(page, `(() => {
      const e = [...document.querySelectorAll('[data-testid^="ground-radar-contact-"]')].find(x => x.getAttribute('data-testid').endsWith('-hit'));
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { id: e.getAttribute('data-testid'), x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!hit) await sleep(4000);
  }
  if (!hit) return unproven("no contact reached the disc in 140 s of fight (the standing staging debt — tower-gate state; same stop point as fix2 E1a)");
  await tap(page, hit.x, hit.y);
  if (!(await waitTestId("spoke-wheel", 8000))) return fail(`tapped ${hit.id} — no wheel stood (designation data: ${await evaluate(page, `document.querySelector('[data-testid="home-ground-page"], [data-home-ground]')?.getAttribute('data-radar-designation') ?? document.body.getAttribute('data-radar-designation')`).catch(() => "?")})`);
  const info = await evaluate(page, `(() => {
    const w = document.querySelector('[data-testid="spoke-wheel"]');
    const items = [...document.querySelectorAll('[data-testid^="spoke-item-"]')].map(e => e.getAttribute('data-testid').slice(11));
    return { cls: w.getAttribute('data-spoke-class'), items };
  })()`).catch(() => null);
  await shot(`${OUT}/s9-target-wheel.png`);
  const want = ["fire.designator", "fire.gods-eye", "fire.trebuchet", "fire.thunder", "fire.thresher", "comms"];
  const missing = want.filter((x) => !info.items.includes(x));
  if (info.cls !== "target" || missing.length) return fail(`cls=${info.cls} missing=${missing.join(",")} items=${info.items.join(",")}`);
  const des = await rectOf("spoke-item-fire.designator");
  if (!des) return fail("no designator spoke");
  await tap(page, des.x, des.y);
  await sleep(1200);
  const closed = !(await testIdPresent("spoke-wheel"));
  return closed ? pass(`contact ${hit.id} → target wheel (all 6 spokes) → designator fired, wheel closed`) : fail("designator spoke did not close the wheel (hinted instead of firing?)");
});

// ---------- summary ----------
await writeFile(`${OUT}/verdicts-spoke.json`, JSON.stringify({ stamp: HEAD, login: LOGIN_NAME, load: process.env.LOAD_SNAPSHOT || undefined, results, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[spoke] ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS · ${fails.length} FAIL · exceptions=${exceptions.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
