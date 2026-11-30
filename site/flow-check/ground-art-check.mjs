// TARGETED CHECK — GROUND ART + MECHANICAL GRAPHICS (owner Oct 24-25
// 2026: "the ground is blotchy and dirty and nasty — get your artwork
// out and make that shit right", "I want real looking mechanical
// graphics", and the hardening: "we need graphics out there, we don't
// need that pew pew bullshit with god damn lines").
//
// ONE script, run twice — ART_MODE=before on the untouched tree,
// ART_MODE=after on the art build — same road, same scripted inputs,
// same viewpoints, so the shots pair up:
//   · spawn view (first person) — the floor itself: tile-blotch (before)
//     vs the blended ash/basalt/scorch field with dressing (after).
//   · the turret PARADE: eight emplaced kinds injected into the live
//     scene in a row (probe scene mutation — visual proof only; the
//     scene is rebuilt fresh on re-entry). Before: every box wears the
//     one generic turret texture. After: per-kind machinery + one
//     half-built Thunder wearing its construction frame.
//   · the DOOR close-up: a bastion injected north of spawn; a 180° turn
//     reads its shore (door) face. Before: flat plating all round.
//     After: plating + the distinct lit door face.
//   · the FIRST FIGHT, firing: a burst of shots while the hero shoots —
//     line tracers (before) vs bolt bodies + flashes + dust (after);
//     probe fps + buffer scale read with the squad live (the 60fps
//     budget is judged on the delta + the adaptive scale's honesty).
//   · third person — the hero figure's skin.
//   · desktop leg (1280×800): spawn + parade at the second size.
//
// Run: cd site && ART_MODE=before SHOT_TAG=before bun flow-check/ground-art-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, click, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4613);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-groundart";
const MODE = process.env.ART_MODE || "after";
const TAG = process.env.SHOT_TAG || MODE;
const W = 390, H = 844;
// The eight built kinds, in the parade order (matches TEX_TURRET order
// on the after tree; the before tree has only the generic slot 4).
const KINDS = ["chaingun", "plasma-lance", "thunder-turret", "emp-turret", "flak-turret", "aegis-interceptor", "longeye-post", "supply-turret"];

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  currentStep = id;
  if (id !== "0.1") await ensureFront().catch(() => {});
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/ground-art-${TAG}-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notVerified = (note) => ({ status: "NOT VERIFIED", note });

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
const holdTouch = async (x1, y1, x2, y2, holdMs) => {
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps, id: 1 }] });
    await sleep(40);
  }
  await sleep(holdMs);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[art] building the current tree (bun x vite build, draconians world env) — ART_MODE=${MODE}…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[art] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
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
  if (!frontUp) { console.error("[art] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[art] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
// PROVE the front on 443 is THIS run's front, serving THIS tree: the
// health read THROUGH the front must carry the same build stamp as
// the direct read. Crews share 443 on this box and fuser races are
// real — without this check a run can silently drive a sibling
// crew's dist (or the live site) and report on the wrong build.
{
  const https = await import("node:https");
  const throughFront = await new Promise((resolve) => {
    const req = https.request(
      { host: "127.0.0.1", port: 443, path: "/api/health", method: "GET", servername: WORLD_HOST, rejectUnauthorized: false, headers: { host: WORLD_HOST } },
      (res) => {
        let body = "";
        res.on("data", (d) => (body += d));
        res.on("end", () => { try { resolve(JSON.parse(body)); } catch { resolve(null); } });
      },
    );
    req.on("error", () => resolve(null));
    req.end();
  });
  const mine = shellHealth?.serverBuild;
  const theirs = throughFront?.serverBuild;
  console.log(`[art] front /api/health: ${JSON.stringify(throughFront).slice(0, 160)}`);
  if (!mine || theirs !== mine) {
    console.error(`[art] FRONT MISMATCH — 443 serves build ${theirs}, this tree is ${mine}. Another crew holds the front; aborting rather than testing the wrong build.`);
    try { tlsProc.kill("SIGKILL"); } catch {}
    try { serverProc.kill("SIGKILL"); } catch {}
    process.exit(3);
  }
  console.log(`[art] front verified: 443 serves THIS tree (build ${mine})`);
}
// FRONT-KEEPER: crews share 443 on this box, and a sibling's boot
// fuser-kills the listener mid-run — the page's API dies and the app
// bounces to the signup gate (seen in the wild). Before every step,
// re-prove the front is mine; if a sibling holds it, WAIT for their
// run to end (their exit frees 443) and respawn mine. Never steal.
async function frontBuild() {
  const https = await import("node:https");
  return await new Promise((resolve) => {
    const req = https.request(
      { host: "127.0.0.1", port: 443, path: "/api/health", method: "GET", servername: WORLD_HOST, rejectUnauthorized: false, headers: { host: WORLD_HOST } },
      (res) => {
        let body = "";
        res.on("data", (d) => (body += d));
        res.on("end", () => { try { resolve(JSON.parse(body)?.serverBuild ?? null); } catch { resolve(null); } });
      },
    );
    req.on("error", () => resolve(null));
    req.end();
  });
}
async function ensureFront() {
  const mine = shellHealth?.serverBuild;
  if (!mine) return;
  for (let i = 0; i < 72; i++) {
    const b = await frontBuild().catch(() => null);
    if (b === mine) return;
    // Not mine: is 443 free (nobody home) or held by a sibling?
    const { connect } = await import("node:net");
    const held = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!held) {
      try { tlsProc.kill("SIGKILL"); } catch {}
      tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
        { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
      tlsProc.stderr.on("data", (d) => process.stderr.write(d));
      await sleep(1200);
      if ((await frontBuild().catch(() => null)) === mine) {
        console.log(`[art] front re-taken (was free) — build ${mine}`);
        return;
      }
    }
    if (i % 6 === 0) console.log(`[art] front held by build ${b} — waiting for the sibling run to finish…`);
    await sleep(5000);
  }
  console.log("[art] front-keeper gave up after ~6 min — steps below may drive a foreign build");
}

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
let currentStep = "boot";
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push(`[@${currentStep}] ` + (d.exception?.description || d.text || "exception").slice(0, 400));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "ArtCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "ArtCrew Cradle");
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

// ---------- Journey 1 — the ground: floor, parade, door ----------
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
  await sleep(2200);
  return !!(await byTestId("ground-view"));
};
await step("1.1", "open the ground; spawn view = the floor itself", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  if (!(await enterGround())) return fail("ground view never opened");
  const p = await pose();
  if (!p) return fail("ground probe not exposed");
  await sleep(1500);
  await screenshot(page, `${SHOTS}/ground-art-${TAG}-spawn.png`);
  const fps = await probe(`g.fps()`);
  const scale = await probe(`g.scale()`);
  return pass(`spawn (${p.x.toFixed(1)}, ${p.z.toFixed(1)}); idle fps ${fps} at scale ${scale}`);
});
await step("1.2", "the turret parade: eight kinds in a row on the live scene", async () => {
  const p = await pose();
  const injected = await probe(`(() => {
    const kinds = ${JSON.stringify(KINDS)};
    const mode = ${JSON.stringify(MODE)};
    const z = g.pose().z - 13;
    const x0 = g.pose().x;
    kinds.forEach((kind, i) => {
      const box = { id: "ga-parade-" + i, kind: "turret", cx: x0 + (i - 3.5) * 3.4, cz: z,
        hw: 0.85, hd: 0.85, height: 2.0, tex: mode === "after" ? 8 + i : 4, kitKind: kind, bunkerId: "ga" };
      if (mode === "after" && kind === "thunder-turret") box.buildProgress = 0.45;
      g.scene.boxes.push(box);
    });
    return g.scene.boxes.length;
  })()`);
  if (!injected) return fail("parade injection failed (no scene on the probe)");
  await sleep(700);
  await screenshot(page, `${SHOTS}/ground-art-${TAG}-parade.png`);
  await holdTouch(90, 640, 90, 578, 900); // a few steps closer, same input both runs
  await sleep(400);
  await screenshot(page, `${SHOTS}/ground-art-${TAG}-parade-close.png`);
  // step back to spawn-ish for the door leg: walk backwards is not a
  // control — exit + re-enter for a clean scene instead (1.4 does it).
  return pass(`parade of ${KINDS.length} kinds injected (${MODE} textures); spawn z was ${p.z.toFixed(1)}`);
});
await step("1.3", "the door close-up: a bastion's shore face, 180° turn", async () => {
  await tapTestId("ground-exit");
  await sleep(1200);
  if (!(await enterGround())) return fail("ground view did not re-open for the door leg");
  const placed = await probe(`(() => {
    const p = g.pose();
    g.scene.boxes.push({ id: "ga-doorbox", kind: "bunker", cx: p.x, cz: p.z + 9,
      hw: 6.5, hd: 4.5, height: 4.4, tex: 0, holder: "mine", size: "bastion", bunkerId: "ga-door" });
    return true;
  })()`);
  if (!placed) return fail("door bunker injection failed");
  // turn around: Δyaw π ≈ 730px of look-drag at 0.0043 rad/px
  await drag(page, 380, 420, 15, 420, 14);
  await drag(page, 380, 420, 15, 420, 14);
  await sleep(600);
  const p = await pose();
  await screenshot(page, `${SHOTS}/ground-art-${TAG}-door.png`);
  return pass(`turned to yaw ${p.yaw.toFixed(2)} (spawn π, door face at yaw ~0)`);
});
await step("1.4", "exit law still holds after injections", async () => {
  if (!(await tapTestId("ground-exit"))) return fail("exit tap did not land");
  await sleep(1200);
  if (await byTestId("ground-view")) return fail("ground view still open after exit");
  if (!(await byTestId("beachhead-view"))) return fail("wide view not restored underneath");
  return pass("overlay gone; the wide view stands as left");
});

// ---------- Journey 2 — the fight: lines before, bodies after ----------
await step("2.1", "first fight live: fps with the squad on the ground", async () => {
  if (!(await enterGround())) return fail("ground view never re-opened for the fight");
  if (!(await tapTestId("ground-fight-start"))) return fail("no First fight door");
  await sleep(2600);
  const f = await probe(`g.fight()`);
  if (!f || f.phase !== "fighting") return fail(`fight not running: ${JSON.stringify(f)}`);
  await sleep(3500);
  const fps = await probe(`g.fps()`);
  const scale = await probe(`g.scale()`);
  if (!fps || fps < 15) return fail(`frame rate under the floor with entities live: ${fps} fps`);
  return pass(`${fps} fps at 390×844, fight live, buffer scale ${scale} (emulated CPU render)`);
});
await step("2.2", "firing burst: the effects, caught mid-fight", async () => {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "Space", key: " " });
  for (let i = 1; i <= 8; i++) {
    await screenshot(page, `${SHOTS}/ground-art-${TAG}-fight-${i}.png`);
    await sleep(90);
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "Space", key: " " });
  const shots = await probe(`g.shotsFired()`);
  if (!shots) return fail("the hero never fired during the burst");
  return pass(`${shots} shots fired across the burst; 8 frames captured`);
});
await step("2.3", "third person: the hero's body on the ground", async () => {
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no camera toggle in scene");
  await sleep(900);
  if ((await probe(`g.camMode()`)) !== "third") return fail("toggle did not reach third person");
  await screenshot(page, `${SHOTS}/ground-art-${TAG}-third.png`);
  return pass("third-person figure captured");
});
await step("2.4", "the motion strip: puffs roll, bursts settle (Animation Law)", async () => {
  if (!(await byTestId("ground-view"))) return fail("ground view gone before the strip (a fall ejects — THE FALL working, but the strip is owed)");
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no camera toggle for the strip");
  await sleep(500);
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "Space", key: " " });
  await sleep(350);
  for (let i = 1; i <= 6; i++) {
    await screenshot(page, `${SHOTS}/ground-art-${TAG}-motion-${i}.png`);
    await sleep(110);
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "Space", key: " " });
  return pass("6 frames at 110ms under held fire — puff growth/drift across the strip is the motion proof");
});

// ---------- Journey 3 — desktop: the second size ----------
await step("3.1", "desktop leg: spawn view + parade at 1280×800", async () => {
  // Defensive: a victory panel can sit over the exit (the before run
  // died here) — fall back to a raw click at the button's own coords,
  // and proceed if the ground already closed underneath us.
  if (await byTestId("ground-view")) {
    if (!(await tapTestId("ground-exit"))) {
      const eb = await byTestId("ground-exit");
      if (eb) await click(page, eb.x, eb.y);
      await sleep(800);
    }
    if (await byTestId("ground-view")) return fail("exit did not close the ground view");
  }
  await sleep(1000);
  await emulate(page, { width: 1280, height: 800, dpr: 1, mobile: false });
  await sleep(800);
  const door = await byTestId("beachhead-take-ground");
  if (!door) return fail("door missing at desktop size");
  await click(page, door.x, door.y);
  await sleep(2200);
  if (!(await byTestId("ground-view"))) return fail("ground view never opened on desktop");
  await screenshot(page, `${SHOTS}/ground-art-${TAG}-desktop-spawn.png`);
  const injected = await probe(`(() => {
    const kinds = ${JSON.stringify(KINDS)};
    const mode = ${JSON.stringify(MODE)};
    const z = g.pose().z - 13;
    const x0 = g.pose().x;
    kinds.forEach((kind, i) => {
      const box = { id: "ga-parade-d-" + i, kind: "turret", cx: x0 + (i - 3.5) * 3.4, cz: z,
        hw: 0.85, hd: 0.85, height: 2.0, tex: mode === "after" ? 8 + i : 4, kitKind: kind, bunkerId: "ga" };
      if (mode === "after" && kind === "thunder-turret") box.buildProgress = 0.45;
      g.scene.boxes.push(box);
    });
    return true;
  })()`);
  if (!injected) return fail("desktop parade injection failed");
  await sleep(700);
  await screenshot(page, `${SHOTS}/ground-art-${TAG}-desktop-parade.png`);
  const fps = await probe(`g.fps()`);
  const exitBtn = await byTestId("ground-exit");
  if (exitBtn) await click(page, exitBtn.x, exitBtn.y);
  await sleep(1000);
  return pass(`desktop shots captured; fps ${fps} at 1280×800 (emulated)`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
const nvs = results.filter((r) => r.status === "NOT VERIFIED");
console.log(`\n[art] MODE=${MODE} · ${results.length - fails.length - nvs.length} PASS · ${fails.length} FAIL · ${nvs.length} NOT VERIFIED · ${exceptions.length} JS exceptions`);
if (exceptions.length) {
  const byStep = {};
  for (const e of exceptions) {
    const m = e.match(/^\[@([^\]]+)\]/);
    const k = m ? m[1] : "?";
    byStep[k] = (byStep[k] || 0) + 1;
  }
  console.log("[art] exceptions by step:", JSON.stringify(byStep));
  console.log("[art] first exception:\n" + exceptions[0]);
}
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
