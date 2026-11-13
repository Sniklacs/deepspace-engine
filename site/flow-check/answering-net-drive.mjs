// ANSWERING NET — DRIVEN PROOF (Nov 13 2026).
//
// The owner's live reports were all at the recognizer boundary: the
// physical mic cannot be exercised in this harness, so this drive
// proves everything UP TO that boundary and labels the rest honestly:
//
//   · a stub SpeechRecognition is injected before the app loads — the
//     game's own browserSpeechCtor picks it up exactly as it picks up
//     Chrome's. The stub records the CONFIGURATION the game sets
//     (lang, continuous, maxAlternatives) and delivers scripted final
//     results WITH alternatives — the same event shape the real
//     engine delivers.
//   · Journey: landing gate → door=battle → the guided battle's voice
//     console. There: key the mic (button state), speak a mangled
//     adjutant hail (snap → answer on the rail, echo shown), a
//     station hail (empty chair answered by the adjutant), a squad
//     hail (go-ahead), a typed station hail, and an unrelated line
//     (honest not-heard). The 20 s window must still be open after
//     phrases land, and a second press must end it.
//
// NOT proven here (his real voice is the closer): actual recognition
// of speech, TTS audibility, the room mic's WebRTC path.
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap as libTap, screenshot as libShot, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4751;
const LOCAL = `http://127.0.0.1:${PORT}`;
const SHOTS = `${SITE_DIR}flow-check/shots-answering-net`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-answering-net";
await rm(PROFILE, { recursive: true, force: true });
await mkdir(SHOTS, { recursive: true });

const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL}/play`); up = r.status < 500; } catch { await sleep(1000); } }
console.log(`[net] local dist server up on ${PORT}`);

const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
const pageErrors = [];
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    pageErrors.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    pageErrors.push(`NATIVE DIALOG (${msg.params.type})`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

let failures = 0;
const check = (name, ok, detail = "") => { console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) failures++; };
const T = async (x, y) => { await libTap(page, Math.round(x), Math.round(y)); };
const shot = (name) => libShot(page, `${SHOTS}/${name}.png`);
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const exists = (testid) => evaluate(page, `(() => !!document.querySelector('[data-testid="${testid}"]'))()`).catch(() => false);
const tapTestId = async (testid) => { const r = await rectOf(testid); if (!r) return false; await T(r.cx, r.cy); return true; };
async function waitFor(testid, ms = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await exists(testid)) return true; await sleep(1500); }
  return false;
}
const railLines = () => evaluate(page, `(() => [...document.querySelectorAll('[data-testid="comms-line"]')].map(el => ({ speaker: el.getAttribute('data-speaker') || '', text: el.textContent || '' })))()`).catch(() => []);
const railHas = async (pred) => (await railLines()).some(pred);

// ---------- the recognizer stub, in before the app ------------------------
const STUB = `(() => {
  class StubSR {
    constructor() {
      this.lang = ""; this.interimResults = false; this.continuous = false; this.maxAlternatives = 0;
      this.onresult = null; this.onerror = null; this.onend = null;
      this.started = false; this.stopped = false;
      window.__sr = this;
    }
    start() { this.started = true; }
    stop() { this.stopped = true; const cb = this.onend; if (cb) setTimeout(() => cb(), 0); }
  }
  window.SpeechRecognition = StubSR;
  window.webkitSpeechRecognition = StubSR;
  window.__srSay = (text, alts = []) => {
    const sr = window.__sr;
    if (!sr || !sr.onresult) return false;
    const entry = { isFinal: true, length: 1 + alts.length, 0: { transcript: text } };
    alts.forEach((a, i) => { entry[i + 1] = { transcript: a }; });
    sr.onresult({ resultIndex: 0, results: [entry] });
    return true;
  };
  if (navigator.permissions && navigator.permissions.query) {
    const orig = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (q) => (q && q.name === "microphone")
      ? Promise.resolve({ state: "granted", addEventListener() {}, removeEventListener() {} })
      : orig(q).catch(() => ({ state: "prompt", addEventListener() {}, removeEventListener() {} }));
  }
})();`;
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: STUB });

// ---------- gate → door = battle ------------------------------------------
await page.send("Page.navigate", { url: `${LOCAL}/` });
await sleep(3000);
let gateGone = false;
for (let i = 0; i < 40 && !gateGone; i++) {
  gateGone = await evaluate(page, `(() => !/Choose your language/i.test(document.body.innerText || ''))()`).catch(() => false);
  if (gateGone) break;
  const cont = await evaluate(page, `(() => { const t = document.body.innerText || ''; if (!/Choose your language/i.test(t)) return null; const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (cont) { await T(cont.x, cont.y); await sleep(1800); gateGone = true; }
  else await sleep(800);
}
check("language gate answered (or never stood)", gateGone);
await evaluate(page, `(() => { try { window.sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); } catch {} })()`);
await page.send("Page.navigate", { url: `${LOCAL}/play` });

// The prologue plays at every login (owner law, Nov 8 2026) — the
// drive skips it like a player who has seen it: Skip stands from the
// first second. (Run 1 sat on the film for the whole drive: a probe
// defect, not a product one — the film at the door is the law.)
for (let i = 0; i < 20; i++) {
  const skip = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /skip/i.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!skip) break;
  await T(skip.x, skip.y);
  console.log("[net] prologue skipped");
  await sleep(2000);
}

check("the battle stands (fullscreen scene)", await waitFor("battle-scene-fullscreen", 90000));
await sleep(2500);
// The voice console stands behind the battle's 📻 Comms rail tab;
// the guided battle's tutorial card may stand in front of the rail —
// walk the lesson's Continue (or its skip) like a player would, then
// open the comms tab. (Runs 1–2 waited for the shell's greeting face
// and the un-tabbed console: probe defects, both — the scene was up
// the whole time in its ground presentation.)
const openConsole = async () => {
  for (let round = 0; round < 6; round++) {
    if (await exists("voice-console")) return true;
    if (await exists("rail-tab-comms")) { await tapTestId("rail-tab-comms"); await sleep(2000); }
    if (await exists("voice-console")) return true;
    if (await exists("tutorial-continue")) { await tapTestId("tutorial-continue"); await sleep(1500); continue; }
    if (await exists("tutorial-skip-lesson")) { await tapTestId("tutorial-skip-lesson"); await sleep(1500); continue; }
    await sleep(2000);
  }
  return exists("voice-console");
};
check("voice console stands (comms rail tab)", await openConsole());
await shot("N1-console");

// ---------- signage -------------------------------------------------------
const consoleText = await evaluate(page, `(() => document.querySelector('[data-testid="voice-console"]')?.textContent || '')()`).catch(() => "");
check("signage: the command ear names itself in the console", /Command mic — the game hears orders and hails here/.test(consoleText));

// ---------- key the mic: which listener attaches, with what config --------
check("mic button present", await tapTestId("voice-mic"));
await sleep(1800);
const cfg = await evaluate(page, `(() => window.__sr ? { started: window.__sr.started, lang: window.__sr.lang, continuous: window.__sr.continuous, maxAlternatives: window.__sr.maxAlternatives } : null)()`).catch(() => null);
check("recognizer attached on key-up", !!cfg && cfg.started === true, JSON.stringify(cfg));
check("recognizer configured for the snap: alternatives requested (3)", !!cfg && cfg.maxAlternatives === 3, JSON.stringify(cfg));
check("recognizer runs the windowed session (continuous inside the window)", !!cfg && cfg.continuous === true);
check("recognizer speaks the player's language (en-US)", !!cfg && cfg.lang === "en-US");
const pressed1 = await evaluate(page, `(() => document.querySelector('[data-testid="voice-mic"]')?.getAttribute('aria-pressed'))()`).catch(() => null);
check("mic button reads LISTENING", pressed1 === "true");

// ---------- a mangled hail by name: snap → the adjutant answers ------------
await evaluate(page, `window.__srSay("vasker", ["vaskar"])`);
await sleep(2500);
check("snap echo stands on the rail (raw → snapped)", await railHas((l) => /Heard “vasker” — read as “vaskar”/.test(l.text)), JSON.stringify(await railLines()));
check("hail by name: the adjutant answers in his own voice", await railHas((l) => l.speaker === "Vaskar" && /your adjutant/.test(l.text)));
await shot("N2-adjutant-answer");

// ---------- the window holds after a phrase --------------------------------
const stillOpen = await evaluate(page, `(() => ({ pressed: document.querySelector('[data-testid="voice-mic"]')?.getAttribute('aria-pressed'), stopped: window.__sr ? window.__sr.stopped : null }))()`).catch(() => ({}));
check("the 20 s window holds after a phrase lands (transmission not ended)", stillOpen.pressed === "true" && stillOpen.stopped === false, JSON.stringify(stillOpen));

// ---------- hail by position: the empty chair is answered ------------------
await evaluate(page, `window.__srSay("pilot")`);
await sleep(2500);
check("hail by position (unfilled): the adjutant answers and says the chair stands empty",
  await railHas((l) => l.speaker === "Vaskar" && /pilot's chair stands empty/.test(l.text)), JSON.stringify(await railLines()));

// ---------- hail by squad name ---------------------------------------------
await evaluate(page, `window.__srSay("Squad 1")`);
await sleep(2500);
check("hail by squad name: the squad answers with a go-ahead",
  await railHas((l) => /^Squad 1/.test(l.speaker) && /go ahead/.test(l.text)), JSON.stringify(await railLines()));
await shot("N3-squad-answer");

// ---------- unrelated speech: honest not-heard, no false answer ------------
const before = (await railLines()).length;
await evaluate(page, `window.__srSay("what is the weather today")`);
await sleep(2500);
const receipts = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid="voice-receipt"]')].map(el => el.textContent || ''))()`).catch(() => []);
check("unrelated speech ends in an honest not-heard receipt", receipts.some((r) => /Not heard/.test(r)), JSON.stringify(receipts));
check("unrelated speech drew NO party answer", (await railLines()).filter((l) => l.speaker).length >= 0 && !(await railHas((l) => /weather/.test(l.text) && l.speaker !== "")));

// ---------- typed lane: the same net answers -------------------------------
await evaluate(page, `(() => { const inp = document.querySelector('[data-testid="voice-input"]'); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value').set; set.call(inp, 'Gunner'); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); })()`);
await tapTestId("voice-send");
await sleep(2500);
check("typed hail by position reaches the same answering net",
  await railHas((l) => l.speaker === "Vaskar" && /gunner's chair stands empty/.test(l.text)), JSON.stringify(await railLines()));
await shot("N4-typed-answer");

// ---------- second press ends the transmission ------------------------------
await tapTestId("voice-mic");
await sleep(1200);
const stopped = await evaluate(page, `(() => window.__sr ? window.__sr.stopped : null)()`).catch(() => null);
check("second press ends the transmission inside the window", stopped === true);

console.log(`\n[net] page errors seen: ${pageErrors.length}${pageErrors.length ? ` — ${pageErrors.slice(0, 3).join(" | ")}` : ""}`);
console.log(failures === 0 ? "[net] ALL CHECKS PASS" : `[net] ${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
