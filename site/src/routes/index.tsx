import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import IntroSequence from "~/components/IntroSequence";
import { fireHitBeacon } from "~/game/hit-beacon";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

/**
 * The landing page IS the solar system now (owner decision, Oct 11 2026).
 * IntroSequence runs Hans's intro — dark screen, his voice clip, a beat of
 * darkness, music, then the StarMap fades in — and the StarMap itself is the
 * planet/race select. The old explainer page is retired (recoverable from git).
 * The intro serves once per session (owner order, Nov 22 2026): repeat
 * arrivals at this route land straight on the StarMap — see
 * game/intro-served.ts.
 *
 * The traffic counter (owner 2026-10-26) fires exactly one beacon per page
 * load from here — rendering is untouched; the beacon is fire-and-forget
 * and cannot affect what the visitor sees.
 */
function LandingPage() {
  useEffect(() => {
    fireHitBeacon();
  }, []);
  return <IntroSequence />;
}
