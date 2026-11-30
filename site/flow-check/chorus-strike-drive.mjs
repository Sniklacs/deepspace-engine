// chorus-strike-drive.mjs — CHORUS STRIKES Stage 1 glass proof
// (Nov 23 2026). PHONE frame 412×915, touch-class viewport, mouse
// clicks through the rig's CDP input (the standing rig discipline).
//
//   STRIKE_MODE=watched (STRIKE_STAGE=3): pressure files a strike →
//     the klaxon sounds with the full picture → RALLY THE DEFENSE →
//     touchdown stands ONE battle → JOIN → the scene stands → the
//     save fast-forwards through the real advance() → the report
//     stands in the mail. Ground truth read from the save at each
//     step (chorus-strike-dump.mjs).
//   STRIKE_MODE=blind (STRIKE_STAGE=0): the strike fell due before
//     the player ever logged in; the save fast-forwards first →
//     login meets NO klaxon, ever → the battle report stands in the
//     mail. Blind is blind, and the war outlived the scene.
//
// Own loopback 127.0.0.173 · CDP 9807 · dist port 4883. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const MODE = process.env.STRIKE_MODE ?? "watched";
const UNAME = process.env.STRIKE_USER ?? (MODE === "blind" ? "strikevet0" : "strikevet");
process.env.FLOW_CDP_PORT = "9807";
process.env.FLOW_BIND_IP = "127.0.0.173";
const { launchChrome, CDP, attachPage, evaluate, click } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-chorus-strike/", import.meta.url).pathname;
const PORT = 4883;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-chi.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-chorus-strike-${MODE}`;
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[cs] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[cs] NOTE  ${name} — NOT REACHED: ${detail}`);
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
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
  console.log(`[cs] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await click(page, x, y); } catch {} };
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${MODE}-${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[cs] shot ${p}`);
  return p;
}
function dump() {
  try {
    const out = execFileSync("bun", ["flow-check/chorus-strike-dump.mjs"], { cwd: SITE_DIR, env: { ...process.env, WORLD_ID: "watchers-beta", STRIKE_USER: UNAME } }).toString();
    return JSON.parse(out);
  } catch (e) {
    console.log(`[cs] dump failed: ${e.message}`);
    return null;
  }
}
function ff() {
  execFileSync("bun", ["flow-check/chorus-strike-ff.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "watchers-beta", STRIKE_USER: UNAME } });
}

// ---------- login (the proven road, from the chorus-report drive) ----------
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
  return inShell === true;
}

async function dismissCards(rounds = 6) {
  for (let i = 0; i < rounds; i++) {
    const hit = await evaluate(page, `(() => {
      const ids = ["adjutant-meet-skip-text", "adjutant-meet-skip", "adjutant-watch-good", "adjutant-appoint-later", "door-prologue-skip", "officer-suggestion-wave"];
      for (const id of ids) {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (el && el.offsetParent) { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id }; }
      }
      const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^(Not now|Later|Skip|I'm good)$/i.test(x.textContent.trim()));
      if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: b.textContent.trim() }; }
      return null;
    })()`).catch(() => null);
    if (!hit) return;
    console.log(`[cs] dismissing card via ${hit.id}`);
    await T(hit.x, hit.y);
    await sleep(1200);
  }
}

const klaxonUp = () => evaluate(page, `!!document.querySelector('[role="alert"]')`).catch(() => false);

// Open the mailbox and prove the strike's reports are what stands in
// it. Cards (the officer suggestion above all) can cover the door —
// dismiss before every attempt, and retry once.
async function openMailbox() {
  for (let attempt = 0; attempt < 2; attempt++) {
    await dismissCards(4);
    // The button rides the shell Ribbon, which scrolls sideways — an
    // un-scrolled rect can sit outside the viewport and the tap lands
    // on whatever stands there instead (run 3's silent miss).
    const btn = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="mailbox-button"]'); if (!el || !el.offsetParent) return null; el.scrollIntoView({ block: 'nearest', inline: 'center' }); const r = el.getBoundingClientRect(); if (r.width === 0 || r.x < 0 || r.x > innerWidth || r.y < 0 || r.y > innerHeight) return null; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!btn) return false;
    await T(btn.x, btn.y);
    await sleep(2500);
    const t = await bodyText().catch(() => "");
    if (/Battle report|broke through/i.test(t)) return true;
  }
  return false;
}

// Tap a shell door by its testid, with the same scroll + viewport
// discipline — text hunts match hidden namesakes earlier in the DOM
// (the Battles window hunt tapped a hidden "Battles" for two runs).
async function tapTestid(testid) {
  // NB: no offsetParent test — the shell FABs are position:fixed, and
  // Chrome reports offsetParent null for fixed elements; a rects
  // check is the honest visibility test here (run 4's silent miss).
  const btn = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el || el.getClientRects().length === 0) return null; el.scrollIntoView({ block: 'nearest', inline: 'center' }); const r = el.getBoundingClientRect(); if (r.width === 0 || r.x < 0 || r.x > innerWidth || r.y < 0 || r.y > innerHeight) return null; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!btn) return false;
  await T(btn.x, btn.y);
  return true;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
execFileSync("bun", ["flow-check/chorus-strike-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "watchers-beta", STRIKE_MODE: MODE, STRIKE_USER: UNAME } });
const seed = JSON.parse(await readFile(`${SHOTS}seed-${UNAME}.json`, "utf-8"));
if (MODE === "blind") ff(); // the whole strike happens before this player ever logs in
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[cs] building the current tree (bun x vite build, watchers env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[cs] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await page.send("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 2, mobile: true, screenWidth: 412, screenHeight: 915 }).catch(() => {});
await page.send("Emulation.setTouchEmulationEnabled", { enabled: true }).catch(() => {});

const loggedIn = await loginAs(UNAME);
check("login reaches the shell", loggedIn);
if (!loggedIn) { console.log(JSON.stringify(results, null, 2)); process.exit(1); }
await dismissCards();

if (MODE === "watched") {
  // ---- the klaxon (stage 3: identity + counts, stage-gated) ----
  const klaxon = await waitFor(async () => (await klaxonUp()) ? true : null, 90000, "raid klaxon");
  check("satellite klaxon sounds for the strike", !!klaxon);
  if (klaxon) {
    const t = await bodyText();
    check("klaxon names the Chorus at full intel (stage 3)", /The Chorus/i.test(t));
    check("klaxon shows the strike's troop count (stage 3)", /100/.test(t), "force snapshot at filing: 100 troops");
    await shot("klaxon");
    // ---- RESPOND: the standing door, no second door ----
    const respond = await findBtn(/RALLY THE DEFENSE/i);
    check("RESPOND stands on the klaxon (RALLY THE DEFENSE)", !!respond);
    if (respond) {
      await T(respond.x, respond.y);
      await sleep(3000);
      check("klaxon clears on respond", !(await klaxonUp()));
      await shot("responded");
      const d = dump();
      check("one defense rally called, keyed to the strike", !!d && d.defenseRallies.length === 1 && d.defenseRallies[0].state === "open", d ? JSON.stringify(d.defenseRallies) : "dump failed");
      check("no battle yet — the rally did not launch a phantom", !!d && d.battleCount === 0, d ? `battles=${d.battleCount}` : "");
    } else {
      note("respond flow", "no RALLY THE DEFENSE button found");
    }
  } else {
    note("klaxon legs", "klaxon never rose");
  }

  // ---- fast-forward: jump the save to 2 min past touchdown (the
  // rally musters inside the jump; battle duration is floored at
  // 5 min, so the battle stands open for JOIN). The jump is sized
  // off the SEED's landsAt — a fixed real-time jump races the
  // session's own length and can land short of the fuse, stranding
  // the save clock ahead of real time (run 2's stall). ----
  process.env.STRIKE_FF_MS = String(Math.max(60_000, seed.landsAt + 120_000 - Date.now()));
  ff();
  await page.send("Page.reload", { ignoreCache: true }).catch(() => null);
  await sleep(6000);
  await dismissCards();

  // ---- touchdown: ONE battle stands ----
  const landed = await waitFor(async () => {
    const d = dump();
    return d && d.strike && d.strike.battleId ? d : null;
  }, 420000, "strike touchdown (battle in the save)");
  check("touchdown stands the strike battle", !!landed, landed ? `battle=${landed.strike.battleId}` : "");
  if (landed) {
    check("exactly one battle exists", landed.battleCount === 1, `battles=${landed.battleCount}`);
    check("the garrison stands as the battle's initial segment", !!landed.battle && landed.battle.segments.some((s) => s.kind === "initial"), landed.battle ? JSON.stringify(landed.battle.segments.map((s) => s.kind)) : "");
    check("the battle is the Chorus at this colony's gates", !!landed.battle && landed.battle.attacker === `chorus-site-${seed.originZoneId}` && landed.battle.defender === UNAME, landed.battle ? `${landed.battle.attacker} → ${landed.battle.defender}` : "");
    // ---- JOIN through the standing battle door ----
    await dismissCards(6);
    const fabTapped = await tapTestid("battles-fab");
    if (fabTapped) await sleep(2500);
    await dismissCards(4);
    const windowOpen = await waitFor(async () => (await evaluate(page, `!!document.querySelector('[data-testid="battles-window-body"]')`).catch(() => false)) ? true : null, 30000, "battles window body");
    check("the Battles window opens on the strike battle", !!windowOpen, `fab tapped: ${fabTapped}`);
    const joinBtn = windowOpen ? await waitFor(async () => await findBtn(/Join the fight|JOIN|Enter battle/i), 60000, "JOIN door on the battle") : null;
    if (joinBtn) {
      await T(joinBtn.x, joinBtn.y);
      await sleep(4000);
      const t = await bodyText();
      check("JOIN opens the battle scene", /BATTLE CLOCK|Chorus|ENEMY/i.test(t));
      await shot("joined-battle");
    } else {
      note("JOIN leg", "no JOIN control found on the Battles tab");
      await shot("battles-tab-no-join");
    }
    // ---- resolution: fast-forward through the real advance (16 h
    // past touchdown — beyond the 8 h battle-duration ceiling) ----
    process.env.STRIKE_FF_MS = String(Math.max(60_000, seed.landsAt + 57_600_000 - Date.now()));
    ff();
    await page.send("Page.reload", { ignoreCache: true }).catch(() => null);
    await sleep(6000);
    await dismissCards();
    const d2 = dump();
    check("the strike settled exactly once", !!d2 && d2.strike && d2.strike.status === "settled", d2?.strike ? d2.strike.status : "");
    check("still exactly one battle (no phantom, ever)", !!d2 && d2.battleCount === 1, d2 ? `battles=${d2.battleCount}` : "");
    // Loot truth is the strike RECORD: the live balance accrues
    // fractionally every second, so seed-equality is the wrong
    // invariant on glass (the unit legs pin the exact fraction).
    // Embers never move in this fixture — exact. The supplies take
    // must sit inside a 2% accrual band of the quarter.
    const taken = d2?.strike?.lootTaken ?? {};
    check("the Chorus win drew its capped loot (25% of stores)", !!d2 && taken.embers === Math.floor(seed.embers * 0.25) && Math.abs((taken.supplies ?? 0) - seed.supplies * 0.25) <= seed.supplies * 0.02, d2 ? `taken supplies=${taken.supplies} embers=${taken.embers}; balances ${seed.supplies}→${d2.supplies}, ${seed.embers}→${d2.embers}` : "");
    // The fixture's war band is the owner alone — nobody pledges, so
    // the empty rally is released at touchdown, never launched: the
    // truth to pin on glass is that it closed without ever becoming
    // a battle of its own (pledge-side resolution is unit-pinned).
    check("the defense rally closed without ever launching its own battle", !!d2 && d2.defenseRallies.length === 1 && d2.defenseRallies[0].state !== "open" && (d2.defenseRallies[0].battleId === null || d2.defenseRallies[0].battleId === d2.strike.battleId), d2 ? JSON.stringify(d2.defenseRallies) : "");
    check("the after-action report filed for the battle", !!d2 && d2.aarForBattle === 1, d2 ? `aar=${d2.aarForBattle}` : "");
    check("the battle report stands in the mail (Bulge face)", !!d2 && d2.battleMails.some((m) => m.hasReport), d2 ? JSON.stringify(d2.battleMails.map((m) => m.subject)) : "");
    check("the loot mail names what was taken", !!d2 && d2.battleMails.some((m) => /broke through/i.test(m.subject)), d2 ? JSON.stringify(d2.battleMails.map((m) => m.subject)) : "");
    // ---- the report on glass: open the mailbox ----
    const mailOpen = await openMailbox();
    check("mailbox opens on the strike's reports", mailOpen, mailOpen ? "" : "mailbox never showed the reports after two attempts");
    await shot("mail-reports");
  }
} else {
  // ---- blind: the strike already happened; the sky never spoke ----
  await sleep(5000);
  check("blind node: NO klaxon ever sounds", !(await klaxonUp()));
  await shot("blind-quiet-camp");
  const d = dump();
  check("the strike landed and settled while away", !!d && d.strike && d.strike.status === "settled", d?.strike ? d.strike.status : "no strike in save");
  check("one battle, fought on AUTO", !!d && d.battleCount === 1 && !!d.battle && d.battle.status === "resolved", d ? `battles=${d.battleCount}` : "");
  check("no alarm record stands", !!d && d.raidAlarm === null);
  check("the report filed to the mail while away", !!d && d.battleMails.some((m) => m.hasReport), d ? JSON.stringify(d.battleMails.map((m) => m.subject)) : "");
  check("casualties billed the real roster while away", !!d && typeof d.rosterHeads === "number" && d.rosterHeads < 1300, d ? `roster 1300→${d.rosterHeads}` : "");
  const mailOpen = await openMailbox();
  check("the report stands in the mail on glass", mailOpen, mailOpen ? "" : "mailbox never showed the report after two attempts");
  await shot("blind-mail-report");
}

console.log(`[cs] DONE mode=${MODE} head=${HEAD}`);
console.log(JSON.stringify(results, null, 2));
process.exit(0);
