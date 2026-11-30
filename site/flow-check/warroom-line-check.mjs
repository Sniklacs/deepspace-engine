// TARGETED CHECK — the owner's tactical-advance maxim on the War Room
// wall (owner, Nov 1 2026: "Put that in the war room"). The line joins
// THE PLAYBOOK board as the 25th maxim (data: game/war/off-the-wall.ts,
// id "tactical-advance"). This drive walks a fresh player the whole road
// — door battle → signup → founding → Arena → the War Room gate
// (Barracks muster) → War Room → Wall tab → Playbook board — and proves:
// 25 maxim lines render, the new chalk line stands among them, tapping
// it magnifies to its doctrine body like every sibling, and the
// magnifier closes by its own ✕ (Exit Law).
// Run: cd site && bun flow-check/warroom-line-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-warroom-line/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4533);
const CDP_PORT = process.env.FLOW_CDP_PORT || 9573;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const MAX_MODE = process.env.FLOW_MAX === "1" || !!process.env.FLOW_USER;
const PROFILE = process.env.FLOW_PROFILE || (MAX_MODE ? "/home/hatch/workspace/.flow-profile-warroom-max" : "/home/hatch/workspace/.flow-profile-warroom-line");
const W = 390, H = 844;
// FLOW_MAX=1: log in as the house maxed TEST account instead of founding
// a fresh one (no founding storm, War Room already ungated) — the wall
// proof is identical; only the road in differs. FLOW_USER/FLOW_PASS log
// in as any existing account instead (e.g. one an earlier run founded).
const PASSWORD = process.env.FLOW_PASS || (MAX_MODE ? "MaxTest!2026go" : "W4rRoom!Line25");
const ACCOUNT = process.env.FLOW_USER || (MAX_MODE ? "CommanderMax" : "WarRoomLine" + String(Date.now()).slice(-6));
// Build fingerprint: this tree's own hashed play chunk. Several crews
// drive this box at once and the TLS front on :443 is a singleton — a
// foreign front can end up serving a FOREIGN tree to this drive (it
// happened: run 7 walked the prologue crew's build). The gate below
// refuses to step until the page provably loaded THIS tree's chunk.
const PLAY_CHUNK = (await readdir(new URL("../dist/client/assets/", import.meta.url))).find((f) => /^play-.*\.js$/.test(f));

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${SHOTS}/line-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

const bodyText = () => evaluate(page, `document.body.innerText`).catch(() => "");
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60) };
})()`).catch(() => null);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`).catch(() => false);
const probe = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2),
    left: Math.round(r.x), top: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    text: (el.textContent || '').trim().slice(0, 60) };
})()`).catch(() => null);
const hitAt = (x, y) => evaluate(page, `(() => {
  const el = document.elementFromPoint(${x}, ${y});
  if (!el) return null;
  return { tag: el.tagName, testid: el.getAttribute('data-testid') || '',
    text: (el.textContent || '').trim().slice(0, 50) };
})()`).catch(() => null);
async function tapForReal(testid, scrollBlock = "center") {
  const before = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${testid}"]'); if (!e) return null; e.scrollIntoView({ block: '${scrollBlock}' }); return true; })()`);
  if (!before) return { ok: false, why: "element absent" };
  await sleep(700);
  const p = await probe(testid);
  if (!p) return { ok: false, why: "element vanished" };
  const hit = await hitAt(p.x, p.y);
  await tap(page, p.x, p.y);
  return { ok: true, probe: p, hit };
}
async function tapNav(testid) {
  const ok = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${testid}"]'); if (!e) return false; e.scrollIntoView({ block: 'nearest', inline: 'center' }); return true; })()`);
  if (!ok) return { ok: false, why: "slot absent" };
  await sleep(700);
  const p = await probe(testid);
  if (!p) return { ok: false, why: "slot vanished" };
  const hit = await hitAt(p.x, p.y);
  await tap(page, p.x, p.y);
  return { ok: true, probe: p, hit };
}

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${CDP_PORT}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[line] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[line] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[line] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: Number(process.env.FLOW_DPR || 2) });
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

// ---------- the road in: door battle → signup → founding ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(4000);
for (let i = 0; i < 24; i++) {
  const rs = await evaluate(page, `document.readyState`).catch(() => null);
  if (rs) { console.log(`[line] page answering (readyState=${rs}) after ~${i * 5}s of polling`); break; }
  if (i === 23) console.log("[line] WARNING: page never answered an evaluate in 120s — steps will record what they find");
  await sleep(5000);
}
await step("0", "build fingerprint — the page loaded THIS tree's chunk", async () => {
  if (!PLAY_CHUNK) return fail("no play-*.js in this tree's dist/client/assets (dist not built?)");
  for (let i = 0; i < 12; i++) {
    const names = await evaluate(page, `performance.getEntriesByType('resource').map(r => r.name)`).catch(() => []);
    if ((names || []).some((n) => String(n).includes(PLAY_CHUNK))) return pass(`page is running ${PLAY_CHUNK} — this tree`);
    if (i === 11) {
      const foreign = (names || []).map((n) => String(n).match(/play-[^/]*\.js/)?.[0]).find(Boolean);
      return fail(`the page loaded ${foreign || "no play chunk"} — a foreign front on :443 is serving another tree; aborting before stepping`);
    }
    await sleep(5000);
  }
});
if (MAX_MODE) await step("1", "road in — log in as an existing account (settled, no founding storm)", async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 420000) {
    if (await probe("bottom-nav")) {
      // settle: the renderer must answer twice, 5s apart, before we drive on
      await evaluate(page, `1`).catch(() => null);
      await sleep(5000);
      await evaluate(page, `1`);
      await screenshot(page, `${SHOTS}/shell-max.png`);
      return pass(`in the game shell as ${ACCOUNT}; renderer answering steadily`);
    }
    const t = await bodyText().catch(() => "");
    if (await probe("battle-scene-close")) {
      const r = await tapForReal("battle-scene-close");
      if (!r.ok) { const adv = await findBtn(/Got it|Continue|Begin|Deploy/i); if (adv) await tap(page, adv.x, adv.y); }
      await sleep(2500);
      continue;
    }
    if (/Choose your language/i.test(t)) {
      const en = await findBtn(/English/i);
      if (en) { await tap(page, en.x, en.y); await sleep(600); }
      const cont = await findBtn(/Continue/i);
      if (cont) { await tap(page, cont.x, cont.y); await sleep(2500); }
      continue;
    }
    if (await evaluate(page, `!!document.querySelector('input[type="password"]')`).catch(() => false)) {
      // the card opens in Sign Up mode ("Found a Colony") — flip the tab
      if (/Found a Colony/i.test(t)) {
        const tab = await findBtn("Log In", true);
        if (!tab) return fail("auth card in signup mode but offers no Log In tab");
        await tap(page, tab.x, tab.y);
        await sleep(1200);
        const t2 = await bodyText();
        if (!/Return to the Cradle/i.test(t2)) return fail("tapped the Log In tab; the card did not switch to login mode");
      }
      let stuck = false;
      for (let a = 0; a < 6 && !stuck; a++) {
        await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
        await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
        await sleep(700);
        stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
      }
      if (!stuck) return fail("login inputs never stuck");
      // tab and submit both read "Log In" — the submit is the LAST one
      const submit = await evaluate(page, `(() => {
        const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In');
        if (!bs.length) return null;
        const b = bs[bs.length - 1];
        b.scrollIntoView({ block: 'nearest', inline: 'center' });
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`).catch(() => null);
      if (!submit) return fail("no Log In submit with the form filled");
      await tap(page, submit.x, submit.y);
      await sleep(5000);
      // fail fast on the server's own refusal instead of retrying a
      // login that can never succeed (observed Nov 1: the live TEST
      // backend answered "No colony with that name" for CommanderMax
      // from this harness — the account is not there to log into).
      const after = await bodyText();
      const refusal = after.match(/No colony with that name|Wrong password|Sign up first/i);
      if (refusal && !(await probe("bottom-nav"))) return fail(`the backend refused the log in: "${refusal[0]}"`);
      continue;
    }
    await sleep(1500);
  }
  return fail(`${ACCOUNT} log in never reached the shell in 7 min`);
});
if (!MAX_MODE) await step("1", "road in — door battle closed by its own door, account created, Cradle founded", async () => {
  const t0 = Date.now();
  let phase = "";
  while (Date.now() - t0 < 720000) {
    if (await probe("bottom-nav")) return pass(`in the game shell as ${ACCOUNT} (phases: ${phase})`);
    const t = await bodyText().catch(() => "");
    // the door battle stands before the account — leave by its own close
    if (await probe("battle-scene-close")) {
      phase += "battle→";
      const r = await tapForReal("battle-scene-close");
      if (!r.ok) {
        // a lesson card may stand over the close — advance it like a player
        const adv = await findBtn(/Got it|Continue|Begin|Deploy/i);
        if (adv) { await tap(page, adv.x, adv.y); }
      }
      await sleep(2500);
      continue;
    }
    if (/Choose your language/i.test(t)) {
      phase += "lang→";
      const en = await findBtn(/English/i);
      if (en) { await tap(page, en.x, en.y); await sleep(600); }
      const cont = await findBtn(/Continue/i);
      if (cont) { await tap(page, cont.x, cont.y); await sleep(2500); }
      continue;
    }
    if (/Create an account|Create Account|Sign Up|Log In/i.test(t) && await evaluate(page, `!!document.querySelector('input[type="password"]')`).catch(() => false)) {
      phase += "auth→";
      // sign-in mode? flip to the Sign Up tab first
      const tab = await findBtn("Sign Up", true).catch(() => null);
      const submit = await findBtn(/Create Account/i).catch(() => null);
      if (!submit && tab) { await tap(page, tab.x, tab.y); await sleep(900); }
      let stuck = false;
      for (let a = 0; a < 6 && !stuck; a++) {
        await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
        await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
        await sleep(700);
        stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
      }
      if (!stuck) return fail("signup inputs never stuck (hydration kept resetting them)");
      const b = await findBtn(/Create Account/i);
      if (!b) return fail("no Create Account button with the form filled");
      await tap(page, b.x, b.y);
      await sleep(5000);
      continue;
    }
    if (await evaluate(page, `(() => { const c = document.querySelector('canvas'); return !!(c && c.__planets && c.__planets.size); })()`).catch(() => false)) {
      phase += "starmap→";
      const pts = await evaluate(page, `(() => {
        const c = document.querySelector('canvas');
        const r = c.getBoundingClientRect();
        const dpr = c.width / r.width;
        return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr }));
      })()`);
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      if (pick) { await tap(page, pick.x, pick.y); await sleep(2500); }
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(2500); }
      continue;
    }
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      phase += "founding→";
      for (let i = 0; i < 5; i++) {
        const got = await findBtn("Got it", true).catch(() => null);
        if (!got) break;
        await tap(page, got.x, got.y);
        await sleep(900);
      }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "WarRoomLine Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (!b) return fail("no Found The Cradle button");
      await tap(page, b.x, b.y);
      await sleep(4000);
      continue;
    }
    await sleep(1500);
  }
  return fail(`road in never reached the shell in 12 min (phases: ${phase})`);
});

// ---------- shell walls a player answers ----------
await step("2", "the Daily Debrief, answered by its own 'No debrief' control", async () => {
  let b = await probe("debrief-none");
  if (!b) return pass("no debrief window up");
  let gone = false;
  for (let i = 0; i < 8 && !gone; i++) {
    b = await probe("debrief-none");
    if (!b) { gone = true; break; }
    await tap(page, b.x, b.y);
    await sleep(3500);
    gone = !(await probe("debrief-none"));
  }
  return gone ? pass("debrief dismissed and stayed down") : fail("debrief would not stay dismissed");
});
await step("3", "the first-visit walkthrough card, closed by its own ✕", async () => {
  const up = await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card-float"]')`);
  if (!up) return pass("no walkthrough card up");
  const x = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="walkthrough-card-float"]');
    const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!x) return fail("walkthrough card up but offers no ✕");
  await tap(page, x.x, x.y);
  await sleep(1200);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="walkthrough-card-float"]')`);
  return gone ? pass("walkthrough closed") : fail("walkthrough ✕ did not close it");
});

// ---------- Arena → the War Room door (gate → muster → door) ----------
await step("4", "Arena nav slot", async () => {
  let r;
  try {
    r = await tapNav("nav-arena");
  } catch (err) {
    // a wedged renderer (seen under heavy machine load right after the
    // founding storm) gets one honest reload — a player would reopen the
    // game too — then the step is retried on the fresh page.
    if (!/CDP timeout/.test(String(err.message || err))) throw err;
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
    await sleep(8000);
    for (let i = 0; i < 20 && !(await probe("bottom-nav").catch(() => null)); i++) await sleep(1500);
    r = await tapNav("nav-arena");
  }
  if (!r.ok) return fail(`nav-arena: ${r.why}`);
  await sleep(3500);
  const t = await bodyText();
  if (!/Proving ground|The Arena/i.test(t)) return fail(`arena markers absent after nav tap: ${t.slice(0, 100).replace(/\n/g, " ")}`);
  return pass("arena surface open");
});
await step("5", "the War Room door — gate honoured via Barracks muster if it stands", async () => {
  if (!(await probe("arena-war-room"))) return fail("no arena-war-room door on the Arena surface");
  const r = await tapForReal("arena-war-room");
  await sleep(2500);
  if (await probe("war-room")) return pass("War Room opened on the first tap (no gate stood)");
  const gate = await probe("arena-war-room-gate");
  if (!gate) return fail(`door tap produced neither the room nor its gate (hit: ${r.hit ? r.hit.tag + " '" + r.hit.text + "'" : "null"})`);
  const go = await probe("arena-war-room-go-barracks");
  if (!go) return fail("gate stands but offers no Go to the Barracks");
  await tap(page, go.x, go.y);
  await sleep(3500);
  const types = await evaluate(page, `[...document.querySelectorAll('[data-testid^="muster-"]')].map(b => b.getAttribute('data-testid').slice(7))`);
  if (!types.length) return fail("no muster buttons in the Barracks");
  const type = types[0];
  const set = await evaluate(page, `(() => {
    const inp = document.querySelector('#muster-count-${type}');
    if (!inp) return false;
    inp.scrollIntoView({ block: 'center' });
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, '1');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!set) return fail(`no muster count input for ${type}`);
  await sleep(400);
  const mb = await probe(`muster-${type}`);
  if (!mb) return fail(`muster-${type} button vanished`);
  await tap(page, mb.x, mb.y);
  await sleep(2500);
  // back to the Arena and work the door until the muster lands
  await tapNav("nav-arena").catch(() => null);
  await sleep(2500);
  const t0 = Date.now();
  let opened = false;
  while (Date.now() - t0 < 240000 && !opened) {
    const rr = await tapForReal("arena-war-room");
    if (!rr.ok) return fail(`door vanished while waiting out the muster: ${rr.why}`);
    await sleep(2500);
    opened = !!(await probe("war-room"));
    if (!opened) await sleep(15000);
  }
  if (!opened) return fail("240s after mustering, the War Room still will not open");
  return pass(`mustered 1 ${type}; War Room OPEN`);
});

// ---------- the Wall ----------
await step("6", "the room's tour card, dismissed by its own ✕ if it stands over the room", async () => {
  const up = await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card-float"]')`).catch(() => false);
  if (!up) return pass("no tour card over the room");
  const x = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="walkthrough-card-float"]');
    const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!x) return fail("tour card up but no ✕ found");
  await tap(page, x.x, x.y);
  await sleep(1200);
  return pass("tour card dismissed");
});
await step("7", "Wall tab — carved wall renders above the boards", async () => {
  const tabAt = () => evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="warroom-tab-Wall"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), left: Math.round(r.left), right: Math.round(r.right) };
  })()`).catch(() => null);
  let tabP = await tabAt();
  if (!tabP) return fail("no warroom-tab-Wall button");
  // hit-test first (the finger's truth), then tap; if the tab sits
  // off-edge in the scrolling tab bar, swipe the bar and tap again —
  // the same two tries a player has (run 7 failed here on the raw tap).
  let hit = await hitAt(tabP.x, tabP.y);
  await tap(page, tabP.x, tabP.y);
  await sleep(2000);
  let sel = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="war-room"]'); const s = el ? el.querySelector('[role="tab"][aria-selected="true"]') : null; return s ? s.textContent.trim() : null; })()`).catch(() => null);
  if (!sel || !/wall/i.test(sel)) {
    const bar = await evaluate(page, `(() => { const l = document.querySelector('[data-testid="war-room"] [role="tablist"]'); if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; })()`).catch(() => null);
    if (bar) {
      const { drag } = await import("./lib.mjs");
      await drag(page, bar.x + bar.w * 0.8, bar.y, bar.x + bar.w * 0.2, bar.y);
      await sleep(800);
      tabP = await tabAt();
      if (tabP) { hit = await hitAt(tabP.x, tabP.y); await tap(page, tabP.x, tabP.y); await sleep(2000); }
      sel = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="war-room"]'); const s = el ? el.querySelector('[role="tab"][aria-selected="true"]') : null; return s ? s.textContent.trim() : null; })()`).catch(() => null);
    }
  }
  if (!sel || !/wall/i.test(sel)) return fail(`Wall tab would not select (selected="${sel}"; tab x ${tabP.left}–${tabP.right}; centre hit: ${hit ? hit.tag + " '" + hit.text + "'" : "null"})`);
  const carved = await evaluate(page, `(() => {
    const w = document.querySelector('[data-testid="carved-wall"]');
    const sayings = [...document.querySelectorAll('[data-testid^="carved-saying-"]')].map(e => (e.textContent || '').trim());
    return { present: !!w, n: sayings.length };
  })()`);
  if (!carved.present) return fail("Wall selected but the carved wall is not rendered");
  if (carved.n !== 3) return fail(`carved wall renders ${carved.n} sayings, expected exactly 3 (untouched)`);
  return pass("Wall selected; carved wall intact (3 sayings, unchanged)");
});
// ---------- the Playbook board: the new line, present + magnified ----------
let lineOk = false;
await step("8", "Playbook board — 25 maxims render; the tactical-advance line stands among them", async () => {
  const b = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="wall-board-playbook"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!b) return fail("no wall-board-playbook flipper on the Wall");
  await sleep(600);
  await tap(page, b.x, b.y);
  await sleep(2000);
  const sel = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="wall-board-playbook"]'); return el ? el.getAttribute('aria-selected') : null; })()`);
  if (sel !== "true") return fail(`Playbook flipper tap did not select the board (aria-selected=${sel})`);
  const found = await evaluate(page, `(() => {
    const room = document.querySelector('[data-testid="war-room"]');
    if (!room) return { els: 0, line: false };
    const line = room.querySelector('[data-testid="wall-maxim-tactical-advance"]');
    return { els: room.querySelectorAll('[data-testid^="wall-maxim-"]').length,
      line: !!line, lineText: line ? (line.textContent || '').trim() : "" };
  })()`);
  if (found.els !== 25) return fail(`Playbook renders ${found.els} maxim lines, expected 25`);
  if (!found.line) return fail("wall-maxim-tactical-advance is NOT on the board");
  if (!/guts and the glory/.test(found.lineText)) return fail(`the line renders but without his phrase: "${found.lineText}"`);
  // bring the line itself into the frame and shoot the board
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="wall-maxim-tactical-advance"]'); if (el) el.scrollIntoView({ block: 'center' }); })()`);
  await sleep(900);
  await screenshot(page, `${SHOTS}/wall-playbook-line.png`);
  lineOk = true;
  return pass(`25/25 maxims; the new line reads: "${found.lineText}" — frame: shots-warroom-line/wall-playbook-line.png`);
});
await step("9", "tap the line — it magnifies to its doctrine body, like every sibling", async () => {
  if (!lineOk) return fail("the line never stood on the board (see step 8)");
  const r = await tapForReal("wall-maxim-tactical-advance");
  if (!r.ok) return fail(`the line would not tap: ${r.why}`);
  await sleep(1500);
  const mag = await evaluate(page, `(() => {
    const m = document.querySelector('[data-testid="wall-magnifier"]');
    if (!m) return null;
    return (m.innerText || '').replace(/\n/g, ' ').trim();
  })()`);
  if (!mag) return fail("tapped the line; no wall-magnifier opened");
  if (!/guts and the glory/.test(mag)) return fail(`magnifier opened without the line: "${mag.slice(0, 120)}"`);
  if (!/THE TACTICAL ADVANCE/.test(mag)) return fail(`magnifier opened without its doctrine body: "${mag.slice(0, 120)}"`);
  await screenshot(page, `${SHOTS}/wall-magnified.png`);
  return pass(`magnified: "${mag.slice(0, 150)}…" — frame: shots-warroom-line/wall-magnified.png`);
});
await step("10", "the magnifier closes by its own ✕ (Exit Law)", async () => {
  const c = await probe("wall-magnifier-close");
  if (!c) return fail("magnifier has no close control");
  await tap(page, c.x, c.y);
  await sleep(1000);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="wall-magnifier"]')`);
  return gone ? pass("magnifier closed, back on the board") : fail("magnifier ✕ did not close it");
});

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[line] ${results.length - fails}/${results.length} steps PASS · exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`[line] exception: ${e}`);
process.exit(fails ? 1 : 0);
