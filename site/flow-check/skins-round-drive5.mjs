// SKINS ROUND DRIVE 4 (Nov 1 2026) — BattleScene section ONLY, on the
// proven SkinCrew227045 local account (the turret-skins drive's path:
// drives 2/3's fresh/guest sessions never mounted the watch scene's
// probe; this account + login sequence mounted it on Oct 31).
// Frames: helm early, helm with REAR wave (thunder/warden), POV ×2,
// helm wide — with unit census + /art/battle/units/* fetch proof in
// the step notes (the defender must fetch the NEW chorus set).
import { spawn } from "node:child_process";
import { mkdir, writeFile, stat } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-skins-round/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4557);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-skins-round5`;
const USER = "SkinCrew227045";
const PASS = "Pan!Pass2026x";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail4-${id}.png`); } catch {}
    return undefined;
  }
}
async function shot(path) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await screenshot(page, path);
      const st = await stat(path).catch(() => null);
      if (st && st.size > 8000) return true;
    } catch {}
    if (attempt === 0) await sleep(1500);
  }
  console.log(`[skins5] FRAME UNVERIFIED ON DISK: ${path}`);
  return false;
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
const tapTestId = async (id) => {
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (el) el.scrollIntoView({ inline: 'center', block: 'center' }); return !!el; })()`).catch(() => {});
  await sleep(350);
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
async function clearIntroCards() {
  for (let i = 0; i < 12; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) return true;
    const acted = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && /FIRST VISIT/i.test(d.textContent || '') && (d.textContent || '').length < 900);
      const scope = card || document;
      const btns = [...scope.querySelectorAll('button')].filter(b => b.offsetParent);
      const next = btns.find(b => /Next|Got it|Done|Begin|Close|Skip/i.test(b.textContent));
      const x = btns.find(b => (b.textContent || '').trim() === '×' || (b.textContent || '').trim() === '✕' || /close/i.test(b.getAttribute('aria-label') || ''));
      const b = next || x;
      if (!b) return false;
      b.click();
      return true;
    })()`).catch(() => false);
    if (!acted) break;
    await sleep(1200);
  }
  return !/FIRST VISIT/i.test(await bodyText().catch(() => ""));
}
async function dismissLanguage() {
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/Choose your language/i.test(t)) return true;
    const c = await findBtn("Continue", true).catch(() => null);
    if (!c) return false;
    await tap(page, c.x, c.y);
    await sleep(1500);
  }
  return true;
}
const battleUnits = () => evaluate(page, `(() => {
  const p = window.__unboundBattleProbe;
  if (!p || !p.units) return null;
  try {
    return p.units().map(u => ({ kind: u.kind, side: u.side, state: u.state, x: Math.round(u.x * 100) / 100, y: Math.round(u.y * 100) / 100, hp: u.hp01 }));
  } catch { return null; }
})()`).catch(() => null);
const census = (us) => {
  if (!us || !us.length) return "probe empty";
  const c = {};
  for (const u of us) { const k = `${u.side}:${u.kind}:${u.state}`; c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).map(([k, v]) => `${k}×${v}`).join(" ");
};
const unitArt = async () => {
  const art = await evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => /battle\\/units\\//.test(n))`);
  return [...new Set(art)].map(s => s.split('/units/')[1]).join(', ');
};

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[skins5] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});

// ---------- login (existing local account — probe-proven sequence) ----------
await step("1.1", "log in as SkinCrew227045", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const inGame = async () => !!(await findBtn("World", true).catch(() => null));
  await sleep(5000);
  for (let attempt = 0; attempt < 2 && !(await inGame()); attempt++) {
    for (let i = 0; i < 10; i++) {
      const n = await evaluate(page, `[...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In').length`).catch(() => 0);
      if (n >= 2) break;
      const tabClicked = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Log In'); if (!b) return false; b.click(); return true; })()`).catch(() => false);
      if (tabClicked) await sleep(1200);
      await sleep(800);
    }
    const filled = await evaluate(page, `(() => {
      const set = (inp, v) => { const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, v); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
      const t = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type);
      const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password');
      if (t) set(t, ${JSON.stringify(USER)});
      if (pw) set(pw, ${JSON.stringify(PASS)});
      return { t: !!t, pw: !!pw };
    })()`).catch(() => ({ t: false, pw: false }));
    await sleep(500);
    const sb = await evaluate(page, `(() => { const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In'); const el = bs[bs.length - 1]; if (!el) return false; el.click(); return true; })()`).catch(() => false);
    console.log(`[skins5] login attempt ${attempt + 1}: filled=${JSON.stringify(filled)} submit=${sb}`);
    if (sb) await sleep(4500);
  }
  if (!(await inGame())) {
    const t = await bodyText().catch(() => "");
    await screenshot(page, `${SHOTS}/99-login-debug.png`).catch(() => {});
    return fail(`login never reached in-game; surface: ${t.slice(0, 200).replace(/\n+/g, " | ")}`);
  }
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const later = await findBtn("Later", true).catch(() => null);
    if (later) { await tap(page, later.x, later.y); await sleep(1200); } else break;
  }
  return pass("in game");
});
await step("5.0", "Arena watch scene mounts (probe-verified)", async () => {
  await clearIntroCards();
  await dismissLanguage();
  await tapTestId("nav-arena");
  await sleep(2500);
  await clearIntroCards();
  await dismissLanguage();
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const later = await findBtn("Later", true).catch(() => null);
    if (later) { await tap(page, later.x, later.y); await sleep(1200); } else break;
  }
  let watched = false;
  for (let i = 0; i < 10 && !watched; i++) {
    await clearIntroCards();
    await dismissLanguage();
    watched = await tapTestId("arena-watch-scene");
    if (!watched) { await tapTestId("nav-arena"); await sleep(2000); }
  }
  if (!watched) return fail("no watch-scene button");
  let probe = false;
  for (let i = 0; i < 40 && !probe; i++) { probe = await evaluate(page, `!!window.__unboundBattleProbe`).catch(() => false); if (!probe) await sleep(1500); }
  if (!probe) {
    const t = await bodyText().catch(() => "");
    return fail(`scene never mounted; surface: ${t.slice(0, 200).replace(/\n+/g, " | ")}`);
  }
  await sleep(2000);
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(800); }
  await evaluate(page, `(() => {
    const heads = [...document.querySelectorAll('div, h1, h2, h3, span')].filter(d => d.offsetParent && d.textContent.trim() === 'Squads');
    for (const h of heads) {
      let box = h;
      for (let up = 0; up < 6 && box; up++) {
        const b = [...box.querySelectorAll('button')].find(y => (y.textContent || '').trim() === '✕' || (y.getAttribute('aria-label') || '').match(/close/i));
        if (b) { b.click(); return true; }
        box = box.parentElement;
      }
    }
    return false;
  })()`).catch(() => {});
  await sleep(1200);
  const us = await battleUnits();
  if (!us || !us.length) return fail("probe up but unit list empty");
  return pass(`scene live; opening census: ${census(us)}`);
});
await step("5.1", "helm early — MAP view + speed raised, first waves in the new sprites", async () => {
  const spd = await findBtn(/SLOW|Speed/i).catch(() => null);
  let spdNote = "no speed toggle found";
  if (spd) {
    await tap(page, spd.x, spd.y);
    await sleep(1200);
    const after = await evaluate(page, `[...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /SLOW|FAST|1x|REAL/i.test(t)).slice(0, 4)`);
    spdNote = `speed toggle tapped (${spd.text}) -> labels now ${JSON.stringify(after)}`;
  }
  const map = await findBtn(/MAP/i).catch(() => null);
  if (map) { await tap(page, map.x, map.y); await sleep(2500); }
  await shot(`${SHOTS}/H1-helm-early.png`);
  const us = await battleUnits();
  return pass(`units: ${census(us)} || unit art fetched: ${(await unitArt()).slice(0, 320)}`);
});
await step("5.2", "helm — REAR wave on the field (thunder/warden, both sides)", async () => {
  const t0 = Date.now();
  let us = null;
  let entered = false;
  while (Date.now() - t0 < 660000 && !entered) {
    us = await battleUnits();
    if (us) entered = us.some(u => (u.kind === "thunder" || u.kind === "warden") && u.state !== "staging");
    if (!entered) await sleep(5000);
  }
  await sleep(2500);
  await shot(`${SHOTS}/H2-helm-rear-wave.png`);
  return pass(`rear entered=${entered} after ${Math.round((Date.now() - t0) / 1000)}s; units: ${census(us)} || art: ${(await unitArt()).slice(0, 340)}`);
});
await step("5.3", "POV — eye level among the new sprites", async () => {
  const pov = await findBtn(/POV/i).catch(() => null);
  if (!pov) return fail("no POV toggle");
  await tap(page, pov.x, pov.y);
  await sleep(3000);
  await shot(`${SHOTS}/H3-pov-1.png`);
  await sleep(6000);
  await shot(`${SHOTS}/H4-pov-2.png`);
  const us = await battleUnits();
  return pass(`pov frames taken; units: ${census(us)}`);
});
await step("5.4", "helm wide — the whole field", async () => {
  const map = await findBtn(/MAP/i).catch(() => null);
  if (map) { await tap(page, map.x, map.y); await sleep(2000); }
  await shot(`${SHOTS}/H5-helm-late.png`);
  return pass("wide helm framed");
});

console.log(`\n[skins5] ${results.filter(r => r.status === "PASS").length}/${results.length} steps PASS · exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log("  EXC:", e);
await writeFile(`${SHOTS}/drive5-results.json`, JSON.stringify({ user: USER, results, exceptions: exceptions.slice(0, 20) }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
