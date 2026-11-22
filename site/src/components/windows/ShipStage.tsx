// ShipStage — THE TURNTABLE (loadout-stage build, Nov 22 2026).
// Hans: "a ship loadout where you can spin the ship around and look
// at it and watch the module being put into it and the weapons and
// everything else" — EVE's fitting window is the named model.
//
// She stands on the stage in her race's own skin (game/ship-stage.ts
// resolves the art that EXISTS — angle cutouts where they stand, her
// painted card where they don't, and a named art-debt panel where
// nothing stands: the stage never fakes a view). Drag turns her;
// she carries the drag's momentum and settles eased, never snapping
// (the smooth/eased motion law). WHAT SHE WEARS IS WHAT SHE SHOWS:
// the fitted gun rides her fore mount as a turret in her race's
// skin, the tool module rides her dorsal works, a fitted shield
// generator stands amidships inside her bubble, and her armor kind
// tints her skin — all read off the SAME fit record the judges
// price (vehicle-loadouts.ts), no cosmetic layer. When a piece
// seats or lifts while the stage stands, the piece animates onto
// (or off) its mount and a receipt line under the stage names it.
import { useEffect, useMemo, useRef, useState } from "react";
import type { GameState } from "../../game/types";
import { useT } from "../i18n/I18n";
import { ensureVehicleFits } from "../../game/vehicle-loadouts";
import type { ShipLoadoutRead } from "../../game/ship-loadout-read";
import {
  STAGE_MOUNTS,
  stageAngleAt,
  stageArmorTint,
  stageArtFor,
  stageLayersFor,
  stageTurretArt,
} from "../../game/ship-stage";
import { shieldGeneratorDef } from "../../game/shields";
import { turretPackSpec } from "../../game/turret-packs";
import { weaponDef } from "../../game/weapons";

interface PieceSig {
  gun: string | null;
  tool: string | null;
  shield: string | null;
  armor: string;
}

export function ShipStage({ state, read }: { state: GameState; read: ShipLoadoutRead }) {
  const t = useT();
  const race = state.race ? String(state.race) : null;
  const cls = read.cls;
  const art = useMemo(() => stageArtFor(race, cls), [race, cls]);
  const fit = useMemo(() => ensureVehicleFits(state).ship, [state]);

  // What she wears, off the fit record itself.
  const gunKind = fit.gunInstance?.ref ?? fit.gunKind ?? null;
  const gunName = gunKind
    ? (turretPackSpec(gunKind)?.name ?? weaponDef(gunKind)?.name ?? gunKind)
    : null;
  const toolKind = read.toolKind;
  const shieldDef = fit.shieldInstance ? shieldGeneratorDef(fit.shieldInstance.ref) : null;
  const sig: PieceSig = {
    gun: gunKind,
    tool: toolKind,
    shield: fit.shieldInstance?.id ?? null,
    armor: `${fit.platingKind}:${fit.tier}`,
  };

  // ---- the turn: drag + momentum + eased settle --------------------
  const [bearing, setBearing] = useState(35);
  const dragRef = useRef<{ x: number; lastT: number; vel: number } | null>(null);
  const velRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const bearingRef = useRef(35);
  bearingRef.current = bearing;

  const stopSpin = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };
  useEffect(() => stopSpin, []);

  const settle = () => {
    stopSpin();
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const v = velRef.current;
      if (Math.abs(v) < 3) {
        velRef.current = 0;
        rafRef.current = null;
        return;
      }
      // Ease-out: the turn bleeds speed exponentially and comes to
      // rest where physics leaves her — no snap, no stepped angles.
      velRef.current = v * Math.exp(-2.4 * dt);
      setBearing((b) => b + v * dt);
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    stopSpin();
    velRef.current = 0;
    dragRef.current = { x: e.clientX, lastT: performance.now(), vel: 0 };
    // Capture keeps the drag when the finger slides off her — but a
    // capture refusal (a pointer the browser never registered) must
    // never break the drag itself (glass conviction, Nov 22 2026:
    // NotFoundError from this call on a dispatched pointer).
    try {
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      /* the drag rides on bubbling alone */
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const now = performance.now();
    const dx = e.clientX - d.x;
    const dt = Math.max(1, now - d.lastT) / 1000;
    d.x = e.clientX;
    d.lastT = now;
    const deg = dx * 0.5;
    d.vel = deg / dt;
    setBearing((b) => b + deg);
  };
  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d) {
      velRef.current = Math.max(-540, Math.min(540, d.vel));
      settle();
    }
  };

  // ---- the seat animation + receipt --------------------------------
  const prevSig = useRef<PieceSig>(sig);
  const [seatPiece, setSeatPiece] = useState<"gun" | "tool" | "shield" | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  useEffect(() => {
    const prev = prevSig.current;
    prevSig.current = sig;
    const lines: string[] = [];
    let seated: "gun" | "tool" | "shield" | null = null;
    if (prev.gun !== sig.gun) {
      if (sig.gun) {
        lines.push(t("shipstage.seatedGun", "{name} seated — fore mount", { name: gunName ?? sig.gun }));
        seated = "gun";
      } else lines.push(t("shipstage.liftedGun", "Gun lifted off — her own hull gun stands"));
    }
    if (prev.tool !== sig.tool) {
      if (sig.tool) {
        lines.push(
          t("shipstage.seatedTool", "{name} seated — tool seat", {
            name: sig.tool === "salvage" ? t("vehicle.tool.salvage") : t("vehicle.tool.mining"),
          }),
        );
        seated = "tool";
      } else lines.push(t("shipstage.liftedTool", "Tool module lifted off — the seat stands empty"));
    }
    if (prev.shield !== sig.shield) {
      if (sig.shield && shieldDef) {
        lines.push(
          t("shipstage.seatedShield", "{name} seated — her shield stands at {pool} pts", {
            name: shieldDef.name,
            pool: String(read.shieldPoolMax),
          }),
        );
        seated = "shield";
      } else lines.push(t("shipstage.liftedShield", "Shield generator lifted off — she stands unshielded"));
    }
    if (prev.armor !== sig.armor && lines.length === 0) {
      lines.push(t("shipstage.armorChanged", "Plating refit — {kind}, Tier {tier}", {
        kind: t(`vehicle.kind.${fit.platingKind}`),
        tier: String(fit.tier),
      }));
    }
    if (lines.length > 0) {
      setReceipt(lines.join(" · "));
      if (seated) {
        setSeatPiece(seated);
        const id = window.setTimeout(() => setSeatPiece(null), 650);
        return () => window.clearTimeout(id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig.gun, sig.tool, sig.shield, sig.armor]);

  const layers = stageLayersFor(bearing, art);
  const angle = stageAngleAt(bearing, art);
  const flip = layers[0]?.flip === true;
  const mounts = STAGE_MOUNTS[angle];
  const anchor = (p: { x: number; y: number }) => ({
    left: `${(flip ? 1 - p.x : p.x) * 100}%`,
    top: `${p.y * 100}%`,
  });
  const tint = stageArmorTint(fit.platingKind);
  const shieldFrac =
    read.shieldPoolMax > 0
      ? Math.max(0, Math.min(1, (read.shieldNowPts ?? read.shieldPoolMax) / read.shieldPoolMax))
      : 0;

  return (
    <div data-testid="ship-stage" className="border-b border-white/10 px-3 py-2">
      <div
        data-testid="ship-stage-spin"
        role="img"
        aria-label={t("shipstage.aria", "Your ship on the fitting stage — drag to turn her")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative mx-auto aspect-[16/10] w-full max-w-[430px] cursor-grab touch-none select-none overflow-hidden rounded-xl border border-white/10 bg-[radial-gradient(ellipse_at_50%_88%,rgba(96,165,250,0.16),transparent_55%),linear-gradient(180deg,rgba(2,6,23,0.9),rgba(15,23,42,0.65))]"
      >
        {/* the stage floor */}
        <div className="absolute inset-x-[8%] bottom-[7%] h-[16%] rounded-[50%] bg-cyan-300/10 blur-[2px]" />
        {art.noArt ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-6 text-center" data-testid="ship-stage-no-art">
            <p className="text-sm font-semibold text-amber-100">{read.hullName}</p>
            <p className="text-[11px] text-text-3">
              {t("shipstage.noArt", "Her portrait is owed — no painted view of this hull stands yet. The fitting below is her truth regardless.")}
            </p>
          </div>
        ) : (
          layers.map((l, i) => (
            <img
              key={`${l.src}-${l.flip ? "f" : "n"}`}
              src={l.src}
              alt=""
              aria-hidden
              draggable={false}
              className="absolute inset-0 h-full w-full object-contain p-[6%]"
              style={{ opacity: l.opacity, transform: l.flip ? "scaleX(-1)" : undefined }}
              data-testid={i === 0 ? "ship-stage-hull" : undefined}
            />
          ))
        )}
        {/* the armor kind's tint on her skin */}
        {tint.wash && !art.noArt ? (
          <div className="pointer-events-none absolute inset-[10%] rounded-[40%]" style={{ background: tint.wash }} />
        ) : null}
        {/* HER SHIELD — the bubble stands when a generator is fitted */}
        {shieldDef && !art.noArt ? (
          <div
            data-testid="ship-stage-shield-ring"
            className="pointer-events-none absolute inset-x-[9%] inset-y-[5%] rounded-[50%] border-2 border-cyan-300/50"
            style={{ opacity: 0.25 + 0.75 * shieldFrac, boxShadow: "0 0 22px rgba(103,232,249,0.35) inset" }}
          />
        ) : null}
        {/* THE FITTED GUN — a turret on her fore mount, her race's skin */}
        {gunKind && !art.noArt ? (
          <img
            key={`gun-${gunKind}`}
            src={stageTurretArt(race, angle)}
            alt=""
            aria-hidden
            draggable={false}
            data-testid="ship-stage-piece-gun"
            className={`absolute w-[21%] -translate-x-1/2 -translate-y-1/2 object-contain ${seatPiece === "gun" ? "ship-stage-seat" : ""}`}
            style={anchor(mounts.gun)}
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        ) : null}
        {/* THE TOOL MODULE — her dorsal works */}
        {toolKind && !art.noArt ? (
          <img
            key={`tool-${toolKind}`}
            src="/art/loadout/slot-module.webp"
            alt=""
            aria-hidden
            draggable={false}
            data-testid="ship-stage-piece-tool"
            className={`absolute w-[11%] -translate-x-1/2 -translate-y-1/2 rounded object-contain ${seatPiece === "tool" ? "ship-stage-seat" : ""}`}
            style={anchor(mounts.tool)}
          />
        ) : null}
        {/* THE SHIELD GENERATOR — amidships, inside her bubble */}
        {shieldDef && !art.noArt ? (
          <div
            key={`shield-${fit.shieldInstance?.id}`}
            data-testid="ship-stage-piece-shield"
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-cyan-300/60 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-100 ${seatPiece === "shield" ? "ship-stage-seat" : ""}`}
            style={anchor(mounts.shield)}
          >
            ⬡ {shieldDef.name}
          </div>
        ) : null}
        <style>{`@keyframes shipStageSeat { 0% { transform: translate(-50%,-160%) scale(0.7); opacity: 0; } 60% { opacity: 1; } 100% { transform: translate(-50%,-50%) scale(1); opacity: 1; } } .ship-stage-seat { animation: shipStageSeat 0.55s cubic-bezier(0.22, 1.2, 0.36, 1) both; }`}</style>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <p className="text-[11px] text-text-3">
          ⟳ {t("shipstage.drag", "Drag to turn her")} · {t(`shipstage.angle.${angle === "card" ? "side" : angle}`, angle)}
        </p>
        {fit.platingKind !== "plate" ? (
          <p className="text-[11px] text-text-2" data-testid="ship-stage-armor-word">
            {t(`vehicle.kind.${fit.platingKind}`)} · {t("vehicle.tierLine", { tier: String(fit.tier) })}
          </p>
        ) : null}
      </div>
      {receipt ? (
        <p className="mt-1 rounded-lg border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1.5 text-[11px] text-emerald-100" data-testid="ship-stage-receipt">
          {receipt}
        </p>
      ) : null}
    </div>
  );
}
