// TARGETED DRIVE 2 (short) — the two proofs the long drive's
// late-session renderer wedge kept eating: N1's waypoint chain by
// the disc gesture, and F1's foreign free-placement deploy
// (Amendment #5). Rides the run-8 account (TurretCrew293849:
// Longeye/Graviton/Thunder standing on bk-bh-home-0, one chaingun
// pack in inventory, waypoint book empty).
// Run: FLOW_SKIP_BUILD=1 FLOW_BIND_IP=127.0.0.117 FLOW_CDP_PORT=9746 \
//   FLOW_PROFILE=/home/hatch/workspace/.flow-profile-turretdeploy7 \
//   node flow-check/turret-nav-drive2.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/hidden_files/turret-deploy-evidence/shots";
const PORT = 4617;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turretdeploy7";
const SAVE = `${SITE_DIR}data/saves/turretcrew293849.json`;

const results = [];
const record = (id, name, status, note = "") => { results.push({ id, name, status, note }); console.log(`${status.padEnd(6)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`); };
const pass = (note) => ({ status: "PASS", note });
const fail = (note) => ({ status: "FAIL", note });
async function step(id, name, fn) {
  try { const r = await fn(); record(id, name, r.status, r.note); }
  catch (e) { record(id, name, "FAIL", `threw: ${String(e?.message ?? e).slice(0, 200)}`); }
}

await mkdir(SHOTS, { recursive: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 800, height: 1280, dpr: 2 });
const exceptions = [];
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});

const ev = (js) => evaluate(page, js);
const testIdPresent = async (id) => !!(await ev(`!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const tapTestId = async (id) => {
  const pt = await ev(`(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!pt) return null;
  await tap(page, pt.x, pt.y).catch(() => {});
  return pt;
};
const waitTestId = async (id, ms = 60000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(1500); }
  return false;
};
const findBtn = (text) => ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || "").trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
const keyHold = async (key, code, ms) => {
  const VK = { KeyW: 87, ArrowLeft: 37, ArrowRight: 39 };
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
  await sleep(ms);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
};
const readSave = async () => JSON.parse(await readFile(SAVE, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const probeBoxes = () => ev(`(() => { const g = document.querySelector('[data-testid="ground-view"] canvas')?.__ground; if (!g) return null; return (g.scene?.boxes ?? []).map((b) => ({ id: b.id, cx: Math.round(b.cx * 10) / 10, cz: Math.round(b.cz * 10) / 10 })); })()`).catch(() => null);
const shot = (name) => screenshot(page, `${SHOTS}/${name}.png`);

const dismissMeet = async () => {
  if (!(await testIdPresent("adjutant-meet"))) return;
  await tapTestId("adjutant-meet-skip").catch(() => {});
  for (let i = 0; i < 8; i++) { if (!(await testIdPresent("adjutant-meet"))) return; await sleep(900); }
};
// The door prologue film (fixed inset-0 z-50) blocks on its begin
// button and covers every control until skipped — the skip reads
// "Skip intro" (sentence case), so exact-match "SKIP INTRO" never
// fires. Skip by testid.
const skipPrologue = async () => {
  for (let i = 0; i < 14; i++) {
    if (await testIdPresent("door-prologue-skip")) {
      await tapTestId("door-prologue-skip").catch(() => {});
      await sleep(1200);
      if (!(await testIdPresent("door-prologue"))) return true;
    }
    await sleep(1200);
  }
  return !(await testIdPresent("door-prologue"));
};
const dismissBanners = async () => {
  for (let i = 0; i < 3; i++) {
    const got = await findBtn("Got it");
    if (!got) return;
    await tap(page, got.x, got.y).catch(() => {});
    await sleep(700);
  }
};
const ensureRail = async () => {
  if ((await testIdPresent("ground-build-open")) || !(await testIdPresent("ground-controls-open"))) return;
  await tapTestId("ground-controls-open").catch(() => {});
  for (let i = 0; i < 8; i++) { if (await testIdPresent("ground-build-open")) return; await sleep(900); }
};
const leaveStandingBattle = async () => {
  for (let i = 0; i < 10; i++) {
    const leave = await findBtn("Leave lessons");
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await ev(`(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!closeBtn) return true;
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
  }
  return false;
};
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return true;
  const door = await ev(`(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!door) return false;
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 45000)) return true;
  await ev(`document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  return waitTestId("home-ground-page", 90000);
};

// ---------- S0: boot + entry ----------
await step("S0", "boot the standing account and stand on its home ground", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(12000);
  await skipPrologue();
  await leaveStandingBattle();
  await ev(`(() => { document.getElementById('nav-tab-troops')?.click(); })()`).catch(() => {});
  await sleep(1500);
  await ev(`(() => { document.getElementById('nav-tab-colony')?.click(); })()`).catch(() => {});
  await sleep(1500);
  let on = await openHomeGround();
  if (!on) {
    await page.send("Page.reload", {}).catch(() => {});
    await sleep(9000);
    await skipPrologue();
    await leaveStandingBattle();
    await ev(`(() => { document.getElementById('nav-tab-colony')?.click(); })()`).catch(() => {});
    await sleep(1500);
    on = await openHomeGround();
  }
  if (!on) return fail("home ground never opened");
  await sleep(6000);
  await dismissBanners();
  await dismissMeet();
  const boxes = await probeBoxes();
  const gp = (boxes ?? []).filter((b) => b.id.startsWith("gp-"));
  return pass(`on ground; standing gp boxes: ${JSON.stringify(gp.map((b) => b.id))}`);
});

// ---------- S1: the waypoint chain by the disc gesture ----------
await step("S1", "waypoint by the disc gesture: long-press → offer → Set → book → Nav rows → disc mark → triangle changes", async () => {
  await skipPrologue();
  const disc = await ev(`(() => { const e = document.querySelector('[data-testid="ground-radar-disc"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })()`).catch(() => null);
  if (!disc) return fail("no radar disc glass on the HUD");
  const clean = await ev(`(() => {
    const e = document.querySelector('[data-testid="ground-radar-disc"]');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const hits = [...e.querySelectorAll('[data-testid$="-hit"]')].map((h) => { const b = h.getBoundingClientRect(); return { id: h.getAttribute('data-testid'), x: b.x + b.width / 2, y: b.y + b.height / 2, hw: b.width / 2, hd: b.height / 2 }; });
    let best = null;
    for (const rho of [0.45, 0.6, 0.35, 0.75, 0.25]) {
      for (let a = 0; a < 12; a++) {
        const x = cx + Math.cos(a * Math.PI / 6) * rho * r.width / 2;
        const y = cy + Math.sin(a * Math.PI / 6) * rho * r.height / 2;
        let clear = Infinity, inside = false;
        for (const h of hits) {
          const d = Math.hypot(x - h.x, y - h.y);
          if (Math.abs(x - h.x) < h.hw && Math.abs(y - h.y) < h.hd) inside = true;
          clear = Math.min(clear, d);
        }
        if (!inside && (!best || clear > best.clear)) best = { x, y, rho, clear: Math.round(clear) };
      }
    }
    const stacks = [[0.45, 0], [0.45, Math.PI / 2], [0.6, Math.PI / 4]].map(([rho, a]) => {
      const x = cx + Math.cos(a) * rho * r.width / 2, y = cy + Math.sin(a) * rho * r.height / 2;
      return document.elementsFromPoint(x, y).slice(0, 3).map((t) => t.getAttribute('data-testid') || t.tagName).join(">");
    });
    return { ...(best ?? {}), rect: { w: Math.round(r.width), h: Math.round(r.height) }, hitCount: hits.length, stacks, found: !!best };
  })()`).catch(() => null);
  console.log("[S1] disc scan:", JSON.stringify(clean).slice(0, 500));
  if (!clean || !clean.found) return fail(`no clean glass point on the disc: ${JSON.stringify(clean).slice(0, 300)}`);
  const topEl = await ev(`(() => { const t = document.elementFromPoint(${clean.x}, ${clean.y}); return t ? (t.getAttribute('data-testid') || t.tagName) : "none"; })()`).catch(() => "?");
  const waitOffer = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await testIdPresent("ground-nav-offer")) return true; await sleep(500); } return false; };
  let offer = false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: clean.x, y: clean.y, id: 1 }] }).catch(() => {});
  await sleep(1150);
  offer = await waitOffer(2500);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
  let via = offer ? "touch" : null;
  if (!offer) {
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: clean.x, y: clean.y, button: "left", clickCount: 1 }).catch(() => {});
    await sleep(1150);
    offer = await waitOffer(2500);
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: clean.x, y: clean.y, button: "left", clickCount: 1 }).catch(() => {});
    if (offer) via = "mouse";
  }
  console.log(`[S1] press at rho=${clean.rho} on ${topEl}: offer via ${via ?? "NEITHER"}`);
  if (!offer) return fail(`the long-press never raised the offer (pressed ${topEl} at glass-rho ${clean.rho}, touch AND mouse) — the gesture door is convicted broken`);
  const setBtn = await tapTestId("ground-nav-offer-set");
  if (!setBtn) return fail("offer stood but Set could not be tapped");
  await sleep(3500);
  const saves = await readSave();
  const st = activeState(saves);
  const list = st.waypoints?.["bh-home"]?.list ?? [];
  if (!list.length) return fail("Set tapped but the save's waypoint book is still empty");
  const wp = list[list.length - 1];
  // Nav panel read (tap only if the window is down — it toggles).
  if (!(await testIdPresent("ground-nav-window"))) { await ensureRail(); await tapTestId("ground-nav-open"); }
  let navUp = false;
  for (let i = 0; i < 10 && !navUp; i++) { navUp = await testIdPresent("ground-nav-window"); if (!navUp) await sleep(1200); }
  if (!navUp) return fail(`book stands (${wp.id}) but the Nav window never stood`);
  const rows = await ev(`(() => [...document.querySelectorAll('[data-testid^="ground-nav-row-"]')].map((e) => e.getAttribute('data-testid')))()`).catch(() => []);
  const marks = await ev(`(() => [...document.querySelectorAll('[data-testid^="ground-radar-waypoint-"]')].map((e) => e.getAttribute('data-testid')))()`).catch(() => []);
  // Triangle: minimal mode, turn + walk must move it.
  await tapTestId("ground-nav-mode-minimal").catch(() => {});
  await sleep(1500);
  const triRead = () => ev(`(() => { const e = document.querySelector('[data-testid="ground-nav-triangle"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { text: e.textContent.trim(), x: Math.round(r.x) }; })()`).catch(() => null);
  const tri0 = await triRead();
  await keyHold("ArrowRight", "ArrowRight", 850);
  await sleep(600);
  const tri1 = await triRead();
  await keyHold("w", "KeyW", 2300);
  await sleep(600);
  const tri2 = await triRead();
  await shot("s1-nav-set");
  const distOf = (t) => { const m = /(\d[\d,.]*)\s*m/.exec(t?.text ?? ""); return m ? Number(m[1].replace(/,/g, "")) : null; };
  const turned = !!tri1 && !!tri0 && (tri1.x !== tri0.x || tri1.text !== tri0.text);
  const walked = !!tri2 && distOf(tri2) !== distOf(tri0);
  const note = `set via disc gesture (${via}) at glass-rho ${clean.rho} on ${topEl}; book: ${wp.id} @(${Math.round(wp.x)},${Math.round(wp.z)}); nav rows ${JSON.stringify(rows)}; disc marks ${JSON.stringify(marks)}; triangle "${tri0?.text}" @${tri0?.x} → turn "${tri1?.text}" @${tri1?.x} → walk "${tri2?.text}"`;
  if (!rows.length) return fail(`book + window stand but no Nav rows: ${note}`);
  if (!marks.length) return fail(`book + rows stand but no disc waypoint mark: ${note}`);
  if (!turned || !walked) return fail(`triangle FROZEN: turned=${turned} walked=${walked}: ${note}`);
  return pass(note);
});

// ---------- S2: foreign ground, free placement (Amendment #5) ----------
await step("S2", "FOREIGN GROUND: no refusal, free placement offered, chaingun stands in-session with a groundPos record", async () => {
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(9000);
  await skipPrologue();
  await leaveStandingBattle().catch(() => {});
  if (await testIdPresent("home-ground-page")) return fail("the reload restored the home ground page — no shell road out from here in this drive");
  // The beachhead tab carries the ID nav-tab-beachhead; it has no
  // data-testid — wait/tap it by id (drive2c waited on the testid
  // while the tab stood in the DOM the whole time).
  const waitTabById = async (ms = 45000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await ev(`!!document.getElementById('nav-tab-beachhead')`).catch(() => false)) return true;
      await sleep(1500);
    }
    return false;
  };
  const tabOk = await waitTabById();
  if (!tabOk) {
    const st = await ev(`(() => ({ hg: !!document.querySelector('[data-testid="home-ground-page"]'), tabs: [...document.querySelectorAll('[id^="nav-tab-"]')].map((e) => e.id), door: !!document.querySelector('[data-testid="cradle-home-ground-door"]'), battle: !!document.querySelector('[data-testid="battle-scene-close"]'), meet: !!document.querySelector('[data-testid="adjutant-meet"]'), head: document.body.innerText.slice(0, 130) }))()`).catch(() => "?");
    await shot("s2-shell-state");
    return fail(`beachhead tab never stood after the reload; shell state: ${JSON.stringify(st).slice(0, 340)}`);
  }
  await ev(`document.getElementById('nav-tab-beachhead')?.click()`).catch(() => {});
  const doorOk = await waitTestId("beachhead-take-ground", 45000);
  if (!doorOk) return fail("the beachhead page never offered Take the ground");
  await tapTestId("beachhead-take-ground");
  const groundOk = await waitTestId("ground-build-open", 90000);
  if (!groundOk) {
    // The build chair hides behind the rail gateway abroad too —
    // the gateway button is the ground's presence proof.
    if (!(await waitTestId("ground-controls-open", 30000))) return fail("never stood on the foreign ground (no rail gateway)");
  }
  await sleep(4000);
  await dismissBanners();
  await dismissMeet();
  await ensureRail();
  const openBtn = await tapTestId("ground-build-open");
  if (!openBtn) return fail("no Build chair abroad");
  let panelUp = false;
  for (let i = 0; i < 12 && !panelUp; i++) { panelUp = await testIdPresent("ground-build-window"); if (!panelUp) await sleep(1500); }
  if (!panelUp) return fail("build panel never stood abroad");
  const panelText = await ev(`document.querySelector('[data-testid="ground-build-window"]')?.innerText ?? ""`).catch(() => "");
  const refusalGone = !/hold no bunker|only on ground you hold/i.test(panelText);
  const freeOffered = await testIdPresent("ground-build-freepos");
  await shot("s2-foreign-panel");
  const kindBtn = await tapTestId("ground-build-kind-chaingun");
  if (!kindBtn) return fail(`chaingun row absent abroad; freeOffered=${freeOffered} refusalGone=${refusalGone}; panel: ${panelText.slice(0, 200)}`);
  let enabled = false;
  for (let i = 0; i < 12 && !enabled; i++) {
    enabled = await ev(`(() => { const b = document.querySelector('[data-testid="ground-build-deploy"]'); return !!b && !b.disabled; })()`).catch(() => false);
    if (!enabled) await sleep(1200);
  }
  if (!enabled) return fail(`free deploy never enabled abroad; freeOffered=${freeOffered} refusalGone=${refusalGone}`);
  const dep = await tapTestId("ground-build-deploy");
  if (!dep || dep.disabled) return fail("free deploy button missing/disabled at tap time");
  await sleep(4500);
  const saves = await readSave();
  const st = activeState(saves);
  const rec = (st.turretPacks?.fielded ?? []).find((x) => x.kind === "chaingun");
  const boxes = await probeBoxes();
  const boxHere = rec ? (boxes ?? []).find((b) => b.id === `gp-${rec.id}`) : null;
  const panelText2 = await ev(`document.querySelector('[data-testid="ground-build-window"]')?.innerText ?? ""`).catch(() => "");
  await shot("s2-foreign-deployed");
  const note = `abroad: refusal gone=${refusalGone}, free placement offered=${freeOffered}, record=${rec ? `spot ${rec.spotId} groundPos ${JSON.stringify(rec.groundPos ?? null)} status ${rec.status}` : "NONE"}, in-session gp box=${boxHere ? `${boxHere.id} @(${boxHere.cx},${boxHere.cz})` : "NONE"}; panel after: ${panelText2.slice(0, 140).replace(/\n/g, " | ")}`;
  if (!rec || !rec.groundPos || !boxHere) return fail(`FOREIGN DEPLOY INCOMPLETE: ${note}`);
  if (!refusalGone) return fail(`deployed abroad but the refusal text still prints: ${note}`);
  return pass(note);
});

console.log("\n===== TURRET DRIVE 2 (N1 + F1) =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(4)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 4)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass`);
process.exit(fails ? 1 : 0);
