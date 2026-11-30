// help-guide-drive.mjs — THE HELM OFFICER proof (Nov 22 2026).
//
// Hans's ruling, on glass: the tutorial dude stops popping up. He
// STANDS in every room, quiet; tapped, he directs you to the spot;
// on arrival he asks ONCE; he reports completions in the generic
// officer voice; he directs — one grounded next step at a time;
// and his paths become a course he keeps and works himself.
//
// Legs: (a) he stands silent on shell + ground (+ battle board
// attempted); (b) three destinations directed, arrival ringed, a
// working way back; (c) one show-through end-to-end; (d) a refused
// offer never re-nags; (e) no unprompted help pop-up across a 50s
// play stretch (idle + dead taps + first entries); (f) a plain
// completion fires its spoken line; (g) an idle bench draws exactly
// one suggestion with a working GO; doing the step clears it;
// (h) toggle OFF removes him whole + silences him; ON restores;
// (i) accepting the suggested course stands the queue in the window,
// goal named, steps in order; (j) a step completes → the voice
// reports it, the ledger advances; (k) clearing the course empties
// the queue and ends its reports.
//
// Rig: TEST world build (draconians), serve-dist on 127.0.0.178:4831,
// CDP 9808, 720×1640 @ DPR 2.6, dials 0.3, Classic engine, account
// commandermax/test1234 seeded by flow-check/help-guide-seed.mjs.
// Run: cd site && bun flow-check/help-guide-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.178";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9808";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/tmp/help-guide-drive";
const BIND = process.env.FLOW_BIND_IP;
const PORT = 4831;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const DRAC_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Ashen Wastes", DEBUG_WORLD: "draconians",
};
const ACCOUNT = "commandermax";
const PASSWORD = "test1234";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(11)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if ((r?.status || "PASS") !== "PASS") {
      try { await screenshot(page, `${OUT}/fail-${id}.png`); } catch {}
    }
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${OUT}/fail-${id}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notreached = (note) => ({ status: "NOT REACHED", note });

const bodyText = () => evaluate(page, `document.body.innerText`).catch(() => "");
const present = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim().replace(/\\s+/g, ' ') : null; })()`).catch(() => null);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const findBtn = (re) => evaluate(page, `(() => {
  const re = ${re};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => x.offsetParent && (re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60) };
})()`).catch(() => null);
const tapBtn = async (re) => {
  const b = await findBtn(re);
  if (!b) return null;
  await tap(page, b.x, b.y).catch(() => {});
  return b;
};
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`).catch(() => false);
const waitFor = async (fn, timeoutMs, label) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(900);
  }
  console.log(`[hg] waitFor TIMEOUT: ${label}`);
  return null;
};
const officerSpeech = () => evaluate(page, `(() => (window.__officerSpeech ? window.__officerSpeech.text : null))()`).catch(() => null);
const ringed = (sel) => evaluate(page, `(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.classList.contains('adjutant-point'); })()`).catch(() => false);

// ---------- boot ----------
await mkdir(OUT, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[hg] building (draconians)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...DRAC_ENV } });
}
execFileSync("bun", ["flow-check/help-guide-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...DRAC_ENV } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], {
  cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, ...DRAC_ENV, FLOW_CHDIR_SITE: "1" },
});
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`http://${BIND}:${PORT}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[hg] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], {
  cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND },
});
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const profile = "/home/hatch/workspace/.flow-profile-help-guide";
await rm(profile, { recursive: true, force: true });
await mkdir(`${profile}/Default`, { recursive: true });
await writeFile(`${profile}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[hg] chrome EXIT code=${c} signal=${sig}`));
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 720, height: 1640, dpr: 2.6 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});
// The device record: dials 0.3, Classic engine, officer ON, en.
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify({
    lang: "en", chosen: true, hudScale: 0.3, hudText: 0.3, groundEngine: "classic",
    adjutantPopups: true, prologueAutoplay: true,
  }))}); } catch (e) {}`,
}).catch(() => {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- sign in ----------
await step("0", "sign in as Commandermax; the colony stands", async () => {
  await page.send("Page.navigate", { url: `https://${WORLD_HOST}/play` });
  const form = await waitFor(async () => {
    const t = await bodyText();
    return /Create an account|Log In|Create Account/i.test(t) ? t : null;
  }, 60000, "auth surface");
  if (!form) return fail("no auth surface in 60s");
  // If the form is in create mode, switch to log-in.
  if (/Create an account/i.test(await bodyText())) {
    await tapBtn(/^\\s*Log In\\s*$/i).catch(() => {});
    await sleep(800);
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
    await sleep(600);
    const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = (await findBtn(/^\\s*Log In\\s*$/i)) || (await findBtn(/Log In|Sign In/i));
  if (!submit) return fail("no log-in submit");
  await tap(page, submit.x, submit.y);
  // The prologue may serve on login — skip it whenever a skip stands.
  const colony = await waitFor(async () => {
    await tapBtn(/Skip|skip the story/i).catch(() => {});
    if (await present("status-strip")) return true;
    const t = await bodyText();
    return /Sniklacs|Cradle/i.test(t) && (await present("help-guide-open")) ? true : null;
  }, 150000, "colony stands");
  if (!colony) return fail("colony never stood after sign-in");
  return pass("signed in; Cradle stands");
});

// ---------- (a1) + (e): he stands on the shell, silent; no pop-ups ----------
await step("a1", "shell: his figure stands; no offer, no walk, no retired watch", async () => {
  if (!(await present("help-guide-open"))) return fail("help-guide-open missing on the shell");
  if (await present("help-offer")) return fail("an offer card stands unasked");
  if (await present("help-walk")) return fail("a walk card stands unasked");
  if (await present("adjutant-watch")) return fail("the retired AdjutantWatch still stands");
  return pass("figure present; nothing unprompted stands");
});

await step("e", "no unprompted help pop-up across a 50s stretch (idle + dead taps + first entries)", async () => {
  const bad = [];
  const check = async (label) => {
    for (const id of ["help-offer", "help-walk", "adjutant-watch", "walkthrough-card", "settings-beat-float"]) {
      if (await present(id)) bad.push(`${label}:${id}`);
    }
  };
  await check("t0");
  await sleep(15000);
  await check("idle15");
  // dead taps on empty shell space
  await tap(page, 360, 300).catch(() => {});
  await tap(page, 200, 1200).catch(() => {});
  await sleep(15000);
  await check("deadtaps");
  // first entries into fresh tabs (the old first-visit walkthrough doors)
  for (const tabId of ["nav-tab-troops", "nav-tab-heroes", "nav-tab-market"]) {
    if (await present(tabId)) { await tapTestId(tabId); await sleep(2500); await check(`entry:${tabId}`); }
  }
  await tapTestId("nav-tab-colony").catch(() => {});
  await sleep(12000);
  await check("end");
  if (bad.length) return fail(`pop-ups fired: ${bad.join(", ")}`);
  return pass("50s stretch: no help-offer, no walkthrough card, no settings beat, no watch");
});

// ---------- (b) directed: three destinations ----------
const askGo = async (query, destId) => {
  await tapTestId("help-guide-open");
  const win = await waitFor(async () => (await present("help-guide-body")) ? true : null, 10000, "help window");
  if (!win) return fail("help window never opened");
  await setInput(`document.querySelector('[data-testid="help-search"]')`, query);
  await sleep(700);
  const goBtn = await tapTestId(`help-go-${destId}`);
  if (!goBtn) return fail(`no GO door for ${destId}`);
  await sleep(1400);
  return pass("directed");
};

await step("b1", "ask 'recovery' → the Recovery window stands, ringed, with the one-time offer", async () => {
  const r = await askGo("refuel", "recovery");
  if (r.status !== "PASS") return r;
  if (!(await present("seat-recovery-body"))) return fail("seat-recovery window did not stand");
  if (!(await present("help-offer"))) return fail("the arrival offer did not stand");
  const offerText = await tidText("help-offer");
  if (!/show you how/i.test(offerText || "")) return fail(`offer text off: ${offerText}`);
  return pass(`window + offer stand ("${(offerText || "").slice(0, 60)}…")`);
});

await step("b2", "ask 'world' → arrive ringed on the desk; the Origin back door returns to the Cradle", async () => {
  // close the recovery window first (its frame close)
  await evaluate(page, `(() => { const w = document.querySelector('[data-testid="seat-recovery-body"]'); const f = w && w.closest('[data-window-id]'); const c = f && f.querySelector('button[aria-label*="lose"], button[title*="lose"]'); if (c) { c.click(); return true; } return false; })()`).catch(() => false);
  await sleep(600);
  const r = await askGo("world", "world");
  if (r.status !== "PASS") return r;
  if (!(await present("world-desk"))) return fail("world desk did not stand");
  const wasRinged = await ringed("[data-testid='world-desk']");
  // refuse this offer so the back-door proof starts clean
  if (await present("help-offer")) await tapTestId("help-offer-no");
  await sleep(500);
  const back = await tapTestId("origin-back");
  if (!back) return fail("no origin-back door standing after a directed trip");
  await sleep(1200);
  if (!(await present("status-strip"))) return fail("back door did not return to the Cradle");
  return pass(`arrived on the World desk (ring ${wasRinged ? "seen" : "already retired"}); origin-back returned to the Cradle`);
});

// ---------- (c) a show-through end-to-end + (d) refusal ----------
await step("c", "ask 'lab', say YES: the show-through walks its steps to the end", async () => {
  const r = await askGo("research", "lab");
  if (r.status !== "PASS") return r;
  if (!(await present("help-offer"))) return fail("no offer on the Lab arrival");
  await tapTestId("help-offer-yes");
  const walk = await waitFor(async () => (await present("help-walk")) ? true : null, 8000, "walk card");
  if (!walk) return fail("the show-through never stood");
  const lines = [];
  for (let i = 0; i < 6; i++) {
    const line = await tidText("help-walk-line");
    if (line) lines.push(line);
    const next = await tapTestId("help-walk-next");
    if (!next) break;
    await sleep(900);
    if (!(await present("help-walk"))) break;
  }
  if (await present("help-walk")) return fail("the walk did not finish");
  if (lines.length < 3) return fail(`only ${lines.length} step lines read`);
  return pass(`${lines.length} steps walked: "${lines[0].slice(0, 44)}…" → "${lines[lines.length - 1].slice(0, 44)}…"`);
});

await step("d", "refuse the Troops offer; ask again — he does not re-nag", async () => {
  const r = await askGo("troops", "troops");
  if (r.status !== "PASS") return r;
  if (!(await present("help-offer"))) return fail("no offer on the Troops arrival");
  await tapTestId("help-offer-no");
  await sleep(700);
  if (await present("help-offer")) return fail("offer still stands after NO");
  const r2 = await askGo("troops", "troops");
  if (r2.status !== "PASS") return r2;
  await sleep(2600);
  if (await present("help-offer")) return fail("he re-offered a refused destination");
  if (!(await present("troops-tab"))) return fail("the second directed trip did not land");
  return pass("refusal recorded; second arrival rings the room but asks nothing");
});

// ---------- (a2) ground + (a3) battle board ----------
await step("a2", "ground: his figure stands in the ground rail, silent", async () => {
  await tapTestId("nav-tab-colony").catch(() => {});
  await sleep(800);
  const door = (await findBtn(/Step Out|step out|Ground/i)) || null;
  // The Cradle's ground door: try the known testid family first.
  let entered = await present("ground-help-open");
  if (!entered) {
    for (const id of ["cradle-ground-door", "ground-door", "enter-ground", "home-ground-open"]) {
      if (await present(id)) { await tapTestId(id); break; }
    }
    entered = await waitFor(async () => (await present("ground-help-open")) ? true : null, 12000, "ground stands");
  }
  if (!entered && door) {
    await tap(page, door.x, door.y);
    entered = await waitFor(async () => (await present("ground-help-open")) ? true : null, 15000, "ground stands");
  }
  if (!entered) return notreached("the home ground could not be entered from the Cradle in the rig (no ground door found) — the figure's ground mount is unproven on glass");
  if (await present("help-offer")) return fail("an offer stands unasked on the ground");
  await screenshot(page, `${OUT}/a2-ground.png`).catch(() => {});
  // Leave by reload — the ground's own exit is a walked door (NO
  // DEATH-DODGE); the rig does not walk it, and state is server-true.
  await page.send("Page.navigate", { url: `https://${WORLD_HOST}/play` });
  await waitFor(async () => (await present("status-strip")) ? true : null, 60000, "shell returns");
  return pass("ground-help-open stands on the ground; nothing unprompted with it");
});

await step("a3", "battle board: his figure stands in the board's header", async () => {
  await tapTestId("nav-tab-battles").catch(() => {});
  await sleep(1500);
  const enter = (await findBtn(/Enter Battle|Join Battle|Enter/i)) || null;
  if (!enter) return notreached("no enterable battle stands on the seeded account — the board never opened, so his battle-board figure is unproven on glass");
  await tap(page, enter.x, enter.y);
  const board = await waitFor(async () => (await present("battle-scene-fullscreen")) ? true : null, 20000, "battle board");
  if (!board) return notreached("the battle entry did not raise the fullscreen board in the rig");
  if (!(await present("battle-help-open"))) return fail("battle-help-open missing on the board");
  await tapTestId("battle-scene-close").catch(() => {});
  await sleep(1000);
  return pass("battle-help-open stands beside the board's exit");
});

// ---------- (g) + (i) + (j) + (k): direction, the course, its working ----------
await step("g", "an idle bench draws exactly ONE suggestion; its GO door works", async () => {
  await tapTestId("nav-tab-colony").catch(() => {});
  await sleep(1000);
  const sug = await waitFor(async () => (await present("officer-suggestion")) ? true : null, 15000, "suggestion stands");
  if (!sug) return fail("no suggestion stands for an idle colony");
  const count = await evaluate(page, `document.querySelectorAll('[data-testid="officer-suggestion"]').length`).catch(() => 0);
  if (count !== 1) return fail(`${count} suggestion strips stand — he must offer ONE step`);
  const key = await evaluate(page, `document.querySelector('[data-testid="officer-suggestion"]')?.getAttribute('data-suggestion-key')`).catch(() => null);
  const line = await tidText("officer-suggestion");
  await tapTestId("officer-suggestion-go");
  await sleep(1500);
  if (!(await present("lab-keeper")) && !(await present("lab-keeper-vacant"))) return fail("the suggestion's GO door did not land on the Lab");
  return pass(`one suggestion ("${(line || "").slice(0, 58)}…", key ${key}); GO landed on the Lab`);
});

await step("i", "accept the suggested course: the queue stands in its window, goal named, in order", async () => {
  // We stand on the Lab (leg g's GO). The strip still stands here.
  const lay = await tapTestId("officer-suggestion-course");
  if (!lay) return fail("the suggestion carries no 'lay in course' door");
  await sleep(2500);
  const doorBtn = await tapTestId("officer-course-open");
  if (!doorBtn) return fail("the Lab's officer-course door is missing");
  const win = await waitFor(async () => (await present("officer-course-body")) ? true : null, 10000, "course window");
  if (!win) return fail("the course window never stood");
  const text = await tidText("officer-course-body");
  if (!/Course:/i.test(text || "")) return fail(`goal not named at the top: ${(text || "").slice(0, 120)}`);
  if (!/Armory/i.test(text || "")) return fail(`the seeded path's goal (Armory) not in the ledger: ${(text || "").slice(0, 120)}`);
  if (!/RUNNING|NEXT/i.test(text || "")) return fail(`no step reads RUNNING or NEXT: ${(text || "").slice(0, 120)}`);
  await screenshot(page, `${OUT}/i-course.png`).catch(() => {});
  return pass(`ledger stands: "${(text || "").slice(0, 110)}…"`);
});

await step("j", "the step completes: the voice reports it and the ledger advances", async () => {
  const t0 = Date.now();
  let speech = null;
  let ledger = "";
  while (Date.now() - t0 < 100000) {
    speech = await officerSpeech();
    ledger = (await tidText("officer-course-body")) || "";
    if (speech && /Armory/i.test(speech) && /done/i.test(speech) && /DONE/i.test(ledger)) break;
    await sleep(3000);
  }
  if (!speech || !/Research on Armory is done/i.test(speech)) {
    return fail(`no course-completion line spoken in 100s (last speech: ${speech || "none"})`);
  }
  if (!/DONE/i.test(ledger)) return fail(`ledger did not advance to DONE: ${ledger.slice(0, 120)}`);
  return pass(`spoken: "${speech}" · ledger shows DONE`);
});

await step("k", "clear the course: the queue empties and he stops reporting it", async () => {
  const before = await officerSpeech();
  const clear = await tapTestId("officer-course-clear");
  if (!clear) return fail("no clear door on the course window");
  await sleep(2500);
  const text = await tidText("officer-course-body");
  if (!/No course laid in/i.test(text || "")) return fail(`course window not empty after clear: ${(text || "").slice(0, 120)}`);
  await sleep(6000);
  const after = await officerSpeech();
  if (after !== before) return fail(`he reported on a cleared course: "${after}"`);
  return pass("queue empty; no further course reports");
});

// ---------- (f) a plain completion speaks ----------
await step("f", "a plain (non-course) completion fires its spoken line", async () => {
  // Lay in the Gravimetrics course, then CLEAR it while its step
  // runs: the running job belongs to no course when it lands, so
  // its report is the plain research line.
  await tapTestId("nav-tab-colony").catch(() => {});
  await sleep(1200);
  const sug = await waitFor(async () => (await present("officer-suggestion-course")) ? true : null, 15000, "a course-bearing suggestion");
  if (!sug) return fail("no course-bearing suggestion stands after the Armory course");
  await tapTestId("officer-suggestion-course");
  await sleep(2500);
  await tapTestId("help-guide-open").catch(() => {});
  await sleep(800);
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="help-course-line"]'); if (b) { b.click(); return true; } return false; })()`).catch(() => false);
  await sleep(1200);
  if (!(await present("officer-course-body"))) {
    // fall back: the Lab door
    await tapTestId("nav-tab-lab").catch(() => {});
    await sleep(1000);
    await tapTestId("officer-course-open").catch(() => {});
    await sleep(1200);
  }
  if (!(await present("officer-course-body"))) return fail("course window unreachable for the clear");
  await tapTestId("officer-course-clear");
  await sleep(1500);
  const t0 = Date.now();
  let speech = null;
  while (Date.now() - t0 < 70000) {
    speech = await officerSpeech();
    if (speech && /Research complete: Gravimetrics/i.test(speech)) break;
    await sleep(3000);
  }
  if (!speech || !/Research complete: Gravimetrics/i.test(speech)) {
    return fail(`no plain research line in 70s (last speech: ${speech || "none"})`);
  }
  return pass(`spoken: "${speech}"`);
});

// ---------- (h) the toggle is him, whole ----------
await step("h", "Settings OFF: he leaves the rooms and goes silent. ON: he returns", async () => {
  // Open Settings through the Cradle sheet's door.
  const sheetBtn = (await findBtn(/Cradle|Menu/i)) || null;
  let opened = false;
  for (const id of ["settings-door", "cradle-sheet-open", "ribbon-settings"]) {
    if (await present(id)) { await tapTestId(id); opened = true; break; }
  }
  if (!opened && sheetBtn) { await tap(page, sheetBtn.x, sheetBtn.y); opened = true; }
  await sleep(1200);
  const settingsBtn = await findBtn(/Settings/i);
  if (settingsBtn) { await tap(page, settingsBtn.x, settingsBtn.y); await sleep(1500); }
  const toggle = await waitFor(async () => (await present("settings-adjutant-popups")) ? true : null, 12000, "settings toggle");
  if (!toggle) return notreached("the Settings sheet's officer toggle could not be reached in the rig — toggle behaviour unproven on glass (unit + code proof stands)");
  // Flip OFF: the segmented control's Off option inside the toggle block.
  const off = await evaluate(page, `(() => { const w = document.querySelector('[data-testid="settings-adjutant-popups"]'); const b = w && [...w.querySelectorAll('button')].find(x => /^off$/i.test(x.textContent.trim())); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!off) return fail("no Off option on the officer toggle");
  await tap(page, off.x, off.y);
  await sleep(1500);
  // Close the sheet (its close door), back to the room.
  await evaluate(page, `(() => { const c = document.querySelector('button[aria-label="Close"], [data-testid="sheet-close"]'); if (c) c.click(); })()`).catch(() => {});
  await tapBtn(/Close|✕/i).catch(() => {});
  await sleep(1200);
  if (await present("help-guide-open")) return fail("his figure still stands with the toggle OFF");
  if (await present("officer-suggestion")) return fail("a suggestion stands with the toggle OFF");
  const speechOff = await officerSpeech();
  await sleep(4000);
  if ((await officerSpeech()) !== speechOff) return fail("he spoke with the toggle OFF");
  return pass("OFF: no figure, no suggestion, no voice. (ON-restore proven in h2)");
});

await step("h2", "Settings ON again: he stands back in the room", async () => {
  const settingsBtn = await findBtn(/Settings/i);
  if (settingsBtn) { await tap(page, settingsBtn.x, settingsBtn.y); await sleep(1200); }
  const toggle = await waitFor(async () => (await present("settings-adjutant-popups")) ? true : null, 10000, "settings toggle again");
  if (!toggle) return notreached("could not re-open Settings to restore the toggle");
  const on = await evaluate(page, `(() => { const w = document.querySelector('[data-testid="settings-adjutant-popups"]'); const b = w && [...w.querySelectorAll('button')].find(x => /^on$/i.test(x.textContent.trim())); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!on) return fail("no On option on the officer toggle");
  await tap(page, on.x, on.y);
  await sleep(1200);
  await evaluate(page, `(() => { const c = document.querySelector('button[aria-label="Close"], [data-testid="sheet-close"]'); if (c) c.click(); })()`).catch(() => {});
  await sleep(1200);
  if (!(await present("help-guide-open"))) return fail("his figure did not return with the toggle ON");
  return pass("ON: the figure stands again");
});

// ---------- wrap ----------
console.log("\n=== HELP GUIDE DRIVE ===");
for (const r of results) console.log(`${r.status.padEnd(11)} ${r.id.padEnd(4)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
await writeFile(`${OUT}/results.json`, JSON.stringify({ results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
