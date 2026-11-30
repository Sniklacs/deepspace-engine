// VOICE EAR DRIVE — proof for the tolerant-ear fix (owner grade
// 2026-11-02: voice commands "don't work at all" → refined: the troops
// react as if speech arrives but can't UNDERSTAND it; the echo came
// back wrong, so no order ever matched).
//
// Account: a FRESH LOCAL account founded through the real UI (the
// owner's maxed TEST account is a confound — few live order targets;
// this drive proves the chain where a live party has real orders).
//
// The microphone itself cannot be driven in a harness, so the two
// browser seams are stubbed BEFORE any page script runs:
//   · navigator.mediaDevices.getUserMedia → resolves a fake stream
//     (and counts calls — the ASK must happen on the first mic press,
//     never cold on load);
//   · navigator.permissions.query("microphone") → "prompt", so the
//     first-press ask path is the one exercised;
//   · window.SpeechRecognition → a stub whose start() delivers
//     window.__nextTranscript as a final result — the game's REAL
//     useVoiceMic → recognizer → sendHail → hail chain runs untouched.
// What remains device-only (named for the owner's re-grade): the real
// recognizer hearing his voice on his tablet, and the real permission
// prompt's look.
//
// Legs: no cold ask on load · recognizer starts on press · a garbled
// spoken order lands the SAME squad state as its quick-order button ·
// a near miss shows did-you-mean chips and moves nothing until a chip
// is tapped · total garbage gets an honest say-again · repeat of the
// garbled-order leg at tablet width 800×1280.
// Run: cd site && FLOW_CDP_PORT=9581 bun flow-check/voice-ear-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-voiceear/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4553);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-voiceear";
const USER = "EarCrew" + String(Date.now()).slice(-6);
const PASS = "Pan!Pass2026x";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 300), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const pt = await byTestId(id);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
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
const groundProbe = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground);
  return c && c.__ground.party ? c.__ground.party() : null;
})()`);
const squadOrder = async (n) => {
  const p = await groundProbe();
  const sq = p?.squads?.find((s) => s.n === n);
  return sq ? sq.order : null;
};
const seams = () => evaluate(page, `({ gum: window.__gumCalls || 0, recMade: window.__recMade || 0, recStarts: window.__recStarts || 0 })`);
const speakLine = async (text) => {
  await evaluate(page, `window.__nextTranscript = ${JSON.stringify(text)}`);
  if (!(await tapTestId("ground-comms-mic"))) throw new Error("mic button missing");
  await sleep(1400);
};
const logText = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="ground-comms-log"]');
  return el ? el.innerText : "";
})()`);

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[voiceear] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[voiceear] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[voiceear] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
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

// The browser seams, stubbed before ANY page script (see header).
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    window.__gumCalls = 0; window.__recMade = 0; window.__recStarts = 0;
    try {
      Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
        getUserMedia: async () => { window.__gumCalls += 1; return { getTracks: () => [{ stop() {} }] }; },
      } });
    } catch {}
    try {
      const perms = navigator.permissions;
      if (perms && perms.query) {
        const orig = perms.query.bind(perms);
        perms.query = (desc) => desc && desc.name === "microphone" ? Promise.resolve({ state: "prompt" }) : orig(desc);
      }
    } catch {}
    class StubRec {
      constructor() { window.__recMade += 1; this.onresult = null; this.onerror = null; this.onend = null; }
      start() {
        window.__recStarts += 1;
        const text = window.__nextTranscript || "";
        setTimeout(() => {
          const res = [{ transcript: text }]; res.isFinal = true; res.length = 1;
          const results = [res]; results.length = 1;
          try { this.onresult && this.onresult({ resultIndex: 0, results }); } catch {}
          try { this.onend && this.onend(); } catch {}
        }, 30);
      }
      stop() {}
    }
    window.SpeechRecognition = StubRec;
    window.webkitSpeechRecognition = StubRec;
  })();`,
});

// ---------- founding (fresh account through the real UI) ----------
await step("1.1", "sign up + found a colony (fresh local account)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  for (let i = 0; i < 14; i++) {
    const t = await bodyText().catch(() => "");
    if (/Choose your language/i.test(t)) {
      const c = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (c) { await tap(page, c.x, c.y); await sleep(2000); }
    } else if (/Create an account|Log in|Formations Grounds/i.test(t)) break;
    await sleep(1200);
  }
  const inGame = async () => !!(await findBtn("World", true).catch(() => null));
  if (await inGame()) return pass("session restored — already in game");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  const userOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, USER);
  const passOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASS);
  if (!userOk || !passOk) return fail(`signup inputs not found user=${userOk} pass=${passOk}`);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Ear Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${USER} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});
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
await step("1.5", "first-visit cards cleared", async () => ((await clearIntroCards()) ? pass("cleared") : fail("card still up")));
await step("2.0", "beachhead page opens", async () => {
  for (let i = 0; i < 10; i++) {
    const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (el) { await tap(page, el.x, el.y); await sleep(2000); }
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) return pass("beachhead mounted");
    await sleep(1000);
  }
  return fail("beachhead never rendered");
});
await step("2.1", "Take the ground — boots land, party stands", async () => {
  await clearIntroCards();
  const door = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Take the ground/i.test(x.textContent));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!door) return fail("no 'Take the ground' door");
  await tap(page, door.x, door.y);
  let gv = null;
  for (let i = 0; i < 20 && !gv; i++) { gv = await byTestId("ground-view"); if (!gv) await sleep(1000); }
  if (!gv) return fail("ground-view never mounted");
  await sleep(3000);
  const p = await groundProbe();
  if (!p || !p.squads || p.squads.length !== 2) return fail(`party not standing: ${JSON.stringify(p)?.slice(0, 120)}`);
  return pass(`party on the ground: ${p.squads.map((s) => `S${s.n}:${s.order}`).join(" · ")}`);
});
await step("2.2", "comms panel opens — NO cold mic ask on load or open", async () => {
  if (!(await tapTestId("ground-comms-open"))) return fail("no comms tab");
  await sleep(1200);
  const mic = await byTestId("ground-comms-mic");
  if (!mic) return fail("mic button missing from the panel");
  const s = await seams();
  if (s.gum !== 0 || s.recStarts !== 0) return fail(`cold ask happened: gum=${s.gum} recStarts=${s.recStarts}`);
  return pass("mic button stands; getUserMedia calls = 0, recognizer starts = 0 before any press (permission law)");
});

// ---------- the voice legs (phone 390×844) ----------
await step("3.1", "BUTTON baseline: quick-order Hold position sets squad 1 hold-position", async () => {
  if (!(await tapTestId("ground-comms-q-hold"))) return fail("no quick-order hold button");
  await sleep(800);
  const o = await squadOrder(1);
  return o === "hold-position" ? pass("button → hold-position") : fail(`button left order=${o}`);
});
await step("3.2", "reset by button: Follow me", async () => {
  if (!(await tapTestId("ground-comms-q-follow"))) return fail("no quick-order follow button");
  await sleep(800);
  const o = await squadOrder(1);
  return o === "follow" ? pass("button → follow") : fail(`button left order=${o}`);
});
await step("3.3", "VOICE, garbled: 'squad won haul position' lands the button's state", async () => {
  const before = await seams();
  await speakLine("squad won haul position");
  const after = await seams();
  const log = await logText();
  const o = await squadOrder(1);
  if (after.gum < 1) return fail(`the press never asked for the mic (gum=${after.gum})`);
  if (after.recStarts < 1) return fail("recognizer never started");
  if (!/Holding position/.test(log)) return fail(`no hold ack in the radio log: ${log.slice(-200)}`);
  if (o !== "hold-position") return fail(`squad 1 order=${o}, not hold-position`);
  return pass(`ask on press (gum ${before.gum}→${after.gum}), recognizer started, ack in log, squad 1 = hold-position — same state as the button`);
});
await screenshot(page, `${SHOTS}/01-voice-hold.png`);
await step("3.4", "VOICE, near miss: 'squad 1 hold' shows did-you-mean chips, moves NOTHING", async () => {
  if (!(await tapTestId("ground-comms-q-follow"))) return fail("no quick-order follow button");
  await sleep(800);
  await speakLine("squad 1 hold");
  const sug = await byTestId("ground-comms-suggest");
  const chipFire = await byTestId("ground-comms-suggest-hold-fire");
  const chipPos = await byTestId("ground-comms-suggest-hold-position");
  const log = await logText();
  const o = await squadOrder(1);
  if (!sug) return fail("no did-you-mean box");
  if (!chipFire || !chipPos) return fail(`chips incomplete: fire=${!!chipFire} position=${!!chipPos}`);
  if (!/Didn't catch that order/.test(log)) return fail("radio never said it didn't catch the order");
  if (o !== "follow") return fail(`a guess moved the squad: order=${o}`);
  return pass("chips HOLD FIRE + HOLD POSITION stand; squad still on follow; the radio said plainly it didn't catch it");
});
await screenshot(page, `${SHOTS}/02-chips.png`);
await step("3.5", "one tap on the chip completes the spoken order", async () => {
  if (!(await tapTestId("ground-comms-suggest-hold-position"))) return fail("hold-position chip missing");
  await sleep(800);
  const o = await squadOrder(1);
  const log = await logText();
  const sug = await byTestId("ground-comms-suggest");
  if (o !== "hold-position") return fail(`chip left order=${o}`);
  if (!/Holding position/.test(log)) return fail("no ack after the chip");
  if (sug) return fail("suggestion box did not clear after completion");
  return pass("chip → canonical hail → squad 1 hold-position, acked, chips cleared");
});
await step("3.6", "VOICE, garbage: honest say-again, no chips, no movement", async () => {
  if (!(await tapTestId("ground-comms-q-follow"))) return fail("no quick-order follow button");
  await sleep(800);
  await speakLine("squad one banana hammock");
  const log = await logText();
  const sug = await byTestId("ground-comms-suggest");
  const o = await squadOrder(1);
  if (!/Say again/.test(log)) return fail(`no say-again in log: ${log.slice(-200)}`);
  if (sug) return fail("chips offered for pure garbage");
  if (o !== "follow") return fail(`garbage moved the squad: order=${o}`);
  return pass("echo shows what was heard, the squad asks 'say again', nothing moved");
});

// ---------- tablet width (the owner's device class) ----------
await step("4.1", "TABLET 800×1280: garbled voice order lands there too", async () => {
  await emulate(page, { width: 800, height: 1280, dpr: 2 });
  await sleep(1200);
  const panel = await byTestId("ground-comms-window");
  if (!panel) { if (!(await tapTestId("ground-comms-open"))) return fail("comms tab missing at tablet width"); await sleep(1000); }
  if (!(await tapTestId("ground-comms-q-follow"))) return fail("no follow button at tablet width");
  await sleep(800);
  await speakLine("squad too in gauge");
  const o2 = await squadOrder(2);
  const log = await logText();
  if (o2 !== "engage") return fail(`squad 2 order=${o2}, not engage (log tail: ${log.slice(-160)})`);
  return pass("'squad too in gauge' → squad 2 engage at tablet width — homophone squad + garbled verb both heard");
});
await screenshot(page, `${SHOTS}/03-tablet-engage.png`);

record("Z", "JS exceptions", exceptions.length === 0 ? "PASS" : "FAIL", exceptions.slice(0, 3).join(" ;; "));
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n=== voice-ear drive: ${results.length - fails}/${results.length} PASS · account=${USER} · build=${shellHealth?.serverBuild ?? "?"} ===`);
process.exit(fails ? 1 : 0);
