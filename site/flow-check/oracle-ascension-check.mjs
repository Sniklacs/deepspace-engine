// TARGETED CHECK — THE ORACLES SYSTEM: THE DAILY RITE + THE ASCENSION
// GATE (design/oracle-gifts-daily.md, design/unbound-ascension.md; built
// Oct 31 2026). Driven end to end at phone size (390×844, touch) against
// a locally served build of the current tree, house method (same boot
// as oracle-check.mjs): land as a fresh test player → found → the Daily
// Word already waits in the Hall (spoken at the day turn by the advance
// loop, from real state) → a design-named trust act (carry a Codex)
// moves favor in the open → seed five Oracles at MAX trust and Cinder
// two favor short → the Gate reads Sealed 5 of 6, locked → one more
// Codex seals the sixth → the gate opens → the Elevation is performed
// in the Hall → the radiant record: title, Dawn's claim, the grants,
// the proclamation → Dawn's card now stands in the Hall → both mails
// (the Daily Word, the Elevation) wait in the mailbox → Exit Law close.
// Seeding note (honest): favor at 148/150 and the five maxed Oracles are
// SEEDED into the save — the honest path to max trust is weeks of
// Codices and deeds. What is proven here is the system's truth: the
// gate reads the real ledger, the last Codex moves it, and the
// Elevation fires only at unanimity.
// Run: cd site && bun flow-check/oracle-ascension-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-oracles/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4519);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-oracles";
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
    text: (el.textContent || '').trim().slice(0, 400), atmax: el.getAttribute('data-atmax') };
})()`);
const tapTestId = async (id) => {
  const found = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return false; e.scrollIntoView({block:'center'}); return true; })()`);
  if (!found) return false;
  // The sheet scrolls SMOOTH — let it settle, then read the rect the tap
  // will actually meet (a rect read mid-glide taps where the button was).
  await sleep(800);
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const scrollToTestId = async (id) => {
  await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (e) e.scrollIntoView({block:'center'}); return !!e; })()`);
  await sleep(600);
};
const cardText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="oracle-card-${id}"]'); return e ? e.textContent : null; })()`);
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
const esc = async () => {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await sleep(700);
};
const dismissCard = async () => {
  for (let i = 0; i < 4; i++) {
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
// The Daily Debrief window offers at first arrival on a fresh day record
// and stands over the ribbon at phone size — a real player taps it away
// ("No debrief — I'll walk the halls myself") before touching a door.
// Dismiss it the same way, and wait for it to actually leave.
const dismissDebrief = async () => {
  for (let i = 0; i < 3; i++) {
    const dlg = await evaluate(page, `(() => { const d = document.querySelector('[role="dialog"]'); return d && /Daily Debrief/i.test(d.textContent || '') ? true : false; })()`).catch(() => false);
    if (!dlg) return true;
    const b = await evaluate(page, `(() => { const x = [...document.querySelectorAll('button')].find(y => /No debrief/i.test(y.textContent || '')); if (!x) return null; const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!b) return false;
    await tap(page, b.x, b.y);
    await sleep(1800);
  }
  const gone = await evaluate(page, `(() => { const d = document.querySelector('[role="dialog"]'); return !(d && /Daily Debrief/i.test(d.textContent || '')); })()`).catch(() => false);
  return gone;
};
const clearOverlays = async () => { await dismissCard(); await dismissDebrief(); };
const tapClusterBtn = async (id) => {
  const pt = await evaluate(page, `(() => {
    const e = document.querySelector('[data-testid="${id}"]');
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left, right: r.right };
  })()`);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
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
const freshFavor = (over = {}) => ({
  met: false, favor: 0, lifetimeFavor: 0, codicesDonated: 0, cleansings: 0,
  betrayals: 0, riddlesAsked: 0, audienceAsks: [], audiencesHeld: 0, audienceDings: 0,
  ...over,
});
const oraclesBlock = (per) => ({
  crossServerBattles: 9,
  dents: [],
  contribution: 0,
  dings: [],
  oracles: Object.fromEntries(["grays", "nephilim", "draconians", "anunnaki", "ashtar", "watchers", "unbound"].map((id) => [id, freshFavor(per[id] ?? {})])),
});
async function seedMet() {
  const now = Date.now();
  await editSave((st) => {
    st.codices = 5;
    st.oracles = oraclesBlock({
      draconians: { met: true, metAt: now - 86400000, favor: 40, lifetimeFavor: 40, codicesDonated: 4 },
    });
  });
}
async function seedNearGate() {
  const now = Date.now();
  const maxed = { met: true, metAt: now - 86400000 * 30, favor: 150, lifetimeFavor: 320, codicesDonated: 60 };
  await editSave((st) => {
    st.codices = 3;
    st.oracles = oraclesBlock({
      grays: { ...maxed }, nephilim: { ...maxed }, anunnaki: { ...maxed }, ashtar: { ...maxed }, watchers: { ...maxed },
      draconians: { met: true, metAt: now - 86400000 * 30, favor: 148, lifetimeFavor: 318, codicesDonated: 59 },
    });
  });
}
const reload = async () => {
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
};
const ensureHallOpen = async () => {
  if (await byTestId("oracle-hall")) return true;
  await tapTestId("oracle-hall-door");
  await sleep(2500);
  return !!(await byTestId("oracle-hall"));
};

// ---------- boot (house pattern, copied from oracle-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9557}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[oa] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[oa] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[oa] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[oa] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- Journey 0 — the road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
ACCOUNT = "OracleAsc" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Ascension Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the Daily Word waits in the Hall ----------
await step("1.1", "seed Cinder met at favor 40; the Daily Word section reads in the Hall", async () => {
  await seedMet();
  await reload();
  if (!(await inGame())) return fail("not in game after seed reload");
  await clearOverlays();
  if (!(await ensureHallOpen())) return fail("the Hall did not open");
  const rite = await byTestId("oracle-rite");
  if (!rite) return fail("no Daily Word section in the Hall — the rite did not speak");
  const word = await byTestId("oracle-rite-word-draconians");
  if (!word) return fail("no word from Cinder (the colony's own Oracle)");
  if (!/Cinder/.test(word.text)) return fail(`the word is not Cinder's (${word.text.slice(0, 120)})`);
  if (!/Run .+ today/.test(word.text)) return fail(`her briefing names no hot site (${word.text.slice(0, 200)})`);
  await scrollToTestId("oracle-rite");
  await screenshot(page, `${SHOTS}/01-daily-word.png`);
  return pass(`the word waits: "${word.text.slice(0, 110)}…"`);
});

// ---------- Journey 2 — a named trust act moves favor in the open ----------
await step("2.1", "carry a Codex to Cinder — favor 40 → 42", async () => {
  if (!(await ensureHallOpen())) return fail("Hall is not open");
  if (!(await tapTestId("oracle-donate-draconians"))) return fail("no donate button on Cinder's card");
  await sleep(3000);
  const drac = await cardText("draconians");
  if (!/Favor 42/.test(drac || "")) return fail(`donate did not move favor to 42 (text: ${(drac || "").slice(0, 160)})`);
  return pass("favor 42 — the trust ledger moved by a deed, in the open");
});

// ---------- Journey 3 — the gate reads locked at five of six ----------
await step("3.1", "seed five at max + Cinder at 148: Sealed 5 of 6, no Elevation door", async () => {
  await esc();
  await sleep(800);
  await seedNearGate();
  await reload();
  await clearOverlays();
  if (!(await ensureHallOpen())) return fail("Hall did not open after the gate seed");
  await scrollToTestId("oracle-ascension");
  const sealed = await byTestId("oracle-ascension-sealed");
  if (!sealed || !/Sealed 5 of six/.test(sealed.text)) return fail(`gate does not read Sealed 5 of 6 (${sealed?.text ?? "section missing"})`);
  const cinderSeal = await byTestId("oracle-seal-draconians");
  if (!cinderSeal || cinderSeal.atmax !== "false") return fail("Cinder's seal should read open at 148");
  if (!/2 favor to max trust/.test(cinderSeal.text)) return fail(`Cinder's seal does not name the shortfall (${cinderSeal.text.slice(0, 160)})`);
  const graysSeal = await byTestId("oracle-seal-grays");
  if (!graysSeal || graysSeal.atmax !== "true") return fail("Quill's seal should read whole at max");
  if (await byTestId("oracle-elevate")) return fail("the Elevation door shows before unanimity — the gate leaked");
  await screenshot(page, `${SHOTS}/02-gate-locked.png`);
  return pass("five seals whole, Cinder 2 short, no door — unanimity or nothing");
});

// ---------- Journey 4 — the last Codex seals the sixth ----------
await step("4.1", "carry the last Codex (148 → 150): the six agree, the door appears", async () => {
  if (!(await ensureHallOpen())) return fail("Hall is not open");
  if (!(await tapTestId("oracle-donate-draconians"))) return fail("no donate button on Cinder's card");
  await sleep(3000);
  const drac = await cardText("draconians");
  if (!/Favor 150/.test(drac || "")) return fail(`favor did not reach 150 (text: ${(drac || "").slice(0, 160)})`);
  await scrollToTestId("oracle-ascension");
  const cinderSeal = await byTestId("oracle-seal-draconians");
  if (!cinderSeal || cinderSeal.atmax !== "true") return fail("Cinder's seal did not close at 150");
  const btn = await byTestId("oracle-elevate");
  if (!btn) return fail("unanimous, but no Elevation door appeared");
  await screenshot(page, `${SHOTS}/03-gate-open.png`);
  return pass("six of six — 'The six agree. The gate stands open.'");
});

// ---------- Journey 5 — the Elevation ----------
await step("5.1", "undergo the Elevation: title, Dawn's claim, grants, proclamation", async () => {
  if (!(await tapTestId("oracle-elevate"))) return fail("no Elevation button to tap");
  await sleep(3500);
  await scrollToTestId("oracle-ascension");
  const el = await byTestId("oracle-elevated");
  if (!el) return fail("no elevated record after the Elevation");
  if (!/You are Unbound/.test(el.text)) return fail(`the record does not name the title (${el.text.slice(0, 160)})`);
  if (!/Dawn, the Radiant, has claimed you/.test(el.text)) return fail("Dawn's claim missing from the record");
  const grants = await byTestId("oracle-ascension-grants");
  if (!grants || !/\+55% economy/.test(grants.text) || !/\+50% weaponry/.test(grants.text) || !/\+65% soul/.test(grants.text)) {
    return fail(`the grants line does not read the §5.3 maxima (${grants?.text?.slice(0, 200) ?? "missing"})`);
  }
  // The proclamation sits below the grants in a long panel — read the
  // section's FULL text, not byTestId's 400-char window (probe aim).
  const sectionText = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="oracle-ascension"]'); return e ? e.textContent : ""; })()`);
  if (!/The six speak as one/.test(sectionText)) return fail("the proclamation is not kept on the record");
  const dawnCard = await byTestId("oracle-card-unbound");
  if (!dawnCard) return fail("Dawn's card does not stand in the Hall after her claim");
  await screenshot(page, `${SHOTS}/04-elevated.png`);
  return pass("Unbound: title permanent on the record, Dawn claimed, grants at the maxima, six riddles kept");
});

// ---------- Journey 6 — the mails wait ----------
await step("6.1", "mailbox: the Daily Word and the Elevation both arrived", async () => {
  await esc();
  for (let i = 0; i < 6 && (await byTestId("oracle-hall")); i++) await sleep(700);
  if (await byTestId("oracle-hall")) return fail("Esc did not close the Hall (Exit Law)");
  const mb = await tapClusterBtn("mailbox-button");
  if (!mb) return fail("no mailbox button");
  if (mb.x < 0 || mb.x > W) return fail("mailbox unreachable by a real tap");
  await sleep(2500);
  const t = await bodyText();
  if (!/The Daily Word/.test(t)) return fail("the Daily Word mail is not in the mailbox");
  if (!/The Elevation/.test(t)) return fail("the Elevation mail is not in the mailbox");
  await screenshot(page, `${SHOTS}/05-mail.png`);
  return pass("both letters wait in the mailbox — the word and the naming");
});

await step("7.1", "no JS exceptions across the whole drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions[0]}`);
  return pass("0 exceptions");
});

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[oa] ${results.length - fails} PASS · ${fails} FAIL · ${exceptions.length} exceptions`);
process.exit(fails ? 1 : 0);
