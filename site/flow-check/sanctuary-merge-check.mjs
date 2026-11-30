// SANCTUARY-MERGE-CHECK — THE SAMITRA SANCTUARY ON THE MERGED TREE
// (xsolla-paystation after the sanctuary merge + fold-ins, Oct 22
// 2026). Driven at phone size (390×844, touch) on a fresh profile
// against a locally served build of the current tree, house method
// (same boot as sanctuary-check.mjs):
//
//   1. the branch probe's journeys, unchanged: the Sanctuary door →
//      the page → capacity readout (0 of 20) → honest empty states
//      (empty ward, no wounded, keeper vacant) → the four study
//      lines → the Codices gate line → the 44px button floor;
//   2. THE FOLD-IN, driven: one hero seeded into the save (the
//      xppacks/merge-check pattern — heroes are earned, never
//      seeded by the game, so the probe seeds the SAVE, not the
//      fiction) → the Loadout assignment desk shows FOUR field
//      cards (helm, exploration, barracks, SANCTUARY) → Azazel-3 is
//      posted to the Sanctuary THROUGH THE DESK (select + assign) →
//      the desk's sanctuary card reads him back → the Sanctuary
//      page's keeper section names him as the current keeper and
//      the vacant state is gone.
//
// WHAT THIS PROBE DOES NOT DRIVE, honestly: wounded intake and a
// healing completion (a fresh account has no wounded — they are
// made by resolved war battles), keeper XP accrual, the comms
// admission order, and the debrief sanctuary message (its day roll
// cannot be driven honestly in-session). Those are pinned at the
// unit level: sanctuary.test.ts, comms.test.ts (the ward, end to
// end), debrief.test.ts (the Sanctuary check-in).
// Screenshots in shots/.
// Run: cd site && bun flow-check/sanctuary-merge-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4521);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
const W = 390, H = 844;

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
    try { await screenshot(page, `${SHOTS}/sanctmerge-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
    text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 200), disabled: !!el.disabled,
    inView: r.top >= 0 && r.bottom <= ${H} && r.left >= 0 && r.right <= ${W} };
})()`);
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
async function waitForTestId(id, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await hasTestId(id).catch(() => false)) return true;
    await sleep(1000);
  }
  return false;
}
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await sleep(350);
  const el2 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  await tap(page, (el2 ?? el).x, (el2 ?? el).y);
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
  for (let i = 0; i < 5; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
};
const answerDebrief = async () => {
  if (!(await hasTestId("debrief-window").catch(() => false))) return;
  if (await hasTestId("debrief-later")) { await tapTestId("debrief-later"); await sleep(1200); }
  if (await hasTestId("debrief-window")) {
    if (await hasTestId("debrief-get")) { await tapTestId("debrief-get"); await sleep(1500); }
    if (await hasTestId("debrief-close")) { await tapTestId("debrief-close"); await sleep(1200); }
  }
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sanct-merge] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sanct-merge] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[sanct-merge] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sanct-merge] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "SanctMerge" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SanctMerge Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the Sanctuary door and the honest empty house ----------
await step("1.1", "the Sanctuary door — its own slot in the nav, its own page", async () => {
  await dismissCard();
  await answerDebrief();
  if (!(await tapNav("nav-sanctuary"))) return fail("nav-sanctuary slot absent from the bottom nav");
  if (!(await waitForTestId("sanctuary-tab", 20000))) return fail("sanctuary-tab never rendered after tapping its door");
  const t = await bodyText();
  if (!/Samitra Sanctuary/.test(t)) return fail("the house's name missing from its own page");
  await screenshot(page, `${SHOTS}/sanctmerge-1-door.png`);
  return pass("door tapped → the Sanctuary page renders under its own name");
});

await step("1.2", "capacity readout — the ledgered roof, 0 of 20 beds; the ward stands empty", async () => {
  const cap = await byTestId("sanctuary-capacity");
  if (!cap) return fail("sanctuary-capacity readout absent");
  if (!/0\s*\/\s*20/.test(cap.text)) return fail(`capacity readout wrong on a fresh house: "${cap.text}"`);
  if (!(await byTestId("sanctuary-ward-empty"))) return fail("the empty-ward state never rendered");
  return pass(`capacity reads "${cap.text}"; the ward stands empty and says so`);
});

await step("1.3", "admissions — the honest no-wounded state, with the half-health rule stated", async () => {
  const full = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="sanctuary-no-wounded"]'); return e ? (e.textContent || '').replace(/\\s+/g, ' ').trim() : null; })()`);
  if (!full) return fail("sanctuary-no-wounded state absent");
  if (!/half health/.test(full)) return fail(`the unadmitted-wounded rule isn't stated: "${full.slice(0, 200)}"`);
  return pass(`reads: "${full.slice(0, 130)}…"`);
});

await step("1.4", "the keeper's post — vacant, and no heroes to post on a fresh account", async () => {
  if (!(await byTestId("sanctuary-keeper-vacant"))) return fail("sanctuary-keeper-vacant state absent");
  const t = await bodyText();
  if (!/No heroes yet/.test(t)) return fail("the no-heroes line missing from the keeper section");
  return pass("post stands empty and honest; heroes are earned, and this account has none");
});

await step("1.5", "the house's studies — four lines, Study buttons at the 44px floor; the Codices gate explains itself", async () => {
  await evaluate(page, `document.querySelector('[data-testid="sanctuary-research"]')?.scrollIntoView({block:'start'})`);
  await sleep(600);
  for (const line of ["keeper", "speed", "cost", "capacity"]) {
    if (!(await byTestId(`sanctuary-line-${line}`))) return fail(`research line card missing: ${line}`);
    const btn = await byTestId(`sanctuary-study-${line}`);
    if (!btn) return fail(`study button missing on line: ${line}`);
    if (btn.h < 44) return fail(`study button below the 44px floor on ${line}: h=${btn.h}`);
  }
  if (!(await tapTestId("sanctuary-study-capacity"))) return fail("couldn't tap the More Beds study button");
  await sleep(800);
  const gate = await byTestId("sanctuary-gate");
  if (!gate) return fail("no gate line after tapping Study with 0 Codices");
  if (!/Codices/.test(gate.text) || !/earn/i.test(gate.text)) return fail(`gate line doesn't name the gate and the way forward: "${gate.text}"`);
  const card = await byTestId("sanctuary-line-capacity");
  if (!/Level 0 of 5/.test(card.text)) return fail(`a gated tap still advanced the line: "${card.text.slice(0, 120)}"`);
  await screenshot(page, `${SHOTS}/sanctmerge-2-studies.png`);
  return pass(`four lines ≥44px; gate reads: "${gate.text}"`);
});

await step("1.6", "every button on the page meets the 44px floor", async () => {
  const small = await evaluate(page, `(() => {
    const root = document.querySelector('[data-testid="sanctuary-tab"]');
    if (!root) return null;
    return [...root.querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(); return { text: (b.textContent || '').trim().slice(0, 30), h: Math.round(r.height) }; }).filter(x => x.h > 0 && x.h < 44);
  })()`);
  if (small === null) return fail("sanctuary-tab vanished before the audit");
  if (small.length) return fail(`buttons under 44px: ${JSON.stringify(small.slice(0, 4))}`);
  return pass("all visible Sanctuary buttons ≥44px");
});

// ---------- Journey 2 — THE FOLD-IN: the keeper post via the unified desk ----------
// Seed ONE earned hero into the save (the file store is the game's
// own truth — the merge-check pattern), then reload so the client
// snapshot and the server agree before anyone reads them.
async function seedHero() {
  const p = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
  const raw = JSON.parse(await readFile(p, "utf-8"));
  const st = raw.games[raw.activeGameId];
  const d = new Date();
  const day = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
  st.earnedHeroes = [{
    id: "azazel-3", name: "Azazel-3, the Teacher", race: "watchers", role: "tank",
    earnedBy: "hero_first_breach", xp: 0, unspentPoints: 0, xpPointsGranted: 0,
    specialization: null, attributes: { power: 3, guard: 6, craft: 1, presence: 3 },
    day, dayXp: 0, energyWeek: { cycleId: null, spent: 0 },
  }];
  await writeFile(p, JSON.stringify(raw));
}
await seedHero();
await page.send("Page.reload", {}).catch(() => {});
await sleep(12000);

await step("2.1", "the Loadout assignment desk shows FOUR fields — the sanctuary card stands among them, vacant", async () => {
  await dismissCard();
  await answerDebrief();
  const nav = await findBtn("Loadout", true);
  if (!nav) return fail("no Loadout nav");
  await tap(page, nav.x, nav.y);
  await sleep(3000);
  await dismissCard();
  if (!(await waitForTestId("escort-desk", 15000))) return fail("the assignment desk never rendered");
  for (const f of ["helm", "exploration", "barracks", "sanctuary"]) {
    if (!(await hasTestId(`escort-current-${f}`))) return fail(`desk is missing the ${f} field card — the registry is not unified in the render`);
  }
  const cur = await byTestId("escort-current-sanctuary");
  if (!cur || /Azazel/.test(cur.text)) return fail(`the sanctuary card should stand vacant before the post: "${cur?.text}"`);
  await screenshot(page, `${SHOTS}/sanctmerge-3-desk.png`);
  return pass("helm + exploration + barracks + sanctuary cards all stand on the one desk; sanctuary vacant");
});

await step("2.2", "post Azazel-3 to the Sanctuary THROUGH THE DESK — select, assign, the card reads him back", async () => {
  const picked = await evaluate(page, `(() => {
    const sel = document.querySelector('[data-testid="escort-select-sanctuary"]');
    if (!sel) return false;
    sel.scrollIntoView({ block: 'center' });
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(sel), 'value');
    p.set.call(sel, 'azazel-3');
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return sel.value === 'azazel-3';
  })()`);
  if (!picked) return fail("could not pick Azazel-3 in the sanctuary card's select");
  await sleep(600);
  const btn = await byTestId("escort-assign-sanctuary");
  if (!btn) return fail("no escort-assign-sanctuary button");
  if (btn.disabled) return fail("the assign button stayed disabled after the pick");
  if (btn.h < 44) return fail(`assign button under the floor: h=${Math.round(btn.h)}`);
  if (!(await tapTestId("escort-assign-sanctuary"))) return fail("could not tap the assign button");
  await sleep(2500);
  const cur = await byTestId("escort-current-sanctuary");
  if (!cur || !/Azazel-3/.test(cur.text)) return fail(`after the assign, the sanctuary card does not read the posted hero: "${cur?.text}"`);
  await screenshot(page, `${SHOTS}/sanctmerge-4-assigned.png`);
  return pass(`posted through the desk; the card reads "${cur.text}"`);
});

await step("2.3", "the Sanctuary page names its keeper — the post is the desk's post, read from the one registry", async () => {
  if (!(await tapNav("nav-sanctuary"))) return fail("nav-sanctuary slot absent");
  if (!(await waitForTestId("sanctuary-tab", 20000))) return fail("sanctuary-tab never rendered");
  if (!(await waitForTestId("sanctuary-keeper-current", 15000))) return fail("sanctuary-keeper-current never rendered — the page does not read the desk's post");
  const cur = await byTestId("sanctuary-keeper-current");
  if (!/Azazel-3/.test(cur.text)) return fail(`the keeper section does not name the posted hero: "${cur.text}"`);
  if (await hasTestId("sanctuary-keeper-vacant")) return fail("the vacant state still renders beside a posted keeper");
  await screenshot(page, `${SHOTS}/sanctmerge-5-keeper.png`);
  return pass(`the page's keeper reads "${cur.text.slice(0, 90)}" — one registry, two readers`);
});

console.log(`\n[sanct-merge] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[sanct-merge] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
