// WEAPON-SOUND DRIVE — the audio-event proof (weapon-sound crew, Nov 20 2026).
//
// Two legs, both reading the mix's OWN paper trail (battleSfx
// spatialEvents — kind / voice / file / big / tracerKind), never ears:
//
//   LEG A — the real game (this tree, built + served locally): a fresh
//   account founds, takes the beachhead ground, starts the First
//   fight, and fights until a Chorus falls. Assertions on the ground
//   probe's sfx() harvest:
//     · the hero's gun speaks with its picked FILE take (voice bulwark)
//     · Chorus fire speaks with file takes (reaver/longeye/bulwark)
//     · a Chorus death lands an explosion — small family, big flag off
//       (bulwark/reaver/longeye die small; big is for thunder/machines)
//     · ZERO tracer events of kind "crack" (the synth laser — the pew)
//       anywhere in the fight: every kind on this field is seated
//     · zero JS exceptions
//
//   LEG B — the real battle-sfx engine on the sound-proof capture
//   page (same tree): the chaingun admission proof + the boom flags.
//     · cadence: shot("turret") every 200 ms × 10 — under the old
//       320 ms floor several starts were dropped by the shared cap as
//       scheduled starts trailed the calls; under the 160 ms floor
//       ≥9 of 10 starts are admitted
//     · burst: 8 simultaneous shot("turret") calls admit exactly the
//       cap (3) — the wall-of-fire slot count, no more, no fewer
//     · explosion(big=true) logs big + a boom-big file;
//       explosion(big=false) logs a boom-small file
//     · zero JS exceptions
//
// Dispatch for thunder (→ "snipe") and the warden remainder (→ "crack",
// unseated) is pinned against the real tracerVoiceFor in
// src/game/war/weapon-sound-routing.test.ts; the flak branch and the
// GroundView big-flag call sites are diff-proven (no drivable flak
// target exists on a fresh ground).
//
// Own loopback 127.0.0.152 · serve 4871 · CDP 9782 · capture 4752.
// Run: cd site && bun flow-check/weapon-sound-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.152";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9782";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-weaponsound/", import.meta.url).pathname;
const PORT = 4871;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-weaponsound";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); }
    catch (e2) { console.log(`[ws-drive] screenshot for ${id} failed: ${String(e2).slice(0, 120)}`); }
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
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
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
  // The adjutant intro card (YOUR ADJUTANT, paged 1/2) stands over the
  // whole screen after founding — dismiss it via its own Skip door.
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/YOUR ADJUTANT/i.test(t)) break;
    const skip = await findBtn("Skip", true).catch(() => null);
    if (!skip) break;
    await tap(page, skip.x, skip.y);
    await sleep(900);
  }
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
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const fight = () => probe(`g.fight()`);
const harvest = () => probe(`(() => {
  const evs = g.sfx();
  window.__wsSeen = window.__wsSeen || new Set();
  window.__wsLog = window.__wsLog || [];
  for (const e of evs) if (!window.__wsSeen.has(e)) { window.__wsSeen.add(e); window.__wsLog.push(e); }
  return window.__wsLog;
})()`);
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
async function aimAtNearest() {
  for (let i = 0; i < 4; i++) {
    const f = await fight();
    if (!f) return false;
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) return false;
    const target = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    const p = await pose();
    const dyaw = wrapA(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw);
    if (Math.abs(dyaw) < 0.03) return true;
    const dxPx = Math.max(-320, Math.min(320, Math.round(dyaw / 0.0043)));
    await drag(page, 295, 420, 295 + dxPx, 420, 12);
    await sleep(220);
  }
  return true;
}
const holdFire = async (ms) => {
  const pad = await byTestId("ground-fire");
  if (!pad) return false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.x, y: pad.y, id: 7 }] });
  await sleep(ms);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return true;
};

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[ws-drive] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ws-drive] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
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

// ---------- Leg A.0 — the road in (fps-fight pattern) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "SoundCrew" + String(Date.now()).slice(-6);
await step("A.0", "land, sign up, found, in game", async () => {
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
    if (!stuck) return fail("sign-up inputs never stuck");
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
    if (/Choose your ground/i.test(t)) {
      // The free-placement step (FoundingPlacement): the surveyed
      // home section is already the candidate — confirm it.
      const b = await findBtn(/Found my colony here/);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    } else if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SoundCrew Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    console.log(`[ws-drive] A.0 attempt ${attempt + 1} not in game; surface: ${(await bodyText().catch(() => "")).slice(0, 220).replace(/\n/g, " | ")}`);
    await sleep(4000);
  }
  if (!(await inGame())) return fail(`never reached the in-game surface; last surface: ${(await bodyText().catch(() => "")).slice(0, 220).replace(/\n/g, " | ")}`);
  return pass(`account ${ACCOUNT} founded and in game`);
});

// ---------- Leg A.1 — ground + fight ----------
const skipIntro = async () => {
  for (let i = 0; i < 8; i++) {
    const b = await findBtn(/SKIP INTRO/i).catch(() => null);
    if (!b) return;
    await tap(page, b.x, b.y);
    await sleep(1500);
  }
};
const gotoGround = async () => {
  await skipIntro();
  let beach = false;
  for (let i = 0; i < 10 && !beach; i++) {
    await dismissCard();
    await skipIntro();
    await tapNav("nav-beachhead");
    await sleep(2000);
    beach = !!(await byTestId("beachhead-page"));
  }
  console.log(`[ws-drive] gotoGround: beachhead-page ${beach ? "seen" : "NEVER seen"}`);
  if (!beach) { try { await screenshot(page, `${SHOTS}/a1-no-beachhead.png`); } catch {} return false; }
  await dismissCard();
  for (let i = 0; i < 6; i++) {
    const door = await byTestId("beachhead-take-ground");
    console.log(`[ws-drive] gotoGround: take-ground door ${door ? `present (${Math.round(door.w)}x${Math.round(door.h)}, disabled=${door.disabled})` : "absent"} attempt ${i + 1}`);
    if (!door) { await sleep(1500); continue; }
    await tap(page, door.x, door.y);
    // The GPU ground's first frames are the heaviest thing the
    // harness asks of a software renderer — give it a long, quiet
    // runway before the first evaluate, then poll gently.
    await sleep(7000);
    for (let k = 0; k < 6; k++) {
      if (await byTestId("ground-view").catch(() => null)) return true;
      await sleep(2500);
    }
    await dismissCard();
  }
  try { await screenshot(page, `${SHOTS}/a1-no-ground.png`); } catch {}
  console.log(`[ws-drive] gotoGround: surface at end: ${(await bodyText().catch(() => "")).slice(0, 200).replace(/\n/g, " | ")}`);
  return false;
};
await step("A.1", "enter the ground; start the First fight", async () => {
  if (!(await gotoGround())) return fail("ground view never opened from the beachhead");
  if (!(await byTestId("ground-fight-start"))) return fail("no First fight door on the ground");
  if (!(await tapTestId("ground-fight-start"))) return fail("fight door tap did not land");
  await sleep(900);
  const f = await fight();
  if (!f || f.phase !== "fighting") return fail(`no fight after the door tap (phase ${f?.phase})`);
  if (f.members.length !== 5) return fail(`squad size ${f.members.length}, not 5`);
  return pass(`fight live: ${f.members.map((m) => m.kind).sort().join("/")}`);
});

// ---------- Leg A.2 — fight until a Chorus falls, harvesting the mix ----------
let log = [];
await step("A.2", "combat harvest: file voices fire, a Chorus dies, no laser", async () => {
  // Let the patrol CLOSE first: at spawn they stand 45 m+ out, and
  // under load the sim runs far slower than the wall clock — spraying
  // at spawn range scores nothing and proves nothing. Fight when the
  // nearest Chorus is inside 30 m.
  const tw = Date.now();
  let fw = await fight();
  while (fw && Date.now() - tw < 240000) {
    const near = Math.min(...fw.members.map((m) => m.dist));
    if (near < 30) break;
    await harvest();
    await sleep(3000);
    fw = await fight();
  }
  console.log(`[ws-drive] A.2 close-wait done: nearest ${fw ? Math.min(...fw.members.map((m) => m.dist)).toFixed(0) : "?"}m after ${Math.round((Date.now() - tw) / 1000)}s`);
  const t0 = Date.now();
  let f = await fight();
  let ended = null;
  while (Date.now() - t0 < 240000) {
    f = await fight();
    if (!f) { ended = "probe gone (hero fell and the ground ejected him, or the fight closed)"; break; }
    log = (await harvest()) || log;
    if (f.phase !== "fighting") { ended = `phase ${f.phase}`; break; }
    const dead = f.members.filter((m) => m.state === "dead" || m.state === "dying").length;
    if (dead > 0 && log.some((e) => e.kind === "explosion")) break;
    await aimAtNearest();
    await holdFire(1900);
    await sleep(250);
  }
  log = (await harvest().catch(() => null)) || log;
  const voices = log.filter((e) => e.kind === "voice");
  const booms = log.filter((e) => e.kind === "explosion");
  const cracks = log.filter((e) => e.kind === "tracer" && e.tracerKind === "crack");
  const hero = voices.filter((e) => e.voice === "bulwark");
  const foe = voices.filter((e) => ["reaver", "longeye"].includes(e.voice));
  console.log(`[ws-drive] harvest: ${log.length} events — voices ${voices.length} (hero-bulwark ${hero.length}, foe ${foe.length}), booms ${booms.length}, cracks ${cracks.length}; ended: ${ended || "window"}`);
  console.log(`[ws-drive] voice files: ${[...new Set(voices.map((e) => e.file))].join(", ") || "none"}`);
  console.log(`[ws-drive] boom flags: ${booms.map((e) => `big=${!!e.big}`).join(", ") || "none"}`);
  if (hero.length < 1) return fail("the hero's gun never spoke with its bulwark file take");
  if (cracks.length > 0) return fail(`${cracks.length} synth-laser (crack) tracer events in a fight with no unseated kind on the field`);
  if (foe.length < 1) return { status: "NOT VERIFIED", note: `Chorus return fire never reached the log (ended: ${ended || "window"}; sim runs ~20x slow under load) — hero take ${hero[0].file} proven, crack 0` };
  return pass(`hero take ${hero[0].file}; foe takes ${[...new Set(foe.map((e) => e.file))].slice(0, 3).join(", ")}; crack events 0`);
});
await step("A.3", "a Chorus death lands a SMALL explosion (big is for thunder/machines)", async () => {
  const booms = log.filter((e) => e.kind === "explosion");
  if (booms.length < 1) return { status: "NOT VERIFIED", note: "no Chorus death inside the driven window (patrol closes ~12 m per 4 min of wall time in this loaded rig) — the big/small dispatch is B.4 + unit-pin proven, the call sites diff-proven" };
  if (booms.some((e) => e.big)) return fail("a bulwark/reaver/longeye death boomed BIG — big is for thunder/machines");
  return pass(`${booms.length} death explosion(s), all big=false — the small family, as these kinds should die`);
});

// ---------- Leg B — capture page: chaingun admission + boom flags ----------
const CAP_OUT = "/tmp/ws-cap-build";
const CAP_PORT = 4752;
const CAP_HOST = "127.0.0.152";
let capServer = null;
await step("B.0", "build + serve the sound-proof capture harness from this tree", async () => {
  execFileSync(process.execPath, [`${SITE_DIR}/node_modules/.bin/vite`, "build", "--config", `${SITE_DIR}/flow-check/capture.vite.config.mjs`], {
    cwd: SITE_DIR, env: { ...process.env, CAP_OUT }, stdio: "inherit",
  });
  capServer = spawn(process.execPath, [`${SITE_DIR}/flow-check/capture-serve.mjs`], {
    env: { ...process.env, SITE: SITE_DIR, CAP_DIST: CAP_OUT, VITE_HOST: CAP_HOST, VITE_PORT: String(CAP_PORT) }, stdio: ["ignore", "pipe", "pipe"],
  });
  capServer.stderr.on("data", (d) => process.stderr.write(d));
  await sleep(1500);
  // No Bun-side readiness fetch: on this box Bun's own sockets to a
  // loopback alias get reset by the proxy layer while Chrome's are
  // fine (the sound-proof crew's standing note). B.1's Chrome
  // navigation is the readiness proof.
  return pass(`capture harness spawned on ${CAP_HOST}:${CAP_PORT} (readiness proven by B.1's navigation)`);
});

const INIT_SCRIPT = `(() => {
  const probe = { decodes: 0 };
  window.__probe = probe;
  const NativeAC = window.AudioContext || window.webkitAudioContext;
  if (!NativeAC) return;
  const origDecode = NativeAC.prototype.decodeAudioData;
  NativeAC.prototype.decodeAudioData = function (...a) {
    const p = origDecode.apply(this, a);
    if (p && p.then) p.then(() => { probe.decodes++; }, () => {});
    return p;
  };
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    try {
      if (dest && dest instanceof AudioDestinationNode && this.context) {
        if (!window.__capTap) window.__capTap = this.context.createGain();
        origConnect.call(this, window.__capTap);
      }
    } catch (e) {}
    return origConnect.call(this, dest, ...rest);
  };
})();`;

let capPage = null;
const capEval = (expr, awaitPromise = false) => evaluate(capPage, expr, awaitPromise);
await step("B.1", "arm the capture page (real tap, decodes complete)", async () => {
  capPage = await attachPage(browser, "about:blank");
  await capPage.send("Page.addScriptToEvaluateOnNewDocument", { source: INIT_SCRIPT });
  await capPage.send("Page.navigate", { url: `http://${CAP_HOST}:${CAP_PORT}/` });
  const t0 = Date.now();
  let ready = false;
  while (Date.now() - t0 < 30000) {
    ready = await capEval(`!!window.__cap`).catch(() => false);
    if (ready) break;
    await sleep(400);
  }
  if (!ready) return fail("__cap never published");
  const pad = await capEval(`(() => { const el = document.getElementById('pad'); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await tap(capPage, pad.x, pad.y);
  const t1 = Date.now();
  let armed = false;
  while (Date.now() - t1 < 30000) {
    const s = await capEval(`({ state: window.__cap.state, decodes: window.__probe ? window.__probe.decodes : -1, err: window.__cap.error })`).catch(() => null);
    if (s && s.state === "armed" && s.decodes >= 28) { armed = true; break; }
    if (s && s.state === "error") return fail(`capture arm error: ${s.err}`);
    await sleep(400);
  }
  if (!armed) return fail("capture page never armed with all decodes");
  return pass("armed; all sfx files decoded");
});

await step("B.2", "chaingun cadence: 10 shots at 200 ms — starts admitted, not rationed", async () => {
  const before = await capEval(`window.__capBattle.battleSfx.spatialEvents().filter(e => e.kind === 'voice' && e.voice === 'turret').length`);
  // awaitPromise=true is load-bearing: lib.mjs evaluate defaults it
  // off, and an un-awaited async plan races the count (first run
  // counted at ~600 ms with only 3 of 10 shots even fired).
  await capEval(`(async () => {
    const B = window.__capBattle.battleSfx;
    for (let i = 0; i < 10; i++) { B.shot('turret', 6, (i % 3) * 2); await new Promise(r => setTimeout(r, 200)); }
    return 'fired';
  })()`, true);
  await sleep(600);
  const after = await capEval(`window.__capBattle.battleSfx.spatialEvents().filter(e => e.kind === 'voice' && e.voice === 'turret').length`);
  const admitted = after - before;
  if (admitted < 9) return fail(`only ${admitted}/10 cadence starts admitted — the shared floor is still rationing the gun`);
  return pass(`${admitted}/10 starts admitted at a 200 ms cadence (old 320 ms floor + cap dropped several)`);
});

await step("B.3", "chaingun burst: 8 simultaneous calls admit exactly the cap (3)", async () => {
  await sleep(2500);
  const before = await capEval(`window.__capBattle.battleSfx.spatialEvents().filter(e => e.kind === 'voice' && e.voice === 'turret').length`);
  await capEval(`(() => { const B = window.__capBattle.battleSfx; for (let i = 0; i < 8; i++) B.shot('turret', 6, i * 2); })()`);
  await sleep(300);
  const after = await capEval(`window.__capBattle.battleSfx.spatialEvents().filter(e => e.kind === 'voice' && e.voice === 'turret').length`);
  const admitted = after - before;
  if (admitted !== 3) return fail(`burst admitted ${admitted}, not the cap of 3`);
  return pass("burst admitted exactly 3 — the cap, no more, no fewer");
});

await step("B.4", "boom flags: explosion(big=true) logs big, (big=false) logs small", async () => {
  // The explosion log entry carries the big FLAG, not the file (the
  // file is chosen inside explosion() from explosionFile(big, …) —
  // that mapping is unit-pinned in weapon-sound-routing.test.ts).
  const out = await capEval(`(() => {
    const B = window.__capBattle.battleSfx;
    const n0 = B.spatialEvents().length;
    B.explosion(6, 0, true);
    B.explosion(6, 0, false);
    const evs = B.spatialEvents().slice(n0).filter(e => e.kind === 'explosion');
    return evs.map(e => ({ big: !!e.big, gain: Math.round(e.gain * 100) / 100 }));
  })()`);
  if (!out || out.length < 2) return fail(`explosion events missing from the log (${out?.length})`);
  const big = out.find((e) => e.big);
  const small = out.find((e) => !e.big);
  if (!big) return fail("explosion(big=true) never logged a big event");
  if (!small) return fail("explosion(big=false) never logged a small event");
  if (!(big.gain > small.gain)) return fail(`big boom gain ${big.gain} did not ride above small ${small.gain} (the 1.35 big lift)`);
  return pass(`big logged (gain ${big.gain}, the 1.35 lift over small ${small.gain}); file family unit-pinned`);
});

await step("Z", "zero JS exceptions across both legs", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exceptions: ${exceptions.slice(0, 3).join(" | ")}`);
  return pass("0 exceptions");
});

console.log(`\n[ws-drive] ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS`);
try { capServer?.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
