// VehicleRadialWheel — the ROUND WHEEL (owner design, Nov 6 2026):
// the buggy and the ships are interactive where they stand — tap the
// machine and this wheel opens around it. One spoke says LOADOUT;
// the others land on the fitting window's own sections (armor, rack,
// the pilot's seat, the keeper). Every spoke opens the ONE fitting
// window (game/windows "vehicle-fit") at its section — the wheel is
// a door, never a second fitting surface. The scene-wiring build
// mounts this at the tapped machine; it is exported clean for that,
// and carries its own exit (the center ✕ and the backdrop both close
// it — a menu is not a window, but the Exit Law still gets its due:
// there is always a visible way out).
import { useT } from "./i18n/I18n";
import { openWindow } from "../game/windows/window-store";
import { buggyArtSrc } from "../game/ground/buggy-skins";
import type { VehicleId } from "../game/vehicle-loadouts";
import type { VehicleFitSection } from "./windows/VehicleFitWindowBody";

export interface VehicleRadialWheelProps {
  vehicle: VehicleId;
  /** Painted art for the wheel's heart (defaults: the buggy's side
   *  elevation; a frigate plate for the ship — the caller who knows
   *  the hull passes its own). */
  artSrc?: string;
  /** Ship art when no artSrc is passed (race plate or generic). */
  shipArtSrc?: string;
  /** The machine's REAL motion at the moment she was tapped (scene
   *  joinery, Nov 6 2026): rides into the fitting window's props, so
   *  the fit verb's field gates judge the machine as she actually
   *  stands — a rolling buggy's window refuses refits. Absent reads
   *  as standing still (the desk, the capture harness). */
  moving?: boolean;
  onClose: () => void;
}

interface Spoke {
  section: VehicleFitSection;
  labelKey: string;
  /** Position around the heart, percent of the wheel box. */
  x: number;
  y: number;
}

const SPOKES: Spoke[] = [
  { section: "gun", labelKey: "vehicle.spoke.loadout", x: 50, y: 6 },
  { section: "armor", labelKey: "vehicle.spoke.armor", x: 88, y: 30 },
  { section: "rack", labelKey: "vehicle.spoke.rack", x: 88, y: 72 },
  { section: "crew", labelKey: "vehicle.spoke.pilot", x: 12, y: 72 },
  { section: "keeper", labelKey: "vehicle.spoke.keeper", x: 12, y: 30 },
];

export function VehicleRadialWheel({ vehicle, artSrc, shipArtSrc, moving, onClose }: VehicleRadialWheelProps) {
  const t = useT();
  const art = artSrc ?? (vehicle === "buggy" ? buggyArtSrc("side") : (shipArtSrc ?? "/art/ships/frigate-v3.webp"));

  const open = (section: VehicleFitSection) => {
    openWindow("vehicle-fit", {
      key: vehicle,
      titleKey: "vehicle.windowTitle",
      titleFallback: vehicle === "buggy" ? "Doom Buggy — loadout" : "Ship — loadout",
      props: { vehicleId: vehicle, vehicleSection: section, vehicleMoving: moving === true },
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45"
      data-testid={`vehicle-wheel-${vehicle}`}
      role="dialog"
      aria-label={t("vehicle.wheelLabel")}
      onClick={onClose}
    >
      <div className="relative h-[320px] w-[320px]" onClick={(e) => e.stopPropagation()}>
        {/* the heart: the machine herself, painted */}
        <button
          type="button"
          onClick={onClose}
          data-testid="vehicle-wheel-close"
          aria-label={t("vehicle.close")}
          className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-amber-300/60 shadow-[0_10px_36px_rgba(0,0,0,0.6)]"
        >
          <img src={art} alt="" aria-hidden className="h-full w-full object-cover" />
          <span className="absolute inset-x-0 bottom-0 bg-black/65 py-0.5 text-[11px] font-bold text-amber-100">✕ {t("vehicle.close")}</span>
        </button>
        {SPOKES.map((spoke) => (
          <button
            key={spoke.section}
            type="button"
            data-testid={`vehicle-wheel-${spoke.section}`}
            onClick={() => open(spoke.section)}
            className="absolute flex h-[68px] w-[68px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-cyan-200/50 bg-[#101623]/92 text-center shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-sm transition-transform hover:scale-105"
            style={{ left: `${spoke.x}%`, top: `${spoke.y}%` }}
          >
            <span className="px-1 text-[12px] font-bold leading-tight text-cyan-100">{t(spoke.labelKey)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
