// JUDGE DUMP — leg (c) diagnosis (Nov 8 2026, finisher)
// Reopens drive C's profile (account OvlC950563, session may persist)
// and dumps what the Debrief judge can see: localStorage (tutorial
// device record + activity stamp) and the standing testids, before
// and after staging the idle stamp. Read-only diagnosis; no journey.
import { spawn, execFileSync } from "node:child_process";
import { launchChrome, CDP, attachPage, evaluate, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4781);
const BIND = process.env.FLOW_BIND_IP || "127.0.0.61";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-overlayq-c";

const HEAD = execFileSync("git", ["rev-parse", "HEAD"], { cwd: SITE_DIR, encoding: "utf8" }).trim();
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[dump] server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json().catch(() => null);
console.log(`[dump] health serverBuild=${health?.serverBuild} HEAD=${HEAD.slice(0, 7)}`);
if (!health || !HEAD.startsWith(String(health.serverBuild))) { console.error("[dump] ABORT build mismatch"); serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(4); }

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");

const DUMP = `(() => {
  const ls = {};
  for (let i = 0; i < window.localStorage.length; i++) { const k = window.localStorage.key(i); ls[k] = String(window.localStorage.getItem(k)).slice(0, 600); }
  const q = (id) => !!document.querySelector('[data-testid="' + id + '"]');
  const all = document.body.innerText;
  let snap = null;
  try { const cr = JSON.parse(window.localStorage.getItem('dse.completionRecord.v1') || 'null');
    if (cr && cr.state) snap = { savedAt: cr.savedAt, daily: cr.state.daily ?? null, debrief: cr.state.debrief ?? null, race: cr.state.race ?? null };
  } catch (e) { snap = 'parse-threw'; }
  return { ls, snap, debriefWindow: q('debrief-window'), debriefDoor: q('debrief-door'),
    tutRecord: window.localStorage.getItem('unbound-tutorial-progress'),
    dutyPrompt: /ONE DUTY REMAINS/.test(all), meetFloat: q('adjutant-meet'),
    walkCard: (() => { const c = document.querySelector('[data-testid="walkthrough-card"]'); return c ? c.getAttribute('data-walk-place') : null; })(),
    bodyHead: all.slice(0, 200).replace(/\\n/g, ' | ') };
})()`;

await page.send("Page.navigate", { url: `${BASE}/manifest.webmanifest` });
await sleep(2000);
const onManifest = await evaluate(page, `(() => ({ href: location.href, origin: location.origin }))()`).catch((e) => String(e));
console.log("[dump] manifest page:", JSON.stringify(onManifest));
const w = await evaluate(page, `(() => {
  const KEY = 'unbound-tutorial-progress';
  let p = { v: 1, acts: {}, offerDismissed: false, coach: [], places: [] };
  try { const raw = window.localStorage.getItem(KEY); if (raw) p = { ...p, ...JSON.parse(raw) }; } catch {}
  p.acts = { ...(p.acts || {}), battle: { status: 'complete', lessons: ['vectors','tap-move','entries','cover','targeting','modes','commitment','free-rein','the-clock','the-wide-picture'] } };
  try { window.localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { return 'WRITE-THREW ' + e; }
  return window.localStorage.getItem(KEY);
})()`).catch((e) => String(e));
console.log("[dump] staged on manifest:", String(w).slice(0, 220));
// NETWORK CAPTURE: reload and keep every response body that mentions
// the debrief — the server's own record + daily dayKey, ground truth
// for the judge's dayMatches input.
const bodies = [];
await page.send("Network.enable", {}).catch(() => {});
const reqUrls = new Map();
browser.on((msg) => {
  try {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Network.responseReceived") reqUrls.set(msg.params.requestId, msg.params.response.url);
    if (msg.method === "Network.loadingFinished") {
      page.send("Network.getResponseBody", { requestId: msg.params.requestId }).then((b) => {
        const text = b.base64Encoded ? Buffer.from(b.body, "base64").toString("utf8") : b.body;
        if (text && (text.includes("dayKey") || text.includes("debrief"))) bodies.push({ url: reqUrls.get(msg.params.requestId) || "?", text });
      }).catch(() => {});
    }
  } catch {}
});
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(12000);
for (const b of bodies.slice(0, 6)) {
  if (!b.url.includes("2167") && b.text.length > 200000) continue; // skip JS bundles
  const dates = [...b.text.matchAll(/2026-\d{1,2}-\d{1,2}/g)].map((m) => `${m[0]}@${m.index}`);
  const di = b.text.indexOf('"debrief"');
  console.log(`[dump] NET ${String(b.url).slice(-40)} len=${b.text.length} dates=[${dates.join(", ")}] debriefValCtx: ${di >= 0 ? b.text.slice(di, di + 400) : "—"}`);
}
console.log("[dump] T+12s:", JSON.stringify(await evaluate(page, DUMP), null, 1).slice(0, 2400));
await evaluate(page, `(() => { try { window.localStorage.setItem('deepspace_last_activity', String(Date.now() - 31 * 60000)); } catch {} return true; })()`).catch(() => null);
await sleep(25000);
console.log("[dump] T+25s after idle-stage:", JSON.stringify(await evaluate(page, DUMP), null, 1).slice(0, 2400));
process.exit(0);
