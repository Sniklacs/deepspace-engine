// production-bench-probe — isolate why the bench didn't stand in
// drive runs 1-2: nav tap? research gate? render? Screenshots +
// DOM reads at each step. Boot reuses the run-2 dist (no rebuild).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9805";
process.env.FLOW_BIND_IP = "127.0.0.175";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-production/", import.meta.url).pathname;
const PORT = 4891;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-production-probe";
const PW = "test1234";
let page;
const bodyText = () => evaluate(page, `document.body.innerText`);
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(900);
  }
  console.log(`[pb] waitFor TIMEOUT: ${label}`);
  return null;
}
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
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(`${SHOTS}/probe-${String(shotIdx).padStart(2, "0")}-${name}.png`, Buffer.from(s.data, "base64")).catch(() => {});
}

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({ password_manager: { enabled: false }, profile: { password_manager_leak_detection: false }, credentials_enable_service: false, autofill: { enabled: false } }));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
execFileSync("bun", ["flow-check/production-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[pb] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.175" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 360, height: 820, dpr: 2, mobile: true });
const exceptions = [];
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 240);
    if (/the-unbound-draconians\.vercel\.app/.test(text)) return;
    exceptions.push(text);
    console.log(`[pb] LIVE-EXC: ${text}`);
  }
});

// login (the drive's proven helper, condensed)
await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
await waitFor(async () => {
  const t = await bodyText().catch(() => "");
  return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
}, 240000, "app ready");
if (/Tap to enter/i.test(await bodyText())) {
  const door = await findBtn(/Tap to enter/i);
  if (door) { await T(door.x, door.y); await sleep(2500); }
}
for (let i = 0; i < 8; i++) {
  const t = await bodyText();
  if (/Return to the Cradle/i.test(t)) break;
  const tab = await findBtn("Log In", true).catch(() => null);
  if (tab) await T(tab.x, tab.y);
  await sleep(1500);
}
for (let i = 0; i < 6; i++) {
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, "prodvet");
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(500);
  const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === "prodvet" && !!p && p.value.length >= 4; })()`).catch(() => false);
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
if (submit) await T(submit.x, submit.y);
const inShell = await waitFor(async () => {
  const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
  if (skip) { await T(skip.x, skip.y); await sleep(1500); }
  return (await findBtn("World", true).catch(() => null)) ? true : null;
}, 120000, "shell after login");
console.log(`[pb] inShell=${!!inShell}`);
for (let i = 0; i < 12; i++) {
  const has = await testIdPresent("door-prologue-skip").catch(() => false);
  if (!has) break;
  const a = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="door-prologue-skip"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (a) await T(a.x, a.y);
  await sleep(1200);
}
await shot("shell");
const navInfo = await evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="nav-armory"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { present: true, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], text: (el.textContent || '').trim().slice(0, 40), coveredBy: top ? (top.getAttribute('data-testid') || top.tagName) : null, same: top === el || el.contains(top) };
})()`).catch(() => null);
console.log(`[pb] nav-armory: ${JSON.stringify(navInfo)}`);
if (navInfo?.present) {
  await evaluate(page, `document.querySelector('[data-testid="nav-armory"]').click()`).catch(() => {});
  await sleep(3500);
}
await shot("armory-after-click");
const probe = await evaluate(page, `(() => ({
  prodbench: !!document.querySelector('[data-testid="prodbench"]'),
  packbench: !!document.querySelector('[data-testid="packbench"]'),
  locked: /hasn't been opened/.test(document.body.innerText),
  armoryTitle: /The Armory/.test(document.body.innerText),
  textHead: document.body.innerText.slice(0, 600),
}))()`).catch(() => null);
console.log(`[pb] probe: ${JSON.stringify(probe, null, 1)}`);
console.log(`[pb] exceptions=${exceptions.length}`);
process.exit(0);
