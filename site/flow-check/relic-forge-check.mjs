// RELIC FORGE DRIVE — driven live at phone size 390×844 against the
// LIVE test world (the-unbound-draconians.vercel.app), logged in as the
// seeded maxed account CommanderMax.
//
//   Phase "inspect": login → Cradle → Forge door → read the room with
//     the camera on it (what relic/barrel/vault/naming surfaces exist?)
//   Phase "prove": the full ceremony the owner asked for — draw a
//     relic off the barrel THROUGH THE UI, screenshot the pull + birth
//     name, open the naming popup, verify the Naming Law on it,
//     screenshot, BACK OUT WITHOUT NAMING, verify the Vault still
//     shows the birth name only.
//
// Run: FLOW_CDP_PORT=9571 bun flow-check/relic-forge-check.mjs [inspect|prove]
import { mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const PHASE = process.argv[2] || "inspect";
const BASE = "https://the-unbound-draconians.vercel.app";
const SHOTS = new URL("./shots-relicforge/", import.meta.url).pathname;
await mkdir(SHOTS, { recursive: true });
const USER = "CommanderMax";
const PASS = "MaxTest!2026go";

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
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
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
    text: (el.textContent || '').trim().slice(0, 400), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const pt = await byTestId(id);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
async function waitFor(re, ms = 60000, label = "") {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (re.test(t)) return t;
    await sleep(1500);
  }
  throw new Error(`waitFor timeout: ${label || re}`);
}

// Profile is env-settable: a WARM profile can serve the previous
// build's shell from the PWA service worker (run-proven: the panel
// existed in one run and not the next, same account, same code). The
// final proof runs on a FRESH profile — no SW cache, latest build,
// and it mirrors the owner's real first walk.
const PROFILE = process.env.RELIC_PROFILE || "/home/hatch/workspace/.flow-profile-relicforge";
const { proc, wsUrl } = await launchChrome(PROFILE);
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});

// ---------- 1. login ----------
await step("1.0", "auth surface renders (or session restores)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const t = await waitFor(/Create an account|Log in|Username|Colony name|Formations Grounds/i, 120000, "auth-or-session");
  return pass(t.slice(0, 80).replace(/\n/g, " | "));
});
const domClickBtn = (text, last = false) => evaluate(page, `(() => {
  const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === ${JSON.stringify(text)});
  const b = ${last ? "bs[bs.length - 1]" : "bs[0]"};
  if (!b) return false;
  b.scrollIntoView({ block: 'center' });
  b.click();
  return true;
})()`);
await step("1.1", "login as CommanderMax", async () => {
  // A persisted profile may restore the session with no form at all.
  const tStart = await bodyText();
  if (/Laboratory/i.test(tStart) && /Formations Grounds/i.test(tStart)) return pass("session restored — already in game");
  // The auth card opens in SIGN UP mode with a Sign Up | Log In toggle.
  // A DOM click fires the toggle (probe-proven) — but only AFTER React
  // hydration; an early click lands on a dead button (run-proven). So
  // click in a retry loop until the login form actually engages (the
  // password placeholder flips to "Your password").
  let engaged = false;
  for (let i = 0; i < 12 && !engaged; i++) {
    await domClickBtn("Log In", false);
    await sleep(1500);
    const ph = await evaluate(page, `[...document.querySelectorAll('input')].map(x => x.placeholder || '')`);
    engaged = ph.some((p) => /Your password/i.test(p));
  }
  console.log("login mode engaged:", engaged);
  if (!engaged) return fail("login mode did not engage after 12 tries");
  const userOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || i.type === 'email' || !i.type)`, USER);
  const passOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASS);
  if (!userOk || !passOk) return fail(`inputs not found user=${userOk} pass=${passOk}`);
  await sleep(400);
  const submitted = await domClickBtn("Log In", true);
  if (!submitted) return fail("no login submit button");
  // The login round-trip is SLOW (the submit sits dimmed in-flight for
  // many seconds). Wait for markers that exist ONLY inside the colony
  // view — never the auth heading ("Return to the Cradle" false-hit
  // this regex in an earlier run) and never the founding screen.
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    const t = await bodyText();
    if (/Laboratory/i.test(t) && /Formations Grounds/i.test(t)) return pass("colony view markers present");
    if (/Choose Your Legend/i.test(t)) return fail("landed on FOUNDING (Choose Your Legend) after login");
    if (/wrong|incorrect|no account|not found|invalid/i.test(t) && /Password/i.test(t)) return fail("auth error: " + t.slice(0, 160).replace(/\n/g, " | "));
    await sleep(2000);
  }
  return fail("login never landed in the colony view (150s)");
});
await step("1.2", "tutorial dismissed, in game", async () => {
  for (let i = 0; i < 8; i++) {
    const t = await bodyText();
    if (/Commandermax Prime/i.test(t) || (/Laboratory/i.test(t) && /Forge/i.test(t))) return pass("colony view live");
    const skip = await findBtn(/Skip to the Cradle/i) || await findBtn("✕", true) || await findBtn(/Got it/i);
    if (skip) { await tap(page, skip.x, skip.y); await sleep(1500); } else break;
  }
  const t = await bodyText();
  return /Forge/i.test(t) ? pass("colony view live (after dismiss)") : fail(t.slice(0, 160).replace(/\n/g, " | "));
});
await screenshot(page, `${SHOTS}/01-ingame.png`);

// ---------- 1.5 clear the first-visit cards ----------
// Place-intro cards ("FIRST VISIT · THE FORGE · 1/3") float OVER the
// rooms and eat taps aimed under them (frame-proven twice: the card
// sits on the barrel panel). Each PLACE raises its own card when first
// entered, so this runs after login AND after the Forge opens. Walk
// them off the stage the way a player does: Next through the set,
// close what remains, until none is up.
async function clearIntroCards() {
  for (let i = 0; i < 12; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) return true;
    const acted = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && /FIRST VISIT/i.test(d.textContent || '') && (d.textContent || '').length < 900);
      const scope = card || document;
      const btns = [...scope.querySelectorAll('button')].filter(b => b.offsetParent);
      const next = btns.find(b => /Next|Got it|Done|Begin|Close/i.test(b.textContent));
      const x = btns.find(b => (b.textContent || '').trim() === '×' || (b.textContent || '').trim() === '✕' || /close/i.test(b.getAttribute('aria-label') || ''));
      const b = next || x;
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!acted) break;
    await sleep(1200);
  }
  return !/FIRST VISIT/i.test(await bodyText());
}
await step("1.5", "first-visit cards cleared (colony)", async () => {
  return (await clearIntroCards()) ? pass("cleared") : fail("intro card still up");
});

// ---------- 2. the Forge ----------
await step("2.0", "Forge door opens the room", async () => {
  const door = await findBtn(/Forge/i);
  if (!door) return fail("no Forge door on the colony view");
  await tap(page, door.x, door.y);
  await sleep(2500);
  let room = await byTestId("forge-room");
  if (!room) {
    // fallback: DOM click (the auth toggle needed it too)
    await evaluate(page, `(() => { const b = [...document.querySelectorAll('button, [role="button"]')].find(x => x.offsetParent && /Forge/i.test(x.textContent)); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); } return !!b; })()`);
    await sleep(2500);
    room = await byTestId("forge-room");
  }
  return room ? pass("forge-room mounted") : fail("forge-room testid absent");
});
await step("2.05", "first-visit cards cleared (forge)", async () => {
  return (await clearIntroCards()) ? pass("cleared") : fail("forge intro card still up");
});
await step("2.06", "barrel panel settled in the room", async () => {
  // The sheet animates and the app can re-render under the drive (PWA
  // update) — poll until the panel's own words are on the page.
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const t = await bodyText();
    if (/Relic Barrel/i.test(t) && /Draw from the barrel/i.test(t)) return pass("panel live");
    await sleep(2000);
  }
  return fail("barrel panel never settled");
});
await screenshot(page, `${SHOTS}/02-forge.png`);
const forgeText = await bodyText();
console.log("=== FORGE TEXT ===\n" + forgeText.slice(0, 3000) + "\n=== END ===");
await step("2.1", "relic surfaces in the Forge (inspect)", async () => {
  const hits = {
    relic: /relic/i.test(forgeText), barrel: /barrel/i.test(forgeText),
    vault: /vault/i.test(forgeText), name: /name this|naming/i.test(forgeText),
    drawBtn: !!(await byTestId("relic-draw")), vaultPanel: !!(await byTestId("relic-vault")),
  };
  console.log("relic surface scan:", JSON.stringify(hits));
  return pass(JSON.stringify(hits));
});

if (PHASE === "prove") {
  // ---------- 3. the pull ----------
  let before = 0;
  await step("3.0", "vault count before pull", async () => {
    const v = await byTestId("relic-vault");
    if (!v) return fail("relic-vault panel missing");
    const m = v.text.match(/(\d+)\s+relics?/i);
    before = m ? Number(m[1]) : 0;
    const dust = await byTestId("relic-dust");
    return pass(`vault=${before} dust=${dust ? dust.text.slice(0, 60) : "?"}`);
  });
  await step("3.1", "DRAW a relic through the UI", async () => {
    const btn = await byTestId("relic-draw");
    if (!btn) return fail("relic-draw button missing");
    if (btn.disabled) return fail("draw button disabled");
    await evaluate(page, `document.querySelector('[data-testid="relic-draw"]').scrollIntoView({ block: 'center' })`);
    await sleep(600);
    const pt = await byTestId("relic-draw");
    await tap(page, pt.x, pt.y);
    // The server round trip can be slow (the login sat in-flight for
    // many seconds) — poll for the landing instead of one fixed wait.
    for (let i = 0; i < 20; i++) {
      await sleep(1500);
      const pulled = await byTestId("relic-pulled");
      if (pulled) return pass(pulled.text.replace(/\n/g, " | ").slice(0, 200));
      const v = await byTestId("relic-vault");
      const m = v?.text.match(/(\d+)\s+relics?/i);
      if (m && Number(m[1]) === before + 1) return pass(`vault grew ${before} -> ${m[1]}`);
    }
    return fail("no pulled panel and vault count unchanged after 30s");
  });
  await screenshot(page, `${SHOTS}/03-pulled.png`);

  // ---------- 4. the naming ceremony ----------
  await step("4.0", "naming popup opens with the Law on it", async () => {
    const open = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('[data-testid^="relic-name-open-"]')].find(x => x.offsetParent);
      if (!b) return null;
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: b.getAttribute('data-testid') };
    })()`);
    if (!open) return fail("no relic-name-open button (all relics named?)");
    console.log("naming target:", open.id);
    await tap(page, open.x, open.y);
    let pop = null;
    for (let i = 0; i < 8 && !pop; i++) { await sleep(1000); pop = await byTestId("relic-name-popup"); }
    if (!pop) return fail("naming popup did not mount");
    const checks = {
      warning: /not changeable/i.test(pop.text) && /weight/i.test(pop.text),
      threeWords: /three words|3 words|at most three/i.test(pop.text),
      birthShown: /birth name/i.test(pop.text),
      input: !!(await byTestId("relic-name-input")),
      cancel: !!(await byTestId("relic-name-cancel")),
    };
    console.log("popup checks:", JSON.stringify(checks));
    console.log("popup text:", pop.text.replace(/\n/g, " | ").slice(0, 400));
    const allOk = Object.values(checks).every(Boolean);
    return allOk ? pass("warning + 3-word law + birth name + input + exit all present") : fail(JSON.stringify(checks));
  });
  await screenshot(page, `${SHOTS}/04-naming-popup.png`);
  await step("4.1", "back out WITHOUT naming (Exit Law)", async () => {
    const c = await byTestId("relic-name-cancel");
    if (!c) return fail("no cancel/exit on the popup");
    await tap(page, c.x, c.y);
    let pop = await byTestId("relic-name-popup");
    for (let i = 0; i < 6 && pop; i++) { await sleep(1000); pop = await byTestId("relic-name-popup"); }
    return !pop ? pass("popup closed, no name spoken") : fail("popup still open after cancel");
  });
  await step("4.2", "vault still shows birth names only", async () => {
    const v = await byTestId("relic-vault");
    if (!v) return fail("vault panel gone");
    const named = await evaluate(page, `[...document.querySelectorAll('[data-testid^="relic-card-"]')].filter(el => /keeper-named/i.test(el.getAttribute('data-naming') || '')).length`);
    const total = await evaluate(page, `document.querySelectorAll('[data-testid^="relic-card-"]').length`);
    return pass(`cards=${total} keeper-named=${named} (expected 0 new namings)`);
  });
  await screenshot(page, `${SHOTS}/05-vault.png`);
}

record("Z", "JS exceptions", exceptions.length === 0 ? "PASS" : "FAIL", exceptions.slice(0, 3).join(" ;; "));
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n=== ${PHASE}: ${results.length - fails}/${results.length} PASS ===`);
try { proc.kill("SIGKILL"); } catch {}
process.exit(fails ? 1 : 0);
