// OriginBackBar — THE ORIGIN LAW's back control (owner 2026-10-24:
// "everything should remember where it came from and what it came for —
// the back button only goes back to the previous, where they came
// from"). One control, one idiom, every module page: a button at the
// COMPACT STANDARD's size (owner, Nov 12 2026 — it stood at 44/48px
// fixed) that names its destination ("Back to World") and walks the
// player one step back along the trail they actually travelled
// (game/nav-origin.ts owns the trail; this file is only the
// furniture).
//
// Two skins, same control: the header row on the shell's scroll pages
// (rendered by AppShell at the top of the screen body, above the
// page's own banner), and a pill on the World stage, whose fixed
// full-screen scene has no header row to ride — there it sits in the
// stage's own door cluster beside the desk door.
export default function OriginBackBar({
  label,
  onBack,
  variant = "bar",
}: {
  /** the full control text, destination named — e.g. "Back to World" */
  label: string;
  onBack: () => void;
  variant?: "bar" | "pill";
}) {
  if (variant === "pill") {
    return (
      <button
        type="button"
        data-testid="origin-back"
        onClick={onBack}
        className="btn-primary-std pointer-events-auto rounded-full border border-white/25 bg-black/60 text-[13px] font-bold text-white backdrop-blur-sm"
      >
        ← {label}
      </button>
    );
  }
  return (
    // Sticky under the ribbon: some rooms land the player mid-page on
    // arrival (Exploration's room lands on its destination card,
    // ~1,300px down — an owner-ruled landing), so a bar parked at the
    // document top would arrive already scrolled past and read as no
    // back control at all. Stuck, it is on screen at any landing depth
    // and settles into the flow when the player scrolls home.
    <div className="sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-30 mx-auto w-full max-w-6xl px-3 pt-2 sm:px-4">
      <button
        type="button"
        data-testid="origin-back"
        onClick={onBack}
        className="btn-std inline-flex items-center gap-1.5 rounded-full border border-line bg-surf-2 text-[13px] font-semibold text-text-2 shadow-lg shadow-black/30 hover:text-text-1"
      >
        <span aria-hidden="true">←</span> {label}
      </button>
    </div>
  );
}
