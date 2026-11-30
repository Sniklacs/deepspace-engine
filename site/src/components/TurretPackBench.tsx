// TURRET PACK BENCH — the Armory's pack-build door (owner, Nov 1 2026:
// "go ahead and pour them"). Hans's Wave 2 design (Oct 26 2026) always
// said packs are BUILT in the Armory and then deployed in the field —
// but the build verb (turretPackBuildFn → engine.buildTurretPack →
// turret-packs.startPackBuild) shipped with NO UI caller, so packs
// could only enter through the Store and the Trading Post. This bench
// is that missing door. Presentation only: every number is the
// model's own — the pack spec's cost and build clock
// (turretPackSpec), the NEED / HAVE / LEFT ledger (packLedger), the
// Defense Systems unlock ladder (turretKindUnlocked /
// unlockLevelForKind) and the build-slot cap (PACK_BUILD_SLOTS).
// Nothing here invents a price: all thirteen kinds carry a model
// build cost, so all thirteen build here. A build shows its RECEIPT
// on the bench (the Ledger Rule), and the engine keeps the same
// receipt in the colony journal.
import { useEffect, useState } from "react";
import { useT } from "./i18n/I18n";
import { noteTutEvent } from "../game/tutorial/framework";
import { useTutFocus } from "../game/tutorial/ui-store";
import type { GameState } from "../game/types";
import {
  PACK_BUILD_SLOTS,
  packLedger,
  turretPackSpec,
  turretPackStateOf,
  defenseSystemsLevelOf,
  TURRET_PACK_KINDS,
  type TurretPackCost,
} from "../game/turret-packs";
import { turretKindUnlocked, unlockLevelForKind } from "../game/defense-systems";
import { turretPaintingUrl } from "../game/turret-art";
import { EXTRACTOR_PACK_KIND, EXTRACTOR_PACK_SPEC, extractorPackLedger } from "../game/extractor-pack";

const RES_KEYS = ["supplies", "warplate", "plasma"] as const;

export default function TurretPackBench({ state, now, busy, onBuildPack, onBuildExtractorPack }: {
  state: GameState;
  now: number;
  busy?: boolean;
  /** Calls turretPackBuildFn for the kind; resolves with the server reply. */
  onBuildPack: (kind: string) => Promise<any>;
  /** Calls extractorPackBuildFn (owner, Nov 12 2026); resolves with the server reply. */
  onBuildExtractorPack?: () => Promise<any>;
}) {
  const t = useT();
  const packState = turretPackStateOf(state);
  const level = defenseSystemsLevelOf(state);
  // THE LOADOUT RUN'S EAR (tutorial, Nov 12 2026): the lesson's build
  // step completes when an extractor pack STANDS in inventory — this
  // bench is the surface that reads that truth, so it reports it: on
  // arrival (a pack already held counts — the step's own words say
  // so) and at the moment a build lands and the count rises.
  const heldExtractor = packState.packs[EXTRACTOR_PACK_KIND] ?? 0;
  useEffect(() => {
    if (heldExtractor > 0) noteTutEvent({ name: "pack", orderKind: "extractor" });
  }, [heldExtractor]);
  // Vaskar points at what he names: while his build step stands, the
  // extractor card carries the school's light.
  const benchLit = useTutFocus() === "pack-bench";
  const [notice, setNotice] = useState<{ kind: string; text: string; receipt: boolean } | null>(null);

  const resName = (r: (typeof RES_KEYS)[number]) => t(`beachhead.res.${r}`, r);
  const parts = (vals: TurretPackCost, deficits = false) =>
    RES_KEYS
      .filter((r) => (deficits ? vals[r] < 0 : vals[r] > 0))
      .map((r) => `${Math.floor(Math.abs(vals[r]))} ${resName(r)}`)
      .join(" · ");
  const minsOf = (ms: number) => Math.max(1, Math.round(ms / 60000));

  const slotsUsed = packState.building.length;
  const slotsFull = slotsUsed >= PACK_BUILD_SLOTS;

  return (
    <section data-testid="packbench" className="rounded-2xl border border-white/10 bg-black/40 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-white">{t("packbench.title", "🧰 Turret packs")}</h3>
        <p className="text-[11px] text-text-3">
          {t("packbench.levelLine", "Defense Systems level {level} · Build slots: {used} of {max} working", {
            level,
            used: slotsUsed,
            max: PACK_BUILD_SLOTS,
          })}
        </p>
      </div>
      <p className="mt-1 text-xs text-gray-400">
        {t("packbench.intro", "Packs are built here, then carried out and fielded — on a held beachhead bunker's bench, or on a held section. Building deploys nothing by itself. A fielded pack turret eats from its bunker's depot and fires in that bunker's battles — the same feed and the same fight as an emplaced gun.")}
      </p>
      {packState.building.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {packState.building.map((j) => (
            <span key={j.id} className="rounded-full border border-purple-400/40 bg-purple-400/10 px-2 py-0.5 text-[11px] text-purple-200">
              {t(`beachhead.turret.${j.kind}`, turretPackSpec(j.kind)?.name ?? j.kind)} ·{" "}
              {t("packbench.readyIn", "ready in {min} min", { min: minsOf(j.readyAt - now) })}
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {TURRET_PACK_KINDS.map((kind) => {
          const spec = turretPackSpec(kind);
          if (!spec) return null;
          const ledger = packLedger(state.resources, kind);
          const unlocked = turretKindUnlocked(kind, level);
          const unlockLvl = unlockLevelForKind(kind);
          const held = packState.packs[kind] ?? 0;
          const buildingThis = packState.building.filter((j) => j.kind === kind).length;
          const fieldedCount = packState.fielded.filter((f) => f.kind === kind).length;
          const short = ledger ? RES_KEYS.filter((r) => ledger.left[r] < 0) : [];
          const canBuild = unlocked && !slotsFull && short.length === 0;
          const name = t(`beachhead.turret.${kind}`, spec.name);
          const gateText = !unlocked
            ? t("packbench.locked", "🔒 Unlocks at Defense Systems level {lvl} — yours is {level}. Research Defense Systems in the Lab.", { lvl: unlockLvl ?? 0, level })
            : slotsFull
              ? t("packbench.slotsFull", "Both build slots are working — a pack has to land before another can start.")
              : short.length > 0
                ? t("packbench.shortTap", "Not enough in stores yet — the SHORT line above says what is missing.")
                : null;
          const onTap = () => {
            if (!canBuild) {
              setNotice({ kind, text: gateText ?? "", receipt: false });
              return;
            }
            void onBuildPack(kind).then((res) => {
              if (res && res.ok) {
                setNotice({
                  kind,
                  receipt: true,
                  text: t("packbench.receipt", "Receipt — {name} pack is building. Paid: {paid}. Ready in {min} min; it lands in your packs, ready to field.", {
                    name,
                    paid: parts(spec.cost),
                    min: minsOf(spec.buildMs),
                  }),
                });
              }
            });
          };
          return (
            <div
              key={kind}
              data-testid={`packbench-card-${kind}`}
              className={`relative rounded-2xl border p-4 ${unlocked ? "border-white/10 bg-black/40" : "border-white/5 bg-black/20 opacity-75"}`}
            >
              <div className="flex items-start gap-3">
                <img
                  src={turretPaintingUrl(kind)}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  className="h-14 w-14 shrink-0 rounded-xl border border-white/15 object-cover"
                />
                <div className="min-w-0">
                  <h4 className="font-semibold text-white">{name}</h4>
                  <p className="mt-0.5 text-[11px] text-gray-400">
                    {t("packbench.buildTime", "Builds in {min} min", { min: minsOf(spec.buildMs) })}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-zinc-200">
                      {t("packbench.inStores", "In stores: {n}", { n: held })}
                    </span>
                    {buildingThis > 0 && (
                      <span className="rounded-full border border-purple-400/40 bg-purple-400/10 px-2 py-0.5 text-purple-200">
                        {t("packbench.buildingN", "Building: {n}", { n: buildingThis })}
                      </span>
                    )}
                    {fieldedCount > 0 && (
                      <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-emerald-200">
                        {t("packbench.fieldedN", "Fielded: {n}", { n: fieldedCount })}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {/* THE LEDGER, spelled out (owner's format): what it
                  NEEDs, what the colony HAVEs, what is LEFT — or what
                  is SHORT. One fact per line. */}
              {ledger && (
                <div className="mt-3 space-y-0.5 rounded-lg border border-white/10 bg-black/30 p-2.5 text-[12px] leading-relaxed">
                  <p className="text-zinc-200">
                    <b className="text-white">{t("packbench.need", "NEED")}</b>
                    {" — "}
                    {parts(ledger.cost) || t("packbench.free", "nothing")}
                  </p>
                  <p className="text-zinc-200">
                    <b className="text-white">{t("packbench.have", "HAVE")}</b>
                    {" — "}
                    {RES_KEYS.filter((r) => ledger.cost[r] > 0)
                      .map((r) => `${Math.floor(ledger.hold[r])} ${resName(r)}`)
                      .join(" · ")}
                  </p>
                  {short.length === 0 ? (
                    <p className="text-emerald-200">
                      <b>{t("packbench.left", "LEFT")}</b>
                      {" — "}
                      {/* LEFT mirrors HAVE: only the resources this
                          kind actually costs — listing uncosted
                          stores at full holdings buries the number
                          the commander is checking. */}
                      {RES_KEYS.filter((r) => ledger.cost[r] > 0)
                        .map((r) => `${Math.floor(ledger.left[r])} ${resName(r)}`)
                        .join(" · ") || t("packbench.nothingLeft", "0 left over")}
                    </p>
                  ) : (
                    <p className="text-red-300">
                      <b>{t("packbench.short", "SHORT")}</b>
                      {" — "}
                      {parts(ledger.left, true)}
                    </p>
                  )}
                </div>
              )}
              {!unlocked && (
                <p className="mt-2 text-[11px] text-purple-200">
                  {t("packbench.lockedLine", "🔒 Defense Systems level {lvl}", { lvl: unlockLvl ?? 0 })}
                </p>
              )}
              <button
                type="button"
                data-testid={`packbench-build-${kind}`}
                onClick={onTap}
                disabled={!!busy}
                className="mt-3 min-h-[44px] w-full rounded-lg bg-ember px-3 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40"
              >
                {!unlocked
                  ? t("packbench.buildLocked", "🔒 Build pack")
                  : slotsFull
                    ? t("packbench.buildSlotsFull", "Build slots full")
                    : short.length > 0
                      ? t("packbench.buildShort", "Can't afford yet")
                      : t("packbench.build", "Build pack ({min} min)", { min: minsOf(spec.buildMs) })}
              </button>
              {notice && notice.kind === kind && (
                <p
                  role="status"
                  data-testid={notice.receipt ? "packbench-receipt" : undefined}
                  className={`mt-2 rounded-lg border p-2.5 text-[12px] ${
                    notice.receipt
                      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
                      : "border-amber-400/30 bg-amber-400/10 text-amber-100"
                  }`}
                >
                  {notice.text}
                </p>
              )}
            </div>
          );
        })}
        {/* THE EXTRACTOR PACK (owner, Nov 12 2026) — the bench's one
            non-turret card: the site machine in a crate. Same ledger
            law, same shared build slots; no Defense Systems unlock
            (it is not a gun). Build it, load it on the ship's rack
            from the container window, fly it out, plant it. */}
        {(() => {
          const spec = EXTRACTOR_PACK_SPEC;
          const ledger = extractorPackLedger(state.resources);
          const held = packState.packs[EXTRACTOR_PACK_KIND] ?? 0;
          const buildingThis = packState.building.filter((j) => j.kind === EXTRACTOR_PACK_KIND).length;
          const short = RES_KEYS.filter((r) => ledger.left[r] < 0);
          const canBuild = !!onBuildExtractorPack && !slotsFull && short.length === 0;
          const name = t("armory.extractor.title", "Extractor Pack");
          const onTap = () => {
            if (!onBuildExtractorPack) return;
            if (!canBuild) {
              setNotice({
                kind: EXTRACTOR_PACK_KIND,
                receipt: false,
                text: slotsFull
                  ? t("packbench.slotsFull", "Both build slots are working — a pack has to land before another can start.")
                  : t("packbench.shortTap", "Not enough in stores yet — the SHORT line above says what is missing."),
              });
              return;
            }
            void onBuildExtractorPack().then((res) => {
              if (res && res.ok) {
                setNotice({
                  kind: EXTRACTOR_PACK_KIND,
                  receipt: true,
                  text: t("packbench.receipt", "Receipt — {name} pack is building. Paid: {paid}. Ready in {min} min; it lands in your packs, ready to field.", {
                    name,
                    paid: parts(spec.cost),
                    min: minsOf(spec.buildMs),
                  }),
                });
              }
            });
          };
          return (
            <div data-testid="packbench-card-extractor" data-tut-lit={benchLit ? "yes" : undefined} className={`relative rounded-2xl border border-amber-300/30 bg-black/40 p-4 ${benchLit ? "ring-2 ring-amber-300/80" : ""}`}>
              <div className="min-w-0">
                <h4 className="font-semibold text-white">⛏️ {name}</h4>
                <p className="mt-0.5 text-[11px] text-gray-400">{t("armory.extractor.sub", "The site machine in a crate — build it, load it on the ship, fly it out, plant it at a deposit.")}</p>
                <p className="mt-0.5 text-[11px] text-gray-400">{t("packbench.buildTime", "Builds in {min} min", { min: minsOf(spec.buildMs) })}</p>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-zinc-200">
                    {t("armory.extractor.held", "Extractor packs held: {n}", { n: held })}
                  </span>
                  {buildingThis > 0 && (
                    <span className="rounded-full border border-purple-400/40 bg-purple-400/10 px-2 py-0.5 text-purple-200">
                      {t("packbench.buildingN", "Building: {n}", { n: buildingThis })}
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-3 space-y-0.5 rounded-lg border border-white/10 bg-black/30 p-2.5 text-[12px] leading-relaxed">
                <p className="text-zinc-200">
                  <b className="text-white">{t("packbench.need", "NEED")}</b>
                  {" — "}
                  {parts(ledger.cost) || t("packbench.free", "nothing")}
                </p>
                <p className="text-zinc-200">
                  <b className="text-white">{t("packbench.have", "HAVE")}</b>
                  {" — "}
                  {RES_KEYS.filter((r) => ledger.cost[r] > 0)
                    .map((r) => `${Math.floor(ledger.hold[r])} ${resName(r)}`)
                    .join(" · ")}
                </p>
                {short.length === 0 ? (
                  <p className="text-emerald-200">
                    <b>{t("packbench.left", "LEFT")}</b>
                    {" — "}
                    {RES_KEYS.filter((r) => ledger.cost[r] > 0)
                      .map((r) => `${Math.floor(ledger.left[r])} ${resName(r)}`)
                      .join(" · ") || t("packbench.nothingLeft", "0 left over")}
                  </p>
                ) : (
                  <p className="text-red-300">
                    <b>{t("packbench.short", "SHORT")}</b>
                    {" — "}
                    {parts(ledger.left, true)}
                  </p>
                )}
              </div>
              <button
                type="button"
                data-testid="packbench-build-extractor"
                onClick={onTap}
                disabled={!!busy || !onBuildExtractorPack}
                className="mt-3 min-h-[44px] w-full rounded-lg bg-ember px-3 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40"
              >
                {slotsFull
                  ? t("packbench.buildSlotsFull", "Build slots full")
                  : short.length > 0
                    ? t("packbench.buildShort", "Can't afford yet")
                    : t("armory.extractor.build", "Build extractor pack")}
              </button>
              {notice && notice.kind === EXTRACTOR_PACK_KIND && (
                <p
                  role="status"
                  data-testid={notice.receipt ? "packbench-receipt" : undefined}
                  className={`mt-2 rounded-lg border p-2.5 text-[12px] ${
                    notice.receipt
                      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
                      : "border-amber-400/30 bg-amber-400/10 text-amber-100"
                  }`}
                >
                  {notice.text}
                </p>
              )}
            </div>
          );
        })()}
      </div>
    </section>
  );
}
