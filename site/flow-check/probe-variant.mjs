// PROBE — does ?collage=<n> pin the landing variant? Serves the built
// dist on a scratch port, drives a fresh profile, reports data-variant
// + location.search for n=2, n=3, and a bare load (rotation step 1).
import { spawn } from "node:child_process";
import { launchChrome, CDP, attachPage, evaluate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4577;
const BASE = `http://127.0.0.1:${PORT}`;
const PROFILE = "/home/hatch/workspace/.flow-profile-variant-probe";

const server = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"] });
server.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 30 && !up; i++) {
  try { const r = await fetch(`${BASE}/api/health`); up = r.ok; } catch { await sleep(1000); }
}
if (!up) throw new Error("dist server never came up");

const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { server.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});

async function probe(path) {
  await page.send("Page.navigate", { url: `${BASE}${path}` });
  await sleep(3000);
  const gate = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  if (gate) { await tap(page, gate.x, gate.y); await sleep(2500); }
  const v = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-collage"]'); return el ? el.getAttribute('data-variant') : null; })()`);
  const search = await evaluate(page, `location.search`);
  const hero = await evaluate(page, `(() => { const i = document.querySelector('[data-testid="landing-hero"] img'); return i ? i.getAttribute('src') : null; })()`);
  console.log(`PROBE ${path} -> variant=${v} search="${search}" hero=${hero}`);
}

await probe("/?collage=2");
console.log("PIN EXPR:", await evaluate(page, `new URLSearchParams(location.search).get('collage')`));
console.log("COUNTER:", await evaluate(page, `(() => { try { return localStorage.getItem('unbound.collageSeen'); } catch (e) { return 'THREW: ' + e.message; } })()`));
await sleep(6000);
console.log("AFTER 6s variant:", await evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-collage"]'); return el ? el.getAttribute('data-variant') : null; })()`));
await probe("/?collage=3");
await probe("/?collage=1");
await probe("/");
await probe("/");
process.exit(0);
