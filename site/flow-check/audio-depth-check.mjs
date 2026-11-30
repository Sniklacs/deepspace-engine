// AUDIO DEPTH CHECK — drives the REAL arena practice battle at phone size
// and proves the deepened combat mix from the mix's own paper trail: the
// battle probe's sfx() surface reports every spatialized one-shot as it was
// rendered (kind, world x/y, normalized distance, gain, cutoff, pan) plus
// the effective listener. Assertions:
//   1. events fire — ≥1 explosion and ≥3 positioned tracers in live combat
//   2. mix consistency — every event's gain/cutoff equals the pinned
//      blastGain/blastCutoff curves recomputed from its own dist01
//   3. distance reads — farther events are quieter AND duller
//   4. direction reads — off-center events are panned, sign matching side
//   5. mute silences — with the battle visibly continuing, the spatial log
//      freezes solid while muted (live() gates on the global mute)
//   6. zero JS exceptions throughout
// Ears are the owner's; this is the measurement. Run with the app served
// on :3000 (bun run build && bun run serve.ts in the worktree).
// Env: BASE (default http://127.0.0.1:3000), PROFILE (default the
// globe-qa phone profile with its signed-in test account).
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const BASE = process.env.BASE || "http://127.0.0.1:3000";
const PROFILE = process.env.PROFILE || "/home/hatch/workspace/globe-qa/profile-phone";

const results = [];
const line = (name, status, evidence) => {
  results.push({ name, status });
  console.log(`AUDIODEPTH ${name}: ${status} — ${evidence}`);
};
const pass = (n, e) => line(n, "PASS", e);
const fail = (n, e) => line(n, "FAIL", e);
const skip = (n, e) => line(n, "SKIP", e);

// The pinned distance curves, transcribed from battle-sfx.ts (the unit
// suite pins the TS originals; this drive holds the RENDERED mix to them).
const blastGain = (d0, ground) => {
  const d = Math.min(1.2, Math.max(0, d0));
  let g = 0.9 * Math.exp(-2.6 * d);
  if (ground) g *= 1.3;
  return Math.min(1, Math.max(0, g));
};
const blastCutoff = (d0) => {
  const d = Math.min(1.2, Math.max(0, d0));
  return Math.round(9000 * Math.pow(280 / 9000, d));
};
// voiceCutoff (sound-proof fix, 2026-11-06): produced FILE voices
// (explosions + shot voices) play under blastCutoff with a 16 kHz
// floor inside the near zone — the near take is heard whole up front
// (owner's design law, Nov 5 2026). Synth paths (tracers) and the
// loop/streak paper trail still log raw blastCutoff.
const voiceCutoff = (d0) => {
  const d = Math.min(1.2, Math.max(0, d0));
  return d < 0.45 ? Math.max(blastCutoff(d), 16000) : blastCutoff(d);
};

const exceptions = [];
const { proc, wsUrl } = await launchChrome(PROFILE);
const done = (code) => {
  const fails = results.filter((r) => r.status === "FAIL").length;
  console.log(`AUDIODEPTH SUMMARY: ${results.filter((r) => r.status === "PASS").length} pass, ${fails} fail, ${results.filter((r) => r.status === "SKIP").length} skip`);
  try { proc.kill("SIGKILL"); } catch {}
  process.exit(code ?? (fails > 0 ? 1 : 0));
};
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} });

const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 412, height: 915, dpr: 2, mobile: true });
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

// Evaluates retry: the play bundle's hydration can stall the main thread
// past one CDP timeout on a shared lab box; a wedged evaluate is retried,
// never fatal on first strike.
const say = (m) => console.log(`[audio-depth] ${m}`);
const ev = async (expr) => {
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try { return await evaluate(page, expr); } catch (e) { lastErr = e; say(`evaluate wedged (strike ${i + 1}) — retrying`); await sleep(2500); }
  }
  throw lastErr;
};
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error(`timeout waiting for ${label}`);
    await sleep(800);
  }
}
async function clickEl(expr, label) {
  const pt = await ev(`(() => { const el = ${expr}; if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!pt) throw new Error(`not found: ${label}`);
  await tap(page, pt.x, pt.y);
  await sleep(450);
}
const byTestId = (id) => `document.querySelector('[data-testid="${id}"]')`;
const byAria = (label) => `[...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === '${label}')`;
const probe = () => ev(`(() => { const p = window.__unboundBattleProbe; return p ? { sceneId: p.sceneId } : null; })()`);
const sfx = () => ev(`window.__unboundBattleProbe.sfx()`);
const units = () => ev(`window.__unboundBattleProbe.units().map(u => ({ id: u.id, hp01: u.hp01, state: u.state }))`).catch(() => []);

// ---------- road in: found a fresh account if this server has none ---------
// (Each worktree server keeps its own account store; the shared profile's
// session belongs to another tree's. Founding helpers mirror the proven
// flow-check pattern — set inputs, read back until hydration holds them.)
const bodyText = () => ev(`document.body.innerText`).catch(() => "");
const findBtn = (re, exact = false) => ev(`(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (${exact ? "x.textContent.trim() === re" : "re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')"}));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60) };
})()`).catch(() => null);
const setInput = (finder, value) => ev(`(() => {
  const inp = ${finder};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`).catch(() => false);
const inGame = async () => !!(await ev(`!!document.getElementById('nav-tab-arena')`).catch(() => false)) || !!(await findBtn("World", true));
async function dismissCards() {
  // The walkthrough card's own exit control (testid walk-exit) — one
  // tap skips the whole tour in this build.
  for (let i = 0; i < 6; i++) {
    const x = await ev(`(() => { const card = document.querySelector('[data-testid="walkthrough-card"]'); const el = document.querySelector('[data-testid="walk-exit"]'); if (!card || !el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  // A Daily Debrief window can overlay the nav — close it by its own
  // close control.
  const debrief = await ev(`(() => { const el = document.querySelector('[data-testid="debrief-close"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (debrief) { await tap(page, debrief.x, debrief.y); await sleep(1000); }
  for (let i = 0; i < 6; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await ev(`(() => {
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
}

say("navigating to /play");
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(8000);
// The shared profile must not start muted — a muted mix logs nothing and
// the drive would chase a ghost. Clear any persisted mute up front; the
// mute test below re-exercises the real toggle and leaves it unmuted.
await ev(`(() => { try { localStorage.setItem("unbound.muted.v1", "0"); } catch {} return true; })()`).catch(() => {});

// Which surface is actually up? The road in differs per profile/server
// state (signed-in session, fresh landing, half-founded account), and a
// one-shot probe races the shell's render — so poll for a known state
// and branch on it, state-machine style.
const surface = () => ev(`(() => {
  const t = document.body.innerText || "";
  // In-game = the shell is up. This build's nav is testid-based
  // (bottom-nav / app-ribbon); the legacy nav-tab-arena id survives
  // only on two tabs — probing for it alone misread a healthy Cradle
  // as "unknown" for whole runs (diag-proven 2026-10-24).
  if (document.querySelector('[data-testid="bottom-nav"]') || document.querySelector('[data-testid="app-ribbon"]') || document.getElementById('nav-tab-arena')) return "ingame";
  if (/Create an account/i.test(t) && document.querySelector('input[type="password"]')) return "form";
  if (document.querySelector('[data-testid="language-gate"]')) return "language";
  if (/Claim Colony Here/i.test(t)) return "inspect";
  const c = document.querySelector('canvas');
  if (c && c.__planets) return "starmap";
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) return "founding";
  return "unknown";
})()`).catch(() => "unknown");
async function settleSurface(maxMs = 90000) {
  const t0 = Date.now();
  let s = await surface();
  while (s === "unknown" && Date.now() - t0 < maxMs) { await sleep(2000); s = await surface(); }
  return s;
}
// The star map canvas remounts under the driver (poll says __planets,
// next read says no canvas) — every read retries before it may fail.
const planetPts = async () => {
  for (let i = 0; i < 5; i++) {
    const pts = await ev(`(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`).catch(() => null);
    if (pts && pts.length) return pts;
    await sleep(1500);
  }
  return null;
};

let state = await settleSurface();
say(`surface: ${state}`);
const ACCOUNT = "AudioCrew" + String(Date.now()).slice(-6);
// Login-first road: founding a fresh colony in this lab wedges the
// renderer (post-claim transition, tracked runs 2026-10-24), so the
// drive prefers an already-founded house account when one exists on
// the server under test. HOUSE_USER/HOUSE_PASS pick it; the default
// name is what a first (signup-road) run of this drive founds.
// On the audio worktree's lab server the founded house account is
// DiagSix569675 (house test password) — pass HOUSE_USER=DiagSix569675.
const HOUSE_USER = process.env.HOUSE_USER || "AudioHouse";
const HOUSE_PASS = process.env.HOUSE_PASS || "Fl0w!CrewPass";
let loginTried = false;
const tryLogin = async () => {
  // The login tab and the login SUBMIT share the label "Log In": the
  // tab is the first such button, the submit the last (diag-proven).
  const head = await bodyText();
  if (/Found a Colony/i.test(head)) {
    const tab = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Log In'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (tab) { await tap(page, tab.x, tab.y); await sleep(1500); }
  }
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, HOUSE_USER);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, HOUSE_PASS);
    await sleep(1200);
    stuck = await ev(`(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(HOUSE_USER)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
  }
  if (!stuck) return false;
  const submit = await ev(`(() => { const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In'); const b = bs[bs.length - 1]; if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!submit) return false;
  await tap(page, submit.x, submit.y);
  await sleep(5000);
  return true;
};
let founded = false;
for (let round = 0; round < 12 && state !== "ingame"; round++) {
  if (state === "form" && !loginTried) {
    loginTried = true;
    say(`trying house-account login (${HOUSE_USER})`);
    await tryLogin();
  } else if (state === "form") {
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await ev(`(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) { fail("found-account", "sign-up inputs never stuck (hydration kept resetting them)"); done(1); }
    const b = await findBtn(/Create Account/i);
    if (!b) { fail("found-account", "no Create Account button after filling the form"); done(1); }
    await tap(page, b.x, b.y);
    await sleep(5000);
    founded = true;
  } else if (state === "language") {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  } else if (state === "starmap" || state === "inspect" || state === "founding") {
    // Diag-proven minimal road (2026-10-24): NO spin drag — the planet
    // points are directly tappable, and the drag is the prime suspect
    // for the renderer wedges that killed two earlier runs of this
    // drive. Tap the world → inspect panel → "Claim Colony Here".
    if (state !== "inspect") {
      const pts = await planetPts();
      if (pts) {
        const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
        await tap(page, pick.x, pick.y);
        for (let i = 0; i < 10; i++) {
          await sleep(1500);
          if (await surface() === "inspect") break;
        }
      }
    }
    const claim = await findBtn("Claim Colony Here", true);
    if (claim) { await tap(page, claim.x, claim.y); await sleep(4000); founded = true; }
    const t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Audio Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); founded = true; }
    }
    await sleep(2000);
  } else {
    await sleep(3000);
  }
  state = await settleSurface(30000);
  say(`surface: ${state} (round ${round + 1})`);
}
if (state !== "ingame") { fail("found-account", `never reached the in-game surface (last surface: ${state})`); done(1); }
if (founded) pass("found-account", `fresh account founded on this server and in game`);
else pass("found-account", `profile session already in game on this server`);

// ---------- enter the battle (the gauntlet's road) --------------------------
say("in game — heading for the arena");
await dismissCards();
await clickEl(byTestId("nav-arena"), "arena tab").catch(async () => {
  await clickEl(`document.getElementById('nav-tab-arena')`, "arena tab (legacy id)").catch(async () => {
    await clickEl(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Arena')`, "arena tab (text)");
  });
});
await sleep(2500);
await dismissCards(); // the Arena has its own first-visit card
await waitFor(() => ev(`!!document.querySelector('[data-testid="arena-watch-scene"]')`).catch(() => false), 30000, "arena watch button");
await clickEl(byTestId("arena-watch-scene"), "watch practice battle");
await waitFor(probe, 30000, "battle probe (scene mounted)");
await sleep(1500);
await dismissCards();
// The demo battle opens at SLOW pace (0.5x sim — diag-measured: tS
// advances ~10 per 20 real seconds, so weapons-free at T+60 sim is
// ~120 real seconds away). Cycle the pace once toward 1x through the
// cockpit's own control so combat lands inside the drive's budget.
{
  const pace0 = await ev(`window.__unboundBattleProbe.ui().battleSpeed`).catch(() => null);
  await clickEl(byTestId("cockpit-pace"), "cycle battle pace").catch(() => {});
  await sleep(800);
  const pace1 = await ev(`window.__unboundBattleProbe.ui().battleSpeed`).catch(() => null);
  say(`battle pace: ${pace0} -> ${pace1}`);
}
pass("enter-battle", `demo battle mounted at phone size; probe live (scene ${(await probe()).sceneId})`);

// ---------- collect spatial events until combat is loud ---------------------
// Events are paired with the listener snapshot from the poll where they
// first appeared — pan/distance were rendered against THAT pose.
const seen = new Map(); // key -> { ev, listener }
const keyOf = (e) => [e.kind, e.tracerKind ?? "", e.big ? "B" : "", e.x.toFixed(4), e.y.toFixed(4), e.dist01.toFixed(4), e.gain.toFixed(4), e.pan.toFixed(3)].join("|");
async function pollOnce() {
  const s = await sfx().catch(() => null);
  if (!s) return null;
  for (const e of s.events) {
    const k = keyOf(e);
    if (!seen.has(k)) seen.set(k, { ev: e, listener: s.listener });
  }
  return s;
}
const counts = () => {
  let ex = 0, tr = 0;
  for (const { ev: e } of seen.values()) {
    if (e.kind === "explosion") ex++;
    if (e.kind === "tracer") tr++;
  }
  return { ex, tr };
};
const distSpread = () => {
  const ds = [...seen.values()].map(({ ev: e }) => e.dist01);
  return ds.length ? Math.max(...ds) - Math.min(...ds) : 0;
};

const t0 = Date.now();
let ready = false;
while (Date.now() - t0 < 330000) {
  await pollOnce();
  const { ex, tr } = counts();
  if (ex >= 1 && tr >= 3) { ready = true; break; }
  await sleep(2000);
}
{
  const { ex, tr } = counts();
  if (ready) pass("events-fire", `${ex} explosions and ${tr} positioned tracers rendered and logged in live combat`);
  else fail("events-fire", `after 330s of battle: ${ex} explosions, ${tr} tracers logged (need ≥1 / ≥3)`);
}

// ---------- mute silences a battle that keeps fighting ----------------------
{
  const before = await units();
  const deadBefore = before.filter((u) => u.state === "dead").length;
  await clickEl(byTestId("battle-controls-toggle"), "open battle controls").catch(async () => {
    await clickEl(byTestId("hud-launch-controls"), "open battle controls (legacy)");
  });
  await sleep(800);
  const btn0 = await ev(`(() => { const b = ${byAria("Mute battle sound")}; return b ? { pressed: b.getAttribute("aria-pressed") } : null; })()`);
  if (!btn0) {
    fail("mute-silences", "mute button not found in the Controls window");
  } else {
    await clickEl(byAria("Mute battle sound"), "mute battle sound");
    await sleep(600);
    const btn1 = await ev(`(() => { const b = ${byAria("Unmute battle sound")}; return b ? { pressed: b.getAttribute("aria-pressed") } : null; })()`);
    const frozen = JSON.stringify((await sfx()).events);
    await sleep(25000);
    const frozenAfter = JSON.stringify((await sfx()).events);
    const after = await units();
    const deadAfter = after.filter((u) => u.state === "dead").length;
    const hpMoved = after.some((u) => {
      const b = before.find((x) => x.id === u.id);
      return b && Math.abs(b.hp01 - u.hp01) > 0.001;
    });
    // Unmute to leave the shared profile clean.
    await clickEl(byAria("Unmute battle sound"), "unmute battle sound");
    await sleep(400);
    const btn2 = await ev(`(() => { const b = ${byAria("Mute battle sound")}; return b ? { pressed: b.getAttribute("aria-pressed") } : null; })()`);
    const battleContinued = deadAfter > deadBefore || hpMoved;
    if (btn1 && btn1.pressed === "true" && frozen === frozenAfter && battleContinued && btn2 && btn2.pressed === "false") {
      pass("mute-silences", `aria-pressed flipped true; spatial log byte-identical across 25s while the battle kept fighting (deaths ${deadBefore}→${deadAfter}, hp moved: ${hpMoved}); unmuted after`);
    } else {
      fail("mute-silences", `pressed after mute: ${btn1?.pressed}, log frozen: ${frozen === frozenAfter}, battle continued: ${battleContinued} (deaths ${deadBefore}→${deadAfter}, hp moved: ${hpMoved}), pressed after unmute: ${btn2?.pressed}`);
    }
  }
}

// ---------- keep collecting for the distance spread -------------------------
while (Date.now() - t0 < 420000 && distSpread() < 0.35) {
  await pollOnce();
  await sleep(2000);
}
await pollOnce();

// ---------- mix consistency: rendered values vs the pinned curves -----------
{
  const evs = [...seen.values()];
  let worstGain = 0, worstCut = 0, checked = 0;
  for (const { ev: e, listener } of evs) {
    if (e.kind === "impact") continue; // no in-app caller; unit-proven only
    const expGain = blastGain(e.dist01, listener.ground) * (e.kind === "explosion" && e.big ? 1.35 : 1);
    const expCut = (e.kind === "explosion" || e.kind === "voice") ? voiceCutoff(e.dist01) : blastCutoff(e.dist01);
    worstGain = Math.max(worstGain, Math.abs(e.gain - expGain));
    worstCut = Math.max(worstCut, Math.abs(e.cutoff - expCut));
    checked++;
  }
  if (checked > 0 && worstGain <= 0.02 && worstCut <= 2) {
    pass("mix-consistency", `${checked} rendered events match blastGain/blastCutoff recomputed from their own dist01 (worst gain Δ ${worstGain.toFixed(4)}, worst cutoff Δ ${worstCut}Hz)`);
  } else {
    fail("mix-consistency", `checked ${checked}, worst gain Δ ${worstGain.toFixed(4)}, worst cutoff Δ ${worstCut}Hz`);
  }
}

// ---------- distance reads: farther = quieter + duller ----------------------
{
  const evs = [...seen.values()].map(({ ev: e }) => e).filter((e) => e.kind !== "impact");
  const spread = distSpread();
  if (evs.length >= 6 && spread >= 0.3) {
    const sorted = [...evs].sort((a, b) => a.dist01 - b.dist01);
    const q = Math.max(1, Math.floor(sorted.length / 4));
    const near = sorted.slice(0, q), far = sorted.slice(-q);
    const mean = (arr, f) => arr.reduce((s, e) => s + f(e), 0) / arr.length;
    const nG = mean(near, (e) => e.gain), fG = mean(far, (e) => e.gain);
    const nC = mean(near, (e) => e.cutoff), fC = mean(far, (e) => e.cutoff);
    if (fG < nG && fC < nC) {
      pass("distance-reads", `dist01 spread ${spread.toFixed(2)}: nearest quartile gain ${nG.toFixed(3)} / cutoff ${Math.round(nC)}Hz vs farthest gain ${fG.toFixed(3)} / cutoff ${Math.round(fC)}Hz`);
    } else {
      fail("distance-reads", `near gain ${nG.toFixed(3)} cutoff ${Math.round(nC)} vs far gain ${fG.toFixed(3)} cutoff ${Math.round(fC)}`);
    }
  } else {
    skip("distance-reads", `only ${evs.length} events with dist01 spread ${spread.toFixed(2)} — not enough range to grade`);
  }
}

// ---------- direction reads: off-center events pan to their side ------------
{
  const pairs = [...seen.values()].filter(({ ev: e }) => e.kind !== "impact");
  const strong = pairs.filter(({ ev: e }) => Math.abs(e.pan) >= 0.3);
  const anyPan = pairs.some(({ ev: e }) => Math.abs(e.pan) > 0.15);
  let agree = 0, judged = 0;
  for (const { ev: e, listener } of strong) {
    const dx = e.x - listener.x;
    if (Math.abs(dx) < 0.08) continue;
    judged++;
    if (Math.sign(e.pan) === Math.sign(dx)) agree++;
  }
  if (anyPan && judged > 0 && agree / judged >= 0.6) {
    pass("direction-reads", `${strong.length} strongly-panned events; side agreement ${agree}/${judged} against the listener pose at render time`);
  } else if (!anyPan) {
    fail("direction-reads", `no event rendered with |pan| > 0.15 across ${pairs.length} events — direction still absent`);
  } else {
    fail("direction-reads", `side agreement ${agree}/${judged} among strongly-panned events`);
  }
}

// ---------- no JS exceptions ---------------------------------------------------
if (exceptions.length === 0) pass("no-exceptions", "0 JS exceptions across the whole drive");
else fail("no-exceptions", `${exceptions.length} exceptions: ${exceptions.slice(0, 3).join(" ;; ")}`);

done();
