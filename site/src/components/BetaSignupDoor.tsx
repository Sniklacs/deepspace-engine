import BetaSignupPanel from "~/components/BetaSignupPanel";

/**
 * BetaSignupDoor — the floating BETA — SIGN UP door that stands on EVERY
 * landing scene (owner ruling, Nov 18 2026): the language chooser, the
 * collage splash, the intro film, and the star map where the panel
 * already rides — "that way they see it and they don't have to back up
 * to get it." Born of the cold-visitor walk the same morning: a stranger
 * passed three gates before the signup button even existed, and 257
 * landing hits had produced zero stranger sign-ups. Findability was the
 * defect, never the form.
 *
 * This is the EXISTING BetaSignupPanel riding collapsed as its slim
 * bar. One tap opens the panel in place, on the scene the visitor
 * stands on; the panel's own Hide folds it back to the bar — the
 * visitor never leaves the scene (Origin Law), the panel's copy and
 * submit path are untouched, and game entry is unchanged.
 *
 * The host scene supplies the dock position (`className`): each scene's
 * own doors stand in different places, and the bar docks clear of every
 * one of them — one 44px bar, scene stays primary (Window Law).
 *
 * `shieldPointerDown`: the intro film's whole screen is a tap-to-skip
 * surface, so on that scene the door shields its own taps — opening the
 * signup must never skip the film by accident.
 */
export default function BetaSignupDoor({
  className = "",
  shieldPointerDown = false,
}: {
  className?: string;
  shieldPointerDown?: boolean;
}) {
  return (
    <div
      data-testid="beta-signup-door"
      className={`flex justify-center px-3 ${className}`}
      onPointerDown={
        shieldPointerDown ? (e) => e.stopPropagation() : undefined
      }
    >
      <div className="w-full max-w-md">
        <BetaSignupPanel defaultCollapsed />
      </div>
    </div>
  );
}
