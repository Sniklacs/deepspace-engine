// Diagnostic probe for the answering-net drive: where does the
// door → console → mic chain break in the harness?
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4752;
const LOCAL = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-answering-probe";
await rm(PROFILE, { recursive: true, force: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL}/play`); up = r.status < 500; } catch { await sleep(1000); } }
console.log("server up:", up);
const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: 390, height: 844, dpr: 2 });
const T = async (x, y) => { await libTap(page, Math.round(x), Math.round(y)); };

const STUB = `(() => {
  window.__srStubbed = true;
  class StubSR {
    constructor() {
      this.lang = ""; this.interimResults = false; this.continuous = false; this.maxAlternatives = 0;
      this.onresult = null; this.onerror = null; this.onend = null;
      this.started = false; this.stopped = false;
      window.__sr = this;
    }
    start() { this.started = true; }
    stop() { this.stopped = true; const cb = this.onend; if (cb) setTimeout(() => cb(), 0); }
  }
  window.SpeechRecognition = StubSR;
  window.webkitSpeechRecognition = StubSR;
  if (navigator.permissions && navigator.permissions.query) {
    const orig = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (q) => (q && q.name === "microphone")
      ? Promise.resolve({ state: "granted", addEventListener() {}, removeEventListener() {} })
      : orig(q).catch(() => ({ state: "prompt", addEventListener() {}, removeEventListener() {} }));
  }
})();`;
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: STUB });

await page.send("Page.navigate", { url: `${LOCAL}/` });
await sleep(3000);
for (let i = 0; i < 30; i++) {
  const cont = await evaluate(page, `(() => { const t = document.body.innerText || ''; if (!/Choose your language/i.test(t)) return 'gone'; const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return 'no-btn'; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => "err");
  if (cont === "gone") break;
  if (cont && cont !== "no-btn") { await T(cont.x, cont.y); await sleep(1500); break; }
  await sleep(800);
}
console.log("stubbed on landing:", await evaluate(page, `!!window.__srStubbed`).catch(() => "?"));
await evaluate(page, `(() => { try { window.sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); } catch {} })()`);
await page.send("Page.navigate", { url: `${LOCAL}/play` });
await sleep(4000);
console.log("stubbed on /play:", await evaluate(page, `!!window.__srStubbed`).catch(() => "?"));
for (let i = 0; i < 25; i++) {
  const skip = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /skip/i.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!skip) break;
  await T(skip.x, skip.y);
  console.log("prologue skipped");
  await sleep(2000);
}
for (let i = 0; i < 40; i++) {
  const state = await evaluate(page, `(() => ({
    greeting: !!document.querySelector('[data-testid="comms-adjutant-face"]'),
    console: !!document.querySelector('[data-testid="voice-console"]'),
    mic: !!document.querySelector('[data-testid="voice-mic"]'),
    text: (document.body.innerText || '').slice(0, 160).replace(/\\n/g, ' | '),
  }))()`).catch(() => null);
  console.log(`t+${i * 3}s`, JSON.stringify(state));
  if (state && state.mic) break;
  await sleep(3000);
}
// In-page click (not coordinates) to rule out covering windows.
const clicked = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="voice-mic"]'); if (!b) return false; b.click(); return true; })()`).catch(() => false);
console.log("mic in-page click:", clicked);
await sleep(2500);
console.log("sr after click:", await evaluate(page, `(() => window.__sr ? { started: window.__sr.started, lang: window.__sr.lang, continuous: window.__sr.continuous, maxAlternatives: window.__sr.maxAlternatives } : null)()`).catch(() => "err"));
console.log("mic note text:", await evaluate(page, `(() => document.querySelector('[data-testid="voice-console"]')?.textContent?.slice(0, 300) || '')()`).catch(() => ""));
process.exit(0);
