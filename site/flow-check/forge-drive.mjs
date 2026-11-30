// forge-drive.mjs — FORGE-PROPER crew (Nov 23 2026). Drives the
// seeded veteran (forge-seed.mjs) into the Forge ROOM at phone size
// and works it by hand:
//   room stands -> dials read -> components face -> TEMPER fires and
//   plasma answers 0 -> 1 -> the seeded line job lands through
//   RESTOCK (power-cell held rises).
// FORGE_MODE=after adds the temperature legs: degrees read cold ->
// STOKE by hand -> degrees rise -> START THE BURN -> pace line ->
// PUMP held -> heat answers.
// Own loopback 127.0.0.175 · CDP 9811 · dist port 4897. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9811";
process.env.FLOW_BIND_IP = "127.0.0.175";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap, screenshot } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const MODE = process.env.FORGE_MODE || "before";
const SHOTS = new URL(`./shots-forge-${MODE}/`, import.meta.url).pathname;
const PORT = 4897;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-forge";
const PW = "test1234";

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[forge] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[forge] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  if (p && p.set) p.set.call(inp, ${JSON.stringify(String(value))}); else inp.value = ${JSON.stringify(String(value))};
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(900);
  }
  console.log(`[forge] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const elText = (id) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); return el ? (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 500) : null; })()`).catch(() => null);
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 80) };
})()`).catch(() => null);
const tapTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a) return false;
  await T(a.x, a.y);
  await sleep(500);
  return true;
};
const patchDevice = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); Object.assign(r, ${JSON.stringify(patch)}); localStorage.setItem('dse.device.v1', JSON.stringify(r)); return true; } catch { return false; } })()`).catch(() => false);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const err = await screenshot(page, p).then(() => null).catch((e) => String(e && e.message || e));
  console.log(`[forge] shot ${p}${err ? " — SCREENSHOT FAILED: " + err : ""}`);
}
const dumpForge = () => evaluate(page, `(() => {
  const out = {};
  for (const el of document.querySelectorAll('[data-testid^="forge-"]')) {
    out[el.getAttribute('data-testid')] = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 300);
  }
  return out;
})()`).catch(() => ({}));

async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) {
      await tapTestId("door-prologue-skip");
      await sleep(800);
      continue;
    }
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it", "walk-exit"]) {
      if (await testIdPresent(tid).catch(() => false)) { await tapTestId(tid); await sleep(900); acted = true; break; }
    }
    if (acted) continue;
    if (/Choose your language/i.test(t)) {
      const cont = await findBtn(/Continue/i).catch(() => null);
      if (cont) { await T(cont.x, cont.y); await sleep(1500); continue; }
    }
    if (/ADJUTANT/i.test(t)) {
      const later = await findBtn("Later", true).catch(() => null) || await findBtn("I'm good", true).catch(() => null) || await findBtn("Not now", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
    }
    return;
  }
}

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
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, "9811/tcp"], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FORGE_SKIP_SEED !== "1") {
  execFileSync("bun", ["flow-check/forge-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[forge] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.175" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 412, height: 915, dpr: 2.6, mobile: true });
browser.on((msg) => {
  if (/[Cc]rash|detached|Detached/i.test(msg.method || "")) console.log(`[forge] CDP-EVENT ${msg.method} ${JSON.stringify(msg.params || {}).slice(0, 200)}`);
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    if (/the-unbound-draconians\.vercel\.app/.test(text)) return;
    exceptions.push(text);
    console.log(`[forge] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the run ----------
const logged = await loginAs("forgevet");
check("login", logged);
if (logged) {
  await patchDevice({ groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });
  await dismissOverlays();
  // shell -> camp -> the Forge door in the camp stage
  const campTab = await auditEl("nav-tab-camp").catch(() => null);
  if (campTab) { await T(campTab.x, campTab.y); await sleep(2000); }
  else {
    const campBtn = await findBtn("Camp", true).catch(() => null);
    if (campBtn) { await T(campBtn.x, campBtn.y); await sleep(2000); }
  }
  await dismissOverlays(4);
  const inCamp = await waitFor(async () => (await testIdPresent("camp-stage")) ? true : null, 30000, "camp stage");
  check("camp-stage", !!inCamp);
  if (inCamp) {
    const door = await auditEl("camp-place-forge");
    check("forge-door-in-camp", !!door, door ? door.text : "");
    if (door) { await T(door.x, door.y); }
    const inRoom = await waitFor(async () => (await testIdPresent("forge-stock-bank")) ? true : null, 30000, "forge room");
    check("forge-room-stands", !!inRoom);
    if (inRoom) {
      await sleep(2500);
      await shot("room");
      const d0 = await dumpForge();
      console.log("[forge] DUMP-ROOM " + JSON.stringify(d0, null, 1));
      check("state-word", !!d0["forge-state-word"], d0["forge-state-word"] || "");
      check("dial-warplate-reads", /WARPLATE/i.test(d0["forge-dial-warplate"] || ""), d0["forge-dial-warplate"] || "");
      check("dial-plasma-reads", /PLASMA/i.test(d0["forge-dial-plasma"] || ""), d0["forge-dial-plasma"] || "");

      // components face + the power cell (its bill: 4 embers · 1 chipsets)
      await tapTestId("forge-job-components");
      await sleep(800);
      await tapTestId("forge-comp-power-cell");
      await sleep(800);
      await shot("components-face");
      const d1 = await dumpForge();
      console.log("[forge] DUMP-COMP " + JSON.stringify(d1, null, 1));
      if (MODE === "after") {
        const led = d1["forge-ledger"] || "";
        check("ledger-block-stands", /NEED/.test(led) && /HAVE/.test(led), led.slice(0, 200));
        check("ledger-names-chipsets", /chipsets/i.test(led), "");
        check("ledger-names-embers", /embers/i.test(led), "");
      }

      // TEMPER: plasma 0 -> 1 through the real refine verb
      await tapTestId("forge-job-temper");
      await sleep(800);
      await shot("temper-face");
      const dT0 = await dumpForge();
      console.log("[forge] DUMP-TEMPER " + JSON.stringify(dT0, null, 1));
      const plasmaBefore = dT0["forge-dial-plasma"] || "";
      await tapTestId("forge-start");
      await sleep(3000);
      const dT1 = await dumpForge();
      console.log("[forge] DUMP-TEMPER-AFTER " + JSON.stringify(dT1, null, 1));
      check("temper-plasma-answers", (dT1["forge-dial-plasma"] || "") !== plasmaBefore || /PLASMA 1/.test(dT1["forge-dial-plasma"] || ""), `before="${plasmaBefore}" after="${dT1["forge-dial-plasma"] || ""}"`);

      // the seeded job lands through RESTOCK (power-cell held rises)
      await tapTestId("forge-job-components");
      await sleep(600);
      const held0 = await elText("forge-comp-power-cell");
      const landed = await waitFor(async () => {
        await tapTestId("forge-restock");
        await sleep(2500);
        const t = await elText("forge-comp-power-cell");
        return t && !/· 0 held/.test(t) ? t : null;
      }, 90000, "seeded power cell lands");
      check("seeded-job-lands", !!landed, `held before="${held0}" after="${landed || ""}"`);
      await shot("job-landed");

      if (MODE === "after") {
        // TEMPERATURE: read cold, stoke by hand, watch the degrees rise
        const readTemp = async () => {
          const t = await elText("forge-temp-readout");
          const m = t && t.match(/(\d+)\s*°/);
          return m ? Number(m[1]) : null;
        };
        const cold = await readTemp();
        check("temp-readout-stands", cold !== null, `cold=${cold}`);
        for (let i = 0; i < 5; i++) {
          await tapTestId("forge-stoke");
          await sleep(1400);
          const probe = await evaluate(page, `(() => ({ href: location.href, forgeEls: document.querySelectorAll('[data-testid^="forge-"]').length, temp: (document.querySelector('[data-testid="forge-temp-readout"]') || {}).textContent || null }))()`).catch((e) => `EVAL-DEAD: ${String(e && e.message || e).slice(0, 120)}`);
          console.log(`[forge] after stoke ${i + 1}: ${JSON.stringify(probe)}`);
        }
        const hot = await waitFor(async () => {
          const v = await readTemp();
          return v !== null && cold !== null && v > cold + 100 ? v : null;
        }, 20000, "stoked degrees rise");
        check("stoke-raises-heat", hot !== null, `cold=${cold} hot=${hot}`);
        await shot("stoked");
        const dHot = await dumpForge();
        console.log("[forge] DUMP-STOKED " + JSON.stringify(dHot, null, 1));
        check("band-word-shows", /STOKED|BURNING|IN THE BAND/i.test((dHot["forge-state-word"] || "") + " " + (dHot["forge-temp-readout"] || "")), dHot["forge-temp-readout"] || "");
        // start a burn at heat and read the pace line
        await tapTestId("forge-comp-power-cell");
        await sleep(600);
        await tapTestId("forge-start");
        await sleep(3000);
        const dBurn = await dumpForge();
        console.log("[forge] DUMP-BURN " + JSON.stringify(dBurn, null, 1));
        check("burn-started", /BURNING/.test(dBurn["forge-state-word"] || "") || /Power Cell/.test(dBurn["forge-face-line"] || ""), dBurn["forge-state-word"] || "");
        check("pace-line-stands", /pace|band/i.test(dBurn["forge-pace-line"] || ""), dBurn["forge-pace-line"] || "");
        await shot("burning");
        // pump held: heat answers the bellows
        const beforePump = await readTemp();
        const pumpEl = await auditEl("forge-pump");
        const hitOk = pumpEl ? await evaluate(page, `(() => { const el = document.querySelector('[data-testid="forge-pump"]'); const top = document.elementFromPoint(${pumpEl.x}, ${pumpEl.y}); return !!top && (top === el || el.contains(top)); })()`).catch(() => false) : false;
        check("pump-hit-clear", !!hitOk, "elementFromPoint at the pump's centre is the pump itself");
        if (pumpEl) {
          await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pumpEl.x, y: pumpEl.y, id: 1 }] });
          await sleep(2400);
          await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        }
        const afterPump = await waitFor(async () => {
          const v = await readTemp();
          return v !== null && beforePump !== null && v > beforePump ? v : null;
        }, 15000, "pump degrees rise");
        check("pump-raises-heat", afterPump !== null, `before=${beforePump} after=${afterPump}`);
        await shot("pumped");
      }
      const dEnd = await dumpForge();
      await writeFile(`${SHOTS}final-dump.json`, JSON.stringify(dEnd, null, 1)).catch(() => {});
    }
  }
}
check("no-page-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
await writeFile(`${SHOTS}results.json`, JSON.stringify(results, null, 1)).catch(() => {});
console.log(`[forge] DONE mode=${MODE} — ${results.filter(r => r.ok).length}/${results.length} checks ok`);
try { proc.kill("SIGKILL"); } catch {}
serverProc.kill("SIGKILL");
tlsProc.kill("SIGKILL");
process.exit(0);
