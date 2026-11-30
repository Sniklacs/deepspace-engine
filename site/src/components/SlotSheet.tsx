// SlotSheet — the domain/building detail sheet (moved out of CradleScreen
// 2026-10-01 so the Cradle plate can carry it to the Exploration page).
// Shared by the plate and the Cradle page's advance bar.
import type { ReactNode } from "react";
import { Sheet, SheetHeader } from "./Sheet";
import { ActionButton } from "./ui/ActionButton";
import { Bdi } from "./ui/Bdi";
import { engineHelpers } from "../game/client-utils";
import { CRADLE_SLOT_BY_ID, kitsHeld } from "../game/cradle-slots";
import type { CradleSlotId } from "../game/cradle-slots";
import { CRAFT, CRAFT_RESOURCE_KEY } from "../game/engine";
import type { CraftKind } from "../game/engine";
import { DOMAIN_BY_ID, MAX_DOMAIN_LEVEL } from "../game/zones";
import { domainDescription, slotLabel } from "../game/i18n";
import { fmtDuration } from "../game/i18n/format";
import { tipField, DOMAIN_TIPS } from "../game/tooltips";
import { useT } from "./i18n/I18n";
import type { GameState, DomainId } from "../game/types";

function RecordRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <li className="flex min-h-tap items-center justify-between gap-3 rounded-xl border border-line bg-surf-3/50 px-3 py-2">
      <span className="text-[12px] text-text-3">{label}</span>
      <b className="text-[13px] text-text-1">{value}</b>
    </li>
  );
}

export default function SlotSheet({
  state,
  slot,
  onClose,
  onDeploy,
  now,
}: {
  state: GameState;
  slot: CradleSlotId | null;
  onClose: () => void;
  onDeploy: (d: DomainId) => void;
  /** the caller's clock, for the in-flight drive's remaining time; the
   *  Exploration plate has no tick of its own and omits it (Date.now()). */
  now?: number;
}) {
  const t = useT();
  if (!slot) return null;
  const def = CRADLE_SLOT_BY_ID[slot];
  // A slot is NOT always a domain: the Workshop tile's `domain` is null by
  // design (cradle-slots.ts) — it is a place, not an advanceable domain.
  // This sheet once cast every slot to DomainId and read
  // DOMAIN_BY_ID["workshop"].description — undefined — and the render threw
  // ("Cannot read properties of undefined (reading 'description')", the
  // owner's fresh-account crash, Oct 24 2026). Branch on the slot's own
  // truth instead: domain slots get the domain body; the Workshop gets its
  // own sheet, in the slot-label convention's words (tile.workshopDesc).
  const domain: DomainId | null = def.domain;
  return (
    <Sheet
      open
      onClose={onClose}
      labelledBy="cradle-slot-title"
      title={slotLabel(t, def)}
    >
      <SheetHeader
        id="cradle-slot-title"
        title={slotLabel(t, def)}
        subtitle={
          domain
            ? t("cradle.levelN", { n: def.level(state) })
            : `${def.level(state)} ${t("tile.kits", "kits")}`
        }
        onClose={onClose}
      />
      <div className="sheet-body space-y-3 px-4 py-3 md:px-5">
        {domain === null ? (
          <>
            <p className="text-[13px] text-text-2">{t("tile.workshopDesc", "Everyday gear, forged with Supplies.")}</p>
            <ul className="space-y-1.5">
              <RecordRow label={t("cradle.kitsHeld")} value={<Bdi dir="ltr" className="num">{kitsHeld(state)}</Bdi>} />
              <RecordRow label={t("resource.supplies")} value={<Bdi dir="ltr" className="num">{Math.floor(state.resources.supplies).toLocaleString()}</Bdi>} />
            </ul>
            <ul className="space-y-1.5">
              {(Object.keys(CRAFT) as CraftKind[]).map((kind) => (
                <RecordRow
                  key={kind}
                  label={CRAFT[kind].label}
                  value={<Bdi dir="ltr" className="num">{state.resources[CRAFT_RESOURCE_KEY[kind]] ?? 0}</Bdi>}
                />
              ))}
            </ul>
            <p className="text-[11px] leading-tight text-text-3">{t("cradle.workshopSub")}</p>
          </>
        ) : (
          (() => {
            const info = DOMAIN_BY_ID[domain];
            const level = state.deployedDomains[domain];
            const atMax = engineHelpers.domainAtMax(state, domain);
            const cost = engineHelpers.deployCost(state, domain);
            const affordable = engineHelpers.domainAffordable(state, domain);
            const domainTip = DOMAIN_TIPS[domain];
            // The lab drives ONE program at a time (deployProgram's gate):
            // this sheet names a drive in flight instead of offering a
            // Deploy the server would refuse after the tap — the Lab's
            // deploy cards hold the same line (Nov 3 2026).
            const driving = state.programDeploy ?? null;
            const drivingHere = driving?.domain === domain;
            const drivingOther = driving && !drivingHere ? driving : null;
            const drivingLeftMs = driving
              ? engineHelpers.deployProgress(driving, now ?? Date.now()).remainingMs
              : 0;
            // A money refusal reads as the owner's ledger (NEED · HAVE ·
            // SHORT per short purse) — the same words as the advance bar.
            const shortfall =
              !atMax && !affordable ? engineHelpers.advanceShortfall(t, state, domain) : null;
            return (
              <>
                <p className="text-[13px] text-text-2">{domainDescription(t, domain, info.description)}</p>
                <ul className="space-y-1.5">
                  <RecordRow label={t("cradle.level")} value={<Bdi dir="ltr" className="num">{level}</Bdi>} />
                  {/* a SENTENCE (the engine's own prose): no Bdi, on purpose */}
                  <RecordRow label={t("cradle.sheet.effectNow", "Effect now")} value={engineHelpers.domainEffectT(t, state, domain)} />
                  {!atMax && <RecordRow label={t("cradle.sheet.nextAdvanceCosts", "Next advance costs")} value={t("cradle.advanceSub", "{embers} Embers · {insight} insight", { embers: cost.embers.toLocaleString(), insight: cost.insight.toLocaleString() })} />}
                </ul>
                <p className="text-[11px] leading-tight text-text-3">{tipField(t, "domain", domain, "what", domainTip.what)}</p>
                {atMax ? (
                  <ActionButton
                    full
                    size="md"
                    icon="gear"
                    label={t("cradle.domainMax", { cap: MAX_DOMAIN_LEVEL })}
                    locked
                    reason={t("cradle.domainMaxReason")}
                    onClick={() => onDeploy(domain)}
                  />
                ) : drivingHere ? (
                  <ActionButton
                    full
                    size="md"
                    icon="gear"
                    label={t("cradle.advanceDriving", { slot: slotLabel(t, def) })}
                    locked
                    reason={t("cradle.advanceDrivingSub", { time: fmtDuration(t, drivingLeftMs) })}
                  />
                ) : drivingOther ? (
                  <ActionButton
                    full
                    size="md"
                    icon="gear"
                    label={t("cradle.slotDeploy", { n: level + 1 })}
                    sub={t("cradle.advanceSub", {
                      embers: cost.embers.toLocaleString(),
                      insight: cost.insight.toLocaleString(),
                    })}
                    locked
                    reason={`${t("cradle.advanceDriving", { slot: slotLabel(t, CRADLE_SLOT_BY_ID[drivingOther.domain]) })} — ${t("cradle.advanceDrivingSub", { time: fmtDuration(t, drivingLeftMs) })}`}
                  />
                ) : (
                <ActionButton
                  full
                  size="md"
                  icon="gear"
                  label={t("cradle.slotDeploy", { n: level + 1 })}
                  sub={t("cradle.advanceSub", {
                    embers: cost.embers.toLocaleString(),
                    insight: cost.insight.toLocaleString(),
                  })}
                  locked={!affordable}
                  reason={
                    shortfall
                      ? t("cradle.advanceShortLead", { detail: shortfall })
                      : t("cradle.slotDeployLocked", {
                          embers: cost.embers.toLocaleString(),
                          insight: cost.insight.toLocaleString(),
                        })
                  }
                  onClick={() => onDeploy(domain)}
                />
                )}
              </>
            );
          })()
        )}
      </div>
    </Sheet>
  );
}
