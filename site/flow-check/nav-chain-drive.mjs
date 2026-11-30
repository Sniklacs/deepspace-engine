// NAV-CHAIN DRIVE — glass proof for the nav-chain fixes (Nov 30
// 2026) at phone size (390×844) against the temporary nav-chain
// harness (REAL OperationsRoom, fabricated state, door stores
// subscribed as play.tsx subscribes them):
//   1. The room renders; the far edge stands (ops-edge).
//   2. A raid in transit carries GO TO THE PARTY (ops-goto-party-
//      raid-3); tapping it fires crossingReturn{raid, raid-3}.
//   3. A solo flight carries DESTINATION SHEET
//      (ops-crossing-sheet-crossing-solo); tapping it fires
//      crossingReturn{solo, grays-world}.
//   4. A standing rally's stand tap opens the site panel; the
//      panel's ⚑ TO THE MUSTER (ops-rally-muster) fires the
//      rally-board request.
// Run: cd site && bun flow-check/nav-chain-drive.mjs
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, sleep } from "./lib.mjs";

process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9573";
const PORT = 4733;
const BASE = `http://127.0.0.1:${PORT}/nav-chain-harness.html`;
const SHOTS = new URL("./shots-nav-chain/", import.meta.url).pathname;
await mkdir(SHOTS, { recursive: true });

const results = [];
function check(name, cond, extra = "") {
  results.push({ name, pass: !!cond });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
}

const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], {
  cwd: new URL("..", import.meta.url).pathname,
  stdio: "ignore",
});
try {
  // wait for the dev server to answer
  const t0 = Date.now();
  for (;;) {
    try { const r = await fetch(BASE); if (r.ok) break; } catch { /* not up yet */ }
    if (Date.now() - t0 > 60_000) throw new Error("vite dev never answered");
    await sleep(500);
  }

  const profile = `/home/hatch/workspace/.flow-profile-navchain-${Date.now()}`;
  const { proc, wsUrl } = await launchChrome(profile);
  try {
    const browser = await CDP.connect(wsUrl);
    const page = await attachPage(browser, "about:blank");
    await emulate(page, { width: 390, height: 844, dpr: 2 });
    await page.send("Page.navigate", { url: BASE });

    const has = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
    const logHas = (s) => evaluate(page, `(window.__navLog ?? []).some((l) => l.includes(${JSON.stringify(s)}))`);
    async function waitFor(fn, timeoutMs = 40_000) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (await fn().catch(() => false)) return true;
        await sleep(300);
      }
      return false;
    }
    async function tapId(id) {
      const ok = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; })()`);
      if (!ok) throw new Error(`tapId: no element ${id}`);
      await sleep(500);
    }

    check("room renders (ops-rip)", await waitFor(() => has("ops-rip")));
    check("far edge stands (ops-edge)", await waitFor(() => has("ops-edge")));
    check("raid crossing carries GO TO THE PARTY", await waitFor(() => has("ops-goto-party-raid-3")));
    check("solo crossing carries DESTINATION SHEET", await has("ops-crossing-sheet-crossing-solo"));
    await screenshot(page, `${SHOTS}01-edge-doors.png`);

    await tapId("ops-goto-party-raid-3");
    check("party door fires crossingReturn{raid, raid-3}", await logHas("crossingReturn raid raid-3"));

    await tapId("ops-crossing-sheet-crossing-solo");
    check("sheet door fires crossingReturn{solo, grays-world}", await logHas("crossingReturn solo grays-world"));

    check("rally stand stands in the tear", await has("ops-stand-rally-rally-1"));
    // The stand's testid rides its wrapper; the player's tap lands
    // on the stand's own button inside it.
    const standTapped = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="ops-stand-rally-rally-1"] button'); if (!el) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; })()`);
    check("rally stand body is tappable", standTapped);
    await sleep(500);
    check("site panel opens with the muster door", await waitFor(() => has("ops-rally-muster"), 10_000));
    await screenshot(page, `${SHOTS}02-rally-panel.png`);
    await tapId("ops-rally-muster");
    check("muster door fires the rally-board request", await logHas("rallyBoard"));
  } finally {
    try { proc.kill(); } catch { /* already gone */ }
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
} finally {
  try { vite.kill(); } catch { /* already gone */ }
}

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} PASS`);
process.exit(failed ? 1 : 0);
