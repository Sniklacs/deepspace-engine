// TARGETED CHECK — THE STUCK DAILY DEBRIEF (owner report 2026-11-01:
// "the debrief button doesn't go away even after I check it out [and]
// close [it] — on top of the other buttons"). Exit Law probe: a close
// must be REAL — modal + scrim out of the DOM, the buttons underneath
// tappable again (elementFromPoint), no re-presentation outside its
// cadence, read state persisted.
//
// Journeys (env DEBRIEF_JOURNEY):
//   A — Hans's flow: offer → Get debriefed → check EVERY message →
//       ✕ close → window AND chip both gone from the DOM →
//       elementFromPoint on three underlying buttons returns the
//       buttons → navigate away and back → still gone → reload →
//       still gone.
//   C — Later: offer → ✕ (Later) → window+scrim gone from the DOM,
//       underlying buttons tappable; then the stamp ages past the
//       idle rule → the window re-offers (its cadence) →
//   B — "No debrief" → window + chip gone → reload → still gone
//       (dismissal persisted server-side).
//
// Run: cd site && bun flow-check/debrief-stuck-check.mjs
// Viewport: FLOW_WIDTH / FLOW_HEIGHT (default 390×844 phone).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-debrief-stuck/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4523);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-debrief-stuck";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);
const JOURNEY = process.env.DEBRIEF_JOURNEY || "A";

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
    try { await screenshot(page, `${SHOTS}/stuck-fail-${JOURNEY}-${id.replace(/\./g, "_")}.png`); } catch {}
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
    text: (el.textContent || '').trim().slice(0, 90), disabled: !!el.disabled,
    inView: r.top >= 0 && r.bottom <= ${H} && r.left >= 0 && r.right <= ${W} };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
async function waitForTestId(id, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await hasTestId(id).catch(() => false)) return true;
    await sleep(1000);
  }
  return false;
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

// DOM-absence + tappability probe: take the visible buttons in the
// bottom nav band (the buttons the debrief was accused of covering)
// and ask the document who stands on top of each one's centre.
const probeUnderlying = () => evaluate(page, `(() => {
  const seen = new Set();
  const btns = [...document.querySelectorAll('button, [role="button"], a')].filter(x => {
    if (!x.offsetParent) return false;
    const r = x.getBoundingClientRect();
    if (r.height < 24 || r.width < 24) return false;
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    if (cy < ${H} - 120) return false; // the nav band only
    if (cx < 0 || cx > ${W} || cy < 0 || cy > ${H}) return false; // centre on-screen
    const key = (x.textContent || '').trim().slice(0, 20) + '@' + Math.round(r.x);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 5);
  return btns.map(b => {
    const r = b.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return { label: (b.textContent || '').trim().slice(0, 24),
      topIsButton: !!top && (top === b || b.contains(top)),
      topTestId: top ? (top.getAttribute('data-testid') || top.tagName) : null,
      coveredByDebrief: !!top && !!top.closest('[data-testid^="debrief"]') };
  });
})()`);
// The defect under test is the DEBRIEF covering buttons. Another
// standing chrome element over a centre (seen at tablet width: the
// chat dock bar over one nav button) is reported as a note and
// field-logged, not folded into this check.
const probeBad = (probe) => !Array.isArray(probe) || probe.length < 2 || probe.some(v => v.coveredByDebrief);
const probeNotes = (probe) => (Array.isArray(probe) ? probe.filter(v => !v.topIsButton && !v.coveredByDebrief)
  .map(v => `${v.label} centre topped by ${v.topTestId} (not the debrief)`) : []);

// ---------- boot (house pattern, from debrief-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[ds] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ds] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[ds] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}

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

// ---------- Journey 0 — sign up, found, in game ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "StuckProbe" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "StuckProbe Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game at ${W}×${H}`);
});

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

await step("0.2", "the offer window rises", async () => {
  await dismissCard();
  for (let i = 0; i < 5; i++) {
    if (await hasTestId("debrief-window")) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
  if (!(await waitForTestId("debrief-window", 30000))) return fail("debrief window never rose on first arrival");
  if (!(await byTestId("debrief-get"))) return fail("window is not the offer phase (no Get debriefed)");
  return pass("offer standing");
});

if (JOURNEY === "A") {
  // ---------- Journey A — check EVERYTHING, close, it must be gone ----------
  await step("A.1", "Get debriefed → check EVERY message → all-done reads true", async () => {
    if (!(await tapTestId("debrief-get"))) return fail("could not tap Get debriefed");
    await sleep(2500);
    const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid^="debrief-check-"]')].map(b => b.getAttribute('data-testid').slice('debrief-check-'.length))`);
    if (!ids.length) return fail("no check buttons in the review");
    for (const id of ids) {
      const before = await evaluate(page, `document.querySelector('[data-testid="debrief-check-${id}"]')?.getAttribute('aria-pressed')`);
      if (before === "true") continue;
      if (!(await tapTestId(`debrief-check-${id}`))) return fail(`check button for ${id} not tappable`);
      // wait for the server round-trip to land the check
      const t0 = Date.now();
      let landed = false;
      while (Date.now() - t0 < 10000) {
        const p = await evaluate(page, `document.querySelector('[data-testid="debrief-check-${id}"]')?.getAttribute('aria-pressed')`);
        if (p === "true") { landed = true; break; }
        await sleep(500);
      }
      if (!landed) return fail(`check for ${id} never landed (aria-pressed stayed false)`);
    }
    const progress = await byTestId("debrief-progress");
    await screenshot(page, `${SHOTS}/stuck-A-all-checked.png`);
    return pass(`all ${ids.length} messages checked (${ids.join(", ")}); progress: "${progress?.text ?? "?"}"`);
  });

  await step("A.2", "✕ close → modal + scrim OUT of the DOM, chip gone too (complete)", async () => {
    if (!(await tapTestId("debrief-close"))) return fail("no close on the review");
    await sleep(2000);
    const win = await hasTestId("debrief-window");
    const door = await hasTestId("debrief-door");
    if (win) {
      await screenshot(page, `${SHOTS}/stuck-A-window-stays.png`);
      return fail("debrief-window STILL in the DOM after close");
    }
    if (door) {
      await screenshot(page, `${SHOTS}/stuck-A-chip-stays.png`);
      return fail("debrief-door chip STILL in the DOM after a completed review was closed");
    }
    return pass("window gone, chip gone");
  });

  await step("A.3", "underlying buttons own their points again (elementFromPoint)", async () => {
    const probe = await probeUnderlying();
    if (probeBad(probe)) return fail(`covered buttons: ${JSON.stringify(probe)}`);
    // and a tap on one actually navigates
    const wp = await findBtn("World", true);
    if (wp) { await tap(page, wp.x, wp.y); await sleep(2000); }
    if (await hasTestId("debrief-window")) return fail("window re-presented on navigation");
    if (await hasTestId("debrief-door")) return fail("chip re-presented on navigation");
    await dismissCard();
    return pass(`no debrief cover on ${probe.length} nav buttons${probeNotes(probe).length ? "; NOTE: " + probeNotes(probe).join("; ") : ""}`);
  });

  await step("A.4", "reload → the completed debrief stays gone", async () => {
    await page.send("Page.navigate", { url: `${BASE}/play` });
    if (!(await waitReady(120000))) return fail("page never re-rendered after reload");
    await sleep(6000);
    if (!(await inGame())) return fail("session did not restore in game after reload");
    if (await hasTestId("debrief-window")) return fail("window rose again after reload");
    if (await hasTestId("debrief-door")) return fail("chip rose again after reload — read state did not persist as complete");
    return pass("stays gone across reload");
  });
} else {
  // ---------- Journey C — Later from the offer ----------
  await step("C.1", "✕ on the offer (Later) → modal + scrim OUT of the DOM", async () => {
    if (!(await tapTestId("debrief-close"))) return fail("no close on the offer");
    await sleep(2000);
    if (await hasTestId("debrief-window")) {
      await screenshot(page, `${SHOTS}/stuck-C-window-stays.png`);
      return fail("debrief-window STILL in the DOM after Later");
    }
    return pass("window + scrim gone after Later");
  });

  await step("C.2", "underlying buttons tappable; no re-presentation during active play", async () => {
    const probe = await probeUnderlying();
    if (probeBad(probe)) return fail(`covered buttons: ${JSON.stringify(probe)}`);
    const wp = await findBtn("World", true);
    if (wp) { await tap(page, wp.x, wp.y); await sleep(2000); }
    await dismissCard();
    const home = await findBtn("Colony", true).catch(() => null);
    if (home) { await tap(page, home.x, home.y); await sleep(2000); }
    if (await hasTestId("debrief-window")) return fail("window nagged back during active play");
    return pass(`buttons live, no nag (the standing chip may stand — by design while incomplete)${probeNotes(probe).length ? "; NOTE: " + probeNotes(probe).join("; ") : ""}`);
  });

  // ---------- Journey B — re-offer on its cadence, then No debrief ----------
  await step("B.1", "after 30 idle minutes the window re-offers (its cadence)", async () => {
    await evaluate(page, `localStorage.setItem('deepspace_last_activity', String(Date.now() - 31 * 60 * 1000))`);
    if (!(await waitForTestId("debrief-window", 30000))) return fail("window never re-offered after the idle threshold");
    if (!(await byTestId("debrief-none"))) return fail("re-offer is not the offer phase");
    return pass("re-offered on cadence");
  });

  await step("B.2", "'No debrief' → window + chip OUT of the DOM", async () => {
    await dismissCard();
    if (!(await tapTestId("debrief-none"))) return fail("could not tap No debrief");
    await sleep(2000);
    if (await hasTestId("debrief-window")) return fail("window STILL in the DOM after No debrief");
    if (await hasTestId("debrief-door")) {
      await screenshot(page, `${SHOTS}/stuck-B-chip-stays.png`);
      return fail("chip STILL in the DOM after dismissal");
    }
    return pass("dismissed — window and chip gone");
  });

  await step("B.3", "reload → dismissal persists", async () => {
    await page.send("Page.navigate", { url: `${BASE}/play` });
    if (!(await waitReady(120000))) return fail("page never re-rendered after reload");
    await sleep(6000);
    if (!(await inGame())) return fail("session did not restore in game after reload");
    if (await hasTestId("debrief-window")) return fail("window rose again after reload");
    if (await hasTestId("debrief-door")) return fail("chip rose again after reload — dismissal did not persist");
    return pass("stays gone across reload");
  });
}

console.log(`\n[ds] journey ${JOURNEY} at ${W}×${H} — exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[ds] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
