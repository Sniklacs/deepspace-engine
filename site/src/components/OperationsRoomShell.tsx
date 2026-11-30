// ============================================================================
// ROOM STAGE SHELL — the shared frame every operation stage stands in
// (Rooms Integration foundation, Nov 23 2026).
//
// Hans's standard, carried in the shell itself:
//   · The room's artwork IS the room — the skin (game/rooms-art.ts)
//     fills the stage full-bleed; nothing is laid over it in boxes.
//   · Controls are hotspots worked INTO the skin: transparent targets
//     at coded % positions over the drawn objects, with pressed-state
//     feedback (a settle + ember glow in the skin's own palette) —
//     never square chips, never boxed panels. This shell renders NO
//     panel of its own; the room's live layer rides in `children`,
//     positioned by the room crew over the same skin.
//   · The leave door is always on screen (Exit Law): it returns to
//     the Camp hub, the Stringing's home ground.
// Stages follow the circuit/beachhead pattern in routes/play.tsx:
// 100dvh, own slim chrome, the scene primary (Window Law).
// ============================================================================
import { useState } from "react";
import type { ReactNode } from "react";
import type { RoomId } from "../game/rooms-art";
import { roomSkinResolution } from "../game/rooms-art";

/** A tap/drag target over a drawn object in the skin. Positions are
 *  % of the stage frame, exactly as coded in the Lab rooms. */
export interface RoomHotspot {
  id: string;
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
  onPress: () => void;
  /** round targets (dials, wheels) read round; the default is an
   *  organic soft shape — never a square chip. */
  round?: boolean;
  testId?: string;
}

export default function OperationsRoomShell({
  room,
  raceId,
  title,
  sub,
  onLeave,
  hotspots,
  children,
  testId,
}: {
  room: RoomId;
  raceId?: string | null;
  title: string;
  sub?: string;
  /** the leave door — back to the Camp hub */
  onLeave: () => void;
  hotspots?: readonly RoomHotspot[];
  /** the room's live layer (room crew's verbs, canvases, figures) */
  children?: ReactNode;
  testId?: string;
}) {
  const skin = roomSkinResolution(room, raceId);
  const [pressed, setPressed] = useState<string | null>(null);
  return (
    <div
      className="flex h-screen flex-col bg-[#070910] text-gray-200"
      style={{ height: "100dvh" }}
      data-testid={testId ?? `room-stage-${room}`}
      data-skin-source={skin.source}
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surf-1 px-2 md:px-3">
        <button
          type="button"
          onClick={onLeave}
          aria-label="Leave to the Camp"
          title="Leave to the Camp"
          data-testid="room-leave-door"
          className="flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-full px-3 text-text-2 hover:bg-white/10"
        >
          <span aria-hidden="true">◀</span>
          <span className="hidden text-sm font-medium md:inline">Camp</span>
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-tight text-text-1">{title}</h1>
          {sub ? <p className="truncate text-sm leading-tight text-text-3">{sub}</p> : null}
        </div>
      </header>

      {/* the stage: skin full-bleed, hotspots over its drawn objects,
          the room's live layer above — no boxed panel anywhere */}
      <div className="relative min-h-0 w-full flex-1 overflow-hidden">
        {skin.url ? (
          <img
            src={skin.url}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        {children}
        {(hotspots ?? []).map((h) => (
          <button
            key={h.id}
            type="button"
            aria-label={h.label}
            title={h.label}
            data-testid={h.testId ?? `room-hotspot-${h.id}`}
            onClick={h.onPress}
            onPointerDown={() => setPressed(h.id)}
            onPointerUp={() => setPressed((p) => (p === h.id ? null : p))}
            onPointerLeave={() => setPressed((p) => (p === h.id ? null : p))}
            className="absolute touch-manipulation bg-transparent focus-visible:outline-none"
            style={{
              left: `${h.left}%`,
              top: `${h.top}%`,
              width: `${h.width}%`,
              height: `${h.height}%`,
              borderRadius: h.round ? "50%" : "46% 54% 52% 48% / 52% 46% 54% 48%",
              transform: pressed === h.id ? "scale(0.97)" : undefined,
              boxShadow:
                pressed === h.id
                  ? "inset 0 0 24px rgba(255,138,60,.45), 0 0 18px rgba(255,138,60,.35)"
                  : undefined,
              background:
                pressed === h.id
                  ? "radial-gradient(ellipse at center, rgba(255,150,60,.18), transparent 70%)"
                  : "transparent",
            }}
          />
        ))}
      </div>
    </div>
  );
}
