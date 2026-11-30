// ============================================================================
// CLICK-TRUTH DRIVE — glass proof for the Truth-in-Doors build
// (Items 1–3 + Amendments 1–14), 412×915 against the click-truth
// harness (REAL components, REAL engine verbs on fabricated state).
// Run: cd site && FLOW_CDP_PORT=9571 node flow-check/click-truth-drive.mjs
// ============================================================================
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9571";
const BASE = "http://127.0.0.1:4731/click-truth-harness.html";
const SHOTS = new URL("./shots-click-truth/", import.meta.url).pathname;
await mkdir(SHOTS, { recursive: true });

const results = [];
function check(name, cond, extra = "") {
  results.push({ name, pass: !!cond, extra });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
}

async function boot(profile) {
  await rm(profile, { recursive: true, force: true });
  const { proc, wsUrl } = await launchChrome(profile);
  const browser = await CDP.connect(wsUrl);
  const page = await attachPage(browser, "about:blank");
  await emulate(page, { width: 412, height: 915, dpr: 2 });
  return { proc, page };
}

async function goto(page, url) {
  await page.send("Page.navigate", { url });
  await sleep(1600);
}

async function waitFor(page, expr, timeoutMs = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await evaluate(page, expr).catch(() => null);
    if (v) return v;
    await sleep(250);
  }
  return null;
}

const has = (id) => `!!document.querySelector('[data-testid="${id}"]')`;
const textOf = (id) => `(document.querySelector('[data-testid="${id}"]')?.textContent ?? '')`;
// Control taps go through el.click(): the CDP touch tap proved
// flaky against these rooms on this box (taps landing during scroll
// settling fired the wrong handler state) — a click drives the same
// onClick wiring the player's tap reaches. COORDINATE taps remain
// for the two gesture surfaces where the gesture IS the subject:
// the radar holo plant and the flick-field placement.
async function tapId(page, id) {
  const ok = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; })()`);
  if (!ok) throw new Error(`tapId: no element ${id}`);
  await sleep(450);
}
async function tapExpr(page, expr) {
  const ok = await evaluate(page, `(() => { const el = ${expr}; if (!el) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; })()`);
  if (!ok) throw new Error(`tapExpr: no element for ${expr}`);
  await sleep(450);
}
// A figure tap: the field works on pointerdown/up, so figures get a
// real mouse press/release at their centre, like the field itself.
async function tapFigure(page, expr) {
  const rect = await evaluate(page, `(() => { const el = ${expr}; if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!rect) throw new Error(`tapFigure: no element for ${expr}`);
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: rect.x, y: rect.y, button: "left", clickCount: 1 });
  await sleep(120);
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rect.x, y: rect.y, button: "left", clickCount: 1 });
  await sleep(450);
}
async function typeInto(page, id, text) {
  // Input.insertText proved unreliable against these controlled
  // inputs in headless Chrome; set the value through the native
  // setter + a bubbling input event — React's onChange reads it.
  const ok = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return false; el.focus(); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(el, ${JSON.stringify(text)}); el.dispatchEvent(new Event('input', { bubbles: true })); return el.value === ${JSON.stringify(text)}; })()`);
  if (!ok) throw new Error(`typeInto: could not set ${id}`);
  await sleep(250);
}


// Reload and wait for the harness to mount; on a starved box the
// first reload can sit black — one retry is the rig's patience.
async function reloadAndMount(page) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.send("Page.reload");
    if (await waitFor(page, has("harness-reset"), 45000)) return true;
  }
  return false;
}

// ============================================================================
// PROFILE 1 — the main run
// ============================================================================
const { proc, page } = await boot("/home/hatch/workspace/.flow-profile-click-truth");

// ---- L1 · ITEM 1: the Chorus chip flies to the heart, layer forced ----
await goto(page, `${BASE}#briefing`);
await evaluate(page, `localStorage.setItem('worldglobe.layers.v1', JSON.stringify({ home: true, chorus: false }))`);
await goto(page, `${BASE}#globe`);
check("L1 chip stands (attention 80)", await waitFor(page, has("ribbon-alert")));
await tapId(page, "ribbon-alert");
await sleep(1600);
const layers = await evaluate(page, `JSON.parse(localStorage.getItem('worldglobe.layers.v1') || '{}')`);
check("L1 chorus layer forced standing on landing", layers.chorus === true, JSON.stringify(layers));
await screenshot(page, `${SHOTS}l1-globe-heart.png`);

// ---- L2 · ITEM 2: plant a waypoint, clear it in the room, reload ----
await goto(page, `${BASE}#radar`);
check("L2 radar holo stands", await waitFor(page, has("radar-holo")));
// The holo plants on pointerdown — a real coordinate tap, retried:
// on a busy box a single tap can land inside a long frame.
let wpId = "";
for (let attempt = 0; attempt < 3 && !wpId; attempt++) {
  const hr = await evaluate(page, `(() => { const r = document.querySelector('[data-testid="radar-holo"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await tap(page, hr.x, hr.y);
  await sleep(900);
  wpId = await evaluate(page, `document.querySelector('[data-testid^="radar-waypoint-"]')?.dataset.testid ?? ''`);
}
check("L2 waypoint planted by tapping the holo", wpId.startsWith("radar-waypoint-"), wpId);
if (wpId) {
  await tapId(page, wpId);
  check("L2 selected waypoint carries the CLEAR stone", await waitFor(page, has("radar-clear-mark")));
  await screenshot(page, `${SHOTS}l2-waypoint-selected.png`);
  await tapId(page, "radar-clear-mark");
  await sleep(500);
  check("L2 mark cleared in the room", await waitFor(page, `!document.querySelector('[data-testid^="radar-waypoint-"]')`, 8000));
  await page.send("Page.reload");
  await sleep(1200);
  check("L2 book still empty after reload", await evaluate(page, `!document.querySelector('[data-testid^="radar-waypoint-"]')`));
}

// ---- L3 · ITEM 3 + A1: the free pool reads true; loading in the room ----
await goto(page, `${BASE}#formation`);
check("L3 formation room stands", await waitFor(page, has("flick-field")));
await tapId(page, "enki-bench-toggle");
check("L3 the tree stands on the bench", await waitFor(page, has("formation-tree")));
const rootText = await evaluate(page, textOf("tree-root"));
check("L3 tree root: formation + leader", /Iron Wedge/.test(rootText) && /under/.test(rootText), rootText.trim());
const shortText = await evaluate(page, textOf("tree-shortages"));
check("L3 tree root carries the fill ledger", /SHORT 2/.test(shortText) && /NEED 5/.test(shortText) && /HAVE 3/.test(shortText), shortText.trim());
const sfThunder = await evaluate(page, textOf("bench-spokenfor-thunder"));
check("A1 thunder reads spoken-for (other formations)", /in other formations/.test(sfThunder), sfThunder.trim());
const sfWarden = await evaluate(page, textOf("bench-spokenfor-warden"));
check("A1 warden reads spoken-for (out in the field)", /out in the field/.test(sfWarden), sfWarden.trim());
await screenshot(page, `${SHOTS}l3-tree.png`);
await tapId(page, "bench-load-longeye");
await sleep(1600);
const officerAfterLoad = await evaluate(page, textOf("formation-officer-line"));
check("L3 longeyes loaded IN THE ROOM (officer confirms)", /Longeye/.test(officerAfterLoad), officerAfterLoad.trim().slice(0, 110));
await tapId(page, "enki-bench-toggle"); // close the bench for the field
await tapId(page, "rail-kind-longeye");
check("L3 second tap takes them in hand", await waitFor(page, has("formation-held-banner")));
// Bare ground only: a tap on a figure opens its comms plate instead
// of placing the held squad — scan for a point no figure claims.
const fieldRect = await evaluate(page, `(() => { const r = document.querySelector('[data-testid="flick-field"]').getBoundingClientRect(); for (const fx of [0.25, 0.35, 0.5, 0.2, 0.65]) { for (const fy of [0.55, 0.7, 0.85, 0.45]) { const x = r.left + r.width * fx, y = r.top + r.height * fy; const el = document.elementFromPoint(x, y); if (el && !el.closest('[data-group-id]') && !el.closest('button')) return { x, y }; } } return { x: r.left + r.width * 0.25, y: r.top + r.height * 0.8 }; })()`);
await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: fieldRect.x, y: fieldRect.y, button: "left", clickCount: 1 });
await sleep(120);
await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: fieldRect.x, y: fieldRect.y, button: "left", clickCount: 1 });
await sleep(1600);
const groupsOnField = await evaluate(page, `document.querySelectorAll('[data-testid^="field-group-"]').length`);
check("L3 flicked to a stand on the field", groupsOnField >= 3, `${groupsOnField} groups`);
await screenshot(page, `${SHOTS}l3-field-loaded.png`);

// ---- L4 · A8: the five-step squad flow, filed, surviving reload ----
await tapFigure(page, `[...document.querySelectorAll('[data-testid^="field-group-"]')].find((el) => el.textContent.includes('Longeye'))`);
check("L4 comms plate rises", await waitFor(page, has("comms-flow")));
await tapId(page, "flow-category-reserve");
const defaults = await evaluate(page, textOf("flow-category-defaults"));
check("A8 step 2: Reserve defaults stand on the squad", /Hold back/.test(defaults) && /Cover the worst-hit/.test(defaults), defaults.trim());
await typeInto(page, "flow-name-input", "Gate Watch");
await tapId(page, "flow-name-apply");
await tapId(page, "flow-duty-hold");
await typeInto(page, "flow-list-name", "Gate drill");
await tapId(page, "flow-list-pick-cover");
await tapId(page, "flow-list-pick-hold");
await tapId(page, "flow-list-carve");
check("A8 step 5: the carved list stands in the plate", await waitFor(page, has("flow-list-0")));
await screenshot(page, `${SHOTS}l4-flow.png`);
await tapId(page, "comms-close");
await tapId(page, "formation-record");
await sleep(700);
await reloadAndMount(page);
await tapId(page, "enki-bench-toggle");
await waitFor(page, has("formation-tree"));
const treeText = await evaluate(page, textOf("formation-tree"));
check("A8/A10 flow survives reload — tree carries squad, category, duties, list",
  /Gate Watch/.test(treeText) && /RESERVE/.test(treeText) && /Gate drill/.test(treeText), treeText.replace(/\s+/g, " ").slice(0, 220));
check("A10 duty leaf stands", await evaluate(page, has("tree-leaf-duty-hold")));
check("A10 default leaf stands", await evaluate(page, has("tree-leaf-default-hold-back")));
check("A10 list leaf stands", await evaluate(page, has("tree-leaf-list-Gate drill")));
await screenshot(page, `${SHOTS}l4-tree-after-reload.png`);
await tapId(page, "enki-bench-toggle");

// ---- L5 · A2: lock — refused plainly, survives reload, unlock frees ----
await tapId(page, "formation-lock");
check("A2 locked banner stands", await waitFor(page, has("formation-locked-banner")));
const fld = await evaluate(page, `(() => { const r = document.querySelector('[data-testid="flick-field"]').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.3 }; })()`);
await tap(page, fld.x, fld.y);
await sleep(500);
const lockLineText = await evaluate(page, textOf("formation-officer-line"));
check("A2 field tap refused plainly while locked", /locked/.test(lockLineText), lockLineText.trim().slice(0, 110));
await reloadAndMount(page);
check("A2 lock survives reload", await waitFor(page, has("formation-locked-banner")));
await screenshot(page, `${SHOTS}l5-locked.png`);
await tapId(page, "formation-lock");
await sleep(600);
check("A2 unlock frees the field", await evaluate(page, `!document.querySelector('[data-testid="formation-locked-banner"]')`));

// ---- L6 · A9: the squad library — save, duplicate+rename, place ----
await tapFigure(page, `[...document.querySelectorAll('[data-testid^="field-group-"]')].find((el) => el.textContent.includes('Gate Watch'))`);
await waitFor(page, has("comms-flow"));
await tapId(page, "flow-save-squad");
await sleep(500);
await tapId(page, "comms-close");
await tapId(page, "enki-bench-toggle");
await waitFor(page, has("squad-library"));
const libText1 = await evaluate(page, textOf("squad-library"));
check("A9 squad saved to the keeping", /Gate Watch/.test(libText1), libText1.replace(/\s+/g, " ").slice(0, 160));
const libId = await evaluate(page, `document.querySelector('[data-testid^="library-squad-"]')?.dataset.testid.replace('library-squad-', '') ?? ''`);
check("A9 library id found", !!libId, libId);
if (libId) {
  await tapId(page, `library-dup-${libId}`);
  await typeInto(page, `library-dup-name-${libId}`, "Gate Watch B");
  await tapId(page, `library-dup-go-${libId}`);
  await sleep(500);
  const libCount = await evaluate(page, `document.querySelectorAll('[data-testid^="library-squad-"]').length`);
  check("A9 duplicate stands under its new name", libCount === 2 && /Gate Watch B/.test(await evaluate(page, textOf("squad-library"))), `${libCount} entries`);
  await screenshot(page, `${SHOTS}l6-library.png`);
}

// ---- L7 · A11/A3: Paper Wing — leaderless root, the pick, the twins ----
await tapExpr(page, `[...document.querySelectorAll('[data-testid^="rim-formation-"]')].find((el) => el.textContent.includes('Paper Wing'))`);
await sleep(700);
if (!(await evaluate(page, has("formation-tree")))) await tapId(page, "enki-bench-toggle");
await waitFor(page, has("formation-tree"));
const pwRoot = await evaluate(page, textOf("tree-root"));
check("A11 leaderless root reads NO LEADER", /NO LEADER/.test(pwRoot), pwRoot.trim());
const busyRead = await evaluate(page, `[...document.querySelectorAll('[data-testid^="tree-leader-busy-"]')].map((e) => e.textContent).join(' | ')`);
check("Leader note: a hero leading another formation reads spoken-for", /leads Iron Wedge/.test(busyRead), busyRead.slice(0, 120));
await tapExpr(page, `[...document.querySelectorAll('[data-testid^="tree-leader-"]')].find((el) => el.dataset.testid !== 'tree-leader-pick' && !el.dataset.testid.includes('busy') && !el.dataset.testid.includes('clear'))`);
await sleep(700);
const pwRoot2 = await evaluate(page, textOf("tree-root"));
check("A11 leader assigned at the root — the door opens", /under/.test(pwRoot2), pwRoot2.trim());
await screenshot(page, `${SHOTS}l7-paper-wing-led.png`);
const rimNames = await evaluate(page, `[...document.querySelectorAll('[data-testid^="rim-formation-"]')].map((e) => e.textContent.trim()).join(' | ')`);
check("A3 same-name twins stand distinct", /Iron Wedge/.test(rimNames) && /Iron Wedge 2/.test(rimNames), rimNames.slice(0, 140));

// ---- L8 · A13/A14: the send briefing ----
await goto(page, `${BASE}#briefing`);
check("A13 briefing section stands", await waitFor(page, has("briefing-open")));
await tapId(page, "briefing-open");
check("A13 the briefing stands", await waitFor(page, has("formation-send-briefing")));
const fill = await evaluate(page, textOf("briefing-fill"));
check("A13 fill is the true fraction (12 of 14 by now — the L4 squad joined the design)", /86%/.test(fill), fill.trim());
const ledger = await evaluate(page, textOf("briefing-ledger"));
check("A13 ledger: NEED 5 · HAVE 3 · SHORT 2", /NEED 5/.test(ledger) && /HAVE 3/.test(ledger) && /SHORT 2/.test(ledger), ledger.trim());
await screenshot(page, `${SHOTS}l8-briefing.png`);
await tapId(page, "briefing-stand-down");
check("A13 STAND DOWN keeps her home", /STOOD DOWN/.test(await evaluate(page, textOf("briefing-sent"))));
await tapId(page, "briefing-open");
await waitFor(page, has("formation-send-briefing"));
await tapId(page, "briefing-ack");
await tapId(page, "briefing-send");
await sleep(400);
check("A14 acked — the word stands for the login", /ACKED/.test(await evaluate(page, textOf("briefing-acked"))));
await tapId(page, "briefing-open");
await sleep(400);
check("A14 second send goes straight through (no stop)", /straight through/.test(await evaluate(page, textOf("briefing-sent"))));

// ---- L9 · A4/A3: the field call-in ----
// Paper Wing must stand LEADERLESS for her call: clear the leader
// L7 gave her, at the tree's own root stone.
await goto(page, `${BASE}#formation`);
await tapExpr(page, `[...document.querySelectorAll('[data-testid^="rim-formation-"]')].find((el) => el.textContent.includes('Paper Wing'))`);
await sleep(600);
if (!(await evaluate(page, has("formation-tree")))) await tapId(page, "enki-bench-toggle");
await waitFor(page, has("formation-tree"));
await tapId(page, "tree-leader-clear");
await sleep(600);
await goto(page, `${BASE}#callin`);
check("A4 voice console stands", await waitFor(page, has("voice-console"), 20000));
await tapId(page, "callin-open");
check("A4 the list stands", await waitFor(page, has("callin-list")));
const rows = await evaluate(page, `[...document.querySelectorAll('[data-testid^="callin-row-"]')].map((e) => e.textContent.replace(/\\s+/g, ' ')).join(' || ')`);
check("A4 formations tellable apart (names, leaders, marks)", /Iron Wedge/.test(rows) && /Iron Wedge 2/.test(rows) && /Paper Wing/.test(rows), rows.slice(0, 260));
await screenshot(page, `${SHOTS}l9-callin-list.png`);
const pwRowId = await evaluate(page, `[...document.querySelectorAll('[data-testid^="callin-row-"]')].find((e) => e.textContent.includes('Paper Wing'))?.dataset.testid.replace('callin-row-', '') ?? ''`);
if (pwRowId) {
  await tapId(page, `callin-call-${pwRowId}`);
  await sleep(500);
  const receipt = await evaluate(page, textOf("callin-receipt"));
  check("A4 leaderless call answered with the truth", /no leader/i.test(receipt), receipt.slice(0, 120));
}
const iwRowId = await evaluate(page, `[...document.querySelectorAll('[data-testid^="callin-row-"]')].find((e) => e.textContent.includes('Iron Wedge') && !e.textContent.includes('Iron Wedge 2'))?.dataset.testid.replace('callin-row-', '') ?? ''`);
if (iwRowId) {
  await tapId(page, `callin-call-${iwRowId}`);
  await sleep(500);
  const receipt2 = await evaluate(page, textOf("callin-receipt"));
  check("A4 led call: stands ready + the named gap, never a fake landing", /stands ready/.test(receipt2) && /No road runs/.test(receipt2), receipt2.slice(0, 140));
  await screenshot(page, `${SHOTS}l9-callin-receipt.png`);
}

proc.kill();
await sleep(400);

// ============================================================================
// PROFILE 2 — fresh login + the battle-weight variant
// ============================================================================
const p2 = await boot("/home/hatch/workspace/.flow-profile-click-truth-2");
await goto(p2.page, `${BASE}#briefing`);
await waitFor(p2.page, has("briefing-open"));
check("A14 fresh login: the briefing stands again (not acked)", /NOT ACKED/.test(await evaluate(p2.page, textOf("briefing-acked"))));
p2.proc.kill();
await sleep(400);
// The weight variant must be the FIRST load of its own fresh
// profile — fabrication (and its committedWeight) only runs then.
const p3 = await boot("/home/hatch/workspace/.flow-profile-click-truth-3");
await goto(p3.page, `${BASE}?weight=1#formation`);
check("A1-weight room stands", await waitFor(p3.page, has("flick-field")));
await tapId(p3.page, "enki-bench-toggle");
await waitFor(p3.page, has("bench-load-ledger"));
await tapId(p3.page, "bench-load-reaver");
await sleep(1600);
const weightLine = await evaluate(p3.page, textOf("formation-officer-line"));
check("A1 battle-committed weight refuses the double-spend", /committed to a battle/.test(weightLine), weightLine.trim().slice(0, 130));
await screenshot(p3.page, `${SHOTS}l10-weight-refusal.png`);
p3.proc.kill();

const failed = results.filter((r) => !r.pass);
console.log(`\n==== CLICK-TRUTH DRIVE: ${results.length - failed.length}/${results.length} legs passed ====`);
if (failed.length) {
  console.log("FAILED:", failed.map((f) => f.name).join(" · "));
  process.exit(1);
}
