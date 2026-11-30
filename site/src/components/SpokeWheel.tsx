// SpokeWheel — THE UNIVERSAL WHEEL (owner law, Hans, Nov 8 2026: "the
// wheel spoke on EVERYTHING"). The vehicle wheel was the pattern's
// first citizen; this is its generalization: ONE wheel serves any
// clicked thing — a squad's marker, a radar target, a player avatar —
// its spokes resolved from the class tables in game/spokes.ts by the
// surface that raised it (game/spoke-store.ts carries the payload).
//
// The laws the paint obeys:
//   · EXIT — the center ✕, the backdrop, and Escape all dismiss it
//     clean, back to exactly where the player stood. A wheel never
//     strands.
//   · BUTTON LAW — a spoke that cannot run STANDS anyway (dimmed, not
//     gone); tapping it speaks its reason in the wheel's hint line and
//     the wheel stays open. Nothing is a dead button, nothing
//     silently vanishes.
//   · ONE RING, THUMB-SIZED — deeper verb rings sit behind the MORE
//     spoke (and BACK), never stacked onto the glass all at once:
//     the screen economy the wheel exists for.
//   · A verb that runs closes the wheel behind it — the order is
//     given, the fight is back in the player's eyes.
import { useEffect, useState } from "react";
import { useT } from "./i18n/I18n";
import type { SpokeWheelPayload } from "../game/spoke-store";
import type { SpokeItem } from "../game/spokes";

export interface SpokeWheelProps {
  payload: SpokeWheelPayload;
  onClose: () => void;
}

const WHEEL_PX = 344;
const SPOKE_PX = 66;

function ringPositions(count: number): { x: number; y: number }[] {
  // Percent positions around the heart: first spoke at the top, the
  // rest clockwise — the vehicle wheel's own arrangement, generalized.
  return Array.from({ length: count }, (_, i) => {
    const a = (-90 + (360 / Math.max(1, count)) * i) * (Math.PI / 180);
    return { x: 50 + 39 * Math.cos(a), y: 50 + 39 * Math.sin(a) };
  });
}

export function SpokeWheel({ payload, onClose }: SpokeWheelProps) {
  const t = useT();
  const [ringIdx, setRingIdx] = useState(0);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    setRingIdx(0);
    setHint(null);
  }, [payload]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Capture phase + stop: the ground's own Escape answer (the
      // door guide) must not fire for the same press that closes a
      // wheel — one press, one meaning (Exit Law).
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const rings = payload.rings;
  const ring: SpokeItem[] = [...(rings[ringIdx] ?? [])];
  // The paging spokes are the wheel's own, not the table's: MORE on
  // any ring that has a deeper ring behind it, BACK on any ring past
  // the first.
  if (ringIdx < rings.length - 1) {
    ring.push({
      verbId: "__more",
      label: t("spoke.more", "More"),
      icon: "⋯",
      action: () => { setHint(null); setRingIdx(ringIdx + 1); },
    });
  }
  if (ringIdx > 0) {
    ring.push({
      verbId: "__back",
      label: t("spoke.back", "Back"),
      icon: "↩",
      action: () => { setHint(null); setRingIdx(ringIdx - 1); },
    });
  }
  const positions = ringPositions(ring.length);

  const tap = (item: SpokeItem) => {
    if (item.action) {
      item.action();
      // Paging spokes keep the wheel standing (their action already
      // turned the ring); every real verb closes behind itself.
      if (item.verbId === "__more" || item.verbId === "__back") return;
      onClose();
      return;
    }
    // Button Law: the refusal is spoken, in the wheel, never silent.
    setHint(item.hint ?? item.label);
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/45"
      data-testid="spoke-wheel"
      data-spoke-class={payload.subject.cls}
      data-spoke-id={payload.subject.id}
      role="dialog"
      aria-label={payload.title}
      onClick={onClose}
    >
      <div
        className="relative"
        style={{ width: WHEEL_PX, height: WHEEL_PX }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* the heart: the clicked thing, named — and the way out */}
        <button
          type="button"
          onClick={onClose}
          data-testid="spoke-close"
          aria-label={t("spoke.close", "Close")}
          className="absolute left-1/2 top-1/2 flex h-28 w-28 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center overflow-hidden rounded-full border-2 border-amber-300/60 bg-[#141a29]/95 px-2 text-center shadow-[0_10px_36px_rgba(0,0,0,0.6)]"
        >
          {payload.glyph ? <span aria-hidden="true" className="text-xl leading-none">{payload.glyph}</span> : null}
          <span className="mt-0.5 text-[13px] font-bold leading-tight text-amber-100">{payload.title}</span>
          {payload.sub ? <span className="text-[10px] leading-tight text-amber-100/70">{payload.sub}</span> : null}
          <span className="absolute inset-x-0 bottom-0 bg-black/65 py-0.5 text-[11px] font-bold text-amber-100">✕ {t("spoke.close", "Close")}</span>
        </button>
        {ring.map((item, i) => {
          const pos = positions[i];
          const refused = !item.action && !!item.hint;
          return (
            <button
              key={`${ringIdx}-${item.verbId}`}
              type="button"
              data-testid={`spoke-item-${item.verbId}`}
              data-spoke-hint={refused ? "true" : undefined}
              onClick={() => tap(item)}
              aria-label={item.label}
              className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border text-center shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-sm transition-transform hover:scale-105 ${
                refused
                  ? "border-white/25 bg-[#101623]/80 text-white/55"
                  : "border-cyan-200/50 bg-[#101623]/92 text-cyan-100"
              }`}
              style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: SPOKE_PX, height: SPOKE_PX }}
            >
              <span aria-hidden="true" className="text-base leading-none">{item.icon}</span>
              <span className="px-1 text-[11px] font-bold leading-tight">{item.label}</span>
            </button>
          );
        })}
        {hint && (
          <div
            data-testid="spoke-hint"
            className="absolute inset-x-6 -bottom-12 rounded-lg border border-amber-300/50 bg-black/90 px-3 py-2 text-center text-[13px] font-semibold text-amber-100"
          >
            {hint}
          </div>
        )}
      </div>
    </div>
  );
}
