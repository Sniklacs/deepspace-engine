// overview-commit-probe — isolate ONE tap on the Commit Supplies
// button: where is it, what is topmost at its center, what does one
// real touch tap do. Born of drive runs 4–5: six taps launched
// nothing and the player ended up on the Home Ground.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9894";
process.env.FLOW_BIND_IP = "127.0.0.174";
const { launchChrome, CDP, attachPage, evaluate, tap, emulate } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-overview-commit/", import.meta.url).pathname;
const PORT = 4894;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-overview-probe";
const PW = "test1234";
const { loadAccountSaves } = await import(`${SITE_DIR}src/game/store.ts`);
const readGame = async () => {
  const saves = await loadAccountSaves("ovrerun");
  return saves?.games?.[saves.activeGameId];
};

let page;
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
  console.log(`[probe] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
async function shot(name) {
  const p = `${SHOTS}probe-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[probe] shot ${p}`);
}
const skipIntro = async () => {
  for (let i = 0; i < 8; i++) {
    const t = await bodyText().catch(() => "");
    if (!/SKIP INTRO/i.test(t)) return true;
    const b = await findBtn(/Skip Intro/i).catch(() => null);
    if (b) { await T(b.x, b.y); }
    await sleep(1200);
  }
  return true;
};
async function dismissOverlays(rounds = 10) {
  for (let i = 0; i < rounds; i++) {
    const x = await evaluate(page, `(() => {
      const cands = [];
      const meet = document.querySelector('[data-testid="adjutant-meet"]');
      if (meet) cands.push(...meet.querySelectorAll('button, [role="button"], a'));
      cands.push(...[...document.querySelectorAll('button, [role="button"]')].filter((el) => {
        if (!el.offsetParent || !/^\\s*(✕|×)\\s*$/.test(el.textContent || '')) return false;
        let n = el;
        for (let i = 0; i < 7 && n; i++) { n = n.parentElement; if (n && /You hold/.test(n.innerText || '') && /codices/i.test(n.innerText || '')) return true; }
        return false;
      }));
      cands.push(...[...document.querySelectorAll('button')].filter((el) => el.offsetParent && /I'm good/.test(el.textContent || '')));
      const el = cands.find((c) => c.offsetParent) || cands[0];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: (el.textContent || '').trim().slice(0, 20) };
    })()`).catch(() => null);
    if (x) { console.log(`[probe] dismiss: ${x.label}`); await T(x.x, x.y); await sleep(1100); continue; }
    const words = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find((el) => el.offsetParent && ['Got it', 'Not now', 'Later'].includes((el.textContent || '').trim()));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: b.textContent.trim() };
    })()`).catch(() => null);
    if (words) { console.log(`[probe] dismiss: ${words.label}`); await T(words.x, words.y); await sleep(1100); continue; }
    return;
  }
}
const shellUp = async () => {
  const t = await bodyText().catch(() => "");
  return /Great Hall/.test(t) && /Colony business|Step onto the home ground/.test(t) && !/Found a Colony/.test(t);
};
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ready = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
  }, 240000, "app ready");
  if (!ready) return false;
  if (await shellUp()) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); }
    if (await shellUp()) return true;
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
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  const inShell = await waitFor(async () => (await shellUp()) ? true : null, 120000, "shell after login");
  return inShell === true;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({ password_manager: { enabled: false }, profile: { password_manager_leak_detection: false }, credentials_enable_service: false, autofill: { enabled: false } }));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
try { execFileSync("pkill", ["-f", ".flow-profile-overview-probe"], { stdio: "ignore" }); } catch {}
await sleep(800);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[probe] dist server never came up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.174" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2000);
execFileSync("bun", ["flow-check/overview-commit-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world", SEED_VARIANT: "nodue" } });
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 412, height: 915, dpr: 2, mobile: true });

const logged = await loginAs("ovrerun");
console.log(`[probe] login=${logged}`);
await skipIntro();
await dismissOverlays(6);
// Open the hall via the pill's own click (the proven path).
await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /Colony business/i.test(x.textContent || '')); if (b) b.click(); return !!b; })()`);
const board = await waitFor(async () => (await testIdPresent("command-overview")) ? true : null, 30000, "board");
console.log(`[probe] board=${!!board}`);
await dismissOverlays(3);
await sleep(1500);

// ---- THE PROBE -----------------------------------------------------
const dump = await evaluate(page, `(() => {
  const els = [...document.querySelectorAll('[data-testid="co-commit-rr-landed"]')];
  return els.map((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return {
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      center: { x: Math.round(cx), y: Math.round(cy) },
      disabled: !!el.disabled,
      text: el.textContent.trim().slice(0, 40),
      topmost: top ? { tag: top.tagName, testid: top.getAttribute('data-testid'), text: (top.textContent || '').trim().slice(0, 40), same: top === el || el.contains(top) } : null,
    };
  });
})()`);
console.log(`[probe] commit elements: ${JSON.stringify(dump, null, 1)}`);
await shot("before-tap");
if (dump?.length) {
  const { x, y } = dump[0].center;
  console.log(`[probe] tapping once at ${x},${y}…`);
  await tap(page, x, y);
  await sleep(2500);
  const g = await readGame();
  console.log(`[probe] after tap 1: out=${g.expeditions.filter((e) => e.status === "out").length} supplies=${g.resources.supplies}`);
  console.log(`[probe] hall present=${await testIdPresent("cradle-hall")} board present=${await testIdPresent("command-overview")}`);
  console.log(`[probe] BODY: ${((await bodyText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 400)}`);
  await shot("after-tap1");
}
process.exit(0);
