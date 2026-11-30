// TARGETED CHECK — BUILDING TIERS (owner build order 2026-10-22;
// design/building-tiers.md). Driven at phone size (390×844, touch) on
// a fresh profile against a locally served build of the current tree,
// house method (same boot as sanctuary-check.mjs): land → found →
// seed the purse (the file store reads from disk per load, so the
// seed is the game's own truth) → the Lab card shows the TRUNK GATE
// (one line + the Go button) → Go lands on the Cradle card → the
// Cradle card's Ledger (hold/cost/remains) → tap Raise → the save
// shows the price charged exactly once and the build running →
// backdate the build → reload → Tier 2 reads on the card (garrison
// 650) → the Barracks page reads the same 650 as its garrison cap
// (the effect on its own page) → the Lab gate is open now → raise
// the Lab → complete it → the Lab card reads Ember burn 4 (the
// owner's ember-throughput rule, live).
// Screenshots in shots/.
// Run: cd site && bun flow-check/tiers-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4523);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/tiers-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
    text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 300), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await sleep(350);
  await tap(page, el.x, el.y);
  return true;
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
/** Navigate and PROVE arrival: a first-visit card can mount late and
 *  eat the first tap (the probe-defect class the house doctrine names
 *  — audit the probe's aim before blaming the product). Dismiss,
 *  tap, poll for the target testid; repeat until it renders. */
const goNav = async (navId, targetTestId, tries = 7) => {
  for (let i = 0; i < tries; i++) {
    console.log(`  [goNav] try ${i}: dismiss → check ${targetTestId}`);
    await dismissCard();
    if (await byTestId(targetTestId)) return true;
    console.log(`  [goNav] try ${i}: tap ${navId}`);
    await tapNav(navId);
    await sleep(1400);
    if (await byTestId(targetTestId)) return true;
  }
  return false;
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
  // The first-visit walkthrough cards carry their own Exit Law door
  // (data-testid="walk-exit"); an open card intercepts nav taps, so
  // clear every card in the chain before driving anywhere.
  for (let i = 0; i < 6; i++) {
    const card = await byTestId("walkthrough-card").catch(() => null);
    if (!card) break;
    console.log(`  [dismiss] walkthrough card up (round ${i}) — tapping walk-exit`);
    if (!(await tapTestId("walk-exit"))) break;
    await sleep(800);
  }
};

// ---------- save seeding (the file store reads from disk per load) ----------
const ACCOUNT = "TierCrew" + String(Date.now()).slice(-6);
const savePath = () => `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
async function readSave() {
  const raw = JSON.parse(await readFile(savePath(), "utf-8"));
  return { raw, st: raw.games[raw.activeGameId] };
}
async function editSave(fn) {
  const { raw, st } = await readSave();
  fn(st);
  await writeFile(savePath(), JSON.stringify(raw));
}
const reload = async () => {
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
};

// ---------- boot (house pattern, copied from sanctuary-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[tiers] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[tiers] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[tiers] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[tiers] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(300);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "TierCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — seed the purse ----------
await step("1.1", "seed the purse (supplies 100000 · Warplate 1000 · Codices 500)", async () => {
  await editSave((st) => {
    st.resources.supplies = 100000;
    st.resources.warplate = 1000;
    st.codices = 500;
  });
  await reload();
  if (!(await inGame())) return fail("not in game after seed reload");
  return pass("save carries the seeded purse; the game reloaded on it");
});

// ---------- Journey 2 — the Lab card and the trunk gate ----------
await step("2.1", "the Lab card — Tier 1 reads, the trunk gate in one line, the Go button", async () => {
  if (!(await goNav("nav-lab", "tier-card-lab"))) return fail("tier-card-lab never rendered on the Lab page");
  const card = await byTestId("tier-card-lab");
  if (!card) return fail("tier-card-lab never rendered on the Lab page");
  if (!/Tier 1/.test(card.text)) return fail(`Lab card does not read Tier 1: "${card.text.slice(0, 160)}"`);
  if (!/Ember burn 2/.test(card.text)) return fail(`Lab card's Now line does not read the T1 burn 2: "${card.text.slice(0, 200)}"`);
  const gate = await byTestId("tier-gate-lab");
  if (!gate) return fail("no trunk gate line on a Tier 1 Cradle's Lab card");
  if (!/Cradle is Tier 1/.test(gate.text)) return fail(`gate line does not name the trunk: "${gate.text}"`);
  const go = await byTestId("tier-go-lab");
  if (!go) return fail("no Go button beside the gate (the Button Is Always There law)");
  await screenshot(page, `${SHOTS}/tiers-1-lab-gate.png`);
  return pass(`gate reads: "${gate.text}"`);
});

await step("2.2", "the Go button walks to the Cradle card", async () => {
  await dismissCard();
  if (!(await tapTestId("tier-go-lab"))) return fail("could not tap the Go button");
  // The Cradle's business (and its tier card) lives behind the Great
  // Hall door on the colony scene; if the scene stands, walk through.
  // Poll: late walkthrough cards and scene-art load both take time.
  let card = null;
  for (let i = 0; i < 7 && !card; i++) {
    await sleep(1200);
    await dismissCard();
    card = await byTestId("tier-card-cradle");
    if (card) break;
    const keep = await evaluate(page, `(() => { const e = document.querySelector('[data-hotspot="keep"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (keep) { await tap(page, keep.x, keep.y); await sleep(1500); }
    card = await byTestId("tier-card-cradle");
  }
  if (!card) return fail("tier-card-cradle never rendered after the Go walk");
  if (!/Tier 1/.test(card.text)) return fail(`Cradle card does not read Tier 1: "${card.text.slice(0, 160)}"`);
  return pass("Go landed on the colony page with the Cradle card rendered");
});

// ---------- Journey 3 — the Cradle raise, end to end ----------
await step("3.1", "the Cradle Ledger — hold / cost / remains, the button at the floor", async () => {
  const card = await byTestId("tier-card-cradle");
  if (!card) return fail("tier-card-cradle absent");
  for (const n of ["100,000", "400", "99,600", "1,000", "30", "970", "500", "8", "492"]) {
    if (!card.text.includes(n)) return fail(`Ledger number ${n} missing from the Cradle card: "${card.text.slice(0, 260)}"`);
  }
  if (!/Garrison 200/.test(card.text)) return fail(`Now line does not read the T1 garrison 200: "${card.text.slice(0, 200)}"`);
  if (!/Garrison 650/.test(card.text)) return fail(`Next line does not read the T2 garrison 650: "${card.text.slice(0, 260)}"`);
  const btn = await byTestId("tier-build-cradle");
  if (!btn) return fail("no raise button on the Cradle card");
  if (btn.h < 44) return fail(`raise button below the 44px floor: h=${btn.h}`);
  await screenshot(page, `${SHOTS}/tiers-2-cradle-ledger.png`);
  return pass(`ledger reads hold 100,000/1,000/500 · cost 400/30/8 · remains 99,600/970/492; button h=${Math.round(btn.h)}`);
});

await step("3.2", "tap Raise — charged exactly once, the bar runs", async () => {
  await dismissCard();
  const pre = (await readSave()).st;
  if (!(await tapTestId("tier-build-cradle"))) return fail("could not tap Raise");
  await sleep(3500);
  const prog = await byTestId("tier-progress-cradle");
  if (!prog) return fail("no progress block after the raise tap (bar law)");
  const { st } = await readSave();
  // Warplate and Codices never tick passively — they prove the exact
  // single charge. Supplies DO tick (farms pay while you watch), so
  // the supplies leg is a delta band around the one 400 charge.
  if (st.resources.warplate !== 970) return fail(`save warplate ${st.resources.warplate} — expected 970 (charged once)`);
  if (st.codices !== 492) return fail(`save codices ${st.codices} — expected 492 (charged once)`);
  const supDelta = pre.resources.supplies - st.resources.supplies;
  if (supDelta < 388 || supDelta > 400) return fail(`supplies delta ${supDelta} (pre ${pre.resources.supplies} → post ${st.resources.supplies}) — expected one 400 charge less passive ticks`);
  const job = st.buildingTiers?.builds?.cradle;
  if (!job || job.toTier !== 2) return fail(`no Tier 2 build on the save's clock: ${JSON.stringify(st.buildingTiers)}`);
  await screenshot(page, `${SHOTS}/tiers-3-cradle-rising.png`);
  return pass(`charged once (warplate 1000→970 · codices 500→492 · supplies −${supDelta} incl. ticks); Tier 2 rising with its bar: "${prog.text.slice(0, 80)}"`);
});

/** Backdate a running tier build until the save itself shows the
 *  tier landed (the server's write-through can race a single edit;
 *  retrying is the honest way to move the game's own clock). */
const completeBuild = async (id) => {
  // The job's clock is { startedAt, durationMs } — resolution reads
  // startedAt + durationMs inside advance(), which getState runs on
  // the RESPONSE state (the save file only persists on the next
  // mutation — the file is the wrong oracle for "landed"; the CARD
  // is what the player's device shows, and the callers assert it).
  // Backdate on disk, then reload several times so a load cycle is
  // guaranteed to see the backdated job; the caller's card read is
  // the verdict.
  for (let i = 0; i < 4; i++) {
    await editSave((st) => {
      const job = st.buildingTiers?.builds?.[id];
      if (job) job.startedAt -= 3 * 3600_000;
    });
    await reload();
  }
  return true;
};

await step("3.3", "the build lands — the card reads Tier 2", async () => {
  if (!(await completeBuild("cradle"))) return fail("the Cradle build never resolved on the save's clock");
  let card = null;
  for (let i = 0; i < 6 && !card; i++) {
    await dismissCard();
    card = await byTestId("tier-card-cradle");
    if (card) break;
    await tapNav("nav-colony");
    await sleep(1200);
    const keep = await evaluate(page, `(() => { const e = document.querySelector('[data-hotspot="keep"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
    if (keep) { await tap(page, keep.x, keep.y); await sleep(1600); }
    card = await byTestId("tier-card-cradle");
  }
  if (!card) return fail("tier-card-cradle absent after completion reload");
  if (!/Tier 2/.test(card.text)) return fail(`Cradle card does not read Tier 2 after the build: "${card.text.slice(0, 160)}"`);
  if (!/Garrison 650/.test(card.text)) return fail(`Now line does not read garrison 650 at Tier 2: "${card.text.slice(0, 200)}"`);
  await screenshot(page, `${SHOTS}/tiers-4-cradle-t2.png`);
  return pass("the card — what the player's device shows — reads Tier 2, garrison 650");
});

// ---------- Journey 4 — the effect reads on the Barracks' own page ----------
await step("4.1", "the Barracks reads the raised cap — 0 / 650", async () => {
  // Close the Great Hall overlay if it stands (Exit Law door).
  const back = await findBtn(/Back to colony/i);
  if (back) { await tap(page, back.x, back.y); await sleep(1200); }
  if (!(await goNav("nav-troops", "troops-tab"))) return fail("troops-tab never rendered");
  const tab = await byTestId("troops-tab");
  if (!tab) return fail("troops-tab never rendered");
  const t = await bodyText();
  if (!/\/\s*650/.test(t)) return fail(`garrison cap 650 not read on the Barracks page: "${t.slice(0, 300)}"`);
  await screenshot(page, `${SHOTS}/tiers-5-barracks-cap.png`);
  return pass("the Barracks' garrison readout carries the Cradle Tier 2 cap (650)");
});

// ---------- Journey 5 — the Lab rises under the raised trunk ----------
await step("5.1", "the Lab gate is open — raise the Lab, land Tier 2, burn reads 4", async () => {
  if (!(await goNav("nav-lab", "tier-card-lab"))) return fail("tier-card-lab never rendered");
  const gate = await byTestId("tier-gate-lab");
  if (gate) return fail(`the trunk gate still stands under a Tier 2 Cradle: "${gate.text}"`);
  if (!(await tapTestId("tier-build-lab"))) return fail("could not tap the Lab raise button");
  await sleep(3500);
  const prog = await byTestId("tier-progress-lab");
  if (!prog) return fail("no progress block on the Lab card after the tap");
  if (!(await completeBuild("lab"))) return fail("the Lab build never resolved on the save's clock");
  if (!(await goNav("nav-lab", "tier-card-lab"))) return fail("tier-card-lab absent after completion reload");
  const card = await byTestId("tier-card-lab");
  if (!card) return fail("tier-card-lab absent after completion");
  if (!/Tier 2/.test(card.text)) return fail(`Lab card does not read Tier 2: "${card.text.slice(0, 160)}"`);
  if (!/Ember burn 4/.test(card.text)) return fail(`Lab Now line does not read the T2 burn 4: "${card.text.slice(0, 200)}"`);
  await screenshot(page, `${SHOTS}/tiers-6-lab-t2.png`);
  return pass("the Lab stands at Tier 2 and its burn reads 4 embers a study — the owner's rule, live on the page");
});

console.log(`\n[tiers] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[tiers] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
