// ============================================================================
// 3D SPIKE — LAB ROUTE (Nov 22 2026, 3d-spike crew).
//
// Renders NOTHING but a notice unless opened with ?on=1. The Three.js
// scene module is dynamically imported inside the effect, so this route
// costs the shipped bundle nothing until the lab door is opened, and no
// live surface links here. Built to be graded by Hans on his own phone
// (his phone is the final grade) and then deleted or promoted by his
// word. The drive seam is window.__spikeCockpit — the same handle shape
// the glass rig steers.
// ============================================================================

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { SpikeHandle } from "../game/spike/spike-scene";

export const Route = createFileRoute("/spike-cockpit")({
  component: SpikeCockpitPage,
});

declare global {
  interface Window {
    __spikeCockpit?: SpikeHandle;
  }
}

function SpikeCockpitPage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("on") !== "1") return;
    setArmed(true);
    let dead = false;
    let handle: SpikeHandle | null = null;
    (async () => {
      const { createSpikeScene } = await import("../game/spike/spike-scene");
      if (dead || !hostRef.current) return;
      handle = createSpikeScene(hostRef.current);
      if (dead) {
        handle.dispose();
        return;
      }
      window.__spikeCockpit = handle;
    })();
    return () => {
      dead = true;
      handle?.dispose();
      delete window.__spikeCockpit;
    };
  }, []);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0a0612" }}>
      <div ref={hostRef} style={{ position: "absolute", inset: 0 }} />
      {!armed && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#c9b8d9",
            fontFamily: "monospace",
            fontSize: 14,
            padding: 24,
            textAlign: "center",
          }}
        >
          3D SPIKE — lab only. This page renders nothing without its lab
          key. The game is unchanged.
        </div>
      )}
      {armed && (
        <div
          style={{
            position: "absolute",
            left: 8,
            bottom: 8,
            color: "#9fdfb8",
            fontFamily: "monospace",
            fontSize: 11,
            background: "rgba(0,0,0,0.55)",
            padding: "3px 7px",
            borderRadius: 4,
            pointerEvents: "none",
            zIndex: 5,
          }}
        >
          3D SPIKE — buggy cockpit · wheel steers · stick aims · FIRE fires
        </div>
      )}
    </div>
  );
}
