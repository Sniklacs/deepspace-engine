// ============================================================================
// THE BARRACKS DRIVE — proof for the Cave build (Nov 23 2026):
// the 13-level flip + build troops in the room + the Bulge fix.
// Stands the REAL BarracksRoom up in a dev harness (fabricated state,
// the harness plays the server's settle on the game's own queue
// shape) and drives it at phone size, 412×915:
//   1. Warden stands at Runt — carve reads Runt stats.
//   2. Notch 11 → the SAME troop at Warmonger — different carved
//      stats, Aegis line, halo marks. (the flip proof pair)
//   3. Turn the band to Bulwark → opens at Elite, where his stand.
//   4. Tap the Bulge → THE DRILL stands (big pentagon, plain words);
//      kind + stage unchanged by the tap; back stone closes it.
//   5. Fire the muster stone → the real verb is called (25 Warden
//      T1), the queue trains in the room, and when it lands the
//      roster count in the carve moves 52 → 77.
// Run: cd site && bun flow-check/barracks-drive.mjs
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9561";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-barracks/", import.meta.url).pathname;
const PORT = 4725;
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "drive", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-barracks";
const W = 412, H = 915;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`[barracks] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
let page = null;
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: (el.textContent || '').trim().slice(0, 300) };
})()`);
const tapId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await libTap(page, el.x, el.y);
  await sleep(500);
  return true;
};
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  console.log(`[barracks] shot ${p}`);
  return p;
}
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(700);
  }
  console.log(`[barracks] waitFor TIMEOUT: ${label}`);
  return null;
}

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);

const vite = spawn("bun", ["x", "vite", "--port", String(PORT), "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
vite.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 45 && !up; i++) { try { const r = await fetch(`${BASE}/barracks-harness.html`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.log("[barracks] vite never came up"); process.exit(1); }

const launched = await launchChrome(PROFILE).catch((e) => { console.log("[barracks] chrome launch failed", e); return null; });
if (!launched) { vite.kill(); process.exit(1); }
const browser = await CDP.connect(launched.wsUrl);
page = await attachPage(browser, `${BASE}/barracks-harness.html`);
await emulate(page, { width: W, height: H, dpr: 2, mobile: true });
await sleep(2500);

const carve = async () => (await byTestId("cave-carve"))?.text ?? "";
const stageLine = async () => (await byTestId("cave-stage-carve"))?.text ?? "";

// ---- 1. the room stands; Warden at Runt ------------------------------
check("room stands (carve present)", !!(await waitFor(() => byTestId("cave-carve"), 30000, "carve")));
const t1 = await bodyText();
check("warden at Runt on open", (await stageLine()).includes("Runt"), await stageLine());
check("runt stats carved (speed ×1.00)", t1.includes("×1.00"));
check("notch rail stands (12 stones)", !!(await byTestId("cave-notch-11")) && !!(await byTestId("cave-notch-0")));
await shot("cave-warden-runt");

// ---- 2. flip to Warmonger ---------------------------------------------
await tapId("cave-notch-11");
const s2 = await stageLine();
check("flip lands on Warmonger", s2.includes("Warmonger"), s2);
const t2 = (await bodyText()).replace(/\s+/g, "");
check("warmonger stats differ (attack ×1.40, yours 12)", t2.includes("×1.40") && t2.includes("Yourshere12"));
check("aegis line carved at the top rung", t2.includes("ShieldofAegis"));
await shot("cave-warden-warmonger");

// ---- 3. turn the band: Bulwark opens at Elite --------------------------
await tapId("cave-claw-bulwark");
const s3 = await stageLine();
check("bulwark opens at Elite (his stand)", s3.includes("Elite"), s3);
await shot("cave-bulwark-elite");

// ---- 4. the Bulge: tap holds, drill stands, nothing advances -----------
await tapId("cave-claw-warden");
await tapId("cave-notch-0");
await shot("cave-bulge-wall");
await tapId("cave-bulge");
const drill = await byTestId("cave-bulge-drill");
check("bulge tap opens the drill read", !!drill, drill ? drill.text.slice(0, 80) : "");
const s4 = await stageLine();
check("drill tap advanced nothing (still Warden/Runt)", s4.includes("Runt"), s4);
check("drill words plain (Power/Range/Numbers/Speed/Rank lines)", !!drill && drill.text.includes("Power") && drill.text.includes("Numbers"));
await shot("bulge-drill-standing");
await tapId("cave-bulge-close");
check("back stone closes the drill", !(await byTestId("cave-bulge-drill")));

// ---- 5. build troops in the room ---------------------------------------
const ledger = (await byTestId("cave-muster-ledger"))?.text ?? "";
check("ledger carved NEED/HAVE/SHORT", ledger.includes("NEED — 100 supplies") && ledger.includes("HAVE — 5,000 supplies") && ledger.includes("SHORT — none"), ledger.replace(/\s+/g, " ").slice(0, 120));
const before = await carve();
check("warden at home = 52 before muster", before.includes("At home52"), before.replace(/\s+/g, " ").slice(0, 120));
await tapId("cave-muster-fire");
const calls = await evaluate(page, `window.__musterCalls`);
check("muster verb fired (warden, 25, T1)", Array.isArray(calls) && calls.length === 1 && calls[0].type === "warden" && calls[0].count === 25 && calls[0].tier === 1, JSON.stringify(calls));
check("queue trains in the room", !!(await byTestId("cave-muster-queue")));
await shot("muster-training");
const landed = await waitFor(async () => {
  const c = await carve();
  return c.includes("At home77") ? c : null;
}, 15000, "roster 52 -> 77");
check("roster count moved 52 → 77 when the muster landed", !!landed);
await shot("muster-landed");

const fails = results.filter((r) => !r.ok).length;
console.log(`[barracks] DONE — ${results.length - fails}/${results.length} checks passed`);
try { launched.proc.kill(); } catch {}
vite.kill();
process.exit(fails ? 1 : 0);
