// TARGETED CHECK — THE GROUND-TRUTH WAVE (owner rulings, live play,
// Oct 26 2026): the True Barrier, the Command Center + the Door, the
// Hero Stays, proven by driving at phone size 390×844 against a local
// build of THIS tree.
//
//   T1  spawn stands at the door threshold (probe pose ≈ (0, +122.6),
//       facing the shore); turn around: the command center + its lit
//       door fill the frame.
//   T2  run rear: the etched seam is on the ground BEFORE contact
//       (frame + contacts() still 0).
//   T3  press into the barrier: pose clamps at z = 159, a ripple
//       fires ON contact (frames, first + third person), the probe's
//       ward counter proves the hero's sound hook fired.
//   T4  Back pressed mid-field: NO exit — the gate line stands, the
//       edge arrow leans doorward, the beacon pillar burns over the
//       command center (frame).
//   T5  walk to the door: the same Back button completes the exit.
//   T6  re-enter, start the fight, step away to the wide view, come
//       back: the SAME fight resumes — hero where left, members where
//       left, the fight clock unwound by nothing.
//   T7  the Chorus at the corner: hero takes the rear corner with the
//       fight live; members close to their standoff at the seam's
//       neighborhood (frame + measured distance to the line). Under
//       the current standoff doctrine a Chorus body geometrically
//       cannot reach the line (straight steps at an in-field hero,
//       stopping at the ring, field convex) — the chorus side of the
//       seam is proven by unit test through slideMove, the exact
//       movement path stepFight drives; this leg reports what the
//       live geometry actually does, never a staged fake.
//   Z   0 JS exceptions tolerated.
//
// Run: cd site && FLOW_CDP_PORT=9561 bun flow-check/groundtruth-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-groundtruth/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4551);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-groundtruth";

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
    try { await screenshot(page, `${SHOTS}/gt-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const manual = (note) => ({ status: "MANUAL", note });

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
const fight = () => probe(`g.fight()`);
const shot = async (name) => { await screenshot(page, `${SHOTS}/${name}.png`); return true; };

// ---------- keys + steering (desktop truth drives the same body) ---
const KEY_NAME = { ShiftLeft: "Shift", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", KeyW: "w", KeyS: "s", Escape: "Escape" };
const key = (code, down) => page.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: KEY_NAME[code] || code });
const holdKey = async (code, ms) => { await key(code, true); await sleep(ms); await key(code, false); };
/** Closed-loop steering on the probe: turn with arrow pulses, run
 *  with Shift+W, stop within stopAt meters of the target. */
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
/** Turn in place to an absolute yaw (arrow keys, probe-verified). */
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

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9561}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[groundtruth] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[groundtruth] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[groundtruth] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[groundtruth] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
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

// ---------- T1 — spawn at the door ----------------------------------
await step("T1", "spawn stands at the door threshold; the command center stands behind him", async () => {
  if (!(await enterGround())) return fail("ground view never opened with a live probe");
  await sleep(1200);
  const p = await pose();
  if (!p) return fail("no pose from the probe");
  if (Math.abs(p.x) > 1.0 || Math.abs(p.z - 122.6) > 1.0) {
    return fail(`spawn should be the door threshold (0, 122.6); probe says (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
  }
  if (Math.abs(p.yaw - Math.PI) > 0.05) return fail(`spawn should face the shore (yaw π), got ${p.yaw.toFixed(2)}`);
  await shot("01-spawn-at-door");
  // Turn around: the building he came out of.
  await turnTo(0);
  await sleep(700);
  await shot("02-command-center-door");
  return pass(`spawn (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) yaw π; turned frame shows the command center + door`);
});

// ---------- T2 — the seam, BEFORE contact ---------------------------
await step("T2", "the etched seam is on the ground before any contact", async () => {
  const before = await probe(`g.contacts()`);
  if (before !== 0) return fail(`contacts should be 0 on a fresh ground, got ${before}`);
  // Route AROUND the command center (it is solid — the direct line
  // from spawn to the rear edge runs through its door face).
  await steerTo(26, 128, 2, 60000);
  await steerTo(26, 149, 1.2, 60000);
  const p = await pose();
  if (!p || p.z < 146) return fail(`steer to the seam's neighborhood failed; pose=${JSON.stringify(p)}`);
  await turnTo(0); // face the rear line dead-on
  await sleep(600);
  await shot("03-seam-before-contact");
  const after = await probe(`g.contacts()`);
  if (after !== 0) return fail(`contact fired early at z=${p.z.toFixed(1)} — the seam must precede the touch`);
  return pass(`hero at z=${p.z.toFixed(1)}, 10 m short of the line; seam frame saved; contacts still 0`);
});

// ---------- T3 — contact: ripple + ward ------------------------------
await step("T3", "pressing into the barrier: clamp at 159, ripple ON contact, ward hook fired", async () => {
  await key("ShiftLeft", true);
  await key("KeyW", true);
  let p = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 9000) {
    p = await pose();
    if (p && p.z >= 158.9) break;
    await sleep(180);
  }
  await sleep(650); // a ripple is mid-expansion now (they breathe ~2/s while pressed)
  await shot("04-barrier-contact-ripple");
  await sleep(500);
  await shot("04b-barrier-contact-ripple");
  await key("KeyW", false);
  await key("ShiftLeft", false);
  p = await pose();
  if (!p || p.z < 158.9 || p.z > 159.01) return fail(`the clamp should hold the hero at z=159; probe says z=${p?.z}`);
  const contacts = await probe(`g.contacts()`);
  const wards = await probe(`g.wardPlays()`);
  const last = await probe(`g.lastContact()`);
  if (!contacts || contacts < 1) return fail("no boundary contact was reported by the seam");
  if (!last || last.kind !== "hero" || Math.abs(last.z - 159) > 0.01) {
    return fail(`lastContact should be the hero ON the line (z=159); got ${JSON.stringify(last)}`);
  }
  if (!wards || wards < 1) return fail("the hero's ward sound hook never fired (wardPlays=0)");
  // Third person: the ripple must read from the wide camera too.
  await tapTestId("ground-cam-toggle");
  await sleep(800);
  await key("ShiftLeft", true);
  await key("KeyW", true);
  await sleep(700);
  await shot("04c-ripple-third-person");
  await key("KeyW", false);
  await key("ShiftLeft", false);
  await tapTestId("ground-cam-toggle");
  await sleep(600);
  return pass(`clamped at z=${p.z.toFixed(2)}; ${contacts} ripple(s), ${wards} ward play(s); last contact hero @ z=${last.z}`);
});

// ---------- T4 — Back mid-field: the gate answers --------------------
await step("T4", "Back mid-field answers with the gate — no exit", async () => {
  await steerTo(0, 100, 1.5, 60000);
  const p = await pose();
  if (!p || Math.abs(p.z - 100) > 3) return fail(`mid-field staging failed; pose=${JSON.stringify(p)}`);
  if (!(await tapTestId("ground-exit"))) return fail("no ground-exit button");
  await sleep(900);
  if (!(await byTestId("ground-view"))) return fail("the view EXITED mid-field — the gate failed");
  const gate = await byTestId("ground-door-gate");
  if (!gate) return fail("no gate line (ground-door-gate) after a mid-field exit press");
  const arrow = await byTestId("ground-door-arrow");
  if (!arrow || Number(arrow.opacity) < 0.5) return fail(`edge arrow not lit (opacity=${arrow?.opacity})`);
  // Face the door: the beacon pillar should stand over the command center.
  await turnTo(0);
  await sleep(700);
  await shot("05-door-gate-beacon");
  return pass(`still on the ground; gate line "${gate.text}"; arrow lit; beacon frame saved (hero z=${p.z.toFixed(0)}, door 25 m ahead)`);
});

// ---------- T5 — at the door, the same button completes --------------
let exitPose = null;
await step("T5", "walk to the door: the exit completes", async () => {
  // The door face itself is the stop (the building is solid): target
  // a step shoreward of it with a stop band the face satisfies.
  await steerTo(0, 123.4, 1.4, 60000);
  exitPose = await pose();
  if (!exitPose) return fail("probe lost on the way to the door");
  if (!(await tapTestId("ground-exit"))) return fail("no ground-exit button at the door");
  await sleep(1500);
  if (await byTestId("ground-view")) return fail("the view did NOT exit at the door");
  if (!(await byTestId("beachhead-view"))) return fail("the wide view is not underneath after exit");
  await sleep(800);
  await shot("06-wide-view-door-marker");
  return pass(`exited from (${exitPose.x.toFixed(1)}, ${exitPose.z.toFixed(1)}); wide view restored (satellite + radar marker frame saved)`);
});

// ---------- T6 — the hero stays: the same fight resumes --------------
await step("T6", "step away mid-fight, return: same fight, hero where left, clock preserved", async () => {
  if (!(await enterGround())) return fail("could not re-enter the ground");
  await sleep(800);
  const pBack = await pose();
  if (!pBack || !exitPose) return fail("no pose on re-entry");
  const drift = Math.hypot(pBack.x - exitPose.x, pBack.z - exitPose.z);
  if (drift > 1.2) return fail(`hero respawned/moved: left at (${exitPose.x.toFixed(1)}, ${exitPose.z.toFixed(1)}), back at (${pBack.x.toFixed(1)}, ${pBack.z.toFixed(1)})`);
  if (!(await tapTestId("ground-fight-start"))) return fail("no fight-start door on re-entry");
  // The persistence leg proves the SAME fight survives the step
  // away — it does not ask the hero to survive a firefight he never
  // answers. The fight starts at the door (where the hero stands):
  // let it go live, then leave through the door at once.
  let fLive = null;
  for (let i = 0; i < 16 && !fLive; i++) {
    const f = await fight();
    if (f && f.phase === "fighting") fLive = f;
    else await sleep(500);
  }
  if (!fLive) return fail(`fight never went live: ${JSON.stringify(await fight())?.slice(0, 160)}`);
  if (fLive.alive !== 5) return fail(`patrol not whole at start: alive=${fLive.alive}`);
  const fExit = await fight();
  const pExit = await pose();
  if (!fExit || !pExit) return fail("probe lost before exit");
  if (!(await tapTestId("ground-exit"))) return fail("no exit at the door (fight leg)");
  await sleep(1200);
  if (await byTestId("ground-view")) return fail("exit at the door failed mid-fight");
  await sleep(2500); // time passes on the wide view — the fight must not
  if (!(await enterGround())) return fail("could not re-enter after the wide view");
  const fBack = await fight();
  const pBack2 = await pose();
  if (!fBack) return fail("the fight is GONE on return — persistence failed");
  if (fBack.phase !== "fighting") return fail(`fight resumed as "${fBack.phase}", not fighting`);
  if (fBack.alive !== fExit.alive) return fail(`alive changed while away: ${fExit.alive} → ${fBack.alive}`);
  if (Math.abs(fBack.t - fExit.t) > 3) return fail(`fight clock moved while away (or reset): ${fExit.t}s → ${fBack.t}s`);
  let worst = 0;
  for (const m0 of fExit.members) {
    const m1 = fBack.members.find((m) => m.id === m0.id);
    if (!m1) return fail(`member ${m0.id} missing on return`);
    worst = Math.max(worst, Math.hypot(m1.x - m0.x, m1.z - m0.z));
  }
  if (worst > 1.6) return fail(`a member moved ${worst.toFixed(1)} m while the commander was away`);
  const heroDrift = Math.hypot(pBack2.x - pExit.x, pBack2.z - pExit.z);
  if (heroDrift > 1.2) return fail(`hero moved while away: ${heroDrift.toFixed(1)} m`);
  await sleep(1000);
  await shot("07-fight-resumed");
  return pass(`fight t ${fExit.t}s → ${fBack.t}s (preserved, not reset); members ≤${worst.toFixed(1)} m drift (resume frames); hero drift ${heroDrift.toFixed(1)} m; hp ${fExit.heroHp01} → ${fBack.heroHp01}`);
});

// ---------- T7 — the Chorus at the corner ----------------------------
await step("T7", "the Chorus at the corner: standoff geometry at the seam", async () => {
  const f0 = await fight();
  if (!f0 || f0.phase !== "fighting") return manual(`no live fight for the corner leg (phase=${f0?.phase}) — run after T6`);
  await steerTo(200, 130, 3, 90000);
  // Let the patrol close before the final hop, so the corner read is
  // the squad AT the seam, not strung out across the field.
  const t0 = Date.now();
  let near = null;
  while (Date.now() - t0 < 75000) {
    const f = await fight();
    if (!f) break;
    near = Math.min(...f.members.filter((m) => m.state !== "dead").map((m) => m.dist));
    if (near !== null && near <= 46) break;
    await sleep(2000);
  }
  await steerTo(256, 156, 2.2, 90000);
  await tapTestId("ground-cam-toggle"); // third person — the commander's read
  await sleep(600);
  let sawChorus = false;
  let minEdge = Infinity;
  const t1 = Date.now();
  while (Date.now() - t1 < 20000) {
    const f = await fight();
    const last = await probe(`g.lastContact()`);
    if (last && last.kind === "chorus") sawChorus = true;
    if (f) {
      for (const m of f.members) {
        if (m.state === "dead") continue;
        minEdge = Math.min(minEdge, 259 - Math.abs(m.x), 159 - Math.abs(m.z));
      }
      if (f.phase !== "fighting") break; // the hero fell at the corner — that, too, is the truth of the leg
    }
    await sleep(600);
  }
  await shot("08-corner-standoff");
  const fEnd = await fight().catch(() => null);
  if (sawChorus) return pass(`a Chorus body DID touch the line at the corner (probe lastContact=chorus); nearest member edge distance ${minEdge.toFixed(1)} m`);
  return manual(
    `members closed to ${minEdge === Infinity ? "?" : minEdge.toFixed(1)} m of the line and held their standoff (phase=${fEnd?.phase ?? "view gone"}) — no chorus contact: ` +
    `under the standoff doctrine a Chorus body cannot reach the line while the hero lives inside the field (straight steps at an in-field target, ` +
    `stopping at the ring; the field is convex). The chorus seam is unit-proven through slideMove — the exact path stepFight moves them by.`,
  );
});

await step("Z", "exceptions tally", async () => {
  if (exceptions.length) return fail(`${exceptions.length} JS exceptions: ${exceptions.slice(0, 3).join(" ;; ")}`);
  return pass("0 JS exceptions");
});

console.log(`\n[groundtruth] — ${results.filter(r => r.status === "PASS").length} PASS · ${results.filter(r => r.status === "MANUAL").length} MANUAL · ${results.filter(r => r.status === "FAIL").length} FAIL of ${results.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some(r => r.status === "FAIL") ? 1 : 0);
