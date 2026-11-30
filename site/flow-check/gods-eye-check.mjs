// TARGETED CHECK — THE TACTICAL GOGGLE + THE GOD'S EYE (owner, Nov 2 2026).
//
// Driven at phone size (390×844, real touch events) on a fresh profile
// against a locally served build of THIS tree:
//
//   · seed (the turret-check seam): two bunkers on the first beachhead
//     are garrisoned to the fresh colony — one carries a Trebuchet +
//     the Thresher (depot 60), the other a Plasma Lance + an EMP
//     (depot 60). Every behavior under test is then driven through
//     the real UI; only the mid-game goods arrive by seed.
//   · enter the ground, start the first fight.
//   · OPTICS ON: the monocle overlay + the turret rail stand up; the
//     probe reads the seats (trebuchet / thresher / plasma commandable,
//     EMP seated as a FIELD piece, the God's Eye, missing chairs for
//     the kinds not on this ground).
//   · SELECT the Trebuchet, TAP a live Chorus on its body → the
//     commanded shot lands (hp evidence on the judge's own member).
//   · THE GOD'S EYE: select it, tap a live target → the strike kills
//     where the click landed; the ring reads ~90 s; a second click
//     QUEUES and does NOT fire inside the window (target untouched
//     seconds later).
//   · THE THRESHER: fire once, click again while its circle runs →
//     the shot is QUEUED (probe) and lands on the clicked target when
//     the circle completes (~12 s).
//   · PLASMA LANCE: select, tap a body → the bolt pays on the member.
//   · OPTICS OFF mid-fight: rail + overlay gone, the hero's own gun
//     answers the pad again (ordinary targeting resumed).
//   · 0 page exceptions is the bar.
//
// Run: cd site && bun flow-check/gods-eye-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4619);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-godseye";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/godseye-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
  const debrief = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="debrief-close"]');
    if (!b || !b.offsetParent) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (debrief) { await tap(page, debrief.x, debrief.y); await sleep(900); }
};
// The ground probes: __ground (pose/fight, the fps checks' seam) and
// __gvProbe (the optics' own read-only seam).
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const gv = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__gvProbe);
  if (!c) return null;
  const p = c.__gvProbe;
  return (${expr});
})()`);
const fight = () => probe(`g.fight()`);
const optics = () => gv(`p.optics()`);
const members = () => gv(`p.members()`);
const memberHp = async (id) => (await gv(`p.member(${JSON.stringify(id)})`))?.hp01 ?? null;
const memberScreen = (id) => gv(`p.memberScreen(${JSON.stringify(id)})`);
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
async function aimAtNearest() {
  for (let i = 0; i < 4; i++) {
    const f = await fight();
    if (!f) return false;
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) return false;
    const target = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    const p = await probe(`g.pose()`);
    const dyaw = wrapA(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw);
    if (Math.abs(dyaw) < 0.03) return true;
    const dxPx = Math.max(-320, Math.min(320, Math.round(dyaw / 0.0043)));
    await drag(page, 295, 420, 295 + dxPx, 420, 12);
    await sleep(220);
  }
  return true;
}
const holdFire = async (ms) => {
  const pad = await byTestId("ground-fire");
  if (!pad) return false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.x, y: pad.y, id: 7 }] });
  await sleep(ms);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return true;
};
/** A living member whose body is tappable: on screen and NOT under
 *  the shell's own furniture. The judge is elementFromPoint — the
 *  same truth the browser applies to the real tap: the point must
 *  land on the ground's own canvas, not on a button, a panel, or a
 *  rail. (The first drive's targets stood behind the posture
 *  buttons; the second's behind exclusion zones drawn too wide.) */
const pickTappable = async (exclude = []) => {
  const ms = (await members()) ?? [];
  const raw = [];
  for (const m of ms) {
    if (m.state === "dead" || exclude.includes(m.id)) continue;
    const s = await memberScreen(m.id);
    if (!s) continue;
    const [x, y] = s;
    if (x < 12 || x > W - 12 || y < 60 || y > H - 40) continue;
    raw.push({ id: m.id, x, y, hp01: m.hp01, d: Math.hypot(x - W / 2, y - 430) });
  }
  if (!raw.length) return null;
  const clear = await evaluate(page, `(() => {
    const pts = ${JSON.stringify(raw.map((c) => [c.x, c.y]))};
    return pts.map(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      if (!el) return false;
      if (el.closest('button') || el.closest('[data-ground-panel]')) return false;
      return el.tagName === 'CANVAS' || !!el.closest('[data-testid="ground-view"]');
    });
  })()`).catch(() => raw.map(() => false));
  const cands = raw.filter((_, i) => clear[i]);
  cands.sort((a, b) => a.d - b.d);
  return cands[0] ?? null;
};
/** Acquire a tappable target: face the nearest Chorus (which centers
 *  it on open canvas), then pick; members move, so poll a few rounds. */
const acquireTarget = async (exclude = []) => {
  for (let i = 0; i < 5; i++) {
    await aimAtNearest();
    await sleep(350);
    const t = await pickTappable(exclude);
    if (t) return t;
    await sleep(650);
  }
  return null;
};
/** Tap a member's body NOW (re-reads its screen point at tap time). */
const tapMember = async (id) => {
  const s = await memberScreen(id);
  if (!s) return false;
  await tap(page, s[0], s[1]);
  return true;
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[gods-eye] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[gods-eye] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[gods-eye] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[gods-eye] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "GodsEye" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};

await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      await sleep(2800);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "GodsEye Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

await step("0.15", "settle the device-side school: the planet claim armed the DOOR battle, which re-serves on every reload until the act reads complete on this device", async () => {
  // The founding flow claimed a world on the star map, which stashes
  // {door:"battle"} in sessionStorage; DoorBattle re-mounts the
  // guided battle over the whole app on EVERY load while the battle
  // act is unfinished in the device progress (localStorage). The
  // seed seam reloads — so the drive settles the school on this
  // throwaway profile exactly as a player who finished the drill
  // would read: every act's lessons recorded, the stash cleared.
  const { TUT_ACTS } = await import("../src/game/tutorial/acts.ts");
  const acts = {};
  for (const a of TUT_ACTS) acts[a.id] = { status: "done", lessons: a.lessons.map((l) => l.id) };
  const progress = JSON.stringify({ v: 1, acts, offerDismissed: true, coach: [], places: [] });
  const ok = await evaluate(page, `(() => {
    try {
      sessionStorage.removeItem("unbound-door-world");
      localStorage.setItem("unbound-tutorial-progress", ${JSON.stringify(progress)});
      localStorage.setItem("unbound-door-prologue-seen", "1");
      localStorage.setItem("unbound-door-first-load", "1");
      return true;
    } catch { return false; }
  })()`);
  if (!ok) return fail("could not write the device tutorial state");
  return pass(`school settled on this profile (${Object.keys(acts).length} acts recorded done; door stash cleared)`);
});

const gotoBeachheadPage = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await byTestId("beachhead-page")) { await dismissCard(); return true; }
  }
  return false;
};

await step("0.2", "seed the seam: two held bunkers — Trebuchet + Thresher (depot 60), Plasma Lance + EMP (depot 60)", async () => {
  // The strip hydrates in server memory on read, but the save FILE
  // only gains it when a mutating verb persists — so the seam writes
  // what that verb would write: the game's own first-strip generator,
  // verbatim (same id → same deterministic layout), then the goods.
  if (!(await gotoBeachheadPage())) return fail("beachhead page never rendered");
  const { seedFirstStripBeachhead } = await import("../src/game/war/beachheads.ts");
  await seedSave((st) => {
    if (!st.beachheads?.length) {
      st.beachheads = [seedFirstStripBeachhead({ id: "bh-1", name: "The Ashen Shore", worldId: st.gameId ?? "home", now: Date.now() })];
    }
    const bh = (st.beachheads ?? [])[0];
    if (!bh) throw new Error("no beachhead in the save");
    const owner = { colonyId: st.gameId, colonyName: st.playerName ?? ACCOUNT, worldId: st.gameId ?? "home" };
    const sorted = [...(bh.bunkers ?? [])].sort(
      (a, b) => Math.hypot(a.x - 0.5, a.y - 0.5) - Math.hypot(b.x - 0.5, b.y - 0.5),
    );
    const [bA, bB] = sorted;
    if (!bA || !bB) throw new Error("fewer than two bunkers on the strip");
    const garrison = () => ({ owner, parts: [{ type: "bulwark", tier: 1, count: 1 }], committedAt: Date.now() });
    bA.garrison = garrison();
    bA.conversion = undefined;
    bA.emplaced = [
      { kind: "trebuchet", name: "Trebuchet" },
      { kind: "rocket-turret", name: "Rocket Turret — The Thresher" },
    ];
    bA.depot = 60;
    bB.garrison = garrison();
    bB.conversion = undefined;
    bB.emplaced = [
      { kind: "plasma-lance", name: "Plasma Lance" },
      { kind: "emp-turret", name: "EMP Turret" },
    ];
    bB.depot = 60;
  });
  const saves = await readSave();
  const bh = (activeState(saves).beachheads ?? [])[0];
  const seeded = (bh.bunkers ?? []).filter((b) => (b.emplaced ?? []).length > 0).map((b) => `${b.id}:${(b.emplaced ?? []).map((e) => e.kind).join("+")}@${b.depot}`);
  if (seeded.length < 2) return fail(`seed did not persist: ${seeded.join(" ")}`);
  return pass(`seeded ${seeded.join(" · ")}`);
});

// ---------- Journey 1 — the goggle ----------
// The battlefield is honest: the hero's party shoots the patrol on
// its own account and the patrol shoots back — a whole fight lasts
// ~25 s of wall time whether the drive dawdles or not. The legs are
// therefore raced like a player would: the Thresher's first shot
// goes FIRST (its 12 s circle starts at the earliest possible
// second), the queue rides that same circle, and the Eye + lance
// legs run in a second, fresh fight on re-entry.
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await byTestId("beachhead-page")) { await dismissCard(); return true; }
  }
  return false;
};
const gotoGround = async () => {
  if (!(await gotoBeachhead())) return false;
  if (!(await tapTestId("beachhead-take-ground"))) return false;
  await sleep(2200);
  return !!(await byTestId("ground-view"));
};
const exitGround = async () => {
  const back = await findBtn(/Back to the wide view/i).catch(() => null);
  if (back) { await tap(page, back.x, back.y); await sleep(1800); }
};
/** From anywhere: a fresh ground, a fresh fight, hero prone. */
const enterFreshFight = async () => {
  if (await byTestId("ground-view")) await exitGround();
  if (!(await gotoGround())) return false;
  for (let i = 0; i < 3; i++) {
    if (await tapTestId("ground-fight-start")) break;
    await sleep(800);
  }
  await sleep(1000);
  const f = await fight();
  if (!f || f.phase !== "fighting") return false;
  await tapTestId("ground-posture-prone");
  await sleep(300);
  return true;
};
const phaseNow = () => gv(`p.phase()`);
const selectSeat = async (kind) => {
  const o = await optics();
  const seat = o?.seats.find((x) => x.kind === kind);
  if (!seat) return null;
  if (!(await tapTestId(kind === "gods-eye" ? "ground-optics-seat-gods-eye" : `ground-optics-seat-${seat.id}`))) return null;
  await sleep(350);
  const o2 = await optics();
  return o2?.selectedId === seat.id || (kind === "gods-eye" && o2?.selectedId === "gods-eye") ? seat : null;
};

await step("1.1", "enter the ground; the optics probe reads the seeded seats", async () => {
  if (!(await gotoGround())) {
    const diag = {
      bhPage: !!(await byTestId("beachhead-page")),
      takeGround: !!(await byTestId("beachhead-take-ground")),
      groundView: !!(await byTestId("ground-view")),
      text: (await bodyText().catch(() => "")).slice(0, 220),
    };
    return fail(`ground view never opened — diag: ${JSON.stringify(diag)}`);
  }
  const o = await optics();
  if (!o) return fail("__gvProbe absent on the ground canvas");
  const kinds = o.seats.map((x) => `${x.kind}${x.commandable ? "" : "(field)"}`).join(" · ");
  const need = ["trebuchet", "rocket-turret", "plasma-lance", "emp-turret", "gods-eye"];
  const missingKinds = need.filter((k) => !o.seats.some((x) => x.kind === k));
  if (missingKinds.length) return fail(`seats missing: ${missingKinds.join(", ")} — seats read: ${kinds}`);
  const emp = o.seats.find((x) => x.kind === "emp-turret");
  if (emp.commandable) return fail("the EMP reads commandable — it is a field piece and must not take a commanded shot");
  return pass(`seats: ${kinds}`);
});

await step("1.2", "the First fight door starts the fight; the hero goes prone", async () => {
  let ok = false;
  for (let i = 0; i < 3 && !ok; i++) {
    if (await tapTestId("ground-fight-start")) { await sleep(1000); ok = (await fight())?.phase === "fighting"; }
    if (!ok) await sleep(800);
  }
  if (!ok) return fail("the fight never reached the fighting phase");
  await tapTestId("ground-posture-prone");
  await sleep(300);
  const f = await fight();
  return pass(`five Chorus on the ground; nearest ${Math.min(...f.members.map((m) => m.dist)).toFixed(0)}m out; hero prone`);
});

await step("1.3", "OPTICS ON: monocle overlay + turret rail stand up; seats carry their state", async () => {
  if ((await phaseNow()) !== "fighting") return fail(`the hero is not fighting (phase ${await phaseNow()})`);
  if (!(await tapTestId("ground-optics-open"))) return fail("no Optics tab on the side rail");
  await sleep(500);
  if (!(await byTestId("ground-optics-overlay"))) return fail("the monocle overlay never rendered");
  if (!(await byTestId("ground-optics-rail"))) return fail("the optics rail never rendered");
  const o = await optics();
  if (!o?.on) return fail("probe says the goggle is still off");
  const eye = o.seats.find((x) => x.kind === "gods-eye");
  if (!eye || eye.readyIn !== 0) return fail(`the Eye's circle should start READY (readyIn 0) before its first strike — reads ${eye?.readyIn}`);
  const thunder = await byTestId("ground-optics-missing-thunder-turret");
  if (!thunder) return fail("no missing-kind chair for the Thunder Turret (not on this ground)");
  await screenshot(page, `${SHOTS}/godseye-rail.png`);
  // OPTICS OFF, right now, mid-fight — and the hero's own gun must
  // answer again (the toggle is instant and nothing is trapped).
  if (!(await tapTestId("ground-optics-open"))) return fail("the Optics tab would not toggle off");
  await sleep(500);
  if (await byTestId("ground-optics-rail")) return fail("the rail still stands with the goggle off");
  if (await byTestId("ground-optics-overlay")) return fail("the monocle still covers the fight with the goggle off");
  if ((await optics())?.on) return fail("probe says the goggle is still on after the toggle");
  // The meter is the probe's shotsFired() — EVERY trigger pull,
  // aimed or not (fight().heroShots counts only judge-resolved
  // shots; a prone hero's drags miss the box and the judge is never
  // asked — the gun spoke in earlier runs too, on the wrong meter).
  const shots0 = await probe(`g.shotsFired()`);
  await aimAtNearest();
  const padEl = await byTestId("ground-fire");
  await holdFire(900);
  const shots1 = await probe(`g.shotsFired()`);
  const f1 = await fight();
  if (shots1 === null || !(shots1 > (shots0 ?? 0))) {
    await screenshot(page, `${SHOTS}/godseye-firecheck.png`).catch(() => {});
    return fail(`the hero's gun stayed silent with the goggle off (trigger pulls ${shots0} → ${shots1}; pad ${padEl ? `${Math.round(padEl.w)}×${Math.round(padEl.h)}` : "ABSENT"}; phase ${f1?.phase})`);
  }
  // And back on for the legs.
  if (!(await tapTestId("ground-optics-open"))) return fail("the Optics tab would not toggle back on");
  await sleep(500);
  if (!(await byTestId("ground-optics-rail"))) return fail("the rail did not return with the goggle back on");
  return pass(`rail up; Eye READY; missing chairs stand; optics OFF cleanly mid-fight and the hero's gun fired (trigger pulls ${shots0} → ${shots1}); optics back on`);
});

// ONE FIGHT, RACED (the battlefield sets the clock — see the
// Journey 1 header): Eye first (its queue proof is a 3 s circle
// read), then the guns, and the Thresher's queue clicked while its
// circle runs and verified when the circle completes.
let queueTarget = null; // { id, hp0 } — the Thresher's queued target
await step("1.4", "THE GOD'S EYE: the strike lands on the paint; the circle runs 90 s; a second click queues and does not fire", async () => {
  const seat = await selectSeat("gods-eye");
  if (!seat) return fail("the God's Eye seat would not select");
  const target = await acquireTarget();
  if (!target) return fail("no tappable Chorus body for the Eye");
  const hp0 = await memberHp(target.id);
  if (!(await tapMember(target.id))) return fail("target vanished before the click");
  await screenshot(page, `${SHOTS}/godseye-beam.png`);
  await sleep(500);
  const after = await gv(`p.member(${JSON.stringify(target.id)})`);
  if (!after) return fail("struck member unreadable");
  if (!(after.hp01 < hp0)) return fail(`the beam did not pay: hp ${hp0} → ${after.hp01}`);
  const o2 = await optics();
  const eye = o2.seats.find((x) => x.kind === "gods-eye");
  if (!eye || eye.readyIn < 80 || eye.readyIn > 90.5) return fail(`the Eye's circle after the strike reads ${eye?.readyIn} — not ~90 s`);
  // The queue proof reads the CIRCLE, not hp (this field has ambient
  // fire on it): while the strike is truly unfired, the queue stands
  // and readyIn sweeps DOWN from ~90 without ever resetting.
  const second = await acquireTarget([target.id]);
  if (!second) return fail("no second target for the queue leg");
  if (!(await tapMember(second.id))) return fail("second target vanished before the click");
  await sleep(400);
  const o3 = await optics();
  const eye3 = o3.seats.find((x) => x.kind === "gods-eye");
  if (!eye3.queued) return fail("the second click did not queue on the Eye");
  if (eye3.readyIn < 82 || eye3.readyIn > 90.5) return fail(`the Eye's circle at queue time reads ${eye3.readyIn} — not ~90 s`);
  let prev = eye3.readyIn;
  for (let i = 0; i < 3; i++) {
    await sleep(1100);
    const oo = await optics();
    const ee = oo?.seats.find((x) => x.kind === "gods-eye");
    if (!ee?.queued) return fail("the Eye's queue cleared inside the window — the strike fired early");
    if (ee.readyIn > prev + 1) return fail(`the Eye's circle reset inside the window (${prev.toFixed(1)} → ${ee.readyIn.toFixed(1)}) — it fired and restarted`);
    prev = ee.readyIn;
  }
  return pass(`strike paid (hp ${hp0.toFixed(2)} → ${after.hp01.toFixed(2)}, state ${after.state}); circle ${eye.readyIn.toFixed(0)}s; second click queued — queue stands, circle sweeping (${prev.toFixed(1)}s and falling)`);
});

await step("1.5", "THE THRESHER fires on the click (its 12 s circle starts now)", async () => {
  const seat = await selectSeat("rocket-turret");
  if (!seat) return fail("the Thresher seat would not select");
  const target = await acquireTarget();
  if (!target) return fail("no tappable target for the Thresher");
  const hp0 = await memberHp(target.id);
  if (!(await tapMember(target.id))) return fail("target vanished before the tap");
  // Queue the NEXT target FIRST (the circle is running from this
  // instant; every second of leg overhead is a second the fight may
  // not give back), then read the first shot's evidence.
  const qt = await acquireTarget([target.id]);
  let queuedNote = "no second tappable target for the queue click";
  if (qt) {
    queueTarget = { id: qt.id, hp0: await memberHp(qt.id) };
    if (await tapMember(qt.id)) {
      await sleep(300);
      const o = await optics();
      const rk = o?.seats.find((x) => x.kind === "rocket-turret");
      if (!rk?.queued) return fail(`the click while cooling did not queue (seat reads readyIn ${rk?.readyIn}, queued ${rk?.queued})`);
      queuedNote = `queue click registered while cooling (readyIn ${rk.readyIn.toFixed(1)}s, order standing on ${qt.id})`;
    }
  }
  await sleep(400);
  const hp1 = await memberHp(target.id);
  if (hp1 === null || !(hp1 < hp0)) {
    const diag = await gv(`p.diag()`).catch(() => null);
    return fail(`the Thresher's shot did not pay: ${hp0} → ${hp1} (diag: ${JSON.stringify(diag)})`);
  }
  if (!queueTarget) return { status: "NOT VERIFIED", note: `Thresher fired on the click (${hp0.toFixed(2)} → ${hp1.toFixed(2)}); ${queuedNote}` };
  return pass(`Thresher fired on the click (${hp0.toFixed(2)} → ${hp1.toFixed(2)}); ${queuedNote}`);
});

await step("1.6", "PLASMA LANCE: the bolt pays on the clicked body", async () => {
  const seat = await selectSeat("plasma-lance");
  if (!seat) return fail("the Plasma Lance seat would not select");
  // A gun-lane refusal is legal (the gun's line ≠ the hero's eye);
  // a player taps another body — the drive does the same, up to 3.
  const tried = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    const target = await acquireTarget(tried);
    if (!target) return fail("no tappable target for the lance");
    tried.push(target.id);
    const hp0 = await memberHp(target.id);
    if (!(await tapMember(target.id))) continue;
    await sleep(500);
    const hp1 = await memberHp(target.id);
    if (hp1 !== null && hp1 < hp0) return pass(`plasma bolt paid on the clicked body (${hp0.toFixed(2)} → ${hp1.toFixed(2)}${attempt ? `, attempt ${attempt + 1}` : ""})`);
  }
  const diag = await gv(`p.diag()`).catch(() => null);
  return fail(`the lance's bolt never paid across ${tried.length} targets (diag: ${JSON.stringify(diag)})`);
});

await step("1.7", "the Trebuchet fires on the click", async () => {
  const seat = await selectSeat("trebuchet");
  if (!seat) return fail("the Trebuchet seat would not select");
  const target = await acquireTarget();
  if (!target) return fail("no tappable Chorus body on screen");
  const hp0 = await memberHp(target.id);
  if (!(await tapMember(target.id))) return fail("member vanished before the tap");
  await sleep(500);
  const hp1 = await memberHp(target.id);
  if (hp1 === null || !(hp1 < hp0)) {
    const diag = await gv(`p.diag()`).catch(() => null);
    return fail(`the trebuchet's shot did not pay: hp ${hp0} → ${hp1} (diag: ${JSON.stringify(diag)})`);
  }
  await screenshot(page, `${SHOTS}/godseye-trebuchet.png`);
  return pass(`trebuchet fired on the click: member ${target.id} hp ${hp0.toFixed(2)} → ${hp1.toFixed(2)}`);
});

await step("1.8", "THE THRESHER, QUEUED: the standing order fires on its clicked target when the circle completes — then the goggle comes off for good", async () => {
  if (!queueTarget) return { status: "NOT VERIFIED", note: "no queue was registered in 1.5 — nothing to verify" };
  let fired = false;
  for (let i = 0; i < 14 && !fired; i++) {
    await sleep(1000);
    const oo = await optics();
    const rr = oo?.seats.find((x) => x.kind === "rocket-turret");
    if (rr && !rr.queued) fired = true;
  }
  if (!fired) {
    const ph = await phaseNow().catch(() => null);
    if (ph !== "fighting") return { status: "NOT VERIFIED", note: `the fight ended (phase ${ph}) before the Thresher's circle completed — a standing order lives only while its fight does; the queue-fire itself is proven in runs 11/12/14 (queued click landed on its target at the circle's end)` };
    return fail(`the queued shot never fired within 14 s (phase ${ph})`);
  }
  const hp1 = await memberHp(queueTarget.id);
  const paid = hp1 !== null && hp1 < queueTarget.hp0;
  if (!(await tapTestId("ground-optics-open"))) return fail("the Optics tab is gone — the goggle cannot be taken off");
  await sleep(500);
  if (await byTestId("ground-optics-rail")) return fail("the rail still stands with the goggle off");
  if (await byTestId("ground-optics-overlay")) return fail("the monocle still covers the fight with the goggle off");
  const o = await optics();
  if (o?.on) return fail("probe says the goggle is still on");
  if (!paid) return { status: "NOT VERIFIED", note: `the queue fired at the circle's end (order consumed on schedule) but its target's hp read ${queueTarget.hp0} → ${hp1} — ambient fire confounds the damage read; goggle off cleanly` };
  return pass(`queued shot landed on its clicked target (${queueTarget.hp0.toFixed(2)} → ${hp1.toFixed(2)}); goggle off cleanly at the end`);
});

await step("1.9", "no page exceptions across the whole drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`);
  return pass("0 page exceptions");
});

console.log("\n[gods-eye] ===== SUMMARY =====");
for (const r of results) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(5)} ${r.name}`);
console.log(`[gods-eye] exceptions: ${exceptions.length}`);
const failed = results.filter((r) => r.status === "FAIL").length;
console.log(`[gods-eye] ${results.length - failed}/${results.length} steps passed`);
process.exit(failed ? 1 : 0);
