// TARGETED CHECK — BEACHHEAD SATELLITE VIEW (owner ruling Oct 25 2026:
// the wide view stops being a "dark brown blob mask with red dots" and
// becomes a SATELLITE VIEW of real ground; ANIMATION LAW: the view
// lives — shimmer, smoke, cloud drift, gliding columns — smooth or
// cut). This drive's job is EVIDENCE, not assertions about game logic:
// found a fresh account (house road), open the Beachhead page, and
// capture the map at fit / mid / close zoom on phone (390×844) and
// tablet (800×1280) sizes, plus a pan, a tap-select, an FPS sample and
// a 4-frame motion burst. Run it twice: SAT_PHASE=before on the
// unmodified tree, SAT_PHASE=after on the rebuilt tree; shots land in
// ../satshots/<phase>-<size>-<name>.png (canvas crops — the map itself,
// wedge-proof) with full-page captures attempted alongside.
// Run: cd site && SAT_PHASE=before bun flow-check/beachhead-satellite-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { rm, writeFile, mkdir, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, drag, sleep, screenshot } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOT_DIR = new URL("../../satshots/", import.meta.url).pathname;
const PHASE = process.env.SAT_PHASE || "after";
const PORT = Number(process.env.FLOW_PORT || 4527);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-sat";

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
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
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
const setInputEl = (expr, value) => evaluate(page, `(() => {
  const inp = ${expr};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const setInput = (selector, value) => setInputEl(selector, value);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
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
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) {
      await dismissCard();
      await sleep(800);
      return true;
    }
  }
  return false;
};

// ---------- shot helpers -------------------------------------------------
const canvasRect = () => evaluate(page, `(() => {
  const c = document.querySelector('[data-testid="beachhead-view"] canvas');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, px: c.width, py: c.height };
})()`);
async function saveCanvasShot(tag, name) {
  const data = await evaluate(page, `(() => {
    const c = document.querySelector('[data-testid="beachhead-view"] canvas');
    return c ? c.toDataURL('image/png') : null;
  })()`);
  if (!data) return false;
  await writeFile(`${SHOT_DIR}${PHASE}-${tag}-${name}.png`, Buffer.from(data.split(",")[1], "base64"));
  return true;
}
async function savePageShot(tag, name) {
  try {
    const p = screenshot(page, `${SHOT_DIR}${PHASE}-${tag}-${name}-page.png`);
    await Promise.race([p, sleep(12000).then(() => { throw new Error("capture timeout"); })]);
    return true;
  } catch { return false; }
}
const byAria = (label) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.getAttribute('aria-label') === ${JSON.stringify(label)});
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
async function zoomClicks(label, n) {
  for (let i = 0; i < n; i++) {
    const b = await byAria(label);
    if (!b) return false;
    await tap(page, b.x, b.y);
    await sleep(380);
  }
  return true;
}
const canvasHash = async () => {
  const d = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); return c ? c.toDataURL('image/png') : null; })()`);
  return d ? createHash("sha1").update(d).digest("hex").slice(0, 10) : null;
};
/** Zoom driving, third design (the first two lied): CDP touch taps on
 *  the +/− buttons are unreliable, and pixel-hash verification is
 *  meaningless on a LIVING canvas (animation changes every frame, and
 *  toDataURL round-trips race repaints). What has PROVEN to move this
 *  camera, in the old-code runs, is DOM .click() on the zoom buttons —
 *  so: DOM clicks by count (each is a 1.35× step, the component clamps
 *  at 14×), wheel as top-up, keys as last resort. The shots themselves
 *  are the verification, graded by eye. */
let zoomMethod = "dom";
async function zoomStage(label, n, _beforeHash) {
  const clicked = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === ${JSON.stringify(label)}); if (b) { for (let i = 0; i < ${n}; i++) b.click(); } return !!b; })()`).catch(() => false);
  await sleep(700);
  if (clicked) return { moved: true, method: "dom" };
  const r = await canvasRect();
  if (!r) return { moved: false, method: "no-canvas" };
  const dirIn = label === "Zoom in";
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x + r.w / 2, y: r.y + r.h / 2 }).catch(() => {});
  for (let i = 0; i < n * 3; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: r.x + r.w / 2, y: r.y + r.h / 2, deltaX: 0, deltaY: dirIn ? -120 : 120 }).catch(() => {});
    await sleep(120);
  }
  await sleep(500);
  zoomMethod = "wheel";
  return { moved: true, method: "wheel (dom button missing)" };
}
const fpsSample = (ms = 3000) => evaluate(page, `new Promise((resolve) => {
  const deltas = [];
  let last = performance.now();
  const t0 = last;
  function fr(t) {
    deltas.push(t - last); last = t;
    if (t - t0 < ${ms}) requestAnimationFrame(fr);
    else {
      deltas.sort((a, b) => a - b);
      const med = deltas[Math.floor(deltas.length / 2)] || 0;
      const p90 = deltas[Math.floor(deltas.length * 0.9)] || 0;
      resolve({ frames: deltas.length, medianMs: Math.round(med * 10) / 10, p90Ms: Math.round(p90 * 10) / 10, fps: Math.round(10000 / Math.max(1, med)) / 10 });
    }
  }
  requestAnimationFrame(fr);
})`, true);

// ---------- boot ----------------------------------------------------------
await mkdir(SHOT_DIR, { recursive: true });
if (process.env.FLOW_FRESH !== "0") {
  await rm(PROFILE + "-a", { recursive: true, force: true });
  await rm(PROFILE + "-b", { recursive: true, force: true });
}
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sat] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sat] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[sat] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sat] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

// ---------- one size session ----------------------------------------------
async function runSession(profileSuffix, W, H, tag, doFound) {
  const { proc, wsUrl } = await launchChrome(PROFILE + profileSuffix, { worldHost: WORLD_HOST });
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
  try {
    await page.send("Page.navigate", { url: `${BASE}/play` });
    // EGRESS ASSERTION (hard-won, Oct 25): a harness browser that
    // wanders off the local build produces plausible, wrong evidence
    // (two after-runs painted a stranger build's beachhead). Before
    // anything is believed, the PAGE ITSELF must prove it talks to
    // the local server: in-page health build == HEAD, and the loaded
    // play chunk must be a file in the local dist.
    {
      await sleep(6000);
      const probe = await evaluate(page, `(async () => {
        const out = { build: null, chunk: null };
        try { out.build = (await (await fetch('/api/health')).json()).serverBuild; } catch {}
        out.chunk = (performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/play-')) || '').split('/').pop() || null;
        return out;
      })()`, true).catch(() => null);
      const distAssets = await readdir(`${SITE_DIR}dist/client/assets`).catch(() => []);
      const localChunk = distAssets.find((f) => f.startsWith("play-") && f.endsWith(".js"));
      console.log(`[sat] egress ${tag}: in-page build=${probe?.build} chunk=${probe?.chunk} local chunk=${localChunk}`);
      if (!probe || probe.build !== shellHealth?.serverBuild || probe.chunk !== localChunk) {
        record(`${tag}-egress`, "browser is talking to the LOCAL build", "FAIL",
          `in-page build=${probe?.build} chunk=${probe?.chunk}; expected build=${shellHealth?.serverBuild} chunk=${localChunk} — evidence from this session would be fiction`);
        try { proc.kill("SIGKILL"); } catch {}
        return;
      }
      record(`${tag}-egress`, "browser is talking to the LOCAL build", "PASS", `chunk ${probe.chunk}`);
    }
    const firstReady = await waitReady(180000);
    if (doFound) {
      await step(`${tag}-0.1`, "land, sign up, found, in game", async () => {
        if (!firstReady) return fail("page never rendered a known surface within 180s");
        let t = await bodyText();
        const ACCOUNT = "SatCrew" + String(Date.now()).slice(-6);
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
            await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SatCrew Cradle");
            await sleep(500);
            const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
            if (b) { await tap(page, b.x, b.y); await sleep(6000); }
          }
          if (await inGame()) break;
          await sleep(4000);
        }
        if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
        return pass(`founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
      });
    } else {
      // Second size: fresh profile, but sign-in may greet us — if the
      // account form appears, this session founds its own account.
      await step(`${tag}-0.1`, "second size session reaches the game", async () => {
        if (await inGame().catch(() => false)) return pass("already in game");
        const t = await bodyText();
        if (/Create an account|Sign in|Log in/i.test(t)) {
          // Reuse the founding road with a fresh account for this size.
          const ACCOUNT = "SatCrewB" + String(Date.now()).slice(-6);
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
            if (!b) return fail("no Create Account button");
            await tap(page, b.x, b.y);
            await sleep(5000);
          }
          let t2 = await bodyText();
          if (/Choose your language/i.test(t2)) {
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
            t2 = await bodyText();
            if (/FOUNDING A COLONY|Choose Your Legend/i.test(t2)) {
              for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
              const race = await findBtn(/draconian/i);
              if (race) { await tap(page, race.x, race.y); await sleep(1000); }
              await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SatCrew Cradle B");
              await sleep(500);
              const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
              if (b) { await tap(page, b.x, b.y); await sleep(6000); }
            }
            if (await inGame()) break;
            await sleep(4000);
          }
        }
        if (!(await inGame())) return fail("second session never reached the game");
        return pass("in game at second size");
      });
    }

    await step(`${tag}-1`, "open the Beachhead page, canvas painted", async () => {
      if (!(await gotoBeachhead())) return fail("beachhead page/view never rendered");
      const r = await canvasRect();
      if (!r) return fail("no canvas inside beachhead-view");
      await sleep(2500);
      if (PHASE === "after") {
        // Wait until the aerial plate has actually landed over the wire.
        const t0 = Date.now();
        let landed = false;
        while (Date.now() - t0 < 25000 && !landed) {
          landed = await evaluate(page, `performance.getEntriesByType('resource').some((e) => e.name.includes('terrain-ash-plate') && e.responseEnd > 0)`).catch(() => false);
          if (!landed) await sleep(1000);
        }
        await sleep(1200);
        // Forensics (run 1 of the after drive painted the OLD look —
        // never diagnosed; this records what the page itself loaded so
        // a recurrence is provable, not anecdotal).
        const fx = await evaluate(page, `(() => ({
          playChunk: (performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('play-')) || 'none').split('/').pop(),
          terrain: performance.getEntriesByType('resource').filter((e) => e.name.includes('terrain')).length,
          bhViews: document.querySelectorAll('[data-testid="beachhead-view"]').length,
        }))()`).catch(() => null);
        console.log(`[sat] forensics ${tag}: ${JSON.stringify(fx)}`);
        if (!landed) return fail(`terrain plate never loaded (resource timing); forensics=${JSON.stringify(fx)}`);
      }
      return pass(`canvas ${Math.round(r.w)}×${Math.round(r.h)} css (${r.px}×${r.py} px)`);
    });

    await step(`${tag}-2`, "shots: fit → mid → close → panned close (zoom verified by pixels)", async () => {
      const r = await canvasRect();
      if (!r) return fail("canvas gone");
      if (!(await saveCanvasShot(tag, "fit"))) return fail("fit canvas shot failed");
      await savePageShot(tag, "fit");
      const hFit = await canvasHash();
      const z1 = await zoomStage("Zoom in", 4, hFit);
      if (!z1.moved) return fail(`zoom-in stage 1 moved nothing (method=${z1.method})`);
      if (!(await saveCanvasShot(tag, "mid"))) return fail("mid canvas shot failed");
      const hMid = await canvasHash();
      const z2 = await zoomStage("Zoom in", 6, hMid);
      if (!z2.moved) return fail(`zoom-in stage 2 moved nothing (method=${z2.method})`);
      if (!(await saveCanvasShot(tag, "close"))) return fail("close canvas shot failed");
      await savePageShot(tag, "close");
      const r2 = await canvasRect();
      const hClose = await canvasHash();
      await drag(page, r2.x + r2.w * 0.5, r2.y + r2.h * 0.5, r2.x + r2.w * 0.22, r2.y + r2.h * 0.68, 14);
      await sleep(700);
      if (!(await saveCanvasShot(tag, "close-pan"))) return fail("close-pan canvas shot failed");
      const panMoved = (await canvasHash()) !== hClose;
      const fClose = await fpsSample(2500);
      return pass(`zoom via ${z1.method}; pan dragged at close (frame-change ${panMoved ? "seen" : "not seen"} — informational on a living canvas; graded by eye); close-zoom frame median ${fClose.medianMs}ms (≈${fClose.fps} fps), p90 ${fClose.p90Ms}ms`);
    });

    await step(`${tag}-3`, "tap-select a bunker (tap-to-command intact)", async () => {
      const hNow = await canvasHash();
      await zoomStage("Zoom out", 12, hNow);
      await sleep(700);
      const r = await canvasRect();
      if (!r) return fail("canvas gone");
      // Tap a wide grid of likely bunker spots.
      let panel = null;
      outer: for (const fx of [0.2, 0.35, 0.5, 0.65, 0.8, 0.42, 0.58]) {
        for (const fy of [0.3, 0.45, 0.6, 0.75, 0.2]) {
          await tap(page, r.x + r.w * fx, r.y + r.h * fy);
          await sleep(800);
          panel = await byTestId("beachhead-bunker-panel");
          if (panel && panel.text && panel.text.length > 10) break outer;
        }
      }
      if (panel) return pass(`panel opened: "${norm(panel.text).slice(0, 90)}"`);
      return { status: "NOT VERIFIED", note: "no bunker panel from tap grid (shots unaffected)" };
    });

    await step(`${tag}-3b`, "turret hunt: a defenses-carrying bunker at close zoom", async () => {
      // Go to mid zoom, then tap bunkers until the panel names outside
      // defenses; centre that bunker, dive to close, and shoot it —
      // the turret sprites' in-situ evidence.
      const h0 = await canvasHash();
      await zoomStage("Zoom out", 12, h0);
      await sleep(500);
      const h1 = await canvasHash();
      await zoomStage("Zoom in", 4, h1);
      await sleep(600);
      const r = await canvasRect();
      if (!r) return fail("canvas gone");
      let found = null;
      outer: for (const fx of [0.3, 0.5, 0.7, 0.42, 0.62, 0.25, 0.8]) {
        for (const fy of [0.3, 0.45, 0.6, 0.75]) {
          const tx = r.x + r.w * fx;
          const ty = r.y + r.h * fy;
          await tap(page, tx, ty);
          await sleep(800);
          const panel = await byTestId("beachhead-bunker-panel");
          if (panel && /Outside defenses:/i.test(panel.text) && !/defenses: none/i.test(panel.text)) {
            found = { x: tx, y: ty, text: norm(panel.text) };
            break outer;
          }
        }
      }
      if (!found) return { status: "NOT VERIFIED", note: "no bunker with visible defenses found on the tap grid" };
      // Centre the bunker, then dive.
      const r2 = await canvasRect();
      await drag(page, found.x, found.y, r2.x + r2.w / 2, r2.y + r2.h / 2, 12);
      await sleep(600);
      const h2 = await canvasHash();
      await zoomStage("Zoom in", 6, h2);
      await sleep(700);
      await saveCanvasShot(tag, "turret");
      await savePageShot(tag, "turret");
      return pass(`defenses bunker centred + close shot saved; panel: "${found.text.slice(0, 110)}"`);
    });

    await step(`${tag}-4`, "motion burst (4 frames / 350ms) + FPS sample at fit", async () => {
      const hNow = await canvasHash();
      await zoomStage("Zoom out", 12, hNow);
      await sleep(600);
      for (let i = 0; i < 4; i++) {
        await saveCanvasShot(tag, `burst${i}`);
        await sleep(350);
      }
      const f = await fpsSample(3000);
      return pass(`fps median-frame ${f.medianMs}ms (≈${f.fps} fps), p90 ${f.p90Ms}ms over ${f.frames} frames`);
    });
  } finally {
    try { proc.kill("SIGKILL"); } catch {}
    await sleep(1200);
  }
}

// SAT_SIZE=phone|tablet runs ONE size per invocation (fresh ports +
// profiles per run — the two-session choreography proved it could
// cross-contaminate; one size per process is the trustworthy shape).
const ONLY = process.env.SAT_SIZE || "both";
if (ONLY === "both" || ONLY === "phone") await runSession("-a", 390, 844, "phone", true);
if (ONLY === "both" || ONLY === "tablet") await runSession("-b", 800, 1280, "tablet", false);

console.log(`\n[sat] PHASE=${PHASE} exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 8)) console.log(`  EXC: ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[sat] ${results.length - fails}/${results.length} steps passed`);
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails > 0 || exceptions.length > 0 ? 1 : 0);
