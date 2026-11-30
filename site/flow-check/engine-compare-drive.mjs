// engine-compare-drive.mjs — ENGINE CREW, Stage 1 proof slice.
//
// Hans's engine ruling (Nov 19 2026): the software renderer mangles
// the buggy + ship skins; a GPU engine (PixiJS/WebGL) must prove
// itself on the SAME scene from the SAME art before anything ships.
//
// This drive walks the returning veteran's road (the dead-glass
// crew's proven login/entry machinery, retvet / test1234) onto the
// home ground, reads the scene truth off the ground canvas's own
// test seam (canvas.__ground.seat(): hero pose, buggy + ship state),
// screenshots the REAL game (OLD), samples its delivered frame cost,
// then opens the dev-only /engine-compare route with those exact
// numbers and screenshots the GPU frame (NEW) + its frame cost.
// Pairs land in shots-engine-compare/ for stitching.
// Own loopback 127.0.0.148 · CDP 9778 · dist port 4818. DO NOT POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9778";
process.env.FLOW_BIND_IP = "127.0.0.148";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = new URL("./shots-engine-compare/", import.meta.url).pathname;
const PORT = 4818;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-engine";
const PW = "test1234";
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(7)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[ec] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const shot = async (name) => { try { await screenshot(page, `${OUT}/${name}.png`); } catch {} };

const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  return { present: true, cx: Math.round(cx), cy: Math.round(cy), inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight };
})()`).catch(() => ({ present: false, error: true }));
const tapTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a.present || !a.inViewport) return a;
  await T(a.cx, a.cy);
  return a;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);

// ---------- overlays (the door-fix crew's dismissal pattern) ----------
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) {
      await tapTestId("door-prologue-skip");
      await sleep(800);
      continue;
    }
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it"]) {
      if (await testIdPresent(tid).catch(() => false)) {
        await tapTestId(tid);
        await sleep(900);
        return dismissOverlays(rounds - 1);
      }
    }
    if (/Choose your language/i.test(t)) {
      const cont = await findBtn(/Continue/i).catch(() => null);
      if (cont) { await T(cont.x, cont.y); await sleep(1500); continue; }
    }
    if (/ADJUTANT/i.test(t)) {
      const later = await findBtn("Later", true).catch(() => null) || await findBtn("I'm good", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
    }
    if (/FIRST VISIT/i.test(t)) {
      const x = await evaluate(page, `(() => {
        const b = [...document.querySelectorAll('button')].find(el =>
          el.offsetParent && (/^(✕|×)$/.test(el.textContent.trim()) || /close/i.test(el.getAttribute('aria-label') || '')));
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1200); continue; }
    }
    const next = await findBtn(/Next/i).catch(() => null);
    if (next && /tutorial|first visit/i.test(t)) { await T(next.x, next.y); await sleep(1200); continue; }
    return;
  }
}

// ---------- login (the door-fix crew's proven sequence) ----------
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ready = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
  }, 240000, "app ready");
  if (!ready) return false;
  if (await findBtn("World", true).catch(() => null)) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
    if (await findBtn("World", true).catch(() => null)) return true;
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  for (let i = 0; i < 8; i++) {
    t = await bodyText();
    if (/Return to the Cradle/i.test(t)) break;
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) await T(tab.x, tab.y);
    await sleep(1500);
  }
  for (let i = 0; i < 6; i++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(500);
    const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(uname)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Incorrect password|No colony with that name/.test(tt)) return "bad-creds";
    const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); }
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 120000, "shell after login");
  if (inShell !== true) return false;
  for (let i = 0; i < 12; i++) {
    const gone = await testIdPresent("door-prologue-skip").then(async (has) => {
      if (!has) return true;
      await tapTestId("door-prologue-skip");
      return false;
    }).catch(() => true);
    if (gone) break;
    await sleep(1200);
  }
  return true;
}

async function enterGround() {
  if ((await seatProbe())?.pose) return true;
  await dismissOverlays();
  const findDoor = async () => {
    const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top), topTag: top ? top.tagName + ' "' + (top.textContent || '').trim().slice(0, 24) + '"' : null }; })()`).catch(() => null);
    if (d) return d;
    return await findBtn(/Step onto the home ground/i).catch(() => null);
  };
  let inG = null;
  for (let round = 0; round < 6 && !inG; round++) {
    // A slow entry may land BETWEEN rounds (at 720×1640 the software
    // renderer crawls) — re-check the seam before hunting the door
    // again, or a landed entry reads as a failure.
    if ((await seatProbe())?.pose) return true;
    await dismissOverlays(3);
    const door = await findDoor().catch(() => null);
    if (!door) { await sleep(3000); continue; }
    console.log(`[ec] door tap (round ${round}): covered=${door.covered} top=${door.topTag}`);
    if (door.covered) { await sleep(1500); continue; }
    await T(door.x, door.y);
    inG = await waitFor(async () => (await seatProbe())?.pose ? true : null, 25000, `ground pose (round ${round})`);
  }
  if (inG) await sleep(2500);
  return !!inG;
}

// ---------- the comparison pass ----------
function summarize(samples) {
  if (!samples || samples.length < 10) return null;
  const s = [...samples].sort((a, b) => a - b);
  const median = s[Math.floor(s.length / 2)];
  const mean = s.reduce((a, v) => a + v, 0) / s.length;
  const over = (s.filter((v) => v > 25).length / s.length) * 100;
  return { frames: s.length, medianMs: +median.toFixed(2), meanMs: +mean.toFixed(2), fps: +(1000 / median).toFixed(1), over25Pct: +over.toFixed(1) };
}

async function sampleOldFrames(ms = 7000) {
  await evaluate(page, `(() => {
    window.__ecSamples = [];
    window.__ecLast = performance.now();
    const tick = (now) => {
      window.__ecSamples.push(now - window.__ecLast);
      window.__ecLast = now;
      if (window.__ecSamples.length < 500) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return true;
  })()`).catch(() => null);
  await sleep(ms);
  const samples = await evaluate(page, `window.__ecSamples || []`).catch(() => []);
  return summarize(samples);
}

async function comparePass(tag) {
  const scene = await step(`${tag}.1`, `[${tag}] scene truth off the ground seam`, async () => {
    await dismissOverlays(4);
    // the feedback banner's own door — a cleaner frame, same scene
    const got = await findBtn(/Got it/i).catch(() => null);
    if (got) { await T(got.x, got.y); await sleep(800); }
    await sleep(1500);
    const s = await seatProbe();
    if (!s?.pose) return fail("no pose from the seam");
    if (!s.buggy) return fail("buggy did not spawn");
    if (!s.ship) return fail("ship did not spawn");
    // The rest of the scene truth the seam's doors carry: terrain
    // heights at each subject's feet (the game's own sampler), the
    // device boom zoom the frame's camera marches, and the ground
    // canvas's own box in the page (the GPU stage stands in it).
    const h2 = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); if (!c || !c.__ground.terrain) return null; const t = c.__ground.terrain(); return { hero: t.heroGround, buggy: t.heightAt(${s.buggy.x}, ${s.buggy.z}), ship: t.heightAt(${s.ship.x}, ${s.ship.z}) }; })()`).catch(() => null);
    const boom = await evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); return typeof r.boomZoomM === 'number' ? r.boomZoomM : 6.5; } catch { return 6.5; } })()`).catch(() => 6.5);
    const rect = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); if (!c) return null; const r = c.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, bufW: c.width, bufH: c.height }; })()`).catch(() => null);
    const full = { ...s, groundH: h2, boomZoomM: boom, canvasRect: rect };
    return pass(`pose=(${s.pose.x.toFixed(1)},${s.pose.z.toFixed(1)}) yaw=${s.pose.yaw.toFixed(2)} buggy=(${s.buggy.x.toFixed(1)},${s.buggy.z.toFixed(1)}) ship=(${s.ship.x.toFixed(1)},${s.ship.z.toFixed(1)}) groundH=${JSON.stringify(h2)} boom=${boom} rect=${JSON.stringify(rect)}`, full);
  });
  if (!scene) return;
  await writeFile(`${OUT}/scene-${tag}.json`, JSON.stringify(scene, null, 2));
  await shot(`old-${tag}`);
  await step(`${tag}.2`, `[${tag}] OLD frame cost (software renderer, standing scene)`, async () => {
    const st = await sampleOldFrames();
    if (!st) return fail("no samples");
    return pass(`median ${st.medianMs} ms · ${st.fps} fps · mean ${st.meanMs} ms · >25ms ${st.over25Pct}% · n=${st.frames}`, st);
  });
  const rect = scene.canvasRect || { width: 390, height: 788, top: 0, left: 0 };
  const gh = scene.groundH || { hero: 0, buggy: 0, ship: 0 };
  const q = new URLSearchParams({
    on: "1",
    px: String(scene.pose.x), pz: String(scene.pose.z),
    yaw: String(scene.pose.yaw), pitch: String(scene.pose.pitch),
    bx: String(scene.buggy.x), bz: String(scene.buggy.z), bh: String(scene.buggy.heading),
    sx: String(scene.ship.x), sz: String(scene.ship.z), sh: String(scene.ship.heading),
    salt: String(scene.ship.altitudeM ?? 0),
    boom: String(scene.boomZoomM ?? 6.5),
    th: String(gh.hero ?? 0), tb: String(gh.buggy ?? 0), ts: String(gh.ship ?? 0),
    vw: String(Math.round(rect.width)), vh: String(Math.round(rect.height)),
    voff: String(Math.round(rect.top)), loff: String(Math.round(rect.left)),
    race: "draconians", ship: "scout",
  });
  if (process.env.EC_BOOM) q.set("boom", process.env.EC_BOOM);
  const mountCompare = async (extra) => {
    const qq = new URLSearchParams(q);
    if (extra) for (const [k, v] of Object.entries(extra)) qq.set(k, String(v));
    await page.send("Page.navigate", { url: `${BASE}/engine-compare?${qq.toString()}` }).catch(() => null);
    return waitFor(async () => {
      const r = await evaluate(page, `!!(window.__engineCompare && window.__engineCompare.ready)`).catch(() => false);
      return r ? true : null;
    }, 120000, "engine-compare ready");
  };
  const readStats = async (label) => {
    await sleep(6000);
    const st = await evaluate(page, `window.__engineCompare ? window.__engineCompare.stats() : null`).catch(() => null);
    if (!st) return fail("no stats object from the compare scene");
    if (st.error) return fail(`compare render error: ${st.error}`);
    if (!st.frames) return fail("compare loop produced no frames");
    return pass(`${label} median ${st.medianFrameMs.toFixed(2)} ms · ${st.fps.toFixed(1)} fps · mean ${st.meanFrameMs.toFixed(2)} ms · >25ms ${st.over25MsPct.toFixed(1)}% · render ${st.meanRenderMs.toFixed(2)} ms · n=${st.frames}`, st);
  };
  await step(`${tag}.3`, `[${tag}] GPU compare scene mounts`, async () => {
    const ready = await mountCompare();
    return ready ? pass("window.__engineCompare.ready") : fail("compare scene never became ready");
  });
  await sleep(1500);
  await shot(`new-${tag}`);
  await step(`${tag}.4`, `[${tag}] NEW frame cost (PixiJS/WebGL, standing scene)`, async () => readStats("full-res"));
  await step(`${tag}.5`, `[${tag}] NEW frame cost at half resolution (pixel-scaling probe)`, async () => {
    const ready = await mountCompare({ res: 0.5 });
    if (!ready) return fail("half-res compare never became ready");
    return readStats("half-res");
  });
  // back to the game for the next pass
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await sleep(4000);
}

// ---------- boot ----------
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[ec] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
console.log("[ec] seeding the returning veteran…");
execFileSync("bun", ["flow-check/dead-glass-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ec] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.148" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[ec] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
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

await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD ? pass(`serverBuild=${shellHealth.serverBuild}`) : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});

const ONLY = process.env.EC_ONLY || "";

// ---------- pass 390 — 390×844 @ dpr 2.625 ----------
if (ONLY !== "720") {
  await emulate(page, { width: 390, height: 844, dpr: 2.625, mobile: true });
  await step("390.0", "[390] login + enter the home ground", async () => {
    if (!(await loginAs("retvet"))) return fail("login failed");
    return (await enterGround()) ? pass("on the ground") : fail("ground entry failed");
  });
  if (results.at(-1)?.status === "PASS") await comparePass("390");
}

// ---------- pass 720 — 720×1640 @ dpr 2 ----------
if (ONLY !== "390") {
  await emulate(page, { width: 720, height: 1640, dpr: 2, mobile: true });
  await step("720.0", "[720] back in shell + enter the home ground", async () => {
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
    await sleep(4000);
    const inShell = await waitFor(async () => (await findBtn("World", true).catch(() => null)) ? true : null, 60000, "shell");
    if (!inShell && !(await seatProbe())?.pose && !(await loginAs("retvet"))) return fail("not in shell");
    return (await enterGround()) ? pass("on the ground") : fail("ground entry failed");
  });
  if (results.at(-1)?.status === "PASS") await comparePass("720");
}

console.log("\n[ec] ===== SUMMARY =====");
for (const r of results) console.log(`${r.status.padEnd(7)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`[ec] JS exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 5).join(" | ") : ""}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
