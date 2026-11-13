import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap as libTap, sleep } from "./lib.mjs";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4753;
const LOCAL = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-answering-probe2";
await rm(PROFILE, { recursive: true, force: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "ignore", "ignore"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL}/play`); up = r.status < 500; } catch { await sleep(1000); } }
const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: 390, height: 844, dpr: 2 });
const T = async (x, y) => { await libTap(page, Math.round(x), Math.round(y)); };
await page.send("Page.navigate", { url: `${LOCAL}/` });
await sleep(3000);
for (let i = 0; i < 30; i++) {
  const cont = await evaluate(page, `(() => { const t = document.body.innerText || ''; if (!/Choose your language/i.test(t)) return 'gone'; const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return 'no-btn'; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => "err");
  if (cont === "gone") break;
  if (cont && cont !== "no-btn") { await T(cont.x, cont.y); await sleep(1500); break; }
  await sleep(800);
}
await evaluate(page, `(() => { try { window.sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); } catch {} })()`);
await page.send("Page.navigate", { url: `${LOCAL}/play` });
await sleep(4000);
for (let i = 0; i < 25; i++) {
  const skip = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /skip/i.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!skip) break;
  await T(skip.x, skip.y);
  await sleep(2000);
}
await sleep(20000);
const dump = await evaluate(page, `(() => ({
  testids: [...document.querySelectorAll('[data-testid]')].map(el => el.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 120),
  buttons: [...document.querySelectorAll('button')].filter(x => x.offsetParent).map(x => (x.textContent || '').trim().slice(0, 34)).filter(Boolean).slice(0, 60),
}))()`).catch(() => null);
console.log(JSON.stringify(dump, null, 1));
process.exit(0);
