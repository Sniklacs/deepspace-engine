// starmap-drive.mjs — MERGE TRAIN proof drive: the star map entry
// after THE STARMAP STRIKE (owner's word, Nov 8 2026: full device
// DPR, the 1.5 cap struck). Watches for the Oct 13 crash class
// (renderer death at entry under a full-size buffer): a fresh
// visitor lands, the StarMap stands, we hold, ping the page, read
// the canvas backing store (must be CSS × full DPR), and pick a
// world. If the crash class returns: engineer it, report it —
// never re-cap.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, screenshot, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4799;
const BIND = "127.0.0.79";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const OUT = "../../goals/deepspace-engine-game-code/files/merge-train-2026-11-08/starmap";
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-starmap";
const W = 412, H = 915, DSF = 2.625;

mkdir(OUT, { recursive: true }).catch(() => {});
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({ password_manager: { enabled: false }, profile: { password_manager_leak_detection: false }, credentials_enable_service: false, autofill: { enabled: false } }));
try { (await import("node:fs")).rmSync(`${SITE_DIR}dist`, { recursive: true, force: true }); } catch {}
const { execFileSync } = await import("node:child_process");
console.log("[starmap] building the current tree…");
execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit" });
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR, encoding: "utf8" }).trim();
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_BIND_IP: BIND } });
let serverLog = "";
serverProc.stdout.on("data", (d) => { serverLog += d; });
serverProc.stderr.on("data", (d) => { serverLog += d; });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server never came up", serverLog.slice(-500)); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND, FLOW_CDP_PORT: "9779" } });
await sleep(3000);
const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json();
console.log(`[starmap] shell /api/health serverBuild=${health.serverBuild} · HEAD=${HEAD}`);
if (health.serverBuild !== HEAD) { console.error("STAMP MISMATCH — refusing to judge"); process.exit(3); }
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST, cdpPort: 9779, bindIp: BIND });
const cleanup = () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} };
process.on("exit", cleanup);
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: W, height: H, dpr: DSF });
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify({ lang: "en", chosen: true, prologueAutoplay: true }))}); } catch (e) {}` }).catch(() => {});

const results = [];
const step = async (id, name, fn) => {
  try { const note = await fn(); results.push({ id, name, status: "PASS", note }); console.log(`PASS   ${id.padEnd(4)} ${name} — ${note}`); }
  catch (e) { results.push({ id, name, status: "FAIL", note: e.message }); console.log(`FAIL   ${id.padEnd(4)} ${name} — ${e.message}`); }
};
const fail = (m) => { throw new Error(m); };

await step("M0", "fresh visitor lands on / — Tap to enter, then Skip intro raises the StarMap", async () => {
  const { tap } = await import("./lib.mjs");
  const tapByText = async (re) => {
    const pt = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && ${re}.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (pt) { await tap(page, pt.x, pt.y); return true; }
    return false;
  };
  await page.send("Page.navigate", { url: `${BASE}/` });
  let entered = false;
  for (let i = 0; i < 22 && !entered; i++) { entered = await tapByText("/tap to enter/i"); if (!entered) await sleep(2000); }
  if (!entered) {
    await screenshot(page, `${OUT}/m0-fail.png`).catch(() => {});
    const txt = await evaluate(page, `document.body.innerText.slice(0, 300)`).catch(() => "?");
    return fail(`the landing's Tap to enter never stood in 45 s — the page reads: ${String(txt).replace(/\s+/g, " ").slice(0, 200)}`);
  }
  await sleep(4000);
  for (let i = 0; i < 10; i++) {
    if (await tapByText("/skip intro/i")) { await sleep(2500); return "entered + intro skipped by its own buttons"; }
    await sleep(1500);
  }
  return "entered; no skip stood (the sequence may fade to the map on its own)";
});

await step("M1", "the StarMap stands (canvas up, worlds offered)", async () => {
  let found = null;
  for (let i = 0; i < 30 && !found; i++) {
    await sleep(2000);
    found = await evaluate(page, `(() => {
      const cs = [...document.querySelectorAll('canvas')];
      const big = cs.map(c => ({ w: c.width, h: c.height, cw: Math.round(c.getBoundingClientRect().width), ch: Math.round(c.getBoundingClientRect().height) })).find(c => c.cw > 300 && c.ch > 400);
      const text = document.body.innerText || "";
      return big ? { big, worlds: /Ashen Wastes|Shattered Academies|world/i.test(text) } : null;
    })()`).catch(() => null);
  }
  if (!found) return fail("no large canvas stood within 60 s");
  await screenshot(page, `${OUT}/m1-starmap.png`).catch(() => {});
  return `canvas backing ${found.big.w}x${found.big.h} over CSS ${found.big.cw}x${found.big.ch}; world text ${found.worlds ? "present" : "absent"}`;
});

await step("M2", "the buffer is FULL device DPR (the strike holds — no cap anywhere)", async () => {
  const m = await evaluate(page, `(() => {
    const cs = [...document.querySelectorAll('canvas')];
    const big = cs.map(c => ({ w: c.width, cw: c.getBoundingClientRect().width })).find(c => c.cw > 300);
    return big ? { ratio: big.w / big.cw, dpr: window.devicePixelRatio } : null;
  })()`).catch(() => null);
  if (!m) return fail("canvas gone");
  if (Math.abs(m.ratio - m.dpr) > 0.06) return fail(`backing/CSS ratio ${m.ratio.toFixed(3)} vs devicePixelRatio ${m.dpr} — a cap lives somewhere`);
  return `ratio ${m.ratio.toFixed(3)} == DPR ${m.dpr}`;
});

await step("M3", "HOLD 30 s at the map — the Oct 13 crash class stays dead (page alive throughout)", async () => {
  for (let i = 0; i < 6; i++) {
    await sleep(5000);
    const alive = await evaluate(page, `1 + 1`).catch(() => null);
    if (alive !== 2) return fail(`page stopped answering at ~${(i + 1) * 5} s (crash class?)`);
    const t = await evaluate(page, `document.title`).catch(() => "?");
    if (/aw, snap|crash/i.test(String(t))) return fail("crash title");
  }
  await screenshot(page, `${OUT}/m3-hold.png`).catch(() => {});
  return "6/6 pings answered over 30 s";
});

await step("M4", "pick the world — entry proceeds without a crash", async () => {
  // The worlds are canvas-drawn; the pick is a tap on the world's
  // disc. Tap the canvas centre-ish where the home world rides,
  // then watch for the landing/auth surface to stand.
  const box = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.getBoundingClientRect().width > 300); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
  if (!box) return fail("no canvas");
  const { tap } = await import("./lib.mjs");
  await tap(page, box.x + box.w / 2, box.y + box.h / 2).catch(() => {});
  await sleep(4000);
  const alive = await evaluate(page, `1 + 1`).catch(() => null);
  if (alive !== 2) return fail("page died after the pick tap");
  await screenshot(page, `${OUT}/m4-picked.png`).catch(() => {});
  const text = await evaluate(page, `document.body.innerText.slice(0, 200)`).catch(() => "");
  return `page alive after pick; surface now reads: ${String(text).replace(/\s+/g, " ").slice(0, 120)}`;
});

const passed = results.filter((r) => r.status === "PASS").length;
console.log(`\n[starmap] ${passed}/${results.length} PASS · stamp=${HEAD}`);
const { writeFile: wf } = await import("node:fs/promises");
await wf(`${OUT}/verdicts-starmap.json`, JSON.stringify({ stamp: HEAD, at: new Date().toISOString(), results }, null, 2)).catch(() => {});
cleanup();
process.exit(passed === results.length ? 0 : 1);
