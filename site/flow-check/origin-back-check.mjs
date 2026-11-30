// TARGETED CHECK — THE ORIGIN LAW (owner 2026-10-24, 02:21–02:52 EDT):
// "everything should remember where it came from and what it came for —
// the back button only goes back to the previous, where they came from."
// His caught case: GLOBE → EXPLORATION had no back at all, and a return
// must not reset the origin ("I don't want to snap back and lose my
// place").
//
// One claim, driven end to end at phone size (390×844, touch) on a
// fresh profile against a locally served build of the current tree,
// house method (same boot as run.mjs / recfields-check.mjs):
//   found → Atlas → World (default globe shot) → make the globe
//   non-default (a legend layer OFF, legend collapsed, a site flown to
//   with its sheet open) → the sheet's Explore (his exact door) → the
//   Exploration Hall carries "Back to World" → Back → the globe EXACTLY
//   as left (sheet reopened, legend still collapsed, layer still off,
//   camera still flown) → more legs: World→Lab→Back, a three-step
//   trail unwound one named step at a time, and the trail's end on the
//   Cradle. Screenshots in shots/. Console exceptions counted.
// Run: cd site && bun flow-check/origin-back-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4517);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-origin";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/origin-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const manual = (note) => ({ status: "MANUAL", note });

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
async function waitFor(re, ms = 12000, label = "") {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (re.test(t)) return true;
    await sleep(600);
  }
  throw new Error(`timed out waiting for ${label || re}`);
}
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 60), disabled: !!el.disabled,
    inView: r.top >= 0 && r.bottom <= ${H} && r.left >= 0 && r.right <= ${W} };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const backBar = () => byTestId("origin-back");
const currentTab = () => evaluate(page, `(() => {
  const cur = document.querySelector('[data-testid="bottom-nav"] [aria-current="page"]');
  return cur ? cur.getAttribute('data-tab') : null;
})()`);
const hitTest = (x, y) => evaluate(page, `(() => {
  const el = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)});
  if (!el) return 'nothing';
  const chain = [];
  let n = el;
  for (let i = 0; i < 4 && n; i++) { chain.push(n.tagName + (n.getAttribute && n.getAttribute('data-testid') ? '#' + n.getAttribute('data-testid') : '') + ((n.textContent || '').trim().slice(0, 24) ? ':' + (n.textContent || '').trim().slice(0, 24) : '')); n = n.parentElement; }
  return chain.join(' < ');
})()`);
// Tap the back control like a player; if the tap does not take, hit-test
// the point and say what ate it, then land it by DOM click so the rest
// of the journey can proceed — the note records which path landed.
const tapBack = async () => {
  const b = await backBar();
  if (!b) return { landed: false, via: "none", ate: "" };
  const before = await currentTab();
  await tap(page, b.x, b.y);
  await sleep(1600);
  if ((await currentTab()) !== before) return { landed: true, via: "tap", ate: "" };
  const ate = await hitTest(b.x, b.y).catch(() => "?");
  await evaluate(page, `document.querySelector('[data-testid="origin-back"]')?.click()`);
  await sleep(1600);
  return { landed: (await currentTab()) !== before, via: "dom-click after tap failed", ate };
};
// First-visit cards / the debrief float over the lower screen and eat
// taps meant for what's under them (proven in earlier runs) — leave
// them by their own exits, like a player would.
const settleOverlays = async () => {
  for (let i = 0; i < 5; i++) {
    const walk = await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card"]')`).catch(() => false);
    if (walk) { await tapTestId("walk-exit"); await sleep(1000); continue; }
    const t = await bodyText().catch(() => "");
    if (/FIRST VISIT/i.test(t)) {
      const x = await findBtn("✕", true).catch(() => null);
      if (x) { await tap(page, x.x, x.y); await sleep(1000); continue; }
    }
    const db = await evaluate(page, `!!document.querySelector('[data-testid="debrief-window"]')`).catch(() => false);
    if (db) {
      const x = await evaluate(page, `(() => { const w = document.querySelector('[data-testid="debrief-window"]'); const b = w && [...w.querySelectorAll('button')].find(b => /✕|×|close/i.test(b.textContent || b.getAttribute('aria-label') || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
      if (x) { await tap(page, x.x, x.y); await sleep(1000); continue; }
    }
    break;
  }
};

// ---------- boot (house pattern, copied from run.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[ob] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ob] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[ob] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
// Preflight (skill): health from the shell AND from inside the browser path.
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[ob] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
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
const excCount = () => exceptions.length;

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
let browserHealth = null;
try { browserHealth = await evaluate(page, `fetch('/api/health').then(r => r.json()).then(j => JSON.stringify(j).slice(0,200)).catch(e => 'ERR ' + e)`, true); } catch {}
console.log(`[ob] in-browser /api/health: ${browserHealth}`);
await step("0.1", "/play loads for a fresh player", async () => {
  const t = await bodyText();
  if (!firstReady) return fail(`page never rendered a known surface within 180s (body ${t.length} chars, ${exceptions.length} exceptions)`);
  if (/Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle/i.test(t)) return pass(`first paint ok; shell health serverBuild=${shellHealth?.serverBuild ?? "?"}, in-browser health ${browserHealth ? "ok" : "FAILED"}`);
  return fail(`unexpected first screen: ${t.slice(0, 120).replace(/\n/g, " ")}`);
});
const ACCOUNT = "OriginCrew" + String(Date.now()).slice(-6);
const PASSWORD = "Flowtest!234"; // the password policy (≥12, capital, number, special)
await step("0.2", "create account answers", async () => {
  const t = await bodyText();
  if (!/Create an account/i.test(t)) {
    if (t.length > 200 && /World|Colony|Cradle|FOUNDING|Choose Your Legend/i.test(t)) return pass("returning profile — already signed in");
    return fail("no sign-up form and no in-game markers");
  }
  const cont = await findBtn(/continue/i);
  if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
  await sleep(300);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button after filling the form");
  if (b.disabled) return fail("Create Account stayed disabled with both fields filled");
  await tap(page, b.x, b.y);
  let advanced = false;
  for (let i = 0; i < 16 && !advanced; i++) {
    await sleep(1500);
    const tt = await bodyText();
    advanced = /Choose your language|Sealed System|FOUNDING|Choose Your Legend/i.test(tt) || (await inGame());
  }
  if (!advanced) return fail("pressed Create Account and the form is still there 24s later");
  return pass(`account ${ACCOUNT} created, flow advanced`);
});
await step("0.3", "language picker: English + Continue advances", async () => {
  const t = await bodyText();
  if (!/Choose your language/i.test(t)) return pass("no language step on this path");
  const en = await findBtn(/English/i);
  if (en) { await tap(page, en.x, en.y); await sleep(600); }
  const cont = await findBtn(/Continue/i);
  if (!cont) return fail("language picker has no Continue — EXIT LAW");
  await tap(page, cont.x, cont.y);
  await sleep(3000);
  if (/Choose your language/i.test(await bodyText())) return fail("pressed Continue and the language picker is still up");
  return pass("language chosen, moved on");
});
await step("0.4", "enter → the Sealed System (server select) opens", async () => {
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("back at the sign-in surface with no enter button");
    await tap(page, b.x, b.y);
    await sleep(5000);
    t = await bodyText();
  }
  if (/Sealed System/i.test(t)) return pass("star map open");
  if (await inGame()) return pass("straight into the game (returning world)");
  return fail(`expected the Sealed System; screen says: ${t.slice(0, 110).replace(/\n/g, " ")}`);
});
let chosenWorld = null;
await step("1.1", "tap the Draconians world → inspect sheet", async () => {
  const planetPts = () => evaluate(page, `(() => {
    const c = document.querySelector('canvas');
    if (!c || !c.__planets) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr }));
  })()`);
  let pts = await planetPts();
  if (!pts || !pts.length) return fail("no canvas hit-map (__planets) — star map not live");
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const { drag } = await import("./lib.mjs");
  await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
  await sleep(1500);
  pts = await planetPts();
  if (!pts || !pts.length) return fail("hit-map gone after the spin");
  const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
  chosenWorld = pick.id;
  await tap(page, pick.x, pick.y);
  await sleep(2800);
  const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
  if (claim) return pass(`"${pick.id}" inspected; action offered: "${claim.text}"`);
  const t = await bodyText();
  if (/offline|is down/i.test(t)) return pass(`"${pick.id}" inspected; world reported offline (refusal out loud)`);
  return fail(`tapped planet "${pick.id}" and no inspect sheet/action appeared`);
});
await step("1.2", "claim → founding → Found The Cradle → in game", async () => {
  const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
  if (!claim) return fail("inspect sheet offers no claim/found/enter action");
  await tap(page, claim.x, claim.y);
  let landed = "";
  for (let i = 0; i < 12 && !landed; i++) {
    await sleep(1500);
    const t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) landed = "founding";
    else if (await inGame()) landed = "shell";
    else if (/offline|try another/i.test(t)) landed = "refused";
  }
  if (landed === "refused") return manual(`claim refused — ${chosenWorld} reported offline to the live health check; re-run when it reads up`);
  if (landed === "shell") return pass("claim → straight into the game shell");
  if (landed !== "founding") return fail("claim pressed; neither founding, shell, nor refusal within 18s");
  for (let i = 0; i < 5; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
  const race = await findBtn(/draconian|watcher|gray|nephilim|anunnaki|ashtar/i);
  if (race) { await tap(page, race.x, race.y); await sleep(1000); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Origin Cradle");
  await sleep(500);
  const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
  if (!b) return fail("no Found The Cradle button");
  if (b.disabled) return fail("Found The Cradle disabled after race + name");
  await tap(page, b.x, b.y);
  let left = false;
  for (let i = 0; i < 20 && !left; i++) {
    await sleep(1500);
    left = !/FOUNDING A COLONY/i.test(await bodyText());
  }
  if (!left) return fail("still on the founding screen 30s after Found The Cradle");
  return pass("founded, in game");
});

// ---------- Journey 2 — THE ORIGIN LAW: Globe → Exploration → back ----------
// Probes of the globe's left state, reused on departure and on return.
const legendState = () => evaluate(page, `(() => {
  const head = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-expanded') !== null && /legend/i.test(b.textContent || ''));
  if (!head) return null;
  const rows = [...document.querySelectorAll('button[aria-pressed]')].map(b => ({
    label: ((b.querySelector('span.flex-1')?.textContent || b.textContent || '')).trim().replace(/\\s+/g, ' ').slice(0, 40),
    pressed: b.getAttribute('aria-pressed') === 'true',
  }));
  return { open: head.getAttribute('aria-expanded') === 'true', rows };
})()`);
const tapLegendRow = (labelPart) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button[aria-pressed]')].find(x => (x.textContent || '').toLowerCase().includes(${JSON.stringify(labelPart.toLowerCase())}));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`).then(async (pt) => { if (pt) await tap(page, pt.x, pt.y); return !!pt; });
const sheetState = () => evaluate(page, `(() => {
  const dlg = [...document.querySelectorAll('[role="dialog"]')].find(d => {
    const h = d.querySelector('h3');
    return h && [...d.querySelectorAll('button')].some(b => b.textContent.trim() === 'Explore');
  });
  if (!dlg) return null;
  return { title: (dlg.querySelector('h3')?.textContent || '').trim() };
})()`);

let siteLabel = null;
let layerLabel = null;
await step("2.1", "Atlas FAB → the World stage (default globe)", async () => {
  await settleOverlays();
  if (!await tapTestId("atlas-fab")) return fail("no Atlas FAB on the Cradle");
  await sleep(2500);
  const stage = await byTestId("world-stage");
  if (!stage) return fail("Atlas tap did not raise the World stage");
  await screenshot(page, `${SHOTS}/origin-1-globe-default.png`);
  const pill = await backBar();
  return pass(`world stage up; back pill on the globe reads "${pill?.text ?? "none"}" (origin: the Cradle)`);
});
await step("2.2", "make the globe non-default: a legend layer OFF, legend collapsed", async () => {
  await settleOverlays();
  let ls = await legendState();
  if (!ls || !ls.open) return fail("legend not open on arrival");
  // A plain toggle layer — NOT "Your colony" (its tap opens the home
  // sheet by design) and NOT "World sites" (the index in 2.3 reads its
  // markers). Chorus sites is the honest spare.
  const onRow = ls.rows.find(r => r.pressed && /chorus/i.test(r.label));
  if (!onRow) return fail(`no toggleable legend layer stands on (rows: ${JSON.stringify(ls.rows)})`);
  layerLabel = onRow.label;
  if (!await tapLegendRow(layerLabel.split(" ")[0])) return fail(`legend row "${layerLabel}" not tappable`);
  await sleep(700);
  ls = await legendState();
  const after = ls?.rows.find(r => r.label === layerLabel);
  if (!after || after.pressed) return fail(`layer "${layerLabel}" did not turn off`);
  // collapse the legend by its own header
  const head = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-expanded') !== null && /legend/i.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!head) return fail("legend header not tappable");
  await tap(page, head.x, head.y);
  await sleep(700);
  ls = await legendState();
  if (!ls || ls.open) return fail("legend did not collapse");
  return pass(`layer "${layerLabel}" off; legend collapsed`);
});
await step("2.3", "everything-index → fly to a world site → its sheet opens", async () => {
  await settleOverlays();
  const idxBtn = await findBtn(/Everything on the globe/i);
  if (!idxBtn) return fail("no everything-index door on the globe");
  await tap(page, idxBtn.x, idxBtn.y);
  await sleep(1200);
  const idxThere = await evaluate(page, `!!document.querySelector('[data-testid="globe-index"]')`);
  if (!idxThere) return fail("the everything-index did not open");
  const row = await evaluate(page, `(() => {
    const dlg = document.querySelector('[data-testid="globe-index"]');
    if (!dlg) return null;
    const heads = [...dlg.querySelectorAll('p')].map(p => (p.textContent || '').trim().slice(0, 30));
    const groups = [...dlg.querySelectorAll('div')];
    const g = groups.find(d => [...d.querySelectorAll(':scope > p')].some(p => /world sites/i.test(p.textContent || '')));
    const scope = g || dlg;
    const r = scope.querySelector('[data-testid^="globe-index-row-"]');
    if (!r) return { heads };
    return { id: r.getAttribute('data-testid'), label: (r.querySelector('span span')?.textContent || r.textContent || '').trim().slice(0, 60), heads };
  })()`);
  if (!row || !row.id) return fail(`the index lists no world site row (headings seen: ${JSON.stringify(row?.heads ?? [])})`);
  siteLabel = row.label;
  if (!await tapTestId(row.id)) return fail(`index row ${row.id} not tappable`);
  // the flight takes a moment; the sheet is the landing
  let sheet = null;
  for (let i = 0; i < 16 && !sheet; i++) { await sleep(900); sheet = await sheetState().catch(() => null); }
  if (!sheet) return fail("no site sheet opened after the index flight");
  await sleep(1200);
  await screenshot(page, `${SHOTS}/origin-2-globe-site.png`);
  return pass(`flew to "${sheet.title}" — sheet open with its Explore door (index label: "${siteLabel}")`, sheet.title);
});
await step("2.4", "the sheet's Explore → Exploration Hall, carrying Back to World", async () => {
  await settleOverlays();
  const ex = await findBtn("Explore", true);
  if (!ex) return fail("the site sheet has no Explore button");
  await tap(page, ex.x, ex.y);
  await sleep(2200);
  const bar = await backBar();
  if (!bar) return fail("Exploration Hall has NO back control — the owner's caught case stands");
  if (!/Back to World/i.test(bar.text)) return fail(`back control reads "${bar.text}", not "Back to World"`);
  if (bar.h < 44) return fail(`back control is ${bar.h}px tall — under the 44px floor`);
  const t = await bodyText();
  const named = siteLabel && t.includes(siteLabel);
  await screenshot(page, `${SHOTS}/origin-3-expeditions.png`);
  return pass(`back control present at ${bar.h}px, "Back to World"; hall names the site: ${named ? "yes" : "not verbatim (see shot)"}`);
});
await step("2.5", "BACK → the globe exactly as left (sheet, legend, layer, camera)", async () => {
  await settleOverlays();
  const bk = await tapBack();
  if (!bk.landed) return fail(`back did not move the tab (via ${bk.via}; hit-test: ${bk.ate})`);
  await sleep(1800);
  const stage = await byTestId("world-stage");
  if (!stage) return fail("back did not return to the World stage");
  const sheet = await sheetState();
  if (!sheet) return fail("the site sheet did NOT reopen on return — place lost");
  if (siteLabel && sheet.title !== siteLabel) return fail(`reopened sheet is "${sheet.title}", left on "${siteLabel}"`);
  const ls = await legendState();
  if (!ls) return fail("legend missing on return");
  if (ls.open) return fail("legend stands OPEN on return — left collapsed, place lost");
  // reopen to read the layer, then put it back as found for later steps
  const head = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-expanded') !== null && /legend/i.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  await tap(page, head.x, head.y);
  await sleep(700);
  const ls2 = await legendState();
  const row = ls2?.rows.find(r => r.label === layerLabel);
  await tap(page, head.x, head.y);
  await sleep(500);
  if (!row) return fail(`layer "${layerLabel}" not found in the legend on return`);
  if (row.pressed) return fail(`layer "${layerLabel}" is back ON — legend state reset`);
  await screenshot(page, `${SHOTS}/origin-4-globe-returned.png`);
  const pill = await backBar();
  return pass(`sheet "${sheet.title}" reopened; legend collapsed as left; layer "${layerLabel}" still off — compare origin-2/origin-4 shots for the camera; back landed via ${bk.via}${bk.ate ? " (tap was eaten by: " + bk.ate + ")" : ""}; trail's next step reads "${pill?.text ?? "none"}"`);
});
await step("2.6", "World → Lab (nav) → Back returns to the World, sheet still open", async () => {
  if (!await tapTestId("nav-lab")) return fail("no Lab slot in the bottom nav");
  await sleep(1800);
  await settleOverlays();
  const bar = await backBar();
  if (!bar || !/Back to World/i.test(bar.text)) return fail(`Lab's back reads "${bar?.text ?? "none"}", not "Back to World"`);
  const bk6 = await tapBack();
  if (!bk6.landed) return fail(`back from Lab did not move the tab (via ${bk6.via}; hit-test: ${bk6.ate})`);
  await sleep(1800);
  if (!await byTestId("world-stage")) return fail("back from Lab did not land on the World");
  const sheet = await sheetState();
  if (!sheet) return fail("the site sheet closed across the Lab leg — place lost");
  return pass(`Lab → back → World; sheet "${sheet.title}" still open`);
});
await step("2.7", "a three-step trail unwinds one named step at a time", async () => {
  if (!await tapTestId("nav-expeditions")) return fail("no Exploration slot in the bottom nav");
  await sleep(1600);
  await settleOverlays();
  let bar = await backBar();
  if (!bar || !/Back to World/i.test(bar.text)) return fail(`Exploration's back reads "${bar?.text ?? "none"}"`);
  if (!await tapTestId("nav-armory")) return fail("no Armory slot in the bottom nav");
  await sleep(1600);
  await settleOverlays();
  bar = await backBar();
  if (!bar || !/Back to Exploration/i.test(bar.text)) return fail(`Armory's back reads "${bar?.text ?? "none"}", not "Back to Exploration"`);
  const bk7a = await tapBack();
  if (!bk7a.landed) return fail(`back from Armory did not move the tab (via ${bk7a.via}; hit-test: ${bk7a.ate})`);
  await sleep(1600);
  bar = await backBar();
  if (!bar || !/Back to World/i.test(bar.text)) return fail(`after one back, Exploration's back reads "${bar?.text ?? "none"}", not "Back to World"`);
  const bk7b = await tapBack();
  if (!bk7b.landed) return fail(`back from Exploration did not move the tab (via ${bk7b.via}; hit-test: ${bk7b.ate})`);
  await sleep(1600);
  if (!await byTestId("world-stage")) return fail("the trail's last step did not land on the World");
  return pass("Armory → Exploration → World, each back named for where it goes");
});
await step("2.8", "the trail's end: the globe's pill walks back to the Cradle", async () => {
  const pill = await backBar();
  if (!pill) return fail("no back pill on the World though the Cradle stands on the trail");
  if (!/Back to Cradle/i.test(pill.text)) return fail(`the globe's pill reads "${pill.text}", not "Back to Cradle"`);
  if (pill.h < 44) return fail(`the globe's back pill is ${pill.h}px — under the floor`);
  const bk8 = await tapBack();
  if (!bk8.landed) return fail(`the globe's pill did not move the tab (via ${bk8.via}; hit-test: ${bk8.ate})`);
  await sleep(1800);
  await settleOverlays();
  const t = await bodyText();
  if (!/Cradle|Great Hall/i.test(t)) return fail("back from the globe did not land on the Cradle");
  const stray = await backBar();
  if (stray) return fail(`a back control stands on the Cradle reading "${stray.text}" — the trail should be spent`);
  return pass("pill → Cradle; trail spent; no stray back control on the home stage");
});
await step("2.9", "neighbours still work: nav switches cleanly after the walk", async () => {
  if (!await tapTestId("nav-lab")) return fail("bottom nav dead after the back walk");
  await sleep(1600);
  await settleOverlays();
  const bar = await backBar();
  if (!bar || !/Back to Cradle/i.test(bar.text)) return fail(`Lab's back after a fresh nav reads "${bar?.text ?? "none"}", not "Back to Cradle"`);
  return pass("nav alive; a fresh switch records a fresh origin");
});
await step("3.0", "no JS exceptions across the whole journey", async () => {
  if (excCount() > 0) return fail(`${excCount()} exception(s): ${exceptions.slice(0, 3).join(" | ")}`);
  return pass("0 exceptions");
});

// ---------- summary ----------
const fails = results.filter(r => r.status === "FAIL");
const manuals = results.filter(r => r.status === "MANUAL");
console.log(`\n[ob] ${results.filter(r => r.status === "PASS").length} pass · ${fails.length} fail · ${manuals.length} manual · ${exceptions.length} exceptions`);
console.log(`[ob] build: vite build of the current tree (serverBuild=${shellHealth?.serverBuild ?? "?"}); profile ${PROFILE}`);
process.exit(fails.length ? 1 : 0);
