// GT2 FORWARD BASES DRIVE — the field logistics heart, driven live at
// phone size 390×844 against a local build of THIS tree, the camera
// AIMED at the action for every claim (the standing lesson):
//
//   S1 PLACE — a base raised on the south-shore border from the wide
//      view (the ledger is read BEFORE the plant tap; the diamond
//      stands on the map after)
//   S2 PLURAL — a second base on the rear border by the command door
//   S3 SUPPLY — a Hauler assigned to base 2, loaded 100, launched; the
//      DEPOT count rises when the run lands
//   S4 BUILD + STAGE — two Bulwarks built AT base 2 from its depot;
//      the staged count rises as the muster clock completes
//   S5 THE GROUND — boots walk to base 2, stand at its shore-face
//      door (the prompt offers), enter (the base window opens), then
//      step back for the composed frame: hero, staged troops, base
//   Z  0 JS exceptions
//
// Run: cd site && FLOW_CDP_PORT=9567 bun flow-check/gt2-forwardbase-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-gt2-forwardbase/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4561);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-fbdrive";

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
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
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
    text: (el.textContent || '').trim().slice(0, 240), disabled: !!el.disabled,
    opacity: getComputedStyle(el).opacity, display: getComputedStyle(el).display };
})()`);
const tapTestId = async (id) => {
  const pt = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${id}"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
/** Scroll-aware tap for controls that may sit below the panel's fold. */
const tapById = async (id) => tapTestId(id);
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const siteRows = () => evaluate(page, `[...document.querySelectorAll('[data-testid^="fb-site-row-"]')].map(e => e.getAttribute('data-testid'))`);
const tapSiteRow = async (idx) => {
  const pt = await evaluate(page, `(() => {
    const rows = [...document.querySelectorAll('[data-testid^="fb-site-row-"]')];
    const el = rows[${idx}];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
const depotNow = async () => {
  const el = await byTestId("fb-depot");
  const m = el?.text?.match(/Depot: ([\d,]+)/);
  return m ? Number(m[1].replace(/,/g, "")) : null;
};
const stagedNow = async () => {
  const el = await byTestId("fb-staged-total");
  const m = el?.text?.match(/Staged at the base: (\d+)/);
  return m ? Number(m[1]) : null;
};
const waitFor = async (fn, timeoutMs, every = 900) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(every);
  }
  return null;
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
    await sleep(900);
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

// ---------- the wide-view canvas tap (fit camera: center .5/.5) ----
const canvasTap = async (wx, wy) => {
  const pt = await evaluate(page, `(() => {
    const c = document.querySelector('[data-testid="beachhead-view"] canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const W = r.width, H = r.height;
    const scale = W * 0.98;
    const ys = (H / Math.max(1, W)) * 0.86;
    const px = (${wx} - 0.5) * scale + W / 2;
    const py = H / 2 - ((${wy}) - 0.5) * scale * ys;
    return { x: r.x + px, y: r.y + py };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};

// ---------- the ground probe ----------
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const shot = async (name) => { await screenshot(page, `${SHOTS}/${name}.png`); return true; };

// ---------- keys + steering ----------
const KEY_NAME = { ShiftLeft: "Shift", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", KeyW: "w", KeyS: "s", Escape: "Escape" };
const key = (code, down) => page.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: KEY_NAME[code] || code });
const steerTo = async (tx, tz, stopAt = 1.2, timeoutMs = 90000) => {
  const t0 = Date.now();
  await key("ShiftLeft", true);
  await key("KeyW", true);
  try {
    while (Date.now() - t0 < timeoutMs) {
      const p = await pose();
      if (!p) throw new Error("ground probe lost while steering");
      const d = Math.hypot(tx - p.x, tz - p.z);
      if (d <= stopAt) return p;
      const want = Math.atan2(tx - p.x, tz - p.z);
      let err = want - p.yaw;
      while (err > Math.PI) err -= 2 * Math.PI;
      while (err < -Math.PI) err += 2 * Math.PI;
      if (Math.abs(err) > 0.1) {
        const kc = err > 0 ? "ArrowRight" : "ArrowLeft";
        await key(kc, true);
        await sleep(Math.min(280, (Math.abs(err) / 1.9) * 1000));
        await key(kc, false);
      }
      await sleep(110);
    }
  } finally {
    await key("KeyW", false);
    await key("ShiftLeft", false);
  }
  return pose();
};
const turnTo = async (targetYaw, timeoutMs = 12000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const p = await pose();
    if (!p) return null;
    let err = targetYaw - p.yaw;
    while (err > Math.PI) err -= 2 * Math.PI;
    while (err < -Math.PI) err += 2 * Math.PI;
    if (Math.abs(err) < 0.07) return p;
    const kc = err > 0 ? "ArrowRight" : "ArrowLeft";
    await key(kc, true);
    await sleep(Math.min(240, (Math.abs(err) / 1.9) * 1000));
    await key(kc, false);
    await sleep(60);
  }
  return pose();
};
const aimAt = async (tx, tz) => {
  const p = await pose();
  if (!p) return false;
  const want = Math.atan2(tx - p.x, tz - p.z);
  await turnTo(want, 10000);
  await sleep(350);
  return true;
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9567}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[fb-drive] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[fb-drive] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[fb-drive] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[fb-drive] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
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
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- Journey 0 — sign up, found, in game --------------------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "BaseCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game (390×844)", async () => {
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "BaseCrew Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game`);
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
const openFb = async () => {
  // A FIRST VISIT card can settle over the button between steps —
  // dismiss, tap, verify; retry the whole motion a few times.
  for (let i = 0; i < 4; i++) {
    if (await byTestId("fb-window")) return true;
    await dismissCard();
    await tapTestId("beachhead-fb-open");
    if (await waitFor(() => byTestId("fb-window"), 4000)) return true;
  }
  return !!(await byTestId("fb-window"));
};
const closeFb = async () => {
  // Close through the window's OWN ✕: at phone width the tall detail
  // panel COVERS the toggle button, and taps aimed at the toggle land
  // on panel controls instead (a stray-tap lesson, proven on frames).
  for (let i = 0; i < 4; i++) {
    if (!(await byTestId("fb-window"))) return true;
    await dismissCard();
    const pt = await evaluate(page, `(() => {
      const w = document.querySelector('[data-testid="fb-window"]');
      if (!w) return null;
      const b = [...w.querySelectorAll('button')].find(y => (y.getAttribute('aria-label') || '') === 'Close');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!pt) return false;
    await tap(page, pt.x, pt.y);
    await sleep(700);
  }
  return !(await byTestId("fb-window"));
};
/** Raise one base at a normalized spot. A landed plant exits the
 *  placing flow by itself and opens the new base's detail — so
 *  success = the detail view shows the new base's name. */
const plantAt = async (wx, wy, shotName, expectName) => {
  if (!(await openFb())) return "fb window never opened";
  // From a detail view, go back to the list first.
  if (await byTestId("fb-detail")) {
    const back = await findBtn(/All bases/i);
    if (back) { await tap(page, back.x, back.y); await sleep(700); }
  }
  const raise = await byTestId("fb-raise");
  if (!raise) return "no Raise button in the fb window";
  await tapById("fb-raise");
  await sleep(800);
  await dismissCard();
  if (!(await canvasTap(wx, wy))) return "canvas tap failed";
  const confirm = await waitFor(async () => {
    const c = await byTestId("fb-confirm-plant");
    return c && !c.disabled ? c : null;
  }, 15000);
  if (!confirm) {
    const refusal = await byTestId("fb-spot-refusal");
    return `plant never became confirmable${refusal ? ` (refusal: ${refusal.text})` : ""}`;
  }
  if (shotName) await shot(shotName);
  await tapById("fb-confirm-plant");
  const landed = await waitFor(async () => {
    const d = await byTestId("fb-detail");
    return d && d.text.includes(expectName) ? d : null;
  }, 20000);
  if (!landed) {
    const rows = await siteRows();
    return `plant never landed in the detail view (rows now: ${rows.length})`;
  }
  // Back to the list for the caller's next move.
  const back = await findBtn(/All bases/i);
  if (back) { await tap(page, back.x, back.y); await sleep(700); }
  return null;
};

await step("0.2", "beachhead page open; Forward bases button present", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  const btn = await byTestId("beachhead-fb-open");
  if (!btn) return fail("no Forward bases button on the wide view");
  return pass(`button "${btn.text}" present`);
});

// ---------- S1 — place base 1 on the south-shore border ------------
// Spot (0.47, 0.05) is probe-proven reachable at 390px: (0.30, 0.05)
// lands on the radar canvas and (0.56, 0.97) lands under the beach-
// head name plate — overlays eat those taps, these two do not.
await step("S1", "PLACE: base 1 raised on the south-shore border (ledger read first)", async () => {
  const err = await plantAt(0.47, 0.05, "01-placing-ledger", "Forward Base 1");
  if (err) return fail(err);
  const rows = await siteRows();
  if (rows.length !== 1) return fail(`expected 1 base row, saw ${rows.length}`);
  await closeFb();
  await sleep(800);
  await shot("02-base1-wide");
  return pass("Forward Base 1 stands; diamond + held ring on the wide view (frame 02)");
});

// ---------- S2 — base 2 on the rear border --------------------------
await step("S2", "PLURAL: base 2 raised on the rear border by the command door", async () => {
  const err = await plantAt(0.56, 0.93, null, "Forward Base 2");
  if (err) return fail(err);
  const rows = await siteRows();
  if (rows.length !== 2) return fail(`expected 2 base rows, saw ${rows.length}`);
  await closeFb();
  await sleep(800);
  await shot("03-two-bases-wide");
  return pass("two bases stand on two borders (frame 03)");
});

// ---------- S3 — the supply run lands at base 2 ---------------------
await step("S3", "SUPPLY: Hauler loads 100 at home, flies base 2's road, depot rises", async () => {
  if (!(await openFb())) return fail("fb window never opened");
  if (!(await byTestId("fb-detail"))) {
    if (!(await tapSiteRow(1))) return fail("base 2 row not tappable");
    await sleep(900);
  }
  const assign = await waitFor(() => byTestId("fb-assign-hauler"), 8000);
  if (!assign) return fail("no Assign-a-Hauler button on base 2");
  await tapById("fb-assign-hauler");
  const load = await waitFor(() => byTestId("fb-load-100"), 10000);
  if (!load) return fail("ship block never appeared after assigning");
  await tapById("fb-load-100");
  await sleep(900);
  const launch = await waitFor(async () => {
    const l = await byTestId("fb-launch");
    return l && !l.disabled ? l : null;
  }, 10000);
  if (!launch) return fail("launch never became available");
  const before = (await depotNow()) ?? 0;
  await tapById("fb-launch");
  const enroute = await waitFor(async () => {
    const ph = await byTestId("fb-ship-phase");
    return ph && /road|loading|unloading/i.test(ph.text) ? ph : null;
  }, 20000);
  if (enroute) await shot("04a-enroute");
  const risen = await waitFor(async () => {
    const d = await depotNow();
    return d !== null && d > before ? d : null;
  }, 180000, 2000);
  if (risen === null) return fail(`depot never rose above ${before} within 180s`);
  await shot("04-depot-risen");
  return pass(`depot ${before} → ${risen} after the run landed (frames 04a/04)`);
});

// ---------- S4 — troops build + stage at base 2 ----------------------
await step("S4", "BUILD + STAGE: two Bulwarks built at base 2 from its depot", async () => {
  if (!(await byTestId("fb-detail"))) return fail("base 2 detail not open");
  const type = await byTestId("fb-type-bulwark");
  if (type) { await tapById("fb-type-bulwark"); await sleep(300); }
  const one = await byTestId("fb-count-1");
  if (!one) return fail("no count preset");
  await tapById("fb-count-1");
  await sleep(300);
  const build1 = await waitFor(async () => {
    const b = await byTestId("fb-build-btn");
    return b && !b.disabled ? b : null;
  }, 10000);
  if (!build1) return fail("build button never enabled (depot ledger?)");
  await tapById("fb-build-btn");
  const s1 = await waitFor(async () => {
    const n = await stagedNow();
    return n !== null && n >= 1 ? n : null;
  }, 90000, 1500);
  if (s1 === null) return fail("first Bulwark never staged within 90s");
  const build2 = await waitFor(async () => {
    const b = await byTestId("fb-build-btn");
    return b && !b.disabled ? b : null;
  }, 10000);
  if (!build2) return fail("build button never re-enabled");
  await tapById("fb-build-btn");
  const s2 = await waitFor(async () => {
    const n = await stagedNow();
    return n !== null && n >= 2 ? n : null;
  }, 90000, 1500);
  if (s2 === null) return fail("second Bulwark never staged within 90s");
  await shot("05-staged-panel");
  return pass(`staged count reached ${s2} at base 2 (frame 05)`);
});

// ---------- S5 — boots on the ground at base 2 -----------------------
await step("S5", "GROUND: hero walks to base 2, its door offers, the base opens", async () => {
  if (!(await closeFb())) return fail("the fb window would not close before taking the ground");
  if (await byTestId("fb-window")) return fail("fb window still open over the ground");
  if (!(await tapTestId("beachhead-take-ground"))) return fail("no Take-the-ground door");
  const onGround = await waitFor(async () => ((await byTestId("ground-view")) && (await pose()) ? true : null), 30000, 750);
  if (!onGround) return fail("ground view never opened");
  // Base 2 stands at meters (31.2, 137.6); its door is the shore face
  // at z = 131.6. Walk to the door.
  const atDoor = await steerTo(31.2, 131.6, 2.0, 120000);
  if (!atDoor) return fail("steering never reached base 2's door");
  const tp = await findBtn(/third person/i);
  if (tp) { await tap(page, tp.x, tp.y); await sleep(900); }
  await aimAt(31.2, 137.6);
  const prompt = await waitFor(async () => {
    const el = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="ground-fb-door"]');
      if (!b) return null;
      const wrap = b.closest('div');
      return wrap && getComputedStyle(wrap).display !== 'none' ? { text: b.textContent.trim() } : null;
    })()`);
    return el;
  }, 10000);
  if (!prompt) return fail("the base door prompt never offered at the door");
  await shot("06-ground-door");
  const doorBtn = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="ground-fb-door"]');
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await tap(page, doorBtn.x, doorBtn.y);
  const win = await waitFor(() => byTestId("fb-window"), 8000);
  if (!win) return fail("the base window never opened from the door");
  await shot("07-door-panel");
  // Close the panel, step back south, and compose the proof frame:
  // hero in the foreground, the two staged Bulwarks at the shore
  // face, the base behind them, the held ring on the ground.
  const closeBtn = await evaluate(page, `(() => {
    const w = document.querySelector('[data-testid="fb-window"]');
    const b = [...w.querySelectorAll('button')].find(y => (y.getAttribute('aria-label') || '') === 'Close');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (closeBtn) { await tap(page, closeBtn.x, closeBtn.y); await sleep(700); }
  await steerTo(31.2, 118.0, 1.2, 60000);
  await aimAt(31.2, 137.6);
  await sleep(500);
  await shot("08-ground-staged");
  return pass("door prompt offered at the shore face; window opened from it; staged troops stand at the base (frames 06/07/08)");
});

// ---------- Z — exceptions -------------------------------------------
await step("Z", "exceptions tally", async () => {
  if (exceptions.length) return fail(`${exceptions.length} JS exception(s): ${exceptions.slice(0, 3).join(" | ")}`);
  return pass("0 JS exceptions across the whole drive");
});

console.log("\n===== FORWARD BASES DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
const fails = results.filter((r) => r.status !== "PASS").length;
console.log(fails === 0 ? "\nALL GREEN" : `\n${fails} STEP(S) NOT GREEN`);
process.exit(fails === 0 ? 0 : 1);
