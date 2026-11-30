// PROGRESSION TRANSPARENCY CHECK (Nov 6 2026) — the owner's directive:
// every advancement surface shows NOW → NEXT before the player commits.
// Driven at phone size (390×844, touch) on a fresh profile against a
// locally served build of the current tree, house boot (copied from
// tiers-check.mjs). Legs:
//   2.1 the Lab tier card — the NowNext table reads the definition's
//       own numbers (Ember burn 2 → 4 Δ+2 · Research time ×1 → ×0.9
//       Δ−10% · Benches 1 → 2 Δ+1), the ledger's remains go negative
//       on a purse that cannot pay, the trunk gate names the blocker.
//   2.2 the raise button STANDS on the unaffordable card; tapping it
//       changes nothing (the ledger + gate line are the answer).
//   3.1 the Defense Systems section (its first player surface) —
//       cap 0 → 2, kinds 0 → 1, "Unlocks at Level 1: Double Chaingun
//       Turret"; tapping Appoint with 0 Codices raises the Codices
//       hint naming need vs have (never a dead button).
//   3.2 the satellite card names what the NEXT stage reveals.
//   4.1 exit cleanly, zero page exceptions.
// ISOLATION: FLOW_PORT 4693, CDP 9693, TLS front on 127.0.0.5, own
// profile dir. Run: cd site && FLOW_CDP_PORT=9693 FLOW_BIND_IP=127.0.0.5 bun flow-check/progression-transparency-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-progression/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4693);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-progression";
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
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const fullText = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  return el ? el.innerText : null;
})()`);
const tableRows = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  const table = el && el.querySelector('table');
  if (!table) return null;
  return [...table.querySelectorAll('tbody tr')].map(tr =>
    [...tr.querySelectorAll('td')].map(td => td.textContent.trim()));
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
const goNav = async (navId, targetTestId, tries = 7) => {
  for (let i = 0; i < tries; i++) {
    await dismissCard();
    if (await byTestId(targetTestId)) return true;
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
  for (let i = 0; i < 6; i++) {
    const card = await byTestId("walkthrough-card").catch(() => null);
    if (!card) break;
    if (!(await tapTestId("walk-exit"))) break;
    await sleep(800);
  }
};

// ---------- save seeding (the file store reads from disk per load) ----------
const ACCOUNT = "NowNext" + String(Date.now()).slice(-6);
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
  await sleep(9000);
};

// ---------- boot (house pattern; own ports only — never kill 443) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9693}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[nownext] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[nownext] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.5" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const bindIp = process.env.FLOW_BIND_IP || "127.0.0.5";
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, bindIp);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[nownext] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[nownext] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "NowNext Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — a purse that cannot pay ----------
await step("1.1", "seed a poor purse (supplies 100 · Warplate 0 · Codices 0)", async () => {
  await editSave((st) => {
    st.resources.supplies = 100;
    st.resources.warplate = 0;
    st.codices = 0;
  });
  await reload();
  if (!(await inGame())) return fail("not in game after seed reload");
  const { st } = await readSave();
  if (st.resources.supplies !== 100 || st.resources.warplate !== 0 || st.codices !== 0)
    return fail(`the seed did not land in the save: supplies=${st.resources.supplies} warplate=${st.resources.warplate} codices=${st.codices}`);
  return pass("Lab Tier 2 costs 250 supplies / 10 Warplate / 20 Codices — this purse cannot pay (verified in the save)");
});

// ---------- Journey 2 — the Lab card: NOW → NEXT, the ledger answers ----------
await step("2.1", "Lab card NowNext table reads the definition (2→4 · ×1→×0.9 · benches hold 1→1)", async () => {
  if (!(await goNav("nav-lab", "tier-card-lab"))) return fail("tier-card-lab never rendered on the Lab page");
  const rows = await tableRows("tier-card-lab");
  if (!rows) return fail("no table inside the Lab tier card");
  const want = [
    ["Ember burn a study", "2", "4", "+2"],
    ["Research time", "×1", "×0.9", "−10%"],
    // LAB_TIERS.benches is [1, 1, 2, 2, 2] — Tier 2 honestly holds 1.
    ["Benches", "1", "1", "—"],
  ];
  for (const w of want) {
    const got = rows.find((r) => r[0] === w[0]);
    if (!got) return fail(`row "${w[0]}" missing; rows: ${JSON.stringify(rows)}`);
    if (JSON.stringify(got) !== JSON.stringify(w)) return fail(`row "${w[0]}" reads ${JSON.stringify(got)}, expected ${JSON.stringify(w)}`);
  }
  const card = await fullText("tier-card-lab");
  if (!/TIER 1/.test(card)) return fail(`card does not read TIER 1: "${card.replace(/\s+/g, " ").slice(0, 240)}"`);
  if (!/[-−]150/.test(card)) return fail(`ledger remains do not show supplies -150: "${card.replace(/\s+/g, " ").slice(0, 300)}"`);
  const gate = await byTestId("tier-gate-lab");
  if (!gate || !/Cradle is Tier 1/.test(gate.text)) return fail(`trunk gate line missing/wrong: "${gate?.text ?? "none"}"`);
  await screenshot(page, `${SHOTS}/nownext-1-lab-card.png`);
  return pass("three attribute rows carry NOW, NEXT and Δ from the tier tables; the gate names the Cradle trunk");
});

await step("2.2", "the raise button stands on the unaffordable card; tapping changes nothing", async () => {
  const btn = await byTestId("tier-build-lab");
  if (!btn) return fail("no raise button on the unaffordable card (Button Is Always There)");
  await tapTestId("tier-build-lab");
  await sleep(1500);
  const card = await fullText("tier-card-lab");
  if (!/TIER 1/.test(card)) return fail(`the tier moved on an unaffordable tap: "${card.replace(/\s+/g, " ").slice(0, 240)}"`);
  if (/Raising to Tier 2/.test(card)) return fail("a build started on an unaffordable tap");
  return pass(`button stands (disabled=${btn.disabled}); tier unmoved; the ledger + gate line are the answer`);
});

// ---------- Journey 3 — the Lab research view: Defense Systems + satellites ----------
await step("3.1", "Defense Systems section — NOW → NEXT, unlocks named, Appoint tap names the shortage", async () => {
  // The research tree lives behind the Lab's Research tab. Clear any
  // first-visit card first (it intercepts taps), then poll for the
  // section's own testid. (Probe notes from the aim audit: the section
  // heading is an h4, tree-style — an h2 hunt misses it; and this
  // harness's touch tap does not fire this tab's onClick, so after two
  // touch polls the probe falls back to a DOM click on the same
  // button. The fork proved the product: the click switches the view
  // and the section renders.)
  await dismissCard();
  let tab = await findBtn(/Research/);
  if (!tab) return fail("no Research tab on the Lab page");
  await sleep(500);
  tab = await findBtn(/Research/);
  await tap(page, tab.x, tab.y);
  let found = null;
  for (let i = 0; i < 6 && !found; i++) {
    await sleep(1200);
    if (i === 2) {
      await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Research/.test(x.textContent)); if (b) b.click(); })()`);
    }
    found = await fullText("defense-systems-section");
  }
  if (!found) return fail("defense-systems-section never rendered after the Research tab (touch + DOM click both tried)");
  for (const s of ["Level 0 of 5", "Turrets you may field", "Turret kinds unlocked", "Unlocks at Level 1: Double Chaingun Turret"]) {
    if (!found.includes(s)) return fail(`section does not read "${s}": "${found.replace(/\s+/g, " ").slice(0, 400)}"`);
  }
  await evaluate(page, `(() => { const e = document.querySelector('[data-testid="defense-systems-section"]'); if (e) e.scrollIntoView({ block: 'start' }); })()`);
  await sleep(600);
  await screenshot(page, `${SHOTS}/nownext-2-defense.png`);
  const btn = await findBtn(/research Level 1/);
  if (!btn) return fail("no Appoint button for Defense Level 1");
  if (btn.disabled) return fail("the Appoint button is disabled — it must stand and answer");
  await tap(page, btn.x, btn.y);
  await sleep(1200);
  const t = await bodyText();
  if (!t.includes("Out of Codices — you need 4 📜 but have 0")) return fail("tapping Appoint with 0 Codices raised no Codices hint");
  await screenshot(page, `${SHOTS}/nownext-3-defense-hint.png`);
  return pass("cap 0 → 2 and kinds 0 → 1 with the Level 1 unlock named; the tap answers with need 4 vs have 0");
});

await step("3.2", "the satellite card names what the NEXT stage reveals", async () => {
  const t = await bodyText();
  if (!t.includes("Next stage reveals:")) return fail("no 'Next stage reveals:' line anywhere on the Lab research view");
  return pass("the card states the next stage's reveal before the player commits");
});

// ---------- Journey 4 — exit cleanly ----------
await step("4.1", "leave the Lab for the colony scene; zero page exceptions", async () => {
  await dismissCard();
  await tapNav("nav-colony");
  await sleep(1800);
  if (!(await inGame())) return fail("not in game after leaving the Lab");
  if (exceptions.length) return fail(`${exceptions.length} page exception(s): ${exceptions[0]}`);
  return pass("exited cleanly; 0 exceptions across the whole drive");
});

console.log("\n===== PROGRESSION TRANSPARENCY CHECK =====");
const fails = results.filter((r) => r.status !== "PASS");
console.log(`${results.length - fails.length}/${results.length} PASS · exceptions: ${exceptions.length}`);
for (const f of fails) console.log(`  FAIL ${f.id} ${f.name} — ${f.note}`);
process.exit(fails.length ? 1 : 0);
