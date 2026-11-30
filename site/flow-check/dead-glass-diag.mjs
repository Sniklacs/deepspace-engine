// dead-glass-diag — why did pass A's ground entry fail at 390×844?
// Same boot as dead-glass-drive (dist already built), then a verbose
// step-by-step entry: state dumps + screenshots at every stage.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9777";
process.env.FLOW_BIND_IP = "127.0.0.147";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = new URL("./shots-dead-glass/", import.meta.url).pathname;
const PORT = 4817;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-dead-glass-diag";
const PW = "test1234";

let page;
const bodyText = () => evaluate(page, `document.body.innerText`);
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const shot = async (name) => { try { await screenshot(page, `${OUT}/${name}.png`); console.log(`[diag] shot ${name}`); } catch {} };
const dump = async (label) => {
  const d = await evaluate(page, `(() => ({
    url: location.pathname,
    door: !!document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'),
    groundCanvas: [...document.querySelectorAll('canvas')].some(c => c.__ground),
    text: document.body.innerText.slice(0, 300).replace(/\\n/g, ' | '),
  }))()`).catch((e) => ({ error: String(e).slice(0, 120) }));
  console.log(`[diag] ${label}: ${JSON.stringify(d).slice(0, 420)}`);
};
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60) };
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

await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({ password_manager: { enabled: false }, credentials_enable_service: false, autofill: { enabled: false } }));
await mkdir(OUT, { recursive: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[diag] server never came up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.147" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2.625, mobile: true });

// login (door-fix sequence, verbose)
await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
await sleep(12000);
await dump("after first load");
let t = await bodyText();
if (/Tap to enter/i.test(t)) { const d = await findBtn(/Tap to enter/i); if (d) { await T(d.x, d.y); await sleep(2500); } }
if (/Choose your language/i.test(await bodyText())) {
  const en = await findBtn(/English/i); if (en) { await T(en.x, en.y); await sleep(600); }
  const cont = await findBtn(/Continue/i); if (cont) { await T(cont.x, cont.y); await sleep(2000); }
}
await dump("at auth card");
for (let i = 0; i < 8; i++) {
  t = await bodyText();
  if (/Return to the Cradle/i.test(t)) break;
  const tab = await findBtn("Log In", true).catch(() => null);
  if (tab) await T(tab.x, tab.y);
  await sleep(1500);
}
for (let i = 0; i < 6; i++) {
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, "retvet");
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(500);
  const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); return !!n && n.value === 'retvet'; })()`).catch(() => false);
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
console.log("[diag] submit:", JSON.stringify(submit));
if (submit) await T(submit.x, submit.y);
for (let i = 0; i < 10; i++) {
  await sleep(3000);
  const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
  if (skip) { console.log("[diag] tapping prologue skip"); await T(skip.x, skip.y); await sleep(1500); }
  await dump(`shell wait ${i}`);
  if (await findBtn("World", true).catch(() => null)) break;
}
await shot("diag-shell");
await dump("in shell");
// hunt the door WITHOUT dismissOverlays first
for (let i = 0; i < 8; i++) {
  const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), text: e.textContent.trim().slice(0, 50) }; })()`).catch(() => null);
  console.log(`[diag] door hunt ${i}:`, JSON.stringify(d));
  if (d) break;
  await sleep(4000);
}
await shot("diag-cradle");
// TAP THE DOOR — coverage first, then a real touch, then watch.
const doorAudit = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, topIsSelf: !!top && (top === e || e.contains(top)), top: top ? top.tagName + ' "' + (top.textContent || '').trim().slice(0, 40) + '"' : null }; })()`);
console.log("[diag] door audit:", JSON.stringify(doorAudit));
if (doorAudit) {
  await T(doorAudit.x, doorAudit.y);
  console.log("[diag] door tapped");
  for (let i = 0; i < 24; i++) {
    await sleep(5000);
    const st = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(c => c.__ground); const pose = c?.__ground?.pose; return { url: location.pathname, hasGround: !!c, pose: pose ? { x: +pose.x.toFixed(1), z: +pose.z.toFixed(1) } : null, text: document.body.innerText.slice(0, 140).replace(/\\n/g, ' | ') }; })()`).catch((e) => ({ error: String(e).slice(0, 100) }));
    console.log(`[diag] post-tap ${(i + 1) * 5}s:`, JSON.stringify(st).slice(0, 320));
    if (i === 1) await shot("diag-after-tap");
    if (st.pose) break;
  }
  await shot("diag-ground-end");
}
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
