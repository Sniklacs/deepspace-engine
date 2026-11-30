// ============================================================================
// PRESENCE CHECK — the owner's Nov 8 2026 doctrine, built Nov 9 2026:
// exit anywhere, the avatar stands in the field, leave-the-avatar /
// return-to-the-spot, the 1-minute ghost (server-judged — the timing
// itself is pinned in game/presence.test.ts; this drive proves the
// WIRES: the stand reaches the server record, the Step Away leaves
// it standing, the Return button stands on the shell with its state
// line, and the return lands back on the ground — including across
// a reload, the bench's session boundary).
//
// Journey: fresh account → found → Cradle → home ground door →
// stand syncs to the save → Controls gateway → Step away → Return
// button + state line on the shell → tap it → ground stands again →
// reload → button still stands (the spot persisted) → tap → ground
// → step away → log out → the save carries the leave stamp with the
// stand intact (the ghost's first frame, server-side).
//
// Run: cd site && FLOW_BIND_IP=127.0.0.5 FLOW_TLS_PORT=443 \
//   FLOW_CDP_PORT=9771 FLOW_PORT=4911 \
//   NO_PROXY=127.0.0.5,127.0.0.1,localhost \
//   bun flow-check/presence-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-presence/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4911);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const STAMP = String(Date.now()).slice(-6);
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-presence";
const ACCOUNT = `Presence${STAMP}`;
const PW = "Pres!Pass2026x";
const SAVE_PATH = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[presence] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const clickTestId = (id) => evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) { b.click(); return true; } return false; })()`).catch(() => false);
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
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`).catch(() => null);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[presence] waitFor TIMEOUT: ${label}`);
  return null;
}
async function waitReady(ms = 180000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
async function readPresence() {
  try {
    const raw = await readFile(SAVE_PATH, "utf8");
    const saves = JSON.parse(raw);
    const g = saves.games[saves.activeGameId];
    return g?.presence ?? null;
  } catch { return null; }
}

// ---------- boot (house pattern; stamp assertion before any leg) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[presence] building the current tree (bun x vite build, draconians world env)…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV, VITE_BUILD_SHA: execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim() } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error(`[presence] dist server never came up`); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const bindIp = process.env.FLOW_BIND_IP || "127.0.0.1";
  const tlsPort = Number(process.env.FLOW_TLS_PORT || 443);
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(tlsPort, bindIp); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error(`[presence] TLS front never came up`); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[presence] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  if (!shellHealth || shellHealth.serverBuild !== myHead) {
    console.error(`[presence] FATAL: the server on ${LOCAL_BASE} is not this tree (health serverBuild=${shellHealth?.serverBuild ?? "?"} vs HEAD ${myHead}) — port collision; pick free ports and rerun.`);
    serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2);
  }
  console.log(`[presence] stamp verified: the answering server is this tree @ ${myHead}`);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- the founding choreography (battle-haze-off-check's road) ----------
async function foundColony(account, colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  if (!firstReady) return false;
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (b) { await T(b.x, b.y); await sleep(5000); }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(3000); }
  }
  const pts = await planetPoints().catch(() => null);
  if (pts && pts.length) {
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    await T(pick.x, pick.y);
    await sleep(2800);
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    if (claim) { await T(claim.x, claim.y); await sleep(3000); }
  }
  t = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await T(got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await T(race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    for (let attempt = 0; attempt < 3; attempt++) {
      const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
      if (!fb) break;
      await T(fb.x, fb.y); await sleep(6000);
      if (await inGame()) break;
    }
  }
  return inGame();
}
async function settleShell() {
  for (let round = 0; round < 24; round++) {
    const skip = await findBtn(/Skip/i).catch(() => null);
    if (skip && !skip.disabled) { await T(skip.x, skip.y); await sleep(1500); continue; }
    const closeBtn = await byTestId("battle-scene-close").catch(() => null);
    if (closeBtn && !closeBtn.covered) { await T(closeBtn.x, closeBtn.y); await sleep(1800); continue; }
    const next = await findBtn(/Next|Continue|Got it/i).catch(() => null);
    if (next && !next.disabled) { await T(next.x, next.y); await sleep(1500); continue; }
    if (await inGame()) {
      await sleep(1200);
      const skipLate = await findBtn(/Skip/i).catch(() => null);
      if (!skipLate && (await inGame())) return true;
    }
    await sleep(1200);
  }
  return inGame();
}
async function enterHomeGround() {
  const which = await waitFor(async () => {
    if (await byTestId("cradle-home-ground-door")) return "cradle-home-ground-door";
    if (await byTestId("cradle-home-ground-door-fallback")) return "cradle-home-ground-door-fallback";
    return null;
  }, 60000, "home ground door");
  if (!which) return false;
  const door = await byTestId(which);
  console.log(`[presence] home ground door: ${which} covered=${door?.covered}`);
  if (door && !door.covered) { await T(door.x, door.y); }
  else { await clickTestId(which); }
  return waitFor(() => byTestId("ground-controls-open"), 240000, "ground controls gateway");
}
async function stepAway() {
  const gate = await waitFor(() => byTestId("ground-controls-open"), 30000, "controls gateway");
  if (gate && !gate.covered) { await T(gate.x, gate.y); } else { await clickTestId("ground-controls-open"); }
  // The gateway tap can be eaten at a standing panel's edge even when
  // the center-point test reads clear (the P6 miss, Nov 9 2026): if
  // the rail grip hasn't stood within a few seconds, drive the
  // gateway by its click — the same state toggle the tap asks for.
  const grip = await waitFor(() => testIdPresent("ground-rail-grip"), 6000, "rail grip after gateway tap");
  if (!grip) {
    console.log("[presence] gateway tap did not open the rail — JS click fallback");
    await clickTestId("ground-controls-open");
  }
  const btn = await waitFor(() => byTestId("ground-step-away"), 60000, "step away button");
  if (!btn) return false;
  if (!btn.covered) { await T(btn.x, btn.y); } else { await clickTestId("ground-step-away"); }
  return waitFor(async () => ((await testIdPresent("ground-controls-open")) ? null : true), 30000, "ground closed");
}

// ---------- the run ----------
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});
await emulate(page, { width: 412, height: 915, dpr: 2.625 });
try {
  const founded = await foundColony(ACCOUNT, "Presence Cradle");
  leg("P1: account founded and in game", founded, `account=${ACCOUNT}`);
  if (!founded) { await shot("p1-not-founded"); throw new Error("founding failed"); }
  const settled = await settleShell();
  leg("P2: the door sequence settled to the shell", settled);

  const noBtn = !(await testIdPresent("return-to-avatar"));
  leg("P3: no Return button stands before any stand exists", noBtn);
  const p0 = await readPresence();
  leg("P3b: the server record carries no stand yet", !p0 || !p0.stand, p0 ? `stand=${JSON.stringify(p0.stand)}` : "no presence record");

  const onGround = await enterHomeGround();
  leg("P4: the home ground stands", !!onGround);
  if (!onGround) { await shot("p4-no-ground"); throw new Error("no ground"); }
  await shot("p4-ground");

  const stand = await waitFor(async () => {
    const p = await readPresence();
    return p?.stand?.groundId === "bh-home" ? p : null;
  }, 150000, "stand sync to the server record");
  leg("P5: the stand reached the server record (ground + pose)", !!stand,
    stand ? `ground=${stand.stand.groundId} x=${stand.stand.x.toFixed(1)} z=${stand.stand.z.toFixed(1)} lastSeenAt>0=${stand.lastSeenAt > 0}` : "no stand in save after 150s");

  const away = await stepAway();
  leg("P6: Step away closed the ground view", !!away);
  const retBtn = await waitFor(() => byTestId("return-to-avatar"), 30000, "return button on the shell");
  leg("P7: RETURN TO AVATAR stands on the shell once the avatar is left", !!retBtn, retBtn ? `text="${retBtn.text}"` : "absent");
  await shot("p7-shell-return");
  const line = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="return-to-avatar"]');
    const wrap = b?.parentElement;
    return wrap ? wrap.textContent.trim().slice(0, 200) : "";
  })()`).catch(() => "");
  leg("P7b: the button carries its field state line (the ground's name)", /stands on/i.test(line || ""), `line="${line}"`);

  if (retBtn) {
    if (retBtn.covered) { console.log("[presence] return button covered — JS click"); await clickTestId("return-to-avatar"); }
    else { await T(retBtn.x, retBtn.y); }
  }
  const back = await waitFor(() => byTestId("ground-controls-open"), 240000, "ground reopens on return");
  leg("P8: the Return landed back on the ground", !!back);
  await shot("p8-returned");

  // Across a reload — the bench's session boundary: the token
  // persists, the stand is the server's, the button must stand
  // again and the return must still land.
  await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
  await sleep(4000);
  await settleShell();
  const retBtn2 = await waitFor(() => byTestId("return-to-avatar"), 60000, "return button after reload");
  leg("P9: after a reload the button stands again — the spot persisted", !!retBtn2);
  if (retBtn2) {
    if (retBtn2.covered) { console.log("[presence] return button covered after reload — JS click"); await clickTestId("return-to-avatar"); }
    else { await T(retBtn2.x, retBtn2.y); }
    const back2 = await waitFor(() => byTestId("ground-controls-open"), 240000, "ground reopens after reload-return");
    leg("P9b: the post-reload Return landed on the ground", !!back2);
  } else {
    leg("P9b: the post-reload Return landed on the ground", false, "no button to tap");
  }

  // The logout stamp: step away, then log out through the shell;
  // the save must carry leftAt with the stand intact — the ghost's
  // first frame, judged server-side from here.
  const away2 = await stepAway();
  leg("P10: stepped away again before logout", !!away2);
  // Log Out lives in the CradleSheet, behind the ribbon identity.
  await clickTestId("ribbon-identity");
  await sleep(2000);
  const logoutBtn = await findBtn(/log out/i).catch(() => null);
  if (logoutBtn && !logoutBtn.disabled) {
    await T(logoutBtn.x, logoutBtn.y);
    await sleep(3000);
    const after = await waitFor(async () => {
      const p = await readPresence();
      return p && typeof p.leftAt === "number" && p.leftAt > 0 ? p : null;
    }, 30000, "leave stamp in the save");
    leg("P11: logout stamped the leave on the server record; the stand survives (the ghost stands)",
      !!after && !!after.stand,
      after ? `leftAt=${after.leftAt} stand=${after.stand?.groundId}` : "no leftAt in save");
  } else {
    leg("P11: logout stamped the leave on the server record; the stand survives (the ghost stands)", false, "no Log out control found on the shell");
  }

  leg("P12: zero JS exceptions across the run", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
} finally {
  console.log(`[presence] ${failures === 0 ? "ALL LEGS PASS" : failures + " LEG(S) FAILED"}`);
  try { await browser.close(); } catch {}
  try { proc.kill("SIGKILL"); } catch {}
  serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL");
  process.exit(failures === 0 ? 0 : 1);
}
