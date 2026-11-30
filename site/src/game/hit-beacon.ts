// THE TRAFFIC COUNTER'S CLIENT SIDE — fire one hit, then forget it.
//
// Called once by the landing page on load (src/routes/index.tsx). Sends
// only the path and document.referrer; the server reduces the referrer to
// its host before anything is stored (hit-route.ts). Fire-and-forget by
// design: a beacon must never slow, block, or break the page — every
// failure path here is a silent no-op.
//
// CLIENT-SAFE: this module must never import the store or any route
// module; it knows the path literal and nothing else. hit-route.test.ts
// pins the literal to HIT_PATH so the two cannot drift.

const HIT_PATH_LITERAL = "/api/hit";

export function fireHitBeacon(): void {
  try {
    const payload = JSON.stringify({
      path: window.location.pathname,
      referrer: document.referrer || "",
    });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon(HIT_PATH_LITERAL, blob)) return;
    }
    void fetch(HIT_PATH_LITERAL, {
      method: "POST",
      body: payload,
      headers: { "content-type": "application/json" },
      keepalive: true,
    }).catch(() => {
      /* the counter is a witness, never a dependency */
    });
  } catch {
    /* never break the landing page for a statistic */
  }
}
