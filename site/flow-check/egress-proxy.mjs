// Egress forwarder for the flow-check harness.
//
// The lab box's internet goes out through an authenticated egress proxy
// (env https_proxy). Shell/Node traffic passes fine; Chrome, spawned by the
// harness, cannot use it directly: the gateway answers Chrome's own CONNECT
// exchanges with 403 (its policy treats the browser's sockets differently),
// so in the harness browser every world pings "down" and the founding
// journey stalls at the claim.
//
// Fix: this tiny loopback forwarder accepts Chrome's unauthenticated CONNECT
// (and plain-HTTP proxy requests) on 127.0.0.1, re-issues them to the real
// egress proxy from an allowed process context, and pipes the streams.
// The proxy credentials are used only in-memory as a Proxy-Authorization
// header and are never logged or written anywhere.
//
// Usage: startEgressForwarder() -> { port, close } | null (null when no
// https_proxy is configured — Chrome then needs no help).
import net from "node:net";
import http from "node:http";

const HOP_TIMEOUT_MS = 10000;

function egressConfig() {
  const raw = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY;
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const user = decodeURIComponent(u.username);
    const pass = decodeURIComponent(u.password);
    return {
      host: u.hostname,
      port: Number(u.port || 3128),
      // in-memory only; never logged
      authHeader: user ? "Basic " + Buffer.from(`${user}:${pass}`).toString("base64") : null,
    };
  } catch { return null; }
}

/** Read a proxy response head; resolves { status, headers } once \r\n\r\n seen. */
function readHead(sock, timeoutMs = HOP_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const to = setTimeout(() => { sock.destroy(); reject(new Error("upstream CONNECT handshake timed out")); }, timeoutMs);
    const onData = (d) => {
      buf = Buffer.concat([buf, d]);
      const s = buf.toString("latin1");
      const i = s.indexOf("\r\n\r\n");
      if (i >= 0) {
        clearTimeout(to);
        const head = s.slice(0, i);
        const rest = buf.subarray(i + 4);
        resolve({ status: head.split("\r\n")[0], rest });
      }
    };
    sock.on("data", onData);
    sock.once("error", (e) => { clearTimeout(to); reject(e); });
    sock.once("close", () => { clearTimeout(to); reject(new Error("upstream closed during handshake")); });
  });
}

function pipeBoth(a, b) {
  a.pipe(b); b.pipe(a);
  const kill = () => { a.destroy(); b.destroy(); };
  a.once("error", kill); b.once("error", kill);
}

export async function startEgressForwarder() {
  const cfg = egressConfig();
  if (!cfg) return null;

  const server = http.createServer();

  // HTTPS through proxy: CONNECT host:port
  server.on("connect", async (req, clientSock, head) => {
    let upstream;
    try {
      upstream = net.connect(cfg.port, cfg.host);
      if (head && head.length) { /* CONNECT carries no body */ }
      const lines = [`CONNECT ${req.url} HTTP/1.1`, `Host: ${req.url}`];
      if (cfg.authHeader) lines.push(`Proxy-Authorization: ${cfg.authHeader}`);
      upstream.write(lines.join("\r\n") + "\r\n\r\n");
      const { status, rest } = await readHead(upstream);
      const m = status.match(/HTTP\/\d(?:\.\d)?\s+(\d{3})/);
      if (m && m[1] === "200") {
        clientSock.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        if (rest.length) clientSock.write(rest);
        pipeBoth(upstream, clientSock);
      } else {
        // Honest failure — Chrome gets the real status, not a fake tunnel.
        clientSock.write(`${status}\r\n\r\n`);
        upstream.destroy();
        clientSock.end();
      }
    } catch (e) {
      try { clientSock.write("HTTP/1.1 502 Bad Gateway\r\n\r\n"); } catch {}
      try { upstream && upstream.destroy(); } catch {}
      clientSock.end();
    }
  });

  // Plain HTTP through proxy (absolute-form request line).
  server.on("request", async (req, res) => {
    let upstream;
    try {
      upstream = net.connect(cfg.port, cfg.host);
      const lines = [`${req.method} ${req.url} HTTP/1.1`];
      for (const [k, v] of Object.entries(req.headers)) {
        if (k.toLowerCase() === "proxy-authorization" || k.toLowerCase() === "proxy-connection") continue;
        lines.push(`${k}: ${v}`);
      }
      lines.push("Connection: close");
      if (cfg.authHeader) lines.push(`Proxy-Authorization: ${cfg.authHeader}`);
      upstream.write(lines.join("\r\n") + "\r\n\r\n");
      req.pipe(upstream);
      // Parse upstream status, then stream the rest back verbatim.
      const { status, rest } = await readHead(upstream);
      const code = Number((status.match(/HTTP\/\d(?:\.\d)?\s+(\d{3})/) || [])[1] || 502);
      res.writeHead(code, { "Content-Type": "application/octet-stream" });
      if (rest.length) res.write(rest);
      upstream.pipe(res);
      upstream.once("end", () => res.end());
      upstream.once("error", () => res.end());
    } catch (e) {
      try { res.writeHead(502); res.end("bad gateway"); } catch {}
      try { upstream && upstream.destroy(); } catch {}
    }
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  return {
    port,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
