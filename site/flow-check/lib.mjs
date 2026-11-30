// Flow Crew CDP driver — vendored from the globe-qa / gauntlet harness
// pattern (Oct 13–14 2026). Own debugging port + own profile so a flow run
// never collides with another crew's servers or browsers.
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { writeFile } from "node:fs/promises";
import { startEgressForwarder } from "./egress-proxy.mjs";

const CHROME = "/home/hatch/.cache/puppeteer/chrome/linux-152.0.7977.75/chrome-linux64/chrome";
const PORT = Number(process.env.FLOW_CDP_PORT || 9555);

export async function launchChrome(profileDir = "/home/hatch/workspace/.flow-profile", opts = {}) {
  // ZOMBIE GUARD (flow-probe-fix, Nov 21 2026): if the CDP port already
  // answers BEFORE we spawn, an orphaned Chrome from a crashed run is
  // squatting on it. Its egress forwarder died with its parent process,
  // so steering it manufactures convincing network failures that read
  // as product defects (the Nov 21 verification crew lost three drive
  // attempts to exactly this). Refuse, loudly — never steer a browser
  // this run did not launch.
  try {
    const squat = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(800) });
    if (squat.ok) throw new Error(`CDP port ${PORT} already answers /json/version before launch — an orphaned Chrome is squatting on it; refusing to steer a browser this run did not launch (kill the orphan by PID, or set FLOW_CDP_PORT to a free port)`);
  } catch (e) {
    if (/already answers/.test(e.message)) throw e;
    // connection refused / timeout: the port is free, as expected
  }
  // Chrome cannot use the lab box's egress proxy directly (the gateway
  // refuses Chrome's own CONNECT exchanges), so every in-browser call to a
  // live world read "offline" and founding stalled six mornings running.
  // Route Chrome through a loopback forwarder that re-issues its requests
  // to the real egress proxy (see egress-proxy.mjs). Loopback + the local
  // game server stay direct via the bypass list.
  const fwd = await startEgressForwarder().catch(() => null);
  const bypass = ["localhost", "127.0.0.1", "[::1]"];
  const args = [
    "--headless=new",
    "--no-sandbox",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--no-zygote",
    "--window-size=420,900",
  ];
  if (opts.worldHost) {
    // Emulate being ON that world's deployment: the name resolves to the
    // local TLS front (flow-check/tls-front.mjs) and never to the proxy.
    bypass.push(opts.worldHost);
    args.push(
      `--host-resolver-rules=MAP ${opts.worldHost} ${process.env.FLOW_BIND_IP || "127.0.0.1"}`,
      "--ignore-certificate-errors",
    );
  }
  if (fwd) {
    args.push(
      `--proxy-server=http://127.0.0.1:${fwd.port}`,
      `--proxy-bypass-list=${bypass.join(",")}`,
    );
  }
  args.push("about:blank");
  const proc = spawn(CHROME, args, { stdio: ["ignore", "ignore", "pipe"] });
  if (fwd) {
    proc.once("exit", () => { fwd.close().catch(() => {}); });
    console.log(`[flow] browser egress via loopback forwarder 127.0.0.1:${fwd.port}`);
  }
  let wsUrl = null;
  for (let i = 0; i < 180; i++) {
    // A Chrome that loses the port race (or dies for any other reason)
    // exits during startup — notice that instead of polling on until
    // some other browser's endpoint answers.
    if (proc.exitCode !== null) break;
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const j = await r.json();
      wsUrl = j.webSocketDebuggerUrl;
      break;
    } catch { await sleep(500); }
  }
  if (!wsUrl) {
    if (fwd) await fwd.close().catch(() => {});
    if (proc.exitCode !== null) throw new Error(`chrome exited during startup (exitCode ${proc.exitCode}) — the CDP endpoint on port ${PORT} does not belong to this run's browser; aborting rather than steering an orphan`);
    throw new Error("chrome devtools did not come up");
  }
  // Settle, then assert liveness once more: /json/version may have
  // been answered in the gap before a doomed Chrome finished exiting.
  await sleep(750);
  if (proc.exitCode !== null) {
    if (fwd) await fwd.close().catch(() => {});
    throw new Error(`chrome died during startup (exitCode ${proc.exitCode}) — aborting rather than steering whatever answers on port ${PORT}`);
  }
  return { proc, wsUrl };
}

export class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.handlers) fn(msg);
      }
    });
  }
  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener("open", res, { once: true });
      ws.addEventListener("error", rej, { once: true });
    });
    return new CDP(ws);
  }
  on(fn) { this.handlers.push(fn); }
  send(method, params = {}, sessionId, timeoutMs = 25000) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method} (page wedged? dialog open? renderer stuck?)`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.ws.send(JSON.stringify(payload));
    });
  }
}

export async function attachPage(browser, url = "about:blank") {
  const { targetId } = await browser.send("Target.createTarget", { url });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const page = {
    sessionId,
    send: (m, p = {}) => browser.send(m, p, sessionId),
  };
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("DOM.enable");
  return page;
}

export async function evaluate(page, expr, awaitPromise = false) {
  const r = await page.send("Runtime.evaluate", {
    expression: expr,
    returnByValue: true,
    awaitPromise,
  });
  if (r.exceptionDetails) {
    throw new Error("evaluate failed: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text || "unknown"));
  }
  return r.result?.value;
}

export async function screenshot(page, path) {
  const r = await page.send("Page.captureScreenshot", { format: "png" });
  await writeFile(path, Buffer.from(r.data, "base64"));
  return r.data; // base64, handy for change-detection hashes
}

export async function emulate(page, { width, height, dpr = 3, mobile = true }) {
  await page.send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: dpr, mobile,
    screenWidth: width, screenHeight: height,
  });
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
}

export async function tap(page, x, y) {
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
  await sleep(60);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

export async function click(page, x, y) {
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await sleep(50);
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}

/** Touch drag from (x1,y1) to (x2,y2) in steps — pan/spin gesture. */
export async function drag(page, x1, y1, x2, y2, steps = 12) {
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    const x = x1 + ((x2 - x1) * i) / steps;
    const y = y1 + ((y2 - y1) * i) / steps;
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, id: 1 }] });
    await sleep(30);
  }
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

export async function wheel(page, x, y, deltaY, times = 4) {
  for (let i = 0; i < times; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY });
    await sleep(110);
  }
}

export { sleep };
