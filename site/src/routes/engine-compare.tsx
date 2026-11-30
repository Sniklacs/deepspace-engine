// ============================================================================
// ENGINE COMPARE — DEV-ONLY route (Stage 1 GPU proof slice, Nov 19 2026).
//
// Renders NOTHING but a notice unless opened with ?on=1 and a full set
// of scene parameters (hero pose + vehicle state, read off the real
// game's own test seam by the compare drive). The scene module is
// dynamically imported inside the effect, so this route costs the
// shipped bundle nothing and touches no player path: the game links
// here from nowhere, and the default ground entry renders exactly as
// before. Built to be deleted or promoted by Hans's grade.
// ============================================================================

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { EngineCompareHandle } from "../game/ground/engine-compare";

export const Route = createFileRoute("/engine-compare")({
  component: EngineComparePage,
});

declare global {
  interface Window {
    __engineCompare?: { ready: boolean; stats: () => unknown };
  }
}

function EngineComparePage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("on") !== "1") return;
    setArmed(true);
    let dead = false;
    let handle: EngineCompareHandle | null = null;
    const num = (k: string, d: number) => {
      const v = Number(params.get(k));
      return Number.isFinite(v) ? v : d;
    };
    const has = (k: string) => params.get(k) !== null;
    // Stage rect: the drive hands over the game canvas's own client
    // box (vw/vh/voff) so the GPU scene stands at the same size and
    // place in the frame as the software scene it is compared with.
    if (has("vw") && hostRef.current) {
      const host = hostRef.current;
      host.style.width = `${num("vw", 0)}px`;
      host.style.height = `${num("vh", 0)}px`;
      host.style.top = `${num("voff", 0)}px`;
      host.style.left = `${num("loff", 0)}px`;
      host.style.right = "auto";
      host.style.bottom = "auto";
    }
    (async () => {
      const { mountEngineCompare } = await import("../game/ground/engine-compare");
      if (dead || !hostRef.current) return;
      handle = await mountEngineCompare(hostRef.current, {
        pose: {
          x: num("px", 0),
          z: num("pz", 0),
          yaw: num("yaw", 0),
          pitch: num("pitch", 0),
        },
        buggy: has("bx")
          ? { x: num("bx", 0), z: num("bz", 0), heading: num("bh", 0) }
          : null,
        ship: has("sx")
          ? {
              x: num("sx", 0),
              z: num("sz", 0),
              heading: num("sh", 0),
              altitudeM: num("salt", 0),
            }
          : null,
        race: params.get("race") ?? "draconians",
        shipClass: params.get("ship") ?? "scout",
        boomLenM: has("boom") ? num("boom", 6.5) : undefined,
        resolutionScale: has("res") ? num("res", 1) : undefined,
        groundH: {
          hero: num("th", 0),
          buggy: num("tb", 0),
          ship: num("ts", 0),
        },
      });
      if (dead) {
        handle.destroy();
        return;
      }
      window.__engineCompare = { ready: true, stats: () => handle!.stats() };
    })();
    return () => {
      dead = true;
      handle?.destroy();
      delete window.__engineCompare;
    };
  }, []);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0a0705" }}>
      <div ref={hostRef} style={{ position: "absolute", inset: 0 }} />
      {!armed && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#cbb",
            fontFamily: "monospace",
            fontSize: 14,
            padding: 24,
            textAlign: "center",
          }}
        >
          ENGINE COMPARE — dev only. This page renders nothing without
          its scene parameters. The game is unchanged.
        </div>
      )}
      {armed && (
        <div
          style={{
            position: "absolute",
            left: 8,
            bottom: 8,
            color: "#9f8",
            fontFamily: "monospace",
            fontSize: 11,
            background: "rgba(0,0,0,0.55)",
            padding: "3px 7px",
            borderRadius: 4,
            pointerEvents: "none",
          }}
        >
          GPU — PixiJS / WebGL · full device resolution
        </div>
      )}
    </div>
  );
}
