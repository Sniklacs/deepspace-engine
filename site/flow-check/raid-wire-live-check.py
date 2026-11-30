#!/usr/bin/env python3
"""LIVE cross-world raid wire proof — TEST <-> GRAYS (owner 2026-11-03).

Run ONLY after both worlds have poured a build created AFTER the
RAID_SHARED_SECRET / WORLD_REGISTRY_JSON env vars were set on their
projects (env snapshots into deployments at deploy time; the live
functions cannot see the vars before their next pour).

What it does, per direction (X -> Y):
  1. Seeds Y's disposable QA account (POST /api/seed?only=testwarlord6) —
     its colony id is its username, "testwarlord6" (seed design).
  2. POSTs a clearly-marked test raid-incoming signed with the real
     shared secret -> expects 200 {delivered: true}.
  3. POSTs the matching raid-result (zero loot) -> expects delivered: true.
  4. Negatives: wrong secret -> 403; the old printed test default -> 403;
     no secret -> 403.
  5. Cleanup: re-seeds testwarlord6 (the seed rebuilds its state by
     design, wiping the test alert + mailbox report).

The secret is read from a file (never printed, never an argv value):
  raid-wire-live-check.py --secret-file /path/to/secret
If the secret file is gone, the value is NOT recoverable from Vercel env
(encrypted write-only). Rotate instead: generate a fresh value, PATCH
RAID_SHARED_SECRET on both projects (see raid_env pattern in the
raid-addressing checkpoint), then run this in the same session.
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.request

WORLDS = {
    "test": ("https://the-unbound-draconians.vercel.app", "draconians-world"),
    "grays": ("https://the-unbound-grays.vercel.app", "grays-world"),
}
ZERO_LOOT = {
    "supplies": 0, "embers": 0, "fuel": 0, "battery": 0, "medkit": 0,
    "mechkit": 0, "armorkit": 0, "hazmat": 0, "shots": 0,
}
OLD_DEFAULT = "unbound-raid-test-2026"  # formerly printed fallback (public)

failures = 0


def check(label, cond, extra=""):
    global failures
    print(f"{'PASS' if cond else 'FAIL'}  {label}" + (f" — {extra}" if extra else ""))
    if not cond:
        failures += 1


def post(url, body=None):
    data = json.dumps(body).encode() if body is not None else b""
    req = urllib.request.Request(
        url, data=data, method="POST", headers={"content-type": "application/json"}
    )
    try:
        resp = urllib.request.urlopen(req, timeout=120)
        return resp.status, json.loads(resp.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        try:
            return e.code, json.loads(raw) if raw.strip() else {}
        except json.JSONDecodeError:
            return e.code, {"raw": raw[:200]}


def seed(base, seed_key):
    status, payload = post(f"{base}/api/seed?key={seed_key}&only=testwarlord6")
    return status == 200 and payload.get("ok") is True


def direction(x_key, y_key, secret, seed_key):
    x_base, x_world = WORLDS[x_key]
    y_base, _ = WORLDS[y_key]
    tag = f"{x_key}-> {y_key}".replace(" ", "")
    raid_id = f"wiretest-live-{x_key}2{y_key}"
    now = int(time.time() * 1000)
    check(f"{tag}: seed defender", seed(y_base, seed_key))
    warn = {
        "raidId": raid_id, "attackerWorldId": x_world,
        "attackerWorldName": "Wire Test", "attackerNames": ["WIRE TEST"],
        "targetColonyId": "testwarlord6", "targetOwnerName": "Testwarlord6",
        "shipCount": 0, "shipClasses": [], "troopCount": 0,
        "landsAt": now + 60_000, "launchedAt": now,
    }
    status, payload = post(f"{y_base}/api/raid-incoming", {"secret": secret, "raid": warn})
    check(f"{tag}: warning delivered:true", status == 200 and payload.get("delivered") is True,
          f"{status} {payload}")
    result = {
        "raidId": raid_id, "attackerWorldId": x_world,
        "attackerNames": ["WIRE TEST"], "targetColonyId": "testwarlord6",
        "won": False, "attackerLosses": 0, "defenderLosses": 0,
        "lootTaken": ZERO_LOOT, "resolvedAt": now + 1000,
    }
    status, payload = post(f"{y_base}/api/raid-result", {"secret": secret, "result": result})
    check(f"{tag}: result delivered:true", status == 200 and payload.get("delivered") is True,
          f"{status} {payload}")
    for label, s in [("wrong secret", "wiretest-wrong"), ("old printed default", OLD_DEFAULT), ("no secret", None)]:
        body = {"raid": warn} if s is None else {"secret": s, "raid": warn}
        status, payload = post(f"{y_base}/api/raid-incoming", body)
        check(f"{tag}: {label} rejected", status == 403 and payload.get("error") == "invalid_secret",
              f"{status} {payload}")
    check(f"{tag}: cleanup re-seed", seed(y_base, seed_key))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--secret-file", required=True)
    ap.add_argument("--seed-key", default="draconian-test-seed-2026")
    args = ap.parse_args()
    secret = open(args.secret_file).read().strip()
    if not secret:
        print("empty secret file")
        return 1
    direction("test", "grays", secret, args.seed_key)
    direction("grays", "test", secret, args.seed_key)
    print("LIVE WIRE PROOF: ALL PASS" if failures == 0 else f"LIVE WIRE PROOF: {failures} FAILURES")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
