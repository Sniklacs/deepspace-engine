// TARGETED CHECK — MISSED-COMPLETION CATCH-UP (owner Oct 24 2026: he
// waited for his exploration team to land and "the notification did not
// land telling me that my exploration was done" — no ding, no flag, no
// mail). Driven end to end at phone size (390×844, touch) on a fresh
// profile against a locally served build of THIS tree:
//
//   · A (live control) — a completion landing while the client is OPEN
//     flags the bell and sounds exactly ONE ding pair. Standing behavior.
//   · A2 — a mail landing while the client is OPEN earns the soft tick
//     and the mailbox badge (the mail channel's own announcement).
//   · B (the owner's case) — a completion AND its mail landing while the
//     client is DEAD (document destroyed, like a closed/frozen app).
//     Owner correction 11:20: the mail DID reach his box — what never
//     reached him was any announcement of the landing. Broken: the mail
//     sits in the box badged (state-driven) while bell/ding/tick/report
//     all stay silent. Fixed: the flag is WAITING on return, ONE catch-up
//     ding sounds at the first tap (never before an interaction), the
//     Reports sheet lists the landing, the mailbox renders the mail.
//     A second reload re-announces nothing.
//   · C (hidden-but-alive) — a completion landing while the tab is
//     hidden: broken = in-page flag only, no Notification. Fixed = a real
//     Notification fires with the completion as its title (permission
//     granted at the browser level by the lab; if the lab cannot grant,
//     the step records LAB and says so plainly).
//
// Completions are forced the honest way (the dings-check pattern): real
// records seeded into the server's save with future timers, then their
// start stamps rewound so the engine's own lazy resolver lands them.
//
// Screenshots in shots/. Run: cd site && CATCHUP_EXPECT=broken|fixed bun flow-check/catchup-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4531);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-catchup";
const EXPECT = process.env.CATCHUP_EXPECT || "fixed";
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
    try { await screenshot(page, `${SHOTS}/catchup-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};
// The bell's unread count. The badge bubble renders as a <bdi> element (NOT
// span/div — a span/div-only query read 0 forever in the first run of this
// drive: a probe defect, convicted by probe2 + the Ribbon source). Read the
// aria-label first ("N new reports"), fall back to any numeric bubble node.
const bellCount = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="ribbon-reports"]');
  if (!b) return -1;
  const m = /([0-9]+)\\s+new/.exec(b.getAttribute('aria-label') || '');
  if (m) return Number(m[1]);
  const bubble = [...b.querySelectorAll('span, div, bdi')].map(x => x.textContent.trim()).find(x => /^\\d+$/.test(x));
  return bubble ? Number(bubble) : 0;
})()`);
// Tap the reports bell. The ribbon's tabstrip SCROLLS horizontally — the
// bell can sit off-viewport, and a raw-rect tap then lands on the scene
// (panning it) instead of the bell (convicted by the fail screenshot).
const tapBell = async () => {
  const pt = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="ribbon-reports"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
// Ding tones observed by the AudioContext spy (E6 + A6 are the ding pair).
const dingTones = () => evaluate(page, `(window.__tones || []).filter(t => t.freq === 1318.5 || t.freq === 1760).length`);
const dingPairs = () => evaluate(page, `(window.__tones || []).filter(t => t.freq === 1760).length`);

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[cu] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (await held()) { console.error("[cu] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[cu] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[cu] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[cu] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[cu] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
// The sound spy: record every oscillator start (freq + type) from birth, so
// the ding is proven from the sound layer's own output, not from pixels.
await page.send("Page.enable").catch(() => {});
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    window.__tones = [];
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || AC.__catchupSpy) return;
    AC.__catchupSpy = true;
    const orig = AC.prototype.createOscillator;
    AC.prototype.createOscillator = function () {
      const osc = orig.call(this);
      const origStart = osc.start.bind(osc);
      osc.start = (when) => { try { window.__tones.push({ freq: osc.frequency.value, type: osc.type, at: Date.now() }); } catch {} return origStart(when); };
      return osc;
    };
  })();`,
});

const ACCOUNT = "CatchupCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const GOOD_PW = "Catchup!Pass2026x";
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readJson = async (p) => JSON.parse(await readFile(p, "utf-8"));
const writeSave = async (saves) => writeFile(savePath, JSON.stringify(saves, null, 2));


// ---------- notification spy (installed from birth) -----------------------
// Records every Notification construction and every service-worker
// showNotification call, so scenario C proves the hidden-tab call-out from
// the platform seam itself, not from pixels.
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    window.__notifs = [];
    try {
      const OrigN = window.Notification;
      if (OrigN && !OrigN.__cuSpy) {
        const Spy = function (title, opts) { try { window.__notifs.push({ title: String(title), body: String((opts && opts.body) || ""), via: "ctor" }); } catch {} return new OrigN(title, opts); };
        Spy.permission = OrigN.permission;
        Spy.requestPermission = OrigN.requestPermission.bind(OrigN);
        Spy.__cuSpy = true;
        Object.defineProperty(window, "Notification", { configurable: true, writable: true, value: Spy });
      }
    } catch {}
    try {
      const proto = window.ServiceWorkerRegistration && window.ServiceWorkerRegistration.prototype;
      if (proto && !proto.__cuSpy) {
        proto.__cuSpy = true;
        const origShow = proto.showNotification;
        if (origShow) proto.showNotification = function (title, opts) { try { window.__notifs.push({ title: String(title), body: String((opts && opts.body) || ""), via: "sw" }); } catch {} return origShow.call(this, title, opts); };
      }
    } catch {}
  })();`,
});
const notifCount = () => evaluate(page, `(window.__notifs || []).length`);
const notifList = () => evaluate(page, `JSON.stringify(window.__notifs || [])`);
const mailBadge = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="mailbox-badge"]');
  return b ? Number(b.textContent.trim()) || 0 : 0;
})()`);
const zoneMailInSave = async (zoneName) => {
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  return (st.mailbox || []).filter((m) => (m.subject || "").includes(zoneName) || (m.body || "").includes(zoneName));
};

// ---------- Journey 0 — sign up, found, get in ---------------------------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "compliant password signs up; colony founded; in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Catchup Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});



// ---------- Journey A2 — a mail lands while the client is OPEN -----------
// The dings design: a mail-only arrival earns the soft TICK (1567.98 Hz)
// and its flag is the mailbox badge — never the bell. Owner correction
// (11:20): his completion mail DID arrive; what never reached him was any
// announcement of it. This step runs FIRST, before any expedition can
// complete a daily and flip devotion into the same poll batch (which
// would ding instead of tick) — the seam isolated on purpose.
// The spy records osc.frequency.value, a float32: 1567.98 is not exactly
// representable there (it reads back 1567.97998…), so a strict === could
// never match — the tick "failure" that survived three drive runs was
// this filter, not the game (the sound layer's own announceStats read
// ticked: 1 on every run). The ding freqs (1760, 1318.5) are exact in
// float32, which is why only the tick was invisible. Match by tolerance.
const tickTones = () => evaluate(page, `(window.__tones || []).filter(t => Math.abs(t.freq - 1567.98) < 0.5).length`);
await step("A.2", "mail lands while OPEN → soft tick + mailbox badge (bell untouched)", async () => {
  // Reload first: the tone spy is registered after the founding document's
  // first navigation, so that document never records tones (the sound
  // layer's own announceStats proved the tick fired there — ticked: 1,
  // ctx running — while the spy saw nothing; every post-reload document
  // records fine, as A.1/B/C show). A fresh document makes the spy honest.
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  const bellBefore = await bellCount();
  const badgeBefore = await mailBadge();
  const ticksBefore = await tickTones();
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  st.mailbox = st.mailbox || [];
  st.mailbox.unshift({ id: "msg-cu-a2", from: "system", fromName: "The Unbound", subject: "📬 Watchtower Row — the team is home", body: "Your team's return was recorded.", category: "supply", sentAt: Date.now(), read: false });
  await writeSave(saves);
  let badge = badgeBefore;
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) { badge = await mailBadge(); if (badge > badgeBefore) break; await sleep(1200); }
  if (badge <= badgeBefore) return fail(`mailbox badge never rose (${badgeBefore} → ${badge})`);
  const ticks = await tickTones();
  if (ticks - ticksBefore !== 1) {
    const dingDelta = (await dingTones()) ;
    const rec = await evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.completionRecord.v1') || 'null'); return r ? JSON.stringify((r.state.mailbox || []).map(m => m.id)) : 'no-record'; } catch (e) { return 'err:' + e.message; } })()`);
    const alog = await evaluate(page, `JSON.stringify((window.__alog || []).slice(-8))`);
    return fail(`expected exactly ONE soft tick for the mail; ticks ${ticksBefore} → ${ticks}; dingTonesNow=${dingDelta}; recordMailbox=${rec}; alog=${alog}`);
  }
  const bell = await bellCount();
  if (bell !== bellBefore) return fail(`a mail-only arrival touched the bell (${bellBefore} → ${bell})`);
  return pass("mail announced live: one tick, badge +1, bell untouched");
});

// ---------- Journey A — live control (standing behavior) ------------------
await step("A.1", "live: expedition lands while the client is OPEN → bell + one ding", async () => {
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  const now = Date.now();
  st.expeditions = [
    { id: "exp-cu-a", zoneId: "watchtower-row", label: "Watchtower Row", assignedScientists: 1, suppliesCost: 100, startedAt: now, durationMs: 600_000, status: "out", lossPct: 0, protection: 1, pureAtLaunch: false },
  ];
  await writeSave(saves);
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  if ((await bellCount()) !== 0) return fail("bell not silent while the team is out");
  const pairsBefore = await dingPairs();
  const s2 = await readJson(savePath);
  const exp = (s2.games[s2.activeGameId].expeditions || []).find((e) => e.id === "exp-cu-a");
  if (exp) exp.startedAt = Date.now() - 660_000;
  await writeSave(s2);
  let bell = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) { bell = await bellCount(); if (bell >= 1) break; await sleep(1500); }
  if (bell < 1) return fail("live landing never flagged the bell");
  const pairs = await dingPairs();
  if (pairs - pairsBefore !== 1) return fail(`expected exactly one ding for the live landing; pairs ${pairsBefore} → ${pairs}`);
  return pass("live landing flagged + one ding pair (control holds)");
});


// ---------- Journey B — CLOSED at the due moment (the owner's case) -------
await step("B.1", `closed: expedition completes while the client is DEAD → EXPECT=${EXPECT}`, async () => {
  // Seed a fresh run to a different site and let the client SEE it out.
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  const now = Date.now();
  st.expeditions = [
    { id: "exp-cu-b", zoneId: "outer-ruins", label: "Outer Ruins", assignedScientists: 1, suppliesCost: 100, startedAt: now, durationMs: 600_000, status: "out", lossPct: 0, protection: 1, pureAtLaunch: false },
  ];
  await writeSave(saves);
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  const mailBadgeBefore = await mailBadge();
  const zoneMailBefore = (await zoneMailInSave("Outer Ruins")).length;
  const pairsBefore = await dingPairs();
  // Kill the client: the document (and its poll, diff and refs) is destroyed.
  await page.send("Page.navigate", { url: "about:blank" });
  await sleep(1500);
  // The team comes home while nobody is watching — and its completion
  // mail lands in the box with it (the owner's exact morning: the mail
  // was there; no notification, no icon, no ding ever announced it).
  const s2 = await readJson(savePath);
  const st2 = s2.games[s2.activeGameId];
  const exp = (st2.expeditions || []).find((e) => e.id === "exp-cu-b");
  if (exp) exp.startedAt = Date.now() - 660_000;
  st2.mailbox = st2.mailbox || [];
  if (!st2.mailbox.some((m) => m.id === "msg-cu-b")) {
    st2.mailbox.unshift({ id: "msg-cu-b", from: "system", fromName: "The Unbound", subject: "🧭 Outer Ruins — the team is home", body: "Exploration of Outer Ruins returned: +12 Embers. The full reckoning stands in the Cradle's stores.", category: "supply", sentAt: Date.now(), read: false });
  }
  await writeSave(s2);
  await sleep(6000);
  // Return.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(9000);
  const bell = await bellCount();
  const pairsAfterLoad = await dingPairs();
  if (EXPECT === "broken") {
    const zoneMail = await zoneMailInSave("Outer Ruins");
    if (zoneMail.length <= zoneMailBefore) return fail("the seeded completion mail is not in the box (probe defect, not product)");
    if (bell !== 0) return fail(`baseline absorption expected, but bell reads ${bell}`);
    if (pairsAfterLoad !== pairsBefore) return fail("a ding sounded for the absorbed landing (unexpected on broken code)");
    const ticksNow = await tickTones();
    const badgeNow = await mailBadge();
    if (badgeNow < 1) return fail("the completion mail sits in the box but the mailbox badge does not show it");
    await screenshot(page, `${SHOTS}/catchup-b-broken-silent.png`);
    return pass(`PROVEN BROKEN (the owner's morning, exactly): the mail is IN the box and the badge shows ${badgeNow} — but bell 0, no ding, no tick (ticks=${ticksNow}), no report: nothing ANNOUNCED the landing`);
  }
  // fixed expectations — flag first (never depends on sound):
  if (bell < 1) { await screenshot(page, `${SHOTS}/catchup-fail-b-bell.png`); return fail(`catch-up flag missing on return; bell reads ${bell}`); }
  if (pairsAfterLoad !== pairsBefore) return fail(`catch-up ding sounded BEFORE any interaction (${pairsBefore} → ${pairsAfterLoad}); it must wait for the first tap`);
  // First interaction: dismiss overlays the way a returning player would,
  // then tap the bell itself — the natural first tap of a player who sees
  // the flag waiting. (Dismissals alone may tap nothing at all when no
  // overlay is up: a "first interaction" that never happens is a probe
  // defect, convicted in the first fixed-code run.)
  await dismissDebrief();
  await dismissCard();
  const recDump = await evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.completionRecord.v1') || 'null'); return r ? JSON.stringify(r.reports.map(x => x.text)) : 'no-record'; } catch (e) { return 'err:' + e.message; } })()`);
  console.log(`[cu] B.1 record reports on return: ${recDump}`);
  if (!(await tapBell())) return fail("no reports bell for the first-interaction tap");
  await sleep(600);
  const pairsAfterTap = await dingPairs();
  if (pairsAfterTap - pairsBefore !== 1) return fail(`expected exactly ONE catch-up ding at first interaction; pairs ${pairsBefore} → ${pairsAfterTap}; recordReports=${recDump}`);
  // Close the Reports sheet before the mailbox steps: while it is open it
  // covers the ribbon, and the mailbox tap lands on the sheet instead of
  // the button (convicted by the fail screenshot — no sheet open at all).
  const rx = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕' && y.offsetParent); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (rx) { await tap(page, rx.x, rx.y); await sleep(800); }
  // The completion mail must be in the box, unread, badged — and it must
  // RENDER when the player opens the mailbox (the mail channel end to end).
  const zoneMail = await zoneMailInSave("Outer Ruins");
  if (zoneMail.length <= zoneMailBefore) return fail("the completion mail vanished from the box");
  if (zoneMail[0].read) return fail("completion mail arrived already read");
  const badge = await mailBadge();
  if (badge < 1) return fail("mailbox badge does not flag the completion mail");
  const mb = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="mailbox-button"]'); if (!b) return null; b.scrollIntoView({ block: 'nearest', inline: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!mb) return fail("no mailbox button in the ribbon");
  await tap(page, mb.x, mb.y);
  await sleep(1500);
  // If the coordinate tap did not open the sheet (ribbon taps have missed
  // twice at this seam), click the exact element and say so in the log —
  // what is on trial is whether the mail RENDERS, not tap geometry.
  if (!/Outer Ruins/i.test(await bodyText())) {
    console.log("[cu] B.1 mailbox coordinate tap did not surface the mail — clicking the mailbox button element directly");
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="mailbox-button"]'); if (b) b.click(); return !!b; })()`);
    await sleep(1500);
  }
  const mt = await bodyText();
  if (!/Outer Ruins/i.test(mt)) { await screenshot(page, `${SHOTS}/catchup-fail-b-mailbox.png`); return fail("mailbox sheet does not render the completion mail"); }
  const mx = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕' && y.offsetParent); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (mx) { await tap(page, mx.x, mx.y); await sleep(800); }
  // Reports lists the landing.
  if (!(await tapBell())) return fail("no reports bell");
  await sleep(1500);
  if (!/returned/i.test(await bodyText())) {
    console.log("[cu] B.1 bell coordinate tap did not surface the list — clicking the bell element directly");
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="ribbon-reports"]'); if (b) b.click(); return !!b; })()`);
    await sleep(1500);
  }
  const t = await bodyText();
  if (!/Outer Ruins/i.test(t) || !/returned/i.test(t)) { await screenshot(page, `${SHOTS}/catchup-fail-b-reports.png`); return fail("catch-up report line for Outer Ruins missing from Reports"); }
  await screenshot(page, `${SHOTS}/catchup-b-return.png`);
  const x = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕' && y.offsetParent); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (x) { await tap(page, x.x, x.y); await sleep(800); }
  return pass("flag waiting on return; ONE ding at first tap; return mail in the box with the haul ledger; report listed");
});

await step("B.2", "reload again → no re-announce, no double-flag", async () => {
  if (EXPECT === "broken") return pass("n/a on broken code");
  const bellBefore = await bellCount();
  await page.send("Page.reload", {});
  await sleep(8000);
  await dismissDebrief();
  await dismissCard();
  await sleep(600);
  const bell = await bellCount();
  // The tone spy resets with the document, so a re-announcement on this
  // arrival would read as pairs >= 1 in the NEW document (comparing raw
  // counts across a reload compares two different counters — a probe
  // defect convicted in the second fixed-code run).
  const pairs = await dingPairs();
  if (bell !== bellBefore) {
    const rec = await evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.completionRecord.v1') || 'null'); return r ? JSON.stringify({ seen: r.reportsSeen, n: r.reports.length }) : 'no-record'; } catch (e) { return 'err:' + e.message; } })()`);
    return fail(`bell moved across a plain reload (${bellBefore} → ${bell}) — double-flag or lost flag; record=${rec}`);
  }
  if (pairs !== 0) return fail(`a ding re-sounded on reload (${pairs} new ding pairs) — re-announcement`);
  return pass("second arrival is quiet: the flag persists, nothing re-announces");
});

// ---------- Journey C — hidden-but-alive tab ------------------------------
await step("C.1", `hidden tab: a study lands while the page is hidden → EXPECT=${EXPECT}`, async () => {
  // Ask the browser for notification permission (lab grant, not a user tap).
  try { await browser.send("Browser.grantPermissions", { origin: BASE, permissions: ["notifications"] }); } catch {}
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  const perm = await evaluate(page, `window.Notification ? Notification.permission : "unsupported"`).catch(() => "unsupported");
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  st.studies = [{ id: "study-cu-c", kind: "ember", startedAt: Date.now(), durationMs: 600_000, status: "studying" }];
  await writeSave(saves);
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  // Hide the page (JS-visible seam the announcement layer reads).
  await evaluate(page, `(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); return document.hidden; })()`);
  const notifsBefore = await notifCount();
  const s2 = await readJson(savePath);
  const study = (s2.games[s2.activeGameId].studies || []).find((s) => s.id === "study-cu-c");
  if (study) study.startedAt = Date.now() - 660_000;
  await writeSave(s2);
  let bell = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) { bell = await bellCount(); if (bell >= 1) break; await sleep(1500); }
  if (bell < 1) return fail("hidden landing never flagged the bell");
  const notifs = await notifList();
  const parsed = JSON.parse(notifs || "[]");
  if (EXPECT === "broken") {
    if (parsed.length !== notifsBefore) return fail("a Notification fired on broken code (unexpected)");
    return pass(`PROVEN BROKEN: hidden landing flagged in-page only; no Notification fired (permission in lab: ${perm})`);
  }
  if (perm !== "granted") return { status: "LAB", note: `lab could not grant notification permission (reads ${perm}); the in-page flag fired, the Notification call could not be proven here`, value: undefined };
  const fresh = parsed.slice(notifsBefore);
  if (fresh.length < 1) {
    const diag = await evaluate(page, `(async () => {
      let reg = 'n/a';
      try { const r = await navigator.serviceWorker.getRegistration('/'); reg = r ? 'reg:' + r.scope : 'no-reg'; } catch (e) { reg = 'regerr:' + e.message; }
      return 'hidden=' + String(document.hidden) + ' perm=' + (window.Notification ? Notification.permission : 'unsupported') + ' sw=' + reg;
    })()`);
    return fail(`permission granted + hidden, but no Notification fired; saw ${notifs}; diag: ${diag}`);
  }
  if (!/finished studying/i.test(fresh[0].title)) return fail(`Notification title is not the completion: ${fresh[0].title}`);
  await screenshot(page, `${SHOTS}/catchup-c-hidden.png`);
  return pass(`Notification fired while hidden: "${fresh[0].title}" (via ${fresh[0].via})`);
});

await step("4.0", "no JS exceptions across the whole drive", async () => {
  if (exceptions.length > 0) return fail(`${exceptions.length} exceptions; first: ${exceptions[0]}`);
  return pass("0 exceptions");
});

const failed = results.filter((r) => r.status !== "PASS" && r.status !== "LAB");
console.log(`\n[cu] ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS · exceptions: ${exceptions.length}`);
process.exit(failed.length > 0 ? 1 : 0);
