// HeroHealthBar — THE ONE PER-HERO HEALTH BAR (owner, Nov 26
// 2026). Every hero in the field carries a CONSTANT bar — his NAME
// beside it, the fill reading the surface's own hp01 truth — so
// damage is visible the moment it happens, on every surface the
// hero stands on (the ground, the battle page, the Operations
// board). One component, one language: the surfaces differ only
// in where the hp01 comes from and what a click does there (on
// the ground, a click is the medpack door — the auto-run + throw
// live in the ground's handler, this bar is the target).
//
// The bands match the ground fight HUD's standing thresholds
// (emerald ≥ 0.65, amber ≥ 0.35, red below) so a hero reads the
// same in every place he stands.

export type HeroHealthBand = "sound" | "hurt" | "critical";

export function heroHealthBand(hp01: number): HeroHealthBand {
  if (hp01 >= 0.65) return "sound";
  if (hp01 >= 0.35) return "hurt";
  return "critical";
}

const BAND_CLASS: Record<HeroHealthBand, string> = {
  sound: "bg-emerald-400",
  hurt: "bg-amber-400",
  critical: "bg-red-500",
};

export interface HeroHealthBarProps {
  name: string;
  /** 0..1 — the surface's own truth, clamped for paint. */
  hp01: number;
  /** When handed in, the bar is a button — the surface's verb
   *  (on the ground: the medpack door). Without it, the bar is a
   *  read, never a dead button. */
  onClick?: () => void;
  testid?: string;
}

export function HeroHealthBar({ name, hp01, onClick, testid }: HeroHealthBarProps) {
  const clamped = Math.max(0, Math.min(1, hp01));
  const pct = Math.round(clamped * 100);
  const inner = (
    <>
      <span className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-widest text-white/85">
        <span data-hero-name>{name}</span>
        <span data-hero-pct>{pct}%</span>
      </span>
      <span className="mt-0.5 block h-2.5 overflow-hidden rounded bg-white/15">
        <span
          data-hero-fill
          className={`block h-full ${BAND_CLASS[heroHealthBand(clamped)]}`}
          style={{ width: `${pct}%` }}
        />
      </span>
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        data-testid={testid}
        data-hero-bar=""
        onClick={onClick}
        className="block w-full text-left"
        aria-label={`${name} — ${pct}%`}
      >
        {inner}
      </button>
    );
  }
  return (
    <div data-testid={testid} data-hero-bar="" aria-label={`${name} — ${pct}%`}>
      {inner}
    </div>
  );
}
