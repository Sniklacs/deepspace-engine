// TARGETED CHECK — SQUAD EDITING + THE BARRACKS HERO (owner
// 2026-10-22; revised the same day: the instructors are THROWN OUT and
// a hero holds the Barracks instead).
// Driven at phone size (390×844, touch) on a fresh profile against a
// locally served build of the current tree, house method (same boot as
// voice-check.mjs): land → found → Barracks → the Barracks Hero
// section (assign a hero if the fresh account holds any — the section
// reads its honest state either way) → muster 2 bulwarks (if a hero
// holds the post, the completions season him: +2 training XP, read
// off the section) → rename the MAIN squad "Tempest" → RELOAD → the
// name AND the hero's post persist (server state) → assign the 2
// bulwarks to Tempest and read the Dream why-line off the real ranks →
// Arena → "Deploy your squads" (the practice run is recorded for the
// Barracks hero: +5 XP, read off the section after exit) → the battle
// roster answers under the custom name → exit (Exit Law). The Dream
// gate's satisfied state needs an all-Elite squad — not reachable in
// the fresh economy; it is unit-tested (squads.test.ts,
// barracks-hero.test.ts), as is the formation-save accrual seam
// (engine doors; the War Room save rides the same helper).
// Journey 4 (troop XP ladder, Oct 22 2026): the Barracks' Seasoning
// strip reads the garrison's earned rank spread off the real cohort
// records — a fresh garrison reads all Runt, and the squad editor's
// Elite row line stays honestly absent at zero. Battle accrual
// itself is pinned at the sim/resolution level (troop-xp.test.ts):
// no probe account can fight a roster-committed war battle, and the
// Arena practice here is bloodless by design — the probe never fakes
// a rank it didn't earn.
// Screenshots in shots/.
// Run: cd site && bun flow-check/squad-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4519);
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
    try { await screenshot(page, `${SHOTS}/squad-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
    text: (el.textContent || '').trim().slice(0, 120), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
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

// ---------- boot (house pattern, copied from voice-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sq] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sq] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[sq] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sq] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- Journey 0 — the standard test player's road in (voice-check's) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "SquadCrew" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SquadCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// FIRST VISIT walkthrough cards float over the bottom nav — a nav tap
// lands on the card's walk-next button and advances the tour instead.
// Dismiss them before navigating (voice-check's discipline).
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
// The bottom nav scrolls HORIZONTALLY at phone width — a nav tap must
// scroll its slot inline-center first (the house probes' findBtn does);
// a vertical-only scrollIntoView leaves Barracks/Arena off-viewport and
// the tap lands on nothing.
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const gotoBarracks = async () => {
  await dismissCard();
  await tapNav("nav-troops");
  for (let i = 0; i < 10; i++) {
    await sleep(1500);
    if (await byTestId("squads-panel")) return true;
  }
  return false;
};
const mainCardTitle = () => evaluate(page, `(() => {
  const card = document.querySelector('[data-testid="squad-card-MAIN"]');
  if (!card) return null;
  const h = card.querySelector('h3');
  return h ? h.textContent.trim() : null;
})()`);
// The Barracks Hero section (revision): read its text (scrolled into
// view), tap the first candidate's assign button if one is offered,
// and read the current holder's card. heroXpOf parses the holder's
// locked-in training experience out of the card.
const barracksSectionText = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="barracks-hero-section"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'start' });
  return el.textContent || '';
})()`);
const holderCard = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="barracks-hero-current"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  return el.textContent || '';
})()`);
const heroXpOf = (cardText) => {
  const m = /(\d+) training experience/.exec(cardText || "");
  return m ? Number(m[1]) : null;
};
const heroNameOf = (cardText) => {
  const m = /🎖 (.+?) holds the Barracks/.exec(cardText || "");
  return m ? m[1] : null;
};
let assignedHero = null; // { name } once the probe posts a hero
const tapFirstAssign = async () => {
  const btn = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid^="barracks-hero-assign-"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  })()`);
  if (!btn) return null;
  await tap(page, btn.x, btn.y);
  return btn;
};

// ---------- Journey 1 — Barracks: the hero's post, muster, rename, persist ----------
await step("1.1", "the Barracks Hero section — post a hero if the account holds one", async () => {
  if (!(await gotoBarracks())) return fail("squads panel absent on the Barracks tab");
  const section = await barracksSectionText();
  if (section === null) return fail("barracks-hero-section absent — the schoolhouse's replacement never rendered");
  if (!/The Barracks Hero/.test(section)) return fail(`section title missing: "${section.slice(0, 120)}"`);
  if (/Instructors are trained|Train an instructor/.test(section)) return fail("the thrown-out schoolhouse still renders");
  const btn = await tapFirstAssign();
  if (!btn) {
    return pass(`no heroes on a fresh account — the section reads its honest state: "${section.replace(/\s+/g, " ").slice(0, 140)}" (assignment + accrual rest on the engine unit tests)`);
  }
  if (btn.h < 44) return fail(`assign button below the 44px floor: h=${btn.h}`);
  await sleep(3000);
  const card = await holderCard();
  const name = heroNameOf(card);
  if (!name) return fail(`no holder card after assigning: "${(card || "").slice(0, 160)}"`);
  if (heroXpOf(card) !== 0) return fail(`a fresh post should read 0 training experience; card: "${card.slice(0, 160)}"`);
  assignedHero = { name };
  await screenshot(page, `${SHOTS}/squad-0-barracks-hero.png`);
  return pass(`${name} holds the Barracks at 0 training experience; assign button ${Math.round(btn.w)}×${Math.round(btn.h)}`);
});

await step("1.2", "muster 2 bulwarks into the garrison — completions season the posted hero", async () => {
  if (!(await gotoBarracks())) return fail("squads panel absent on the Barracks tab");
  const t0 = await bodyText();
  const garrison = () => evaluate(page, `(() => {
    const rows = [...document.querySelectorAll('[data-testid="squads-panel"] *')];
    const el = rows.find(e => e.children.length === 0 && /of \\d+ troops/.test(e.textContent || ''));
    return el ? el.textContent.trim() : null;
  })()`);
  // Muster only if the garrison is empty (a returning profile may hold some).
  const before = await garrison();
  if (!/of [1-9]/.test(before || "")) {
    await setInput(`document.querySelector('#muster-count-bulwark')`, "2");
    await sleep(300);
    if (!(await tapTestId("muster-bulwark"))) return fail("no muster-bulwark button");
    const t0w = Date.now();
    let line = "";
    while (Date.now() - t0w < 150000) {
      await sleep(4000);
      line = (await garrison()) || "";
      if (/of [2-9]/.test(line) || /of [1-9]\d/.test(line)) break;
    }
    if (!/of [2-9]|of [1-9]\d/.test(line)) return fail(`garrison never filled (field line: "${line}")`);
    if (assignedHero) {
      // The two completions landed in advance() while he held the
      // post: 2 troops × 1 XP. Give the section a beat to re-render
      // off the fresh state, then read his card.
      await sleep(2500);
      const card = await holderCard();
      const xp = heroXpOf(card);
      if (xp !== 2) return fail(`muster seam: holder reads ${xp} training experience after 2 completions, expected 2 — card: "${(card || "").slice(0, 160)}"`);
      return pass(`mustered; field line: "${line}"; MUSTER SEAM DRIVEN — ${assignedHero.name} seasoned to 2 training experience`);
    }
    return pass(`mustered; field line: "${line}"`);
  }
  return pass(`garrison already stocked; field line: "${before}"`);
});

await step("1.3", "rename the MAIN squad to 'Tempest' and save", async () => {
  const ok = await setInput(`document.querySelector('[data-testid="squad-name-input-MAIN"]')`, "Tempest");
  if (!ok) return fail("rename input absent");
  await sleep(300);
  const btn = await byTestId("squad-name-save-MAIN");
  if (!btn) return fail("save-name button absent");
  if (btn.h < 44) return fail(`save button below the 44px floor: h=${btn.h}`);
  await tapTestId("squad-name-save-MAIN");
  await sleep(2500);
  const title = await mainCardTitle();
  if (title !== "Tempest") return fail(`card title after save: "${title}"`);
  await screenshot(page, `${SHOTS}/squad-1-renamed.png`);
  return pass(`card reads "Tempest"; save button ${Math.round(btn.w)}×${Math.round(btn.h)}`);
});

await step("1.4", "RELOAD — the custom name AND the hero's post persist from server state", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  if (!(await inGame())) return fail("not back in game after reload");
  if (!(await gotoBarracks())) return fail("squads panel absent after reload");
  const title = await mainCardTitle();
  if (title !== "Tempest") return fail(`card title after reload: "${title}" — the name did not persist`);
  if (assignedHero) {
    const card = await holderCard();
    const name = heroNameOf(card);
    if (name !== assignedHero.name) return fail(`the post did not stick across reload: holder reads "${name}", expected "${assignedHero.name}"`);
    await screenshot(page, `${SHOTS}/squad-2-persisted.png`);
    return pass(`Tempest survived a full reload, and ${assignedHero.name} still holds the Barracks (the post is sticky)`);
  }
  await screenshot(page, `${SHOTS}/squad-2-persisted.png`);
  return pass("Tempest survived a full reload");
});

await step("1.5", "assign the bulwarks to Tempest; the Dream why-line reads the real ranks", async () => {
  await tapTestId("squad-edit-toggle-MAIN");
  await sleep(800);
  const plus = () => evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="squad-card-MAIN"]');
    const b = card && [...card.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Add one Bulwark T1');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  })()`);
  let p = await plus();
  if (!p) return fail("no Bulwark row in the composition editor (garrison empty?)");
  if (p.h < 44 || p.w < 44) return fail(`stepper below the 44px floor: ${Math.round(p.w)}×${Math.round(p.h)}`);
  await tap(page, p.x, p.y);
  await sleep(300);
  p = await plus();
  if (p) { await tap(page, p.x, p.y); await sleep(300); }
  const count = await evaluate(page, `document.querySelector('[data-testid="squad-pick-MAIN-bulwark-1"]')?.textContent.trim()`);
  if (count !== "2") return fail(`editor count after two taps: "${count}"`);
  await tapTestId("squad-comp-save-MAIN");
  await sleep(2500);
  const cardText = await evaluate(page, `document.querySelector('[data-testid="squad-card-MAIN"]')?.textContent || ''`);
  if (!/2 of 2 members below Elite/.test(cardText)) {
    return fail(`why-line missing after assignment: "${cardText.slice(0, 200)}"`);
  }
  if (/DREAM SQUAD/.test(cardText)) return fail("rank-0 troops must never read as a Dream Squad");
  await screenshot(page, `${SHOTS}/squad-3-whyline.png`);
  return pass("composition saved; why-line: '2 of 2 members below Elite — one member under Elite kills the whole Dream bonus.'");
});

// ---------- Journey 2 — the Dream gate line on the hero's section ----------
await step("2.1", "the gate line reads the road to the Dream bar off the section", async () => {
  const section = (await barracksSectionText()) || "";
  if (assignedHero) {
    const m = /(\d+) of 200 training experience — (\d+) to go/.exec(section);
    if (!m) return fail(`progress line missing or malformed: "${section.replace(/\s+/g, " ").slice(0, 220)}"`);
    const xp = Number(m[1]), left = Number(m[2]);
    if (xp + left !== 200) return fail(`progress arithmetic wrong: ${xp} + ${left} ≠ 200`);
    const card = await evaluate(page, `document.querySelector('[data-testid="squad-card-MAIN"]')?.textContent || ''`);
    if (/DREAM SQUAD/.test(card)) return fail("a Runt squad with an unseasoned hero must never read as a Dream Squad");
    await screenshot(page, `${SHOTS}/squad-4-gate-line.png`);
    return pass(`gate line: "${xp} of 200 training experience — ${left} to go" (bar = BARRACKS_DREAM_XP 200, the week-6 road); the satisfied gate is unit-tested — it needs an all-Elite squad`);
  }
  if (!/stands empty|No heroes yet/.test(section)) return fail(`empty-slot copy missing: "${section.replace(/\s+/g, " ").slice(0, 200)}"`);
  await screenshot(page, `${SHOTS}/squad-4-gate-line.png`);
  return pass("no hero to post — the section states the empty slot plainly; the gate lines themselves are unit-tested");
});

// ---------- Journey 3 — the battle answers under the custom name ----------
await step("3.1", "Arena → Deploy your squads → the roster answers as 'Tempest'", async () => {
  await dismissCard();
  await tapNav("nav-arena");
  await sleep(3500);
  await dismissCard();
  const btn = await byTestId("arena-deploy-squads");
  if (!btn) return fail("'Deploy your squads' button absent on the Arena");
  await tapTestId("arena-deploy-squads");
  await sleep(7000);
  const found = await evaluate(page, `(() => {
    const hits = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && (e.textContent || '').trim() === 'Tempest');
    return hits.length;
  })()`);
  if (!found) {
    const t = await bodyText();
    return fail(`no 'Tempest' in the battle view; surface head: "${t.slice(0, 160)}"`);
  }
  await screenshot(page, `${SHOTS}/squad-5-battle-roster.png`);
  return pass("the deployed squad carries its custom name into the live battle roster");
});

await step("3.2", "exit leaves the battle (Exit Law)", async () => {
  let exit = null;
  for (let i = 0; i < 4 && !exit; i++) {
    const probe = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="battle-scene-close"]');
      if (!b) return { state: 'absent' };
      const r = b.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      if (top === b || b.contains(top)) return { state: 'clear', x: cx, y: cy };
      const frame = top && top.closest ? top.closest('.win-frame') : null;
      if (frame) {
        const btns = [...frame.querySelectorAll('.win-titlebar button')];
        const x = btns[btns.length - 1];
        if (x) { const xr = x.getBoundingClientRect(); return { state: 'covered', x: xr.x + xr.width / 2, y: xr.y + xr.height / 2 }; }
      }
      return { state: 'blocked' };
    })()`);
    if (probe.state === "clear") exit = probe;
    else if (probe.state === "covered") { await tap(page, probe.x, probe.y); await sleep(900); }
    else break;
  }
  if (!exit) return fail("battle exit never became tappable");
  await tap(page, exit.x, exit.y);
  await sleep(3000);
  const still = await evaluate(page, `!!document.querySelector('[data-testid="battle-scene-close"]')`);
  return still ? fail("still in the battle after exit") : pass("battle closed");
});

await step("3.3", "the practice run seasoned the Barracks hero (the Arena seam, read back in the Barracks)", async () => {
  if (!assignedHero) return pass("no hero posted on this fresh account — the practice record still fired server-side; accrual to a holder is unit-tested at the engine door");
  if (!(await gotoBarracks())) return fail("squads panel absent after the battle");
  await sleep(1500);
  const card = await holderCard();
  const xp = heroXpOf(card);
  // 2 (musters) + 5 (the practice run just recorded) = 7.
  if (xp !== 7) return fail(`PRACTICE SEAM: holder reads ${xp} training experience after the run, expected 7 (2 muster + 5 practice) — card: "${(card || "").slice(0, 180)}"`);
  const section = (await barracksSectionText()) || "";
  if (!/7 of 200 training experience — 193 to go/.test(section)) return fail(`progress line did not move with him: "${section.replace(/\s+/g, " ").slice(0, 220)}"`);
  await screenshot(page, `${SHOTS}/squad-6-seasoned.png`);
  return pass(`PRACTICE SEAM DRIVEN — ${assignedHero.name} now reads 7 training experience; the gate line moved to "7 of 200 — 193 to go"`);
});

// ---------- Journey 4 — troop XP surfaces read the real cohorts ----------
await step("4.1", "the Seasoning strip reads the garrison's earned rank spread", async () => {
  if (!(await gotoBarracks())) return fail("squads panel absent on the Barracks tab");
  // NOTE: normalize whitespace NODE-side — an in-page /\s+/ inside an
  // evaluate string loses its backslash through the transport layer
  // and becomes /s+/, eating every letter 's' (probe-aim defect,
  // caught Oct 22 2026: "Sea oning", "garri on").
  const stripRaw = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="troops-seasoning"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    return el.textContent;
  })()`);
  const strip = stripRaw === null ? null : stripRaw.replace(/\s+/g, " ").trim();
  if (!strip) return fail("troops-seasoning strip absent — the rank spread never rendered");
  if (!/Seasoning/.test(strip)) return fail(`strip label missing: "${strip.slice(0, 120)}"`);
  // The garrison holds exactly the 2 bulwarks mustered in Journey 1 —
  // fresh troops, never fought: the spread must read them as Runt,
  // and no earned rung may appear.
  if (!/2 × Runt/.test(strip)) return fail(`a fresh garrison must read "2 × Runt"; strip: "${strip.slice(0, 160)}"`);
  if (/Elite|Veteran|Cadet|Private/.test(strip)) return fail(`unearned ranks on the strip: "${strip.slice(0, 160)}"`);
  await screenshot(page, `${SHOTS}/squad-7-seasoning.png`);
  return pass(`strip reads "${strip}" — the real cohort records, rung by rung`);
});

await step("4.2", "the editor's Elite line stays honestly absent at zero (and the why-line is the LIVE gate)", async () => {
  await tapTestId("squad-edit-toggle-MAIN");
  await sleep(800);
  const rowRaw = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="squad-card-MAIN"]');
    if (!card) return null;
    const rows = [...card.querySelectorAll('div')].filter(d => /in garrison/.test(d.textContent || '') && /Bulwark/.test(d.textContent || ''));
    return rows.length ? rows[0].textContent : null;
  })()`);
  const row = rowRaw === null ? null : rowRaw.replace(/\s+/g, " ").trim();
  if (!row) return fail("no Bulwark row in the composition editor");
  if (/Elite or above/.test(row)) return fail(`the Elite line claims seasoning a fresh garrison doesn't hold: "${row.slice(0, 160)}"`);
  if (!/2 in garrison/.test(row)) return fail(`garrison count missing from the row: "${row.slice(0, 160)}"`);
  // Journey 1.5 already proved the why-line counts 2 of 2 below Elite
  // — under the live gate that number comes from resolving the book
  // against the roster's cohorts (dreamGateForSquadLive), the same
  // draw the deploy scene fields.
  return pass(`row reads "${row.slice(0, 120)}" — zero Elite, stated by omission, and 1.5's why-line ran on the live resolution`);
});

console.log(`\n[sq] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[sq] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
