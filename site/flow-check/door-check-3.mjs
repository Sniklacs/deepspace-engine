// ============================================================================
// DOOR CHECK PART 3 — FINAL BUILD VERIFICATION — the legs after the founding (run 3's account,
// Door475247, founded with its home stand synced; the box's disk
// quota killed run 3 mid-drive — see the checkpoint). Logs back in
// and runs the state legs. Same fix, same roads.
// DOOR CHECK — ONE DOOR (owner, Nov 12 2026, from his own phone on the
// Cradle: "Clean up the redundancy — I've got Return to your avatar AND
// Step onto the ground", the two pills rendered on top of each other,
// one clipped mid-word).
//
// The fix (game/surface-door.ts): a scene whose own door serves the
// avatar's ground claims the return; the shell's floating Return drops
// its line + button there, and the scene's door slot carries them.
//
// Journey (the presence-check road, 390×844 — the owner's size):
//   found → home ground → stand syncs → Step away → THE SHOT'S STATE:
//   on the Cradle with the avatar standing home, ONE door must stand
//   (the cradle door, uncovered, text whole), the stand line rides the
//   slot, and NO "Return to your avatar" button exists anywhere →
//   tap the cradle door → the ground stands (the one door does the
//   return's whole job) → the stand is re-staged to a beachhead the
//   honest bench way (the server record rewritten exactly as a real
//   beachhead step-away writes it) → back on the Cradle: the slot
//   stacks the Return pill over the home door, floater button still
//   absent → tap the slot's Return → the beachhead's ground stands →
//   Step away → on the beachhead page the floater is claimed too
//   ("Take the ground" is the return) → home again.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.99 FLOW_TLS_PORT=443 \
//   FLOW_CDP_PORT=9799 FLOW_PORT=4799 \
//   NO_PROXY=127.0.0.99,127.0.0.1,localhost \
//   bun flow-check/door-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-door3/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4799);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const STAMP = String(Date.now()).slice(-6);
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-door3";
const ACCOUNT = process.env.FLOW_ACCOUNT || "Door475247";
const PW = "Door!Pass2026x";
const COLONY = "Door Cradle";
const SAVE_PATH = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  // The box's disk quota fluctuates under parallel crews and a
  // blocked stdout write must never kill the drive (run 4 died
  // exactly there — the R2 print). Print defensively; the results
  // array is the record, mirrored to disk in the finally.
  try { console.log(`[door] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`); } catch {}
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
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const clickTestId = (id) => evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) { b.click(); return true; } return false; })()`).catch(() => false);
const anyReturnButton = () => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Return to your avatar/.test(x.textContent || ''));
  return b ? (b.getAttribute('data-testid') || b.textContent.trim().slice(0, 40)) : null;
})()`).catch(() => null);
const doorTextFits = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  return el.scrollWidth <= el.clientWidth + 1;
})()`).catch(() => null);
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
  console.log(`[door] waitFor TIMEOUT: ${label}`);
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
async function readSave() {
  try {
    const saves = JSON.parse(await readFile(SAVE_PATH, "utf8"));
    return { saves, game: saves.games[saves.activeGameId] };
  } catch { return { saves: null, game: null }; }
}
async function readPresence() {
  const { game } = await readSave();
  return game?.presence ?? null;
}

// ---------- boot (house pattern; stamp assertion before any leg) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[door] building the current tree (bun x vite build, draconians world env)…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV, VITE_BUILD_SHA: execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim() } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error(`[door] dist server never came up`); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error(`[door] TLS front never came up`); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[door] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  if (!shellHealth || shellHealth.serverBuild !== myHead) {
    console.error(`[door] FATAL: the server on ${LOCAL_BASE} is not this tree (health serverBuild=${shellHealth?.serverBuild ?? "?"} vs HEAD ${myHead}) — port collision; pick free ports and rerun.`);
    serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2);
  }
  console.log(`[door] stamp verified: the answering server is this tree @ ${myHead}`);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- the login road (lastactive-check's) ----------
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const ready = await waitReady(180000);
  if (!ready) return false;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  if (/Create an account|Sign Up/i.test(t)) {
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) { await T(tab.x, tab.y); await sleep(800); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(600);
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
  await sleep(5000);
  t = await bodyText();
  if (/Incorrect password|No colony with that name/.test(t)) return false;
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
  if (door && !door.covered) { await T(door.x, door.y); }
  else { await clickTestId(which); }
  return waitFor(() => byTestId("ground-controls-open"), 240000, "ground controls gateway");
}
async function stepAway() {
  const gate = await waitFor(() => byTestId("ground-controls-open"), 30000, "controls gateway");
  if (gate && !gate.covered) { await T(gate.x, gate.y); } else { await clickTestId("ground-controls-open"); }
  const grip = await waitFor(() => testIdPresent("ground-rail-grip"), 6000, "rail grip after gateway tap");
  if (!grip) { await clickTestId("ground-controls-open"); }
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
await emulate(page, { width: 390, height: 844, dpr: 2 });
try {
  const loggedIn = await loginAs(ACCOUNT);
  leg("S1: logged back in as the founded account", loggedIn, `account=${ACCOUNT}`);
  if (!loggedIn) { await shot("s1-not-in"); throw new Error("login failed"); }
  const settled = await settleShell();
  leg("S2: the door sequence settled to the shell (Cradle)", settled);
  const p0 = await readPresence();
  leg("S3: the server record still carries the home stand", p0?.stand?.groundId === "bh-home",
    p0?.stand ? `ground=${p0.stand.groundId}` : "no stand in save");
  await sleep(2500);

  // — THE OWNER'S SHOT, REBUILT (final build): Cradle + avatar home. —
  const floaterBtn = await testIdPresent("return-to-avatar");
  leg("S4: NO floating Return button while the Cradle's own door stands", !floaterBtn);
  const anyRet = await anyReturnButton();
  leg("S5: no 'Return to your avatar' button anywhere on the Cradle", anyRet === null, anyRet ? `found: ${anyRet}` : "none");
  const slotLine = await byTestId("cradle-stand-line");
  leg("S6: the stand line rides the Cradle's door slot", !!slotLine && /stands on/i.test(slotLine.text), slotLine ? `line="${slotLine.text}"` : "no slot line");
  leg("S7: the slot line clears the right FAB rail (its box ends before the rail's column)", !!slotLine && slotLine.right <= 300,
    slotLine ? `line rect=${Math.round(slotLine.left)}→${Math.round(slotLine.right)} (rail column starts ~322)` : "no slot line");
  const doorId = (await byTestId("cradle-home-ground-door")) ? "cradle-home-ground-door" : "cradle-home-ground-door-fallback";
  const door = await byTestId(doorId);
  leg("S8: the ONE door stands uncovered, its text whole", !!door && !door.covered && (await doorTextFits(doorId)) === true,
    door ? `${doorId} covered=${door.covered} rect=${Math.round(door.left)},${Math.round(door.top)}→${Math.round(door.right)},${Math.round(door.bottom)}` : "door absent");
  await shot("s8-cradle-one-door");

  // The one door does the return's whole job — with ONE honest retry:
  // run 6's single tap was followed by a renderer wedge while the
  // ground scene loaded under triple-crew load. Tap; if the gateway
  // has not stood in 30 s, drive the door's own click (the same verb
  // path), then give the ground its full window.
  let groundHow = null;
  if (door) {
    if (!door.covered) { await T(door.x, door.y); } else { await clickTestId(doorId); }
    const quick = await waitFor(() => byTestId("ground-controls-open"), 30000, "ground gateway after tap");
    if (quick) groundHow = "first tap";
    else {
      await clickTestId(doorId);
      const slow = await waitFor(() => byTestId("ground-controls-open"), 240000, "ground gateway after door click");
      if (slow) groundHow = "door click (retry)";
    }
  }
  leg("S9: the Cradle door alone lands back on the ground (the return's job)", !!groundHow, groundHow ? `landed via ${groundHow}` : "ground never stood — see checkpoint (load)");
  await shot("s9-ground-again");
  if (groundHow) {
    const away = await stepAway();
    leg("S10: Step away closed the ground view", !!away);
    await sleep(2500);
  }

  // — FOREIGN STAND (the record restaged as a beachhead step-away
  // writes it; from here the legs are DOM-light until S16). —
  const { saves, game } = await readSave();
  const bh = (game?.beachheads ?? [])[0] ?? null;
  leg("S11: the save carries a beachhead to stand on", !!bh, bh ? `bh=${bh.id} "${bh.name}"` : "no beachheads in save");
  if (bh) {
    const nowMs = Date.now();
    game.presence = game.presence ?? {};
    game.presence.stand = { groundId: bh.id, groundLabel: bh.name, x: 10, z: 10, yaw: 0 };
    game.presence.standAt = nowMs - 688 * 60_000;
    game.presence.lastSeenAt = nowMs;
    game.presence.leftAt = null;
    await writeFile(SAVE_PATH, JSON.stringify(saves));
    const slotPill = await waitFor(() => byTestId("cradle-return-to-avatar"), 45000, "slot Return pill for the foreign stand");
    leg("S12: the Cradle slot stacks a Return pill for the foreign stand", !!slotPill, slotPill ? `text="${slotPill.text}" covered=${slotPill.covered}` : "pill absent — server may hold state in memory; see checkpoint");
    const slotLine2 = await byTestId("cradle-stand-line");
    leg("S13: the slot line names the foreign ground", !!slotLine2 && slotLine2.text.includes(bh.name), slotLine2 ? `line="${slotLine2.text}"` : "no slot line");
    const floaterBtn2 = await testIdPresent("return-to-avatar");
    leg("S14: the floating Return button STILL stands down (claimed by the slot)", !floaterBtn2);
    const homeDoor2 = await byTestId("cradle-home-ground-door") || await byTestId("cradle-home-ground-door-fallback");
    leg("S15: both slot doors uncovered, stacked not overlapping", !!slotPill && !!homeDoor2 && !slotPill.covered && !homeDoor2.covered && slotPill.bottom <= homeDoor2.top + 1,
      slotPill && homeDoor2 ? `pill=${Math.round(slotPill.top)}→${Math.round(slotPill.bottom)} door=${Math.round(homeDoor2.top)}→${Math.round(homeDoor2.bottom)}` : "missing");
    await shot("s15-cradle-foreign-stand");
    if (slotPill) {
      if (!slotPill.covered) { await T(slotPill.x, slotPill.y); } else { await clickTestId("cradle-return-to-avatar"); }
      const bhGround = await waitFor(() => byTestId("ground-controls-open"), 240000, "beachhead ground opens from the slot Return");
      leg("S16: the slot's Return lands on the beachhead's ground", !!bhGround, bhGround ? "ground stood" : "ground never stood in 240s — load; see checkpoint");
      await shot("s16-beachhead-ground");
      if (bhGround) {
        const away3 = await stepAway();
        leg("S17: stepped away — the stand is now genuinely the beachhead's", !!away3);
        await sleep(2500);
        const takeGround = await byTestId("beachhead-take-ground");
        const floaterBtn3 = await testIdPresent("return-to-avatar");
        leg("S18: on the beachhead page the floater stands down too — Take the ground is the return", !!takeGround && !floaterBtn3,
          `takeGround=${!!takeGround} floaterBtn=${floaterBtn3}`);
        await shot("s18-beachhead-page-claimed");
      }
    }
  }

  leg("S19: zero JS exceptions across the run", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
} catch (e) { leg("DRIVE ERROR (a road threw)", false, String((e && e.message) || e).slice(0, 200)); } finally {
  try { console.log(`[door] ${failures === 0 ? "ALL LEGS PASS" : failures + " LEG(S) FAILED"}`); } catch {}
  try {
    const { writeFile: wf } = await import("node:fs/promises");
    await wf(`${SHOTS}/results.json`, JSON.stringify({ failures, results, exceptions }, null, 2));
  } catch {}
  try { await browser.close(); } catch {}
  try { proc.kill("SIGKILL"); } catch {}
  serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL");
  process.exit(failures === 0 ? 0 : 1);
}
