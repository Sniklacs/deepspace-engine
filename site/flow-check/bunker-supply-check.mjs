// TARGETED CHECK — BUNKER SUPPLY + ORDERS CLEANUP (owner grade walk,
// Nov 2 2026, TEST 4bbbcdf): Hans captured a bunker, planted turrets,
// opened ORDERS and found NO WAY to supply it; and the ORDERS window
// carried a long turret list duplicating the bunker card's own
// REPLACE / TAKE OFF handling. This drive proves the fix on a fresh
// account through the real UI (house method — signup → found →
// Barracks muster through the UI, trained bodies + wallet seeded on
// the save seam, every behavior under test driven by real buttons):
//   → garrison an empty bastion through the orders UI; its panel now
//     carries a SUPPLY block (depot HAVE) and NO turret catalog —
//     no turret-emplace-* buttons, no "Emplaced turrets" bench list,
//     no mounts line (the list Hans ruled redundant is gone).
//   → seed two guns onto the held bunker on the seam (chaingun +
//     thunder, depot 0): the supply block reads the guns' NEED off
//     the judge's own feed plan ("Guns need 8 a fight", "Short 8")
//     and both feed chips read Silent.
//   → stock 5 through the panel's own input+button: depot 5, the
//     chaingun flips Fed, the thunder gun stays Silent (Short 3) —
//     the plan's order, not a UI guess. Stock 3 more: both Fed.
//   → the BIG BUNKER CARD carries its own supply strip: HAVE / NEED /
//     home stores + one "Supply +8" tap at an empty depot; after the
//     tap the card reads 8 / 96 and the panel agrees (one depot, two
//     surfaces), and the save shows home stores down exactly 8.
//   → the card's own handling is untouched: spot card offers REPLACE
//     and TAKE OFF; TAKE OFF returns the pack (save-verified) and the
//     mount stands naked; the + mount's picker puts the pack back
//     through the ghost confirm; REPLACE arms its picker too.
//   → cannot-send honesty: with home stores at 0 the card strip drops
//     its button and says why in one line; the panel block says the
//     same and offers no stock button.
//   → the Defenses ledger's Place… flow is NOT stranded by the list
//     removal: Place arms, the bunker's panel grows the placement
//     block, Deploy here fields the pack (save-verified).
//   → 0 JS exceptions throughout.
// SCOPE NOTE: that a stocked gun FIRES in a real assault is the
// standing beachhead-turret-check suite's proof (battle log "fired on
// depot feed"); this drive proves dispatch, the state flip, and the
// surfaces. Time: the garrison march is waited out for real (~5.5
// min, page kept gently active — the harness's known wedge rule).
// Run: cd site && bun flow-check/bunker-supply-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4533);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-bunkersupply";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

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
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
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
const setInputEl = (expr, value) => evaluate(page, `(() => {
  const inp = ${expr};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const setInput = (selector, value) => setInputEl(selector, value);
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
/** Tap the [data-testid=id] button whose text matches re (the card
 *  picker renders a kit row and a pack row under one testid). */
const tapTestIdText = async (id, re) => {
  const el = await evaluate(page, `(() => {
    const es = [...document.querySelectorAll('[data-testid="${id}"]')];
    const e = es.find(x => ${re}.test(x.textContent || ''));
    if (!e) return null;
    e.scrollIntoView({block:'center'});
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width/2, y: r.y + r.height/2 };
  })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const setTestIdInput = (id, value) => setInputEl(`document.querySelector('[data-testid="${id}"]')`, value);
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

// ---------- boot (house pattern; NOTE: never fuser-kill 443 — other
// crews' drives share the TLS front port; this drive kills only its
// own dist/CDP ports) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9563}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[bunksupply] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[bunksupply] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const bindIp = process.env.FLOW_BIND_IP || "127.0.0.1";
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, bindIp);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[bunksupply] TLS front never came up (443 busy?)"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[bunksupply] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- save seam ----------
const ACCOUNT = "SupplyCrew" + String(Date.now()).slice(-6);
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
const saveBunker = async (bunkerId) => {
  const saves = await readSave().catch(() => null);
  if (!saves) return null;
  const st = activeState(saves);
  for (const bh of st.beachheads ?? []) {
    const b = (bh.bunkers ?? []).find((x) => x.id === bunkerId);
    if (b) return { bh, b, st };
  }
  return null;
};

// ---------- shared UI helpers ----------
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
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const gotoTroops = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-troops");
    await sleep(2000);
    if (await byTestId("troops-tab")) return true;
  }
  return false;
};
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) {
      await dismissCard();
      return true;
    }
  }
  return false;
};
const panelText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-bunker-panel"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const supplyText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-supply"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const closePanel = async () => {
  const btn = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!el) return null;
    const b = el.querySelector('button[aria-label="Close bunker panel"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (btn) { await tap(page, btn.x, btn.y); await sleep(250); }
};
const closeBig = async () => { if (await tapTestId("big-bunker-close")) await sleep(600); };
const canvasGeo = async () => evaluate(page, `(() => {
  const cs = [...document.querySelectorAll('canvas')];
  const c = cs.find(x => x.clientWidth > 200 && x.clientHeight > 200);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`);
const worldToScreen = (geo, wx, wy) => {
  const scale = geo.w * 0.98;
  const ySquash = (geo.h / Math.max(1, geo.w)) * 0.86;
  return { x: geo.x + (wx - 0.5) * scale + geo.w / 2, y: geo.y + geo.h / 2 - (wy - 0.5) * scale * ySquash };
};
/** Targeted tap on a bunker (save coordinates) → its BIG view. */
const openBig = async (bunkerId) => {
  const found = await saveBunker(bunkerId);
  if (!found) return false;
  const geo = await canvasGeo();
  if (!geo) return false;
  const pt = worldToScreen(geo, found.b.x, found.b.y);
  const tries = [pt, { x: pt.x, y: pt.y - 22 }, { x: pt.x, y: pt.y + 22 }, { x: pt.x - 22, y: pt.y }, { x: pt.x + 22, y: pt.y }];
  for (const p of tries) {
    await closeBig().catch(() => {});
    await tap(page, p.x, p.y);
    await sleep(900);
    if (await byTestId("big-bunker")) return true;
  }
  return false;
};
/** Big view → ORDERS → the bunker panel. */
const openPanel = async (bunkerId) => {
  if (!(await openBig(bunkerId))) return false;
  if (!(await tapTestId("big-bunker-orders"))) return false;
  await sleep(1200);
  return !!(await byTestId("beachhead-bunker-panel"));
};
const waitPanel = async (pred, ms = 30000) => {
  const t0 = Date.now();
  let txt = null;
  while (Date.now() - t0 < ms) {
    txt = await panelText().catch(() => null);
    if (txt && pred(txt)) return txt;
    await sleep(1200);
  }
  return txt;
};
/** Keep the page gently active for ms (long idle waits wedge the
 *  headless renderer): a canvas tap + card sweep every ~25s. */
const activeWait = async (ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await sleep(25000);
    await dismissCard().catch(() => {});
    const geo = await canvasGeo().catch(() => null);
    if (geo) await tap(page, geo.x + geo.w / 2, geo.y + geo.h / 2).catch(() => {});
    await sleep(600);
    await closeBig().catch(() => {});
    await closePanel().catch(() => {});
  }
};

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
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
      const { drag } = await import("./lib.mjs");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SupplyCrew Cradle");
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

await step("0.2", "Barracks: one real bulwark muster order, then seed the trained bodies + wallet", async () => {
  if (!(await gotoTroops())) return fail("troops-tab absent on the Barracks page");
  let started = false;
  for (let attempt = 0; attempt < 2 && !started; attempt++) {
    await dismissCard();
    const ok = await setInput(`document.querySelector('#muster-count-bulwark')`, "4");
    if (!ok) return fail("no muster-count input for bulwark");
    await sleep(250);
    if (!(await tapTestId("muster-bulwark"))) return fail("no muster button for bulwark");
    await sleep(1500);
    started = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="muster-bulwark"]'); return !!b && /Training/.test(b.textContent || ''); })()`).catch(() => false);
  }
  if (!started) return fail("bulwark muster never showed Training after 2 attempts");
  const now = Date.now();
  await seedSave((st) => {
    st.troops.home.roster.cohorts = [{ id: "c-bulwark-90", type: "bulwark", tier: 1, count: 4, veterans: 0, musteredAt: now, xp: 0 }];
    st.troops.home.musterQueue = [];
    Object.assign(st.resources, { supplies: 5000, warplate: 200, plasma: 100 });
    // Defense Systems level 1 through the adapter's own explicit seam
    // (turret-packs.ts defenseSystemsLevelOf): the chaingun's unlock —
    // a mid-game good like the wallet, seeded so the pack legs below
    // run against the real deploy gate at its lowest rung.
    st.defenseSystemsLevel = 1;
  });
  const saves = await readSave();
  const by = {};
  for (const c of activeState(saves)?.troops?.home?.roster?.cohorts ?? []) by[c.type] = (by[c.type] || 0) + c.count;
  if ((by.bulwark || 0) < 4) return fail(`seeded roster wrong in the save: ${JSON.stringify(by)}`);
  return pass("bulwark queue opened through the real Barracks UI; 4 trained bulwarks + wallet (5000 supplies · 200 warplate · 100 plasma) + Defense Systems L1 seeded on the seam");
});

// ---------- Journey 1 — hold a bastion; the panel's new shape ----------
let held = null; // { bhId, bunkerId, cap }
await step("1.1", "open the Beachhead page", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page/view never rendered");
  await sleep(1500);
  return pass("the wide view is on its own page");
});

await step("1.2", "garrison an empty bastion (2 bulwarks) — the held panel carries SUPPLY and NO turret list", async () => {
  const saves0 = await readSave();
  const bh0 = (activeState(saves0).beachheads ?? [])[0];
  const target = (bh0?.bunkers ?? []).filter((b) => !b.garrison && !b.conversion && (b.size === "bastion" || b.size === "fortress")).sort((a, b) => a.x - b.x)[0];
  if (!target) return fail("no empty bastion/fortress on the strip to garrison");
  held = { bhId: bh0.id, bunkerId: target.id, size: target.size };
  if (!(await openPanel(target.id))) return fail("empty bunker's panel never opened (big view → Orders)");
  const before = await panelText();
  if (!before || !/Empty\. Whoever moves troops in/.test(before)) return fail(`panel is not the empty bunker's sheet: "${(before || "").slice(0, 200)}"`);
  // The orders panel's FIRST number input is the bulwark count (an
  // unheld bunker renders no supply block, so nothing precedes it).
  const setCount = await evaluate(page, `(() => {
    const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!panel) return false;
    const inp = [...panel.querySelectorAll('input[type="number"]')][0];
    if (!inp) return false;
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, '2');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!setCount) return fail("bulwark count input absent in the orders panel");
  await sleep(400);
  const btn = await evaluate(page, `(() => {
    const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!panel) return null;
    const b = [...panel.querySelectorAll('button')].find(x => /Garrison/.test(x.textContent || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: !!b.disabled };
  })()`);
  if (!btn) return fail("no Garrison order button in the panel");
  if (btn.disabled) return fail("Garrison button disabled after picking 2 bulwarks");
  await tap(page, btn.x, btn.y);
  await sleep(1500);
  // The column marches ~5 min. Keep the page gently active, then a
  // full reload (boot getState settles in the client) and reopen.
  await activeWait(330000);
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the march wait");
  if (!(await openPanel(held.bunkerId))) {
    const sv = await saveBunker(held.bunkerId).catch(() => null);
    return fail(`held panel never reopened after the march; save garrison: ${sv?.b?.garrison ? "present" : "ABSENT"}`);
  }
  const after = await waitPanel((txt) => /Depot:/.test(txt), 25000);
  if (!after) return fail(`held sheet never showed a depot line: "${(await panelText().catch(() => ""))?.slice(0, 260) ?? ""}"`);
  const sup = await supplyText();
  if (!sup) return fail("held panel has NO supply block (beachhead-supply absent)");
  const capM = /Depot: 0 \/ (\d+) supplies/.exec(sup);
  if (!capM) return fail(`supply block depot line wrong for a fresh held bunker: "${sup.slice(0, 200)}"`);
  held.cap = Number(capM[1]);
  if (!/Home stores:/.test(sup)) return fail(`supply block carries no home-stores HAVE line: "${sup.slice(0, 200)}"`);
  // THE REMOVAL: no emplace catalog, no bench list, no mounts line.
  const emplaceBtns = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="turret-emplace-"]')].length)()`);
  if (emplaceBtns > 0) return fail(`${emplaceBtns} turret-emplace-* buttons still render in the panel — the catalog is not gone`);
  if (/Emplaced turrets/.test(after)) return fail(`panel still carries the "Emplaced turrets" bench list: "${after.slice(0, 300)}"`);
  if (/Mounts: \d+ \/ \d+ taken/.test(after)) return fail("panel still carries the mounts line");
  if (!/Withdraw/.test(after)) return fail("the ORDERS themselves are missing from the panel (no Withdraw)");
  return pass(`${held.size} held; SUPPLY block on the panel (depot 0 / ${held.cap}, home stores read); 0 turret-emplace buttons, no bench list, no mounts line; orders intact`);
});

await step("1.3", "seed two guns on the seam — the supply block reads NEED off the judge's plan, both chips Silent", async () => {
  if (!held?.bunkerId) return fail("no held bunker from 1.2");
  await seedSave((st) => {
    const bh = (st.beachheads ?? []).find((b) => b.id === held.bhId);
    const b = bh?.bunkers.find((x) => x.id === held.bunkerId);
    if (!b) throw new Error("held bunker missing from the save");
    b.emplaced = [
      { kind: "chaingun", name: "Double Chaingun Turret" },
      { kind: "thunder-turret", name: "Thunder Turret" },
    ];
    b.depot = 0;
  });
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the gun seed");
  if (!(await openPanel(held.bunkerId))) return fail("held panel never reopened after the gun seed");
  let supNow = null;
  for (let i = 0; i < 12 && !(supNow && /Guns need/.test(supNow)); i++) {
    supNow = await supplyText();
    if (!(supNow && /Guns need/.test(supNow))) await sleep(1000);
  }
  if (!supNow) return fail("supply block absent after the gun seed");
  if (!/Guns need 8 a fight/.test(supNow)) return fail(`NEED line is not the plan's 2+6=8: "${supNow.slice(0, 260)}"`);
  if (!/Short 8/.test(supNow)) return fail(`shortfall line missing at an empty depot: "${supNow.slice(0, 260)}"`);
  if (!/Double Chaingun Turret · Silent — depot short/.test(supNow)) return fail(`chaingun chip is not the silent one: "${supNow.slice(0, 300)}"`);
  if (!/Thunder Turret · Silent — depot short/.test(supNow)) return fail(`thunder chip is not the silent one: "${supNow.slice(0, 300)}"`);
  return pass("NEED 8 (chaingun 2 + thunder 6, the model's own plan), Short 8, both chips 'Silent — depot short' at depot 0");
});

await step("1.4", "stock through the panel — 5 feeds the chaingun only (plan order), 3 more feeds both", async () => {
  const cap = held.cap || 96;
  const home0 = Math.floor((await saveBunker(held.bunkerId)).st.resources.supplies);
  if (!(await setTestIdInput("turret-stock-input", "5"))) return fail("stock amount input absent in the supply block");
  await sleep(300);
  if (!(await tapTestId("turret-stock-btn"))) return fail("stock button absent in the supply block");
  const mid = await waitPanel((txt) => new RegExp(`Depot: 5 / ${cap} supplies`).test(txt), 25000);
  if (!mid) return fail(`depot never read 5 / ${cap} after stocking 5: "${(await panelText().catch(() => ""))?.slice(0, 300) ?? ""}"`);
  const supMid = await supplyText();
  if (!/Double Chaingun Turret · Fed/.test(supMid || "")) return fail(`chaingun not Fed at depot 5: "${(supMid || "").slice(0, 300)}"`);
  if (!/Thunder Turret · Silent — depot short/.test(supMid || "")) return fail(`thunder should still be Silent at depot 5 (needs 6, 3 left): "${(supMid || "").slice(0, 300)}"`);
  if (!/Short 3/.test(supMid || "")) return fail(`shortfall should read 3 at depot 5: "${(supMid || "").slice(0, 300)}"`);
  if (!(await setTestIdInput("turret-stock-input", "3"))) return fail("stock input gone for the second stock");
  await sleep(300);
  if (!(await tapTestId("turret-stock-btn"))) return fail("stock button gone for the second stock");
  const done = await waitPanel((txt) => new RegExp(`Depot: 8 / ${cap} supplies`).test(txt) && /Thunder Turret · Fed/.test(txt), 25000);
  if (!done) return fail(`depot/thunder never settled at 8 with both Fed: "${(await panelText().catch(() => ""))?.slice(0, 300) ?? ""}"`);
  const sv = await saveBunker(held.bunkerId);
  if (!sv || sv.b.depot !== 8) return fail(`save depot is ${sv?.b?.depot}, not 8`);
  if (Math.floor(sv.st.resources.supplies) !== home0 - 8) return fail(`save home supplies moved ${home0} → ${sv.st.resources.supplies}, expected exactly −8 for the two stocks`);
  return pass(`depot 5 → chaingun Fed, thunder Silent, Short 3; depot 8 → both Fed; save agrees (depot 8, home ${home0} → ${home0 - 8})`);
});

// ---------- Journey 2 — the big card feeds it too ----------
await step("2.1", "the BIG CARD's supply strip: HAVE / NEED / home + one tap 'Supply +8', panel agrees", async () => {
  await closePanel();
  await seedSave((st) => {
    const bh = (st.beachheads ?? []).find((b) => b.id === held.bhId);
    const b = bh?.bunkers.find((x) => x.id === held.bunkerId);
    if (b) b.depot = 0;
  });
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the drain seed");
  const cap = held.cap || 96;
  const homeBefore = Math.floor((await saveBunker(held.bunkerId)).st.resources.supplies);
  if (!(await openBig(held.bunkerId))) return fail("big bunker card never opened");
  const strip = await byTestId("big-bunker-supply");
  if (!strip) return fail("big card carries NO supply strip (big-bunker-supply absent)");
  if (!new RegExp(`Depot: 0 / ${cap} supplies`).test(strip.text)) return fail(`strip HAVE line wrong: "${strip.text.slice(0, 220)}"`);
  if (!/Guns need 8 a fight/.test(strip.text)) return fail(`strip NEED line wrong: "${strip.text.slice(0, 220)}"`);
  if (!new RegExp(`Home stores: ${homeBefore}`).test(strip.text)) return fail(`strip home-stores line wrong (save says ${homeBefore}): "${strip.text.slice(0, 220)}"`);
  if (!/Short 8/.test(strip.text)) return fail(`strip shortfall line missing: "${strip.text.slice(0, 220)}"`);
  const btn = await byTestId("big-supply-btn");
  if (!btn) return fail("strip has no Supply button at an empty depot with full home stores");
  if (!/Supply \+8/.test(btn.text)) return fail(`Supply button label is not 'Supply +8': "${btn.text}"`);
  if (!(await tapTestId("big-supply-btn"))) return fail("Supply button not tappable");
  // The card re-reads: wait for the strip to show the credited depot.
  const t0 = Date.now();
  let after = null;
  while (Date.now() - t0 < 25000) {
    after = await byTestId("big-bunker-supply");
    if (after && new RegExp(`Depot: 8 / ${cap} supplies`).test(after.text)) break;
    await sleep(1200);
  }
  if (!after || !new RegExp(`Depot: 8 / ${cap} supplies`).test(after.text)) return fail(`card never read 8 / ${cap} after the Supply tap: "${(after?.text || "").slice(0, 220)}"`);
  const sv = await saveBunker(held.bunkerId);
  if (sv.b.depot !== 8) return fail(`save depot ${sv.b.depot} after the card's Supply tap, not 8`);
  if (Math.floor(sv.st.resources.supplies) !== homeBefore - 8) return fail(`home stores moved ${homeBefore} → ${sv.st.resources.supplies}, expected −8`);
  // Cross-surface: the panel's depot line agrees with the card.
  if (!(await tapTestId("big-bunker-orders"))) return fail("card's Orders door missing");
  await sleep(1200);
  const sup = await supplyText();
  if (!sup || !new RegExp(`Depot: 8 / ${cap} supplies`).test(sup)) return fail(`panel depot disagrees with the card after the tap: "${(sup || "").slice(0, 200)}"`);
  return pass(`card strip: Depot 0/${cap} · need 8 · home ${homeBefore} · 'Supply +8' → one tap → card 8/${cap}, save depot 8, home −8, panel agrees`);
});

await step("2.2", "card handling unchanged: TAKE OFF returns the pack, the naked mount's picker restores the gun, REPLACE arms", async () => {
  await closePanel();
  await closeBig();
  if (!(await openBig(held.bunkerId))) return fail("big card never reopened for the handling legs");
  // Spots carry the turret's name as their aria-label — tap by name,
  // never by ring index (the ring reorders as guns come and go).
  const tapSpotByName = async (name) => {
    const el = await evaluate(page, `(() => {
      const e = [...document.querySelectorAll('[data-testid^="big-spot-"]')].find(x => (x.getAttribute('aria-label') || '') === ${JSON.stringify(name)});
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!el) return false;
    await tap(page, el.x, el.y);
    return true;
  };
  const packsBefore = (await saveBunker(held.bunkerId)).st.turretPacks?.packs?.chaingun || 0;
  if (!(await tapSpotByName("Double Chaingun Turret"))) return fail("no tappable chaingun spot on the card");
  await sleep(800);
  const takeOff = await byTestId("big-takeoff");
  const replace = await byTestId("big-replace");
  if (!takeOff) return fail("spot card offers no TAKE OFF (big-takeoff absent)");
  if (!replace) return fail("spot card offers no REPLACE (big-replace absent)");
  if (!(await tapTestId("big-takeoff"))) return fail("TAKE OFF not tappable");
  await sleep(1500);
  let sv = await saveBunker(held.bunkerId);
  if ((sv.b.emplaced || []).some((k) => k.kind === "chaingun")) return fail("chaingun still emplaced in the save after TAKE OFF");
  const packsAfter = sv.st.turretPacks?.packs?.chaingun || 0;
  if (packsAfter !== packsBefore + 1) return fail(`pack did not come back on TAKE OFF (${packsBefore} → ${packsAfter})`);
  // The naked mount's + opens the picker; the kit pick restores the
  // gun through the ghost confirm (the returned pack stays in
  // inventory for the ledger leg below).
  const plus = await evaluate(page, `(() => {
    const e = document.querySelector('[data-testid^="big-spot-naked-"]');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!plus) return fail("no naked-mount + on the card after TAKE OFF");
  await tap(page, plus.x, plus.y);
  await sleep(900);
  if (!(await tapTestId("big-pick-kit-chaingun"))) return fail("picker offers no chaingun kit pick (big-pick-kit-chaingun)");
  await sleep(900);
  if (!(await tapTestId("big-ghost-confirm"))) return fail("no ghost confirm after picking the kit");
  await sleep(1500);
  sv = await saveBunker(held.bunkerId);
  if (!(sv.b.emplaced || []).some((k) => k.kind === "chaingun")) return fail("chaingun not back on the bunker after the picker + ghost confirm");
  // REPLACE: arms its picker for the mounted gun. (Poll for the
  // picks — under parallel-drive load a single 900ms probe raced the
  // re-render in run 1 and reported the picker missing while every
  // sibling leg through the same grid passed.)
  if (!(await tapSpotByName("Double Chaingun Turret"))) return fail("chaingun spot gone after re-place");
  await sleep(800);
  if (!(await tapTestId("big-replace"))) return fail("REPLACE not tappable on the spot card");
  let pickRow = null;
  for (let i = 0; i < 16 && !pickRow; i++) {
    pickRow = await byTestId("big-pick-kit-thunder-turret");
    if (!pickRow) await sleep(1200);
  }
  if (!pickRow) return fail("REPLACE did not open the turret picker (no big-pick-kit-* picks after 20s of polling)");
  const close = await byTestId("big-bunker-close");
  if (close) await tap(page, close.x, close.y);
  await sleep(600);
  return pass("TAKE OFF → pack back in the save, mount naked; + picker → kit pick → ghost confirm → gun restored; REPLACE opens the picker");
});

await step("2.3", "ORDERS window: supply sits with the orders, orders intact, no turret list anywhere in the panel", async () => {
  if (!(await openPanel(held.bunkerId))) return fail("panel never reopened for the ORDERS read");
  const txt = await panelText();
  if (!txt) return fail("panel text unreadable");
  if (/Emplaced turrets/.test(txt)) return fail("panel still lists emplaced turrets");
  const emplaceBtns = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="turret-emplace-"]')].length)()`);
  if (emplaceBtns > 0) return fail("turret-emplace-* buttons present in the panel");
  const order = await evaluate(page, `(() => {
    const sup = document.querySelector('[data-testid="beachhead-supply"]');
    const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!sup || !panel) return null;
    const withdraw = [...panel.querySelectorAll('button')].find(b => /Withdraw/.test(b.textContent || ''));
    if (!withdraw) return { sup: true, withdraw: false };
    return { sup: true, withdraw: true, supFirst: (sup.compareDocumentPosition(withdraw) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 };
  })()`);
  if (!order?.sup) return fail("supply block missing from the panel");
  if (!order?.withdraw) return fail("orders missing from the panel (no Withdraw button)");
  if (!order?.supFirst) return fail("supply block does not sit above the orders in the panel");
  return pass("panel = supply block (above) + orders; no turret list, no emplace buttons; Withdraw order intact");
});

// ---------- Journey 3 — cannot-send honesty + the ledger placing flow ----------
await step("3.1", "home stores at 0: the card strip and the panel both say why, and offer no send button", async () => {
  await closePanel();
  await seedSave((st) => {
    st.resources.supplies = 0;
    const bh = (st.beachheads ?? []).find((b) => b.id === held.bhId);
    const b = bh?.bunkers.find((x) => x.id === held.bunkerId);
    if (b) b.depot = 0;
  });
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the broke seed");
  if (!(await openBig(held.bunkerId))) return fail("big card never opened for the broke read");
  const strip = await byTestId("big-bunker-supply");
  if (!strip) return fail("supply strip vanished entirely when broke — the button must stand and explain");
  if (!/No supplies in home stores\. Held ground refills its depot over time/.test(strip.text)) return fail(`strip's cannot-send line missing/wrong: "${strip.text.slice(0, 260)}"`);
  if (await byTestId("big-supply-btn")) return fail("strip still offers a Supply button with empty home stores");
  if (!(await tapTestId("big-bunker-orders"))) return fail("card's Orders door missing");
  await sleep(1200);
  const sup = await supplyText();
  if (!sup || !/No supplies in home stores\./.test(sup)) return fail(`panel's cannot-send line missing: "${(sup || "").slice(0, 220)}"`);
  const stockBtn = await byTestId("turret-stock-btn");
  if (stockBtn && !stockBtn.disabled) return fail("panel's stock button is live with empty home stores — it must stand disabled with its reason, or not stand at all");
  await closePanel();
  await seedSave((st) => { st.resources.supplies = 5000; });
  return pass("broke: strip + panel both read 'No supplies in home stores…' with the refill truth; neither offers a send button; stores restored on the seam");
});

await step("3.2", "the Defenses ledger Place… flow still lands: arm → panel placement block → Deploy here fields the pack", async () => {
  await seedSave((st) => {
    st.turretPacks = st.turretPacks || { packs: {}, building: [], fielded: [] };
    st.turretPacks.packs = { ...(st.turretPacks.packs || {}), chaingun: (st.turretPacks.packs?.chaingun || 0) + 1 };
  });
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the pack seed");
  const fieldedBefore = ((await saveBunker(held.bunkerId)).st.turretPacks?.fielded ?? []).filter((f) => f.kind === "chaingun" && f.spotId === held.bunkerId).length;
  if (!(await tapTestId("beachhead-defenses-open"))) return fail("no Defenses window opener on the beachhead");
  await sleep(1200);
  if (!(await tapTestId("defense-place-chaingun"))) return fail("Defenses ledger offers no Place… for the chaingun pack");
  await sleep(900);
  const hint = await bodyText();
  if (!/Placing the/.test(hint)) return fail(`placing hint never showed after Place…: "${norm(hint).slice(0, 200)}"`);
  if (!(await openPanel(held.bunkerId))) return fail("panel never opened with the placement armed");
  const block = await byTestId("turret-place-block");
  if (!block) return fail(`panel carries no placement block — the ledger flow is stranded: "${(await panelText())?.slice(0, 260) ?? ""}"`);
  if (!(await tapTestId("turret-deploy-confirm"))) return fail("placement block has no working Deploy here (turret-deploy-confirm)");
  await sleep(2000);
  const sv = await saveBunker(held.bunkerId);
  const fielded = sv.st.turretPacks?.fielded ?? [];
  const fieldedAfter = fielded.filter((f) => f.kind === "chaingun" && f.spotId === held.bunkerId).length;
  if (fieldedAfter !== fieldedBefore + 1) return fail(`fielded chaingun count on the bunker ${fieldedBefore} → ${fieldedAfter} after Deploy here, expected +1: ${JSON.stringify(fielded).slice(0, 200)}`);
  return pass(`ledger Place… → hint → panel placement block → Deploy here → fielded chaingun on the bunker in the save (${fieldedBefore} → ${fieldedAfter})`);
});

await step("4.0", "no JS exceptions across the whole drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`);
  return pass("0 exceptions");
});

console.log(`\n[bunksupply] ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS · account ${ACCOUNT}`);
process.exit(results.some((r) => r.status !== "PASS") ? 1 : 0);
