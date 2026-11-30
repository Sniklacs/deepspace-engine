// GT2 ORDERS DRIVE — the party + the order book, driven live at phone
// size 390×844 against a local build of THIS tree, with the camera
// AIMED AT THE SQUADS for every claim (the first drive's frames faced
// empty ground; this one turns the hero to LOOK at the troops).
//
//   P1 party on the ground + comms window (frame shows the party)
//   P2 Squad 1 WALKS to a bunker (frame mid-path) and ENTERS it
//      (frame aimed at the occupied bunker)
//   P3 the squad STAYS in the bunker (hold order + elapsed time)
//   P4 COVER ME pulls the squad OUT to the hero (frame at the hero)
//   P5 radio: status report answers; ambiguous hail is asked back
//   Z  0 JS exceptions
//
// Run: cd site && FLOW_CDP_PORT=9563 bun flow-check/gt2-orders-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-gt2-drive/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4557);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-gt2drive";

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
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled,
    opacity: getComputedStyle(el).opacity };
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

// ---------- the ground probe ----------
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const party = () => probe(`g.party()`);
const hail = (text) => probe(`g.hail(${JSON.stringify(text)})`);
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
/** AIM THE CAMERA at a world point: turn the hero to face it. */
const aimAt = async (tx, tz) => {
  const p = await pose();
  if (!p) return false;
  const want = Math.atan2(tx - p.x, tz - p.z);
  await turnTo(want, 10000);
  await sleep(350);
  return true;
};
const waitSquad = async (n, pred, timeoutMs = 120000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const p = await party().catch(() => null);
    const sq = p?.squads?.find((q) => q.n === n);
    if (sq && pred(sq, p)) return sq;
    await sleep(800);
  }
  return null;
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9563}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[gt2-drive] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[gt2-drive] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[gt2-drive] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[gt2-drive] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "TruthCrew" + String(Date.now()).slice(-6);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "TruthCrew Cradle");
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
const enterGround = async () => {
  if (!(await tapTestId("beachhead-take-ground"))) return false;
  for (let i = 0; i < 24; i++) {
    if ((await byTestId("ground-view")) && (await pose())) return true;
    await sleep(750);
  }
  return false;
};

await step("0.2", "beachhead page open; Take-the-ground door present", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  const door = await byTestId("beachhead-take-ground");
  if (!door) return fail("no Take-the-ground door on the wide view");
  return pass(`door "${door.text}" present`);
});

// ---------- the claims, camera on the squads ----------
await step("P1", "(a) party on the ground with comms panel — camera ON the party", async () => {
  if (!(await enterGround())) return fail("ground view never opened");
  const p = await party();
  if (!p || p.squads.length !== 2) return fail(`party probe: ${JSON.stringify(p)}`);
  // Try third person so hero + party share the frame; fall back to a turn.
  const tp = await findBtn(/third person/i);
  if (tp) { await tap(page, tp.x, tp.y); await sleep(1200); }
  // Aim at Squad 1's live position so the bodies stand in frame.
  const s1 = p.squads[0];
  await aimAt(s1.x, s1.z);
  await tapTestId("ground-comms-open"); await sleep(700);
  if (!(await byTestId("ground-comms-window"))) return fail("comms window did not open");
  if (!(await byTestId("ground-comms-close"))) return fail("comms window has NO close button");
  await shot("p1-party-and-comms");
  return pass(`2 squads beside the hero: ${p.squads.map((s) => `S${s.n}@${s.x},${s.z}`).join(" ")}; camera aimed at S1`);
});

await step("P2", "(b) Squad 1 paths across the field to a bunker and ENTERS it", async () => {
  const before = (await party()).squads[0];
  await hail("Squad 1 — occupy nearest bunker");
  const mid = await waitSquad(1, (sq) => Math.hypot(sq.x - before.x, sq.z - before.z) > 8, 60000);
  if (!mid) return fail("squad 1 did not travel (it must WALK, not teleport)");
  await aimAt(mid.x, mid.z);
  await shot("p2-squad-pathing-to-bunker");
  const inB = await waitSquad(1, (sq) => sq.order === "in-bunker" && !!sq.inside, 150000);
  if (!inB) return fail(`squad never entered a bunker (order=${mid.order})`);
  // Walk the hero to a vantage ~16 m short of the bunker and LOOK at it.
  const hp = await pose();
  const dx = inB.x - hp.x, dz = inB.z - hp.z, d = Math.hypot(dx, dz) || 1;
  const vx = inB.x - (dx / d) * 16, vz = inB.z - (dz / d) * 16;
  await steerTo(vx, vz, 2.5, 90000);
  await aimAt(inB.x, inB.z);
  await shot("p3-squad-in-bunker");
  return pass(`walked from ${before.x},${before.z} into bunker ${inB.inside} at ${inB.x},${inB.z}; hero vantage ${Math.round(d)} m out, camera on the bunker`);
});

await step("P3", "(c) the squad STAYS in the bunker — hold order + elapsed time", async () => {
  const a = (await party()).squads[0];
  await hail("Squad 1 — hold position");
  await sleep(6000);
  const b = (await party()).squads[0];
  if (!b.inside || b.inside !== a.inside) return fail(`squad left its bunker (${a.inside} → ${b.inside})`);
  if (Math.hypot(b.x - a.x, b.z - a.z) > 0.5) return fail(`squad drifted ${Math.hypot(b.x - a.x, b.z - a.z)} m inside the bunker`);
  await aimAt(b.x, b.z);
  await shot("p4-squad-still-in-bunker");
  return pass(`still inside ${b.inside} at ${b.x},${b.z} after hold + 6 s`);
});

await step("P4", "(d) COVER ME brings a squad to the hero", async () => {
  await hail("Cover me");
  const out = await waitSquad(1, (sq) => !sq.inside && (sq.order === "cover-shield" || sq.order === "cover-fire"), 30000);
  if (!out) return fail("cover-me did not pull squad 1 out of its bunker");
  const near = await waitSquad(1, (sq) => {
    return true; // poll loop below does the distance check with the live pose
  }, 100);
  // Wait until the shield squad is physically at the hero (real travel).
  const t0 = Date.now();
  let shield = null, dist = -1;
  while (Date.now() - t0 < 150000) {
    const p = await party(); const hp = await pose();
    shield = p?.squads?.find((s) => s.order === "cover-shield") || p?.squads?.[0];
    if (shield && hp) {
      dist = Math.hypot(shield.x - hp.x, shield.z - hp.z);
      if (dist <= 7) break;
    }
    await sleep(900);
  }
  if (!shield || dist < 0 || dist > 7) return fail(`shield squad never reached the hero (last distance ${dist})`);
  await aimAt(shield.x, shield.z);
  await tapTestId("ground-comms-open"); await sleep(500);
  await shot("p5-cover-me-at-hero");
  return pass(`shield squad S${shield.n} stands ${dist.toFixed(1)} m from the hero, camera on them`);
});

await step("P5", "radio: report status answers; ambiguous hail asks back (CALL AND VERIFY)", async () => {
  const before = (await party()).log.length;
  await hail("Squad 2 — report status");
  await hail("return to bunker");
  await sleep(600);
  const p = await party();
  const keys = p.log.slice(before).map((l) => l.key);
  if (!keys.includes("ground.comms.statusReport")) return fail(`no status report; log keys: ${keys.join(",")}`);
  if (!keys.includes("ground.comms.sayAgainSquad")) return fail(`ambiguous hail was guessed, not asked back; keys: ${keys.join(",")}`);
  return pass(`radio answered status + asked back on ambiguity (${keys.join(" · ")})`);
});

await step("Z", "exceptions tally", async () => {
  if (exceptions.length) return fail(`${exceptions.length} JS exceptions: ${exceptions.slice(0, 3).join(" ;; ")}`);
  return pass("0 JS exceptions");
});

console.log(`\n[gt2-drive] — ${results.filter(r => r.status === "PASS").length} PASS · ${results.filter(r => r.status === "FAIL").length} FAIL of ${results.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some(r => r.status === "FAIL") ? 1 : 0);
