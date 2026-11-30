// TARGETED CHECK — ORACLE STANDING + THE ORACLE HALL (owner 2026-10-22,
// design/oracle-standing.md). Driven end to end at phone size (390×844,
// touch) on a fresh profile against a locally served build of the current
// tree, house method (same boot as voice-check.mjs): land as the standard
// test player → found → seed the save's Oracle record (two met Oracles —
// Cinder at favor 40/Vouched, Quill at favor 5/Unproven — plus 5 Codices;
// the file store reads from disk per load, so the seed is the game's own
// truth) → the 🔮 door opens the Hall → standing + improvement path read →
// petition: ACCEPTED at high standing, DECLINED at low standing → donate
// a Codex (favor moves) → backdate the petition book so the next ask is
// #4 in the window → the DING fires: receipt + favor drop + ding record +
// the mailbox note → Exit Law close at every stage.
// Run: cd site && bun flow-check/oracle-check.mjs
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
    try { await screenshot(page, `${SHOTS}/oracle-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
    text: (el.textContent || '').trim().slice(0, 120), disabled: !!el.disabled,
    outcome: el.getAttribute('data-outcome'), dinged: el.getAttribute('data-dinged'),
    inView: r.top >= 0 && r.bottom <= ${H} && r.left >= 0 && r.right <= ${W} };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const cardText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="oracle-card-${id}"]'); return e ? e.textContent : null; })()`);
// ---------- the ribbon's pinned cluster: rest position + reachability ----------
// Every door in the cluster (Learn / Game Hall / Oracle / Ledger / reports /
// mailbox) must be ≥44px and bringable fully into the viewport — the fix
// for the measured 390px overflow defect rides on .tabstrip-scroll, so
// reachability here means: scrollIntoView inside the cluster's own scroll
// region lands the button's whole rect (and its center) inside the phone.
const CLUSTER_IDS = ["learn-door", "game-hall-door", "oracle-hall-door", "ribbon-ledger", "ribbon-reports", "mailbox-button"];
const clusterRects = (scroll) => evaluate(page, `(() => {
  const ids = ${JSON.stringify(CLUSTER_IDS)};
  const out = {};
  for (const id of ids) {
    const e = document.querySelector('[data-testid="' + id + '"]');
    if (!e) { out[id] = null; continue; }
    if (${scroll ? "true" : "false"}) e.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = e.getBoundingClientRect();
    out[id] = { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2),
      w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right) };
  }
  return out;
})()`);
const clusterFacts = () => evaluate(page, `(() => {
  const mb = document.querySelector('[data-testid="mailbox-button"]');
  const scroller = mb ? mb.parentElement : null;
  const res = document.querySelector('[data-testid="ribbon-stores"]');
  const resR = res ? res.getBoundingClientRect() : null;
  const facts = { scrollW: scroller ? scroller.scrollWidth : null, clientW: scroller ? scroller.clientWidth : null,
    resourcesW: resR ? Math.round(resR.width) : null };
  if (scroller) scroller.scrollTo({ left: 0 });
  return facts;
})()`);
// A REAL aimed tap on a cluster button: scroll it into view inside its
// scroll region, read its rect, then touch its center — no DOM clicks.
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
async function seedOracles() {
  const now = Date.now();
  await editSave((st) => {
    st.codices = 5;
    st.oracles = {
      crossServerBattles: 3,
      dents: [],
      contribution: 0,
      dings: [],
      oracles: {
        grays: freshFavor({ met: true, metAt: now - 86400000, favor: 5, lifetimeFavor: 5 }),
        nephilim: freshFavor(),
        draconians: freshFavor({ met: true, metAt: now - 86400000, favor: 40, lifetimeFavor: 40, codicesDonated: 2 }),
        anunnaki: freshFavor(),
        ashtar: freshFavor(),
        watchers: freshFavor(),
        unbound: freshFavor(),
      },
    };
  });
}
async function backdateAsks() {
  const now = Date.now();
  await editSave((st) => {
    // Three petitions already in today's window; the last rested 61
    // minutes ago, so the next petition is ask #4 — past the free count.
    st.oracles.oracles.draconians.audienceAsks = [now - 3 * 3600000, now - 2 * 3600000, now - 61 * 60000];
  });
}
const reload = async () => {
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
};

// ---------- boot (house pattern, copied from voice-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[oc] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[oc] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[oc] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[oc] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- Journey 1 — the ribbon cluster first, then seed/door/Hall ----------
await step("1.0", "the pinned cluster: every door ≥44px and fully reachable at 390 and 360", async () => {
  await dismissCard();
  const check = (m, width) => {
    const bad = [];
    for (const id of CLUSTER_IDS) {
      const b = m[id];
      if (!b) { bad.push(`${id} missing`); continue; }
      if (b.w < 44 || b.h < 44) bad.push(`${id} under the 44px floor (${b.w}×${b.h})`);
      if (b.cx < 0 || b.cx > width || b.left < 0 || b.right > width) bad.push(`${id} center x=${b.cx}, rect ${b.left}..${b.right}, outside the ${width}px viewport even after scrollIntoView`);
    }
    return bad;
  };
  const rest = await clusterRects(false);
  const m390 = await clusterRects(true);
  const facts = await clusterFacts();
  const bad390 = check(m390, W);
  await emulate(page, { width: 360, height: 844, dpr: 2 });
  await sleep(900);
  const m360 = await clusterRects(true);
  await clusterFacts();
  const bad360 = check(m360, 360);
  await emulate(page, { width: W, height: H, dpr: 2 });
  await sleep(900);
  const brief = (m) => CLUSTER_IDS.map((id) => `${id.replace("-door", "").replace("-button", "")}@${m[id]?.cx ?? "—"}`).join(" ");
  const restBrief = CLUSTER_IDS.map((id) => `${id.replace("-door", "").replace("-button", "")}@${rest[id]?.cx ?? "—"}`).join(" ");
  const note = `rest: ${restBrief} · scrolled-in 390: ${brief(m390)} (cluster ${facts.scrollW}/${facts.clientW}px, resources ${facts.resourcesW}px) · scrolled-in 360: ${brief(m360)}`;
  if (bad390.length || bad360.length) return fail(`${note} — UNREACHABLE: ${[...bad390, ...bad360].join("; ")}`);
  return pass(note);
});

await step("1.1", "seed the Oracle record; the 🔮 door opens the Hall; standing + improvement path read", async () => {
  await seedOracles();
  await reload();
  if (!(await inGame())) return fail("not in game after seed reload");
  await dismissCard();
  const door = await byTestId("oracle-hall-door");
  if (!door) return fail("no [data-testid=oracle-hall-door] in the ribbon");
  if (door.h < 44) return fail(`door under the Button-Law floor: h=${door.h}`);
  await tapTestId("oracle-hall-door");
  await sleep(2500);
  const hall = await byTestId("oracle-hall");
  if (!hall) return fail("door tapped but the Hall did not open");
  const drac = await cardText("draconians");
  if (!drac) return fail("no Cinder card in the Hall");
  if (!/Favor 40/.test(drac)) return fail(`Cinder card does not read the seeded favor (text: ${drac.slice(0, 160)})`);
  if (!/Vouched/.test(drac)) return fail("Cinder card missing the level title (Vouched)");
  if (!/20 favor to Trusted/.test(drac)) return fail("Cinder card missing the next-level path (20 favor to Trusted)");
  if (!/Carry Codices to her/.test(drac)) return fail("Cinder card missing the Codices improvement step");
  if (!/vouch for a hero/i.test(drac)) return fail("Cinder card missing the vouch step");
  if (!/grace of the Oracle/.test(await bodyText())) return fail("Hall missing the Luck-Factor doctrine line (grace of the Oracle)");
  const grays = await cardText("grays");
  if (!grays || !/Favor 5/.test(grays)) return fail("Quill card does not read the seeded favor 5");
  const watchers = await cardText("watchers");
  if (!watchers || !/Not yet met/.test(watchers) || !/Touch their soil/.test(watchers)) return fail("unmet card missing its standing + meet step");
  const dawn = await byTestId("oracle-card-unbound");
  if (dawn) return fail("Dawn's card shows while unmet — the hidden track leaked");
  // Exit Law: the sheet's close is ≥44px and closes.
  const closeBtn = await evaluate(page, `(() => { const d = document.querySelector('[role="dialog"]'); if (!d) return null; const b = d.querySelector('button[aria-label="Close"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { h: r.height, w: r.width }; })()`);
  if (!closeBtn || closeBtn.h < 44) return fail(`sheet close under the Exit-Law floor: ${JSON.stringify(closeBtn)}`);
  await screenshot(page, `${SHOTS}/oracle-1-hall.png`);
  return pass(`door h=${Math.round(door.h)}; Cinder Favor 40/Vouched with the path; Quill Favor 5; Watchers unmet; Dawn hidden; close ${Math.round(closeBtn.h)}px`);
});

const ensureHallOpen = async () => {
  if (await byTestId("oracle-hall")) return true;
  await tapTestId("oracle-hall-door");
  await sleep(2000);
  return !!(await byTestId("oracle-hall"));
};

// ---------- Journey 2 — petition: accepted at high standing ----------
await step("2.1", "petition Cinder (favor 40) — she receives you; the rest then gates the button", async () => {
  // Journey 1 left the Hall open — the door sits BEHIND the sheet, so a
  // blind door tap lands on the backdrop and closes it (probe aim).
  if (!(await ensureHallOpen())) return fail("Hall is not open");
  if (!(await tapTestId("oracle-petition-draconians"))) return fail("no petition button on Cinder's card");
  await sleep(3000);
  const receipt = await byTestId("oracle-receipt-draconians");
  if (!receipt) return fail("no receipt after petitioning Cinder");
  if (receipt.outcome !== "accepted") return fail(`expected accepted, got outcome=${receipt.outcome} (${receipt.text})`);
  if (!/She receives you/.test(receipt.text)) return fail(`receipt missing the acceptance line (${receipt.text})`);
  if (receipt.dinged === "true") return fail("the first petition of the day must not ding");
  const drac = await cardText("draconians");
  if (!/She heard you recently/.test(drac || "")) return fail("after a petition the button does not show the one-line rest gate");
  await screenshot(page, `${SHOTS}/oracle-2-accepted.png`);
  return pass(`accepted with her line; button now rests with its one-line gate`);
});

// ---------- Journey 3 — petition: declined at low standing ----------
await step("3.1", "petition Quill (favor 5) — she does not receive you, and it costs nothing", async () => {
  if (!(await ensureHallOpen())) return fail("Hall is not open");
  if (!(await tapTestId("oracle-petition-grays"))) return fail("no petition button on Quill's card");
  await sleep(3000);
  const receipt = await byTestId("oracle-receipt-grays");
  if (!receipt) return fail("no receipt after petitioning Quill");
  if (receipt.outcome !== "declined") return fail(`expected declined, got outcome=${receipt.outcome} (${receipt.text})`);
  if (receipt.dinged === "true") return fail("a first respectful petition must not ding");
  const grays = await cardText("grays");
  if (!/Favor 5/.test(grays || "")) return fail("a declined petition changed Quill's favor");
  await screenshot(page, `${SHOTS}/oracle-3-declined.png`);
  return pass("declined politely, favor untouched at 5");
});

// ---------- Journey 4 — the donate door moves real favor ----------
await step("4.1", "carry a Codex to Cinder — favor 40 → 42, stock 5 → 4", async () => {
  if (!(await ensureHallOpen())) return fail("Hall is not open");
  if (!(await tapTestId("oracle-donate-draconians"))) return fail("no donate button on Cinder's card");
  await sleep(3000);
  const drac = await cardText("draconians");
  if (!/Favor 42/.test(drac || "")) return fail(`donate did not move favor to 42 (text: ${(drac || "").slice(0, 160)})`);
  if (!/You hold 4/.test(drac || "")) return fail("the held-Codices line did not drop to 4");
  return pass("favor 42, Codices held 4 — the Ledger reads true");
});

// ---------- Journey 5 — the ding: ask #4 in the window ----------
await step("5.1", "backdate the petition book; ask #4 DINGS — receipt, favor drop, ding record", async () => {
  await esc();
  await sleep(800);
  if (await byTestId("oracle-hall")) return fail("Esc did not close the Hall (Exit Law)");
  await backdateAsks();
  await reload();
  await dismissCard();
  if (!(await ensureHallOpen())) return fail("Hall did not open after the ding seed reload");
  const before = await cardText("draconians");
  if (!/No free petitions left today/.test(before || "")) return fail("with 3 asks in the window the card does not warn the next ask dings");
  if (!(await tapTestId("oracle-petition-draconians"))) return fail("no petition button for the ding ask");
  await sleep(3000);
  const receipt = await byTestId("oracle-receipt-draconians");
  if (!receipt) return fail("no receipt on the dinged petition");
  if (receipt.dinged !== "true") {
    // Probe truth vs client view: read the save's own ledger before judging.
    const raw = JSON.parse(await readFile(savePath(), "utf-8"));
    const st = raw.games[raw.activeGameId];
    const html = await evaluate(page, `document.querySelector('[data-testid="oracle-receipt-draconians"]')?.outerHTML?.slice(0, 300)`);
    return fail(`ask #4 did not ding on the client (outcome=${receipt.outcome}, dinged=${receipt.dinged}); server ledger dings=${st.oracles.dings.length}, favor=${st.oracles.oracles.draconians.favor}; receipt html: ${html}`);
  }
  // The ding line has its own element — the receipt's textContent is
  // truncated at 120 chars by byTestId, long before the ding line renders.
  const dingLine = await byTestId("oracle-receipt-ding-draconians");
  if (!dingLine || !/dings your favor by 2/.test(dingLine.text)) return fail(`receipt does not name the ding (${dingLine?.text ?? "no ding element"})`);
  if (receipt.outcome !== "accepted") return fail("the dinged petition should still be answered (accepted at 40)");
  const drac = await cardText("draconians");
  if (!/Favor 40/.test(drac || "")) return fail(`favor did not drop 42 → 40 after the ding (text: ${(drac || "").slice(0, 160)})`);
  const record_ = await byTestId("oracle-ding-record");
  if (!record_ || !/petition 4 in a day/.test(record_.text)) return fail(`ding record missing the entry (${record_?.text?.slice(0, 160)})`);
  await screenshot(page, `${SHOTS}/oracle-4-ding.png`);
  return pass("ding fired: receipt names −2, favor 42→40, ding record carries petition #4");
});

// ---------- Journey 6 — the ding arrives by mail ----------
await step("6.1", "the ding note is in the mailbox", async () => {
  await esc();
  // Poll for the Hall to actually close — a tap fired while the sheet is
  // still fading lands on its backdrop and is eaten (probe aim).
  for (let i = 0; i < 6 && (await byTestId("oracle-hall")); i++) await sleep(700);
  if (await byTestId("oracle-hall")) return fail("Esc did not close the Hall (Exit Law)");
  // FIXED DEFECT (was pre-existing): at 390px the ribbon's pinned cluster
  // overflowed the phone — the mailbox button's layout center sat at
  // x≈496, off the right edge, and this step used to DOM-click it because
  // no coordinate tap could reach it. The cluster now scrolls sideways
  // (.tabstrip-scroll, the War Room pattern), so this step taps it FOR
  // REAL: scrollIntoView inside the cluster, then a touch on its center.
  // If the button still cannot be brought fully into the viewport, the
  // step fails on reachability before any tap is fired.
  const mb = await tapClusterBtn("mailbox-button");
  if (!mb) return fail("no mailbox button");
  if (mb.x < 0 || mb.x > W || mb.left < 0 || mb.right > W) return fail(`mailbox still unreachable by a real tap: center x=${Math.round(mb.x)}, rect ${Math.round(mb.left)}..${Math.round(mb.right)} in a ${W}px viewport`);
  await sleep(2500);
  const t = await bodyText();
  if (!/marked your standing down/.test(t)) return fail(`mailbox holds no ding note from Cinder (mail surface: ${t.slice(0, 300).replace(/\s+/g, " ")})`);
  await screenshot(page, `${SHOTS}/oracle-5-mail.png`);
  return pass("the Oracle's ding note waits in the mailbox");
});

await step("7.1", "no JS exceptions across the whole drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions[0]}`);
  return pass("0 exceptions");
});

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[oc] ${results.length - fails} PASS · ${fails} FAIL · ${exceptions.length} exceptions`);
process.exit(fails ? 1 : 0);
