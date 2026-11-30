// TARGETED CHECK — EXPERIENCE PACKS (owner 2026-10-22, game/store-offers.ts
// §4). Driven end to end at phone size (390×844, touch) on a fresh profile
// against a locally served build of the current tree, house method (same
// boot as oracle-check.mjs): land as the standard test player → found →
// seed the save (20,000 Votives + ONE earned hero, Azazel-3 at 0 XP — the
// owner's anchor scenario: a new player, one hero) → the Ledger shows the
// three packs with the full breakdown (XP · share of the road · the $ size
// · price · play comparison) on the $500 road → buy Field Notes twice on
// the Votives rail → apply one IN THE STORE (picker + Ledger line +
// receipt) → close (Exit Law) → the Heroes Hall strip shows the held pack
// → apply the second FROM THE HERO'S CARD (two-tap confirm) → the SAVE
// FILE is the final judge: hero at 100 XP, packs spent, 1,000 Votives gone.
// Run: cd site && bun flow-check/xppacks-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4517);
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
    try { await screenshot(page, `${SHOTS}/xppacks-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
    text: (el.textContent || '').trim().slice(0, 300), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapClusterBtn = async (id) => {
  const pt = await evaluate(page, `(() => {
    const e = document.querySelector('[data-testid="${id}"]');
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, right: r.right };
  })()`);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
};
const cardEl = (packId) => evaluate(page, `(() => {
  const e = document.querySelector('[data-testid="store-xppack-${packId}"]');
  if (!e) return null;
  e.scrollIntoView({ block: 'center' });
  return { text: e.textContent.replace(/\\s+/g, ' ').trim() };
})()`);
// textContent, NOT innerText: Chrome's innerText clips to the sheet's
// visible window, so a section heading scrolled above the fold reads as
// absent while sitting in the DOM (proven in the debug drive — the cards
// were perfect; the probe's text source was the defect).
const bodyTextC = () => evaluate(page, `document.body.textContent.replace(/\\s+/g, ' ')`);
const measureInCard = (packId, selector) => evaluate(page, `(() => {
  const card = document.querySelector('[data-testid="store-xppack-${packId}"]');
  if (!card) return null;
  const b = card.querySelector('${selector}');
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { w: r.width, h: r.height, text: b.textContent.trim().slice(0, 80) };
})()`);
const waitFor = async (fn, ms = 9000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(600);
  }
  return null;
};
const tapInCard = async (packId, selector) => {
  const pt = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="store-xppack-${packId}"]');
    if (!card) return null;
    const b = card.querySelector('${selector}');
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 80) };
  })()`);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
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
  // Leave any running lesson through the card's OWN Exit control
  // ([data-testid="tutorial-leave"], the Exit-Law ✕) and verify it is
  // gone. The generic text-hunt this probe started with found the card's
  // wrapper and tapped a stranger ✕ — the card (a fixed overlay) stayed
  // up and ate the store taps at its center, which elementFromPoint
  // proved: the buy button's center point belonged to the card's eyebrow
  // paragraph. Poll: the card can render a beat after the surface does.
  for (let i = 0; i < 8; i++) {
    const card = await byTestId("tutorial-card");
    if (!card) {
      if (i >= 2) return;
      await sleep(1200);
      continue;
    }
    if (!(await tapTestId("tutorial-leave"))) return;
    await sleep(1000);
  }
};

const dismissWalkthrough = async () => {
  // The guided tour (WalkthroughCard) parks its Next button over the
  // bottom nav — elementFromPoint at nav-heroes' center returns
  // walk-next, so a coordinate tap on the tab feeds the tour instead.
  // Leave the tour through its OWN Exit control (walk-exit), the way a
  // player who wants the Hall would, and verify it is gone.
  for (let i = 0; i < 6; i++) {
    const card = await byTestId("walkthrough-card");
    if (!card) {
      if (i >= 2) return;
      await sleep(1000);
      continue;
    }
    if (!(await tapTestId("walk-exit"))) return;
    await sleep(1000);
  }
};

// ---------- save seeding (the file store reads from disk per load) ----------
let ACCOUNT = "";
const savePath = () => `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
async function editSave(fn) {
  const raw = JSON.parse(await readFile(savePath(), "utf-8"));
  const st = raw.games[raw.activeGameId];
  fn(st);
  await writeFile(savePath(), JSON.stringify(raw));
}
// The game's own HeroUnit shape (newHeroUnit output for azazel-3) — the
// owner's anchor scenario: a new player, ONE hero, fresh at 0 XP.
async function seedWalletAndHero() {
  const d = new Date();
  const day = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
  await editSave((st) => {
    st.currency.votives = 20000;
    st.earnedHeroes = [{
      id: "azazel-3", name: "Azazel-3, the Teacher", race: "watchers", role: "tank",
      earnedBy: "hero_first_breach", xp: 0, unspentPoints: 0, xpPointsGranted: 0,
      specialization: null, attributes: { power: 3, guard: 6, craft: 1, presence: 3 },
      day, dayXp: 0, energyWeek: { cycleId: null, spent: 0 },
    }];
  });
}
const reload = async () => {
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
};

// ---------- boot (house pattern, copied from oracle-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[xp] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[xp] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[xp] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[xp] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
ACCOUNT = "FlowCrew" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "FlowCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — seed, open the Ledger, read the breakdown ----------
await step("1.1", "the three packs on the shelf, with the full breakdown on the $500 road", async () => {
  await seedWalletAndHero();
  await reload();
  if (!(await inGame())) return fail("not in game after seed reload");
  await dismissCard();
  const door = await tapClusterBtn("ribbon-ledger");
  if (!door) return fail("no Ledger door in the ribbon");
  await sleep(2500);
  const card = await cardEl("field-notes");
  if (!card) return fail("the Ledger opened without the Experience Packs section (no field-notes card)");
  const t = await bodyTextC();
  if (!/Experience Packs/.test(t)) return fail("section heading missing");
  if (!/5,000 experience/.test(t) || !/\$500 bought straight through/.test(t)) return fail("the road line (5,000 XP · $500 straight through) missing");
  if (!/heroes themselves are never sold/i.test(t)) return fail("the section does not state the doctrine (heroes never sold)");
  const want = {
    "field-notes": ["Field Notes", "+50 experience", "1% of the full road", "the $5 size", "a day of the hardest earning", "Buy · 500 Votives", "Held: 0"],
    "seasoned-tome": ["Seasoned Tome", "+100 experience", "2% of the full road", "the $10 size", "two and a half days", "Buy · 1,000 Votives"],
    "a-life-at-war": ["A Life at War", "+500 experience", "10% of the full road", "the $50 size", "twelve and a half days", "Buy · 5,000 Votives"],
  };
  for (const [id, needles] of Object.entries(want)) {
    const c = await cardEl(id);
    if (!c) return fail(`no card for ${id}`);
    for (const n of needles) if (!c.text.includes(n)) return fail(`${id} card missing "${n}" (card: ${c.text.slice(0, 220)})`);
  }
  const buyBtn = await measureInCard("field-notes", '[data-testid="store-buy"]');
  if (!buyBtn) return fail("field-notes card has no live buy button");
  if (buyBtn.h < 44) return fail(`buy button under the 44px floor: h=${buyBtn.h}`);
  await screenshot(page, `${SHOTS}/xppacks-1-store.png`);
  return pass(`all three cards carry XP · road share · $ size · play comparison · price; road line reads 5,000 XP / $500; buy h=${Math.round(buyBtn.h)}`);
});

// ---------- Journey 2 — buy Field Notes twice on the Votives rail ----------
await step("2.1", "buy Field Notes ×2 — held count climbs, receipts name the pack", async () => {
  for (const n of [1, 2]) {
    const btn = await tapInCard("field-notes", '[data-testid="store-buy"]');
    if (!btn) return fail(`buy #${n}: no live buy button on the card`);
    const notice = await waitFor(async () => {
      const el = await byTestId("store-offer-notice");
      return el && /Field Notes/.test(el.text) ? el : null;
    });
    if (!notice) {
      const err = await byTestId("store-buy-error");
      const c = await cardEl("field-notes");
      return fail(`buy #${n}: no receipt naming the pack (error panel: ${err?.text ?? "none"}; card: ${c?.text.slice(0, 160)})`);
    }
    const c = await cardEl("field-notes");
    if (!c.text.includes(`Held: ${n}`)) return fail(`buy #${n}: card does not read Held: ${n} (${c.text.slice(0, 200)})`);
  }
  return pass("two real purchases landed; the card counts Held: 2 and each receipt named Field Notes");
});

// ---------- Journey 3 — apply one pack IN THE STORE ----------
await step("3.1", "store apply: Ledger line first, then the receipt with the new standing", async () => {
  const c = await cardEl("field-notes");
  if (!/Apply to a hero/.test(c.text)) return fail("held packs show no apply block");
  if (!/Azazel-3, the Teacher gains 50 experience/.test(c.text)) return fail(`the Ledger line does not name hero + gain (${c.text.slice(0, 260)})`);
  if (!/Level 1 → 1/.test(c.text) || !/1 held after/.test(c.text)) return fail("the Ledger line does not project level + held-after");
  const applyBtn = await byTestId("store-xppack-apply-field-notes");
  if (!applyBtn) return fail("no apply button on the card");
  if (applyBtn.h < 44) return fail(`apply button under the 44px floor: h=${applyBtn.h}`);
  if (!(await tapTestId("store-xppack-apply-field-notes"))) return fail("apply tap missed");
  const notice = await waitFor(async () => {
    const el = await byTestId("store-offer-notice");
    return el && /Applied/.test(el.text) ? el : null;
  });
  if (!notice) {
    const err = await byTestId("store-buy-error");
    return fail(`no applied receipt (error panel: ${err?.text ?? "none"})`);
  }
  if (!/Azazel-3, the Teacher gained 50 experience/.test(notice.text)) return fail(`receipt does not name hero + amount (${notice.text})`);
  if (!/now Level 1/.test(notice.text) || !/1 left/.test(notice.text)) return fail(`receipt does not name the new standing (${notice.text})`);
  const after = await cardEl("field-notes");
  if (!after.text.includes("Held: 1")) return fail("card did not drop to Held: 1 after applying");
  await screenshot(page, `${SHOTS}/xppacks-2-receipt.png`);
  return pass(`receipt: "${notice.text.slice(0, 110)}"; one pack remains held`);
});

// ---------- Journey 4 — close (Exit Law), apply the second in the Hall ----------
await step("4.1", "Heroes Hall: the strip counts the held pack; the hero's card applies it (two-tap confirm)", async () => {
  const closeBtn = await evaluate(page, `(() => { const d = document.querySelector('[role="dialog"]'); if (!d) return null; const b = d.querySelector('button[aria-label="Close"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, w: r.width }; })()`);
  if (!closeBtn || closeBtn.h < 44) return fail(`store close under the Exit-Law floor: ${JSON.stringify(closeBtn)}`);
  await tap(page, closeBtn.x, closeBtn.y);
  await sleep(1500);
  if (await cardEl("field-notes")) return fail("the Ledger did not close");
  await dismissCard();
  await dismissWalkthrough();
  const heroesTab = await findBtn("Heroes", true);
  if (!heroesTab) return fail("no Heroes tab in the nav");
  await tap(page, heroesTab.x, heroesTab.y);
  const hall = await waitFor(() => byTestId("heroes-hall"));
  if (!hall) return fail("the Heroes Hall did not open");
  const strip = await byTestId("hall-xp-packs");
  if (!strip) return fail("no Experience Packs strip in the Hall");
  if (!/Field Notes/.test(strip.text) || !/Held: 1/.test(strip.text)) return fail(`the strip does not count the held pack (${strip.text.slice(0, 160)})`);
  const heroCard = await byTestId("hall-hero-azazel-3");
  if (!heroCard) return fail("the seeded hero has no card in the Hall");
  const applyBtn = await byTestId("hall-xppack-apply-field-notes-azazel-3");
  if (!applyBtn) return fail("no pack apply button on the hero's card");
  if (applyBtn.h < 44) return fail(`Hall apply button under the 44px floor: h=${applyBtn.h}`);
  if (!(await tapTestId("hall-xppack-apply-field-notes-azazel-3"))) return fail("arm tap missed");
  await sleep(800);
  const armed = await byTestId("hall-xppack-apply-field-notes-azazel-3");
  if (!armed || !/Tap again to confirm/.test(armed.text) || !/gains 50/.test(armed.text)) {
    return fail(`first tap did not arm the Ledger confirm (${armed?.text ?? "button gone"})`);
  }
  await screenshot(page, `${SHOTS}/xppacks-3-hall-confirm.png`);
  if (!(await tapTestId("hall-xppack-apply-field-notes-azazel-3"))) return fail("confirm tap missed");
  // Wait for the button itself to unmount — the strip's "Held: 0" is NOT a
  // safe wait condition: the other two packs read Held: 0 from the start,
  // so a bare /Held: 0/ match returns before the apply even lands (the
  // first full drive failed exactly there, judging a mid-flight button as
  // "lingering" while the save file proved the apply had already landed).
  const gone = await waitFor(async () => ((await byTestId("hall-xppack-apply-field-notes-azazel-3")) ? null : true));
  if (!gone) return fail("the apply button lingers with no packs held");
  const stripAfter = await byTestId("hall-xp-packs");
  const st = stripAfter?.text ?? "";
  const iName = st.indexOf("Field Notes"), iHeld = st.indexOf("Held: 0"), iNext = st.indexOf("Seasoned Tome");
  if (!stripAfter || !(iName >= 0 && iHeld > iName && (iNext === -1 || iHeld < iNext))) {
    return fail(`after the Hall apply the strip's Field Notes line does not read Held: 0 (${st.slice(0, 160)})`);
  }
  return pass("armed → confirmed → applied from the hero's own card; the strip reads Held: 0 and the button is gone");
});

// ---------- Journey 5 — the save file is the final judge ----------
await step("5.1", "save truth: hero at 100 XP, packs spent, exactly 1,000 Votives gone", async () => {
  const raw = JSON.parse(await readFile(savePath(), "utf-8"));
  const st = raw.games[raw.activeGameId];
  const hero = (st.earnedHeroes || []).find((h) => h.id === "azazel-3");
  if (!hero) return fail("the seeded hero vanished from the save");
  if (hero.xp !== 100) return fail(`hero XP is ${hero.xp}, expected 100 (50 store + 50 Hall)`);
  const held = st.storeOffers?.xpPacks?.["field-notes"] ?? 0;
  if (held !== 0) return fail(`field-notes still held: ${held}, expected 0`);
  if (st.currency.votives !== 19000) return fail(`Votives are ${st.currency.votives}, expected 19000 (20000 − 2×500)`);
  return pass("hero.xp=100 · packs held 0 · votives 19000 — the ledger, the Hall and the file all agree");
});

await step("6.1", "no JS exceptions across the whole drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions[0]}`);
  return pass("0 exceptions");
});

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[xp] ${results.length - fails} PASS · ${fails} FAIL · ${exceptions.length} exceptions`);
process.exit(fails ? 1 : 0);
