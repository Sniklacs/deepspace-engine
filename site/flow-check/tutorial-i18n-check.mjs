// ============================================================================
// TUTORIAL I18N DRIVE (Nov 13 2026 — the translation fix's proof drive).
//
// The owner's report: a Spanish player on the Nephilim world got the whole
// tutorial in English. This drive takes the REAL door road on a fresh
// profile at 390×844 against a locally served build of THIS branch —
// picks a non-English language in the first-visit dialog, founds through
// to the guided battle, and reads the first lesson cards END TO END:
//
//   * the opening speech pages in the PICKED language (three distinct
//     chunks, none of them the English text),
//   * the card's teacher is the world's own adjutant (Vaskar on the
//     Draconians test world),
//   * for fa: the card renders RTL,
//   * zero JS exceptions.
//
// Run (per language):
//   env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY \
//       -u ALL_PROXY -u all_proxy \
//       NO_PROXY=127.0.0.1,127.0.0.110,localhost FLOW_BIND_IP=127.0.0.110 \
//       FLOW_LANG=es bun flow-check/tutorial-i18n-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const LANG = process.env.FLOW_LANG || "es";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-tutorial-i18n-${LANG}/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4763);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-tutorial-i18n-${LANG}`;
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const LANG_PICK = {
  es: { button: /español/i, marker: "PRINCIPAL es tu puño", english: "MAIN is your fist", adjutant: "Vaskar", cont: /continuar/i },
  fa: { button: /فارسی/, marker: "مشت شماست", english: "MAIN is your fist", adjutant: "Vaskar", cont: /ادامه/ },
}[LANG];
if (!LANG_PICK) { console.error(`unknown FLOW_LANG ${LANG}`); process.exit(2); }

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[tut-i18n:${LANG}] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const tapTestId = async (testid) => { const r = await rectOf(testid); if (!r) return false; await T(r.cx, r.cy); return true; };
const cardState = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="tutorial-card"]'); if (!el) return null; return { lesson: el.getAttribute('data-tutorial-lesson'), step: el.getAttribute('data-tutorial-step'), chunk: (document.querySelector('[data-testid="tutorial-chunk"]')?.textContent || '').trim(), cardText: (el.textContent || '').slice(0, 400), dir: getComputedStyle(el).direction }; })()`).catch(() => null);
const probe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`).catch(() => null);
const tapButtonByText = async (re) => evaluate(page, `(() => { const rx = new RegExp(${JSON.stringify(re.source)}, ${JSON.stringify(re.flags)}); const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && rx.test(x.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) }; })()`).then(async (hit) => { if (hit) { await T(hit.x, hit.y); } return hit; });

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[tut-i18n:${LANG}] building the current tree (vite build, draconians world env)…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.110" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) { try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} process.exit(2); }

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});
await emulate(page, { width: W, height: H, dpr: 2 });

// ---------- door road: pick the language in the first-visit dialog ----------
await page.send("Page.navigate", { url: `${BASE}/` });
await sleep(4000);
{
  const gateText = await evaluate(page, `document.body.innerText`).catch(() => "");
  if (/Choose your language|زبان|idioma/i.test(gateText || "") || true) {
    const picked = await tapButtonByText(LANG_PICK.button);
    leg("door: the language dialog offers the picked language", !!picked, picked ? `tapped "${picked.text}"` : "button not found");
    await sleep(700);
    const cont = await tapButtonByText(LANG_PICK.cont);
    if (!cont) {
      // fallback: the dialog's continue in whatever language it now speaks —
      // tap the primary-looking last button of the dialog
      const anyBtn = await evaluate(page, `(() => { const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent); const b = bs[bs.length - 1]; if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) }; })()`);
      if (anyBtn) { await T(anyBtn.x, anyBtn.y); leg("door: continue tapped (fallback)", true, `tapped "${anyBtn.text}"`); }
    } else {
      leg("door: continue tapped in the picked language", true, `tapped "${cont.text}"`);
    }
    await sleep(1800);
  }
}
await evaluate(page, `(() => { try { sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); sessionStorage.removeItem('unbound-door-spent'); } catch {} return true; })()`);
await page.send("Page.navigate", { url: `${BASE}/play` });

let battleUp = false;
{
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && !battleUp) {
    const sid = await probe(`p.sceneId`);
    if (sid) { battleUp = true; break; }
    if (await tapTestId("door-prologue-skip")) { await sleep(1500); continue; }
    if (await tapTestId("adjutant-meet-next")) { await sleep(900); continue; }
    if (await tapTestId("adjutant-meet-done")) { await sleep(1200); continue; }
    if (await tapTestId("adjutant-meet-skip")) { await sleep(1200); continue; }
    await sleep(800);
  }
}
leg("door: guided battle mounts", battleUp);
await sleep(1500);

// ---------- the first lesson cards, read end to end ----------
const card0 = await cardState();
leg("leg1: the lesson card stands on the opening lesson (vectors)", !!card0 && card0.lesson === "vectors", JSON.stringify(card0?.lesson));
leg("leg1: the teacher on the card is the world's adjutant", !!card0 && card0.cardText.includes(LANG_PICK.adjutant), `expected "${LANG_PICK.adjutant}" in the card header`);
const chunks = [];
for (let i = 0; i < 3; i++) {
  const s = await cardState();
  chunks.push(s?.chunk || "");
  await shot(`0${i + 1}-chunk-${i + 1}`);
  if (i < 2) { await tapTestId("tutorial-continue"); await sleep(650); }
}
leg("leg1: the opening speech is in the picked language", chunks.some((c) => c.includes(LANG_PICK.marker)), `chunks: ${chunks.map((c) => c.slice(0, 40)).join(" | ")}`);
leg("leg1: no English prose on the cards", chunks.every((c) => !c.includes(LANG_PICK.english)), chunks.map((c) => c.slice(0, 34)).join(" | "));
leg("leg1: Continue pages the speech in-language (three distinct chunks)", chunks.every((c) => c.length > 0) && new Set(chunks).size === 3, chunks.map((c) => c.slice(0, 34)).join(" | "));
if (LANG === "fa") {
  leg("leg1: the card renders RTL for Persian", card0?.dir === "rtl", `computed direction=${card0?.dir}`);
}
leg("leg2: zero JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 3).join(" || "));

console.log(`\n[tut-i18n:${LANG}] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
