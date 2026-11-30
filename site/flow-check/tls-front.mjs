// Flow Crew TLS front — serves the locally built game under the draconians
// world's real hostname, so the harness browser is "on" that deployment.
//
// Why: the game's world-pick flow compares the picked world's URL origin
// with window.location.origin. Same origin = stay and found locally;
// different origin = navigate away to that world's live deployment. On
// http://127.0.0.1:4517 EVERY world is a different origin, so the claim
// sailed off to the live site and founding never happened locally. Real
// players claim from the deployment itself, where the origins match.
//
// This terminator + Chrome's --host-resolver-rules (see lib.mjs) recreate
// that arrangement honestly: the browser is at
// https://the-unbound-draconians.vercel.app, and every byte is served by
// the local dist build on 127.0.0.1:FLOW_PORT. The cert is a locally
// generated self-signed one (Chrome runs with --ignore-certificate-errors);
// it never leaves this box and is never used for anything but the harness.
//
// Usage: node flow-check/tls-front.mjs   (env: FLOW_WORLD_HOST, FLOW_PORT,
// FLOW_TLS_DIR)
import https from "node:https";
import http from "node:http";
import net from "node:net";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";

const HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const UP_PORT = Number(process.env.FLOW_PORT || 4517);
const DIR = process.env.FLOW_TLS_DIR || `${homedir()}/workspace/.flow-tls`;
const keyPath = `${DIR}/key.pem`;
const certPath = `${DIR}/cert.pem`;

mkdirSync(DIR, { recursive: true });
if (!existsSync(keyPath) || !existsSync(certPath)) {
  execFileSync("openssl", [
    "req", "-x509", "-newkey", "rsa:2048",
    "-keyout", keyPath, "-out", certPath,
    "-days", "3650", "-nodes",
    "-subj", `/CN=${HOST}`,
    "-addext", `subjectAltName=DNS:${HOST}`,
  ], { stdio: "ignore" });
  console.log(`[flow-tls] generated self-signed cert for ${HOST} in ${DIR}`);
}

const server = https.createServer(
  { key: readFileSync(keyPath), cert: readFileSync(certPath) },
  (req, res) => {
    const up = http.request(
      { host: "127.0.0.1", port: UP_PORT, path: req.url, method: req.method, headers: req.headers },
      (ur) => {
        res.writeHead(ur.statusCode || 502, ur.headers);
        ur.pipe(res);
      },
    );
    up.on("error", () => {
      try { res.writeHead(502); res.end("upstream down"); } catch {}
    });
    req.pipe(up);
  },
);

// WebSocket / upgrade traffic: raw splice to the upstream server.
server.on("upgrade", (req, socket, head) => {
  const up = net.connect(UP_PORT, "127.0.0.1", () => {
    const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (const [k, v] of Object.entries(req.headers)) lines.push(`${k}: ${Array.isArray(v) ? v.join(", ") : v}`);
    up.write(lines.join("\r\n") + "\r\n\r\n");
    if (head && head.length) up.write(head);
    up.pipe(socket);
    socket.pipe(up);
  });
  up.on("error", () => socket.destroy());
  socket.on("error", () => up.destroy());
});

const TLS_PORT = Number(process.env.FLOW_TLS_PORT || 443);
server.listen(TLS_PORT, process.env.FLOW_BIND_IP || "127.0.0.1", () => {
  console.log(`[flow-tls] https://${HOST} (${process.env.FLOW_BIND_IP || "127.0.0.1"}:${TLS_PORT}) -> http://127.0.0.1:${UP_PORT}`);
});
