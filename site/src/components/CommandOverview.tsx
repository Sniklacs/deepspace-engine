// CommandOverview — THE COMMAND OVERVIEW (owner's order, Nov 23 2026,
// live in his own game: "I need a fucking overview in the command
// center. I need to see what the fuck's up.").
//
// One board at the top of the Cradle — the command center — answering
// "what is happening in my colony right now": OUT (teams away, where,
// back when — the countdown settles in view because the standing 4s
// state refresh resolves the run server-side and the landing lands
// below), LANDED (what returned teams brought home, yields spelled
// out from the resolver's own landing records), WORKING (every build /
// research / production timer, with idle queues standing idle in plain
// words), WAITING (the unclaimed Ember balance, with the door to the
// Trading Post where it is claimed), MOVING (raids and fights in
// flight, one line each).
//
// PRESENTATION ONLY: every figure comes from the pure derivation in
// game/command-overview.ts over the real state records — the same
// records the owning systems settle. EVERY LINE IS A DOOR: a row
// switches to the tab that owns the thing it names, or scrolls the
// Cradle page to the panel that does. Nothing is managed here; this
// is the readout the owner commands FROM. Short lines, one fact per
// line, plain numbers — read at a glance.
import { useMemo, useRef } from "react";
import type { ExpeditionLanding, GameState } from "../game/types";
import {
  commandOverview,
  type CoDoor,
  type CoMovingRow,
  type CoWorkRow,
} from "../game/command-overview";
import { engineHelpers } from "../game/client-utils";
import { isRetiredId, zoneDefFor } from "../game/living-sites";
import { expeditionAttrition } from "../game/expedition-attrition";
import CommitSuppliesButton from "./commit-supplies";
import type { CraftKind } from "../game/engine";
import { raceFamilies } from "../game/armory";
import { shipName, type ShipClass } from "../game/shipyard";
import { RACES } from "../game/races";
import { fmtDuration } from "../game/i18n/format";
import type { T } from "../game/i18n";
import { useT } from "./i18n/I18n";
import { Panel, PanelHeader } from "./ui/Panel";
import { YourCommandsPanel } from "./YourCommandsPanel";
import { sanitizeSquadBook } from "../game/war/squads";

type CoTab = "expeditions" | "lab" | "armory" | "alliance" | "world" | "battles";

/** [catalogue key, English fallback] per landing outcome. */
const OUTCOME_TEXT: Record<ExpeditionLanding["outcome"], [string, string]> = {
  clean: ["cmdov.landedClean", "Came home clean."],
  bumped: ["cmdov.landedBumped", "Came home bumped — the take was cut."],
  mauled: ["cmdov.landedMauled", "Came home mauled — the take was cut hard."],
  lost: ["cmdov.landedLost", "The team was lost out there."],
  radiation: ["cmdov.landedRadiation", "Radiation hit the team on the way home."],
  "lost-ground": ["cmdov.landedLostGround", "Came home empty — that ground is on no map anymore."],
};

/** [catalogue key, English fallback] per idle queue. */
const IDLE_TEXT = {
  research: ["cmdov.idleResearch", "The Lab stands idle — no study, no research."],
  armory: ["cmdov.idleArmory", "The Armory stands idle — nothing being built."],
  production: ["cmdov.idleProduction", "The Bench stands idle — no jobs queued."],
  ships: ["cmdov.idleShips", "The Shipyards stand idle — no ships being built."],
  tiers: ["cmdov.idleTiers", "No buildings are being raised."],
} as const;

const IDLE_DOOR: Record<keyof typeof IDLE_TEXT, CoDoor> = {
  research: { tab: "lab" },
  armory: { tab: "armory" },
  production: { tab: "armory" },
  ships: { scroll: "cradle-shipyard" },
  tiers: { scroll: "tier-card-cradle" },
};

/** The yields of one landing, one plain line each — only what the
 *  team actually brought; an empty haul says so. */
function yieldLines(t: T, l: ExpeditionLanding): string[] {
  const lines: string[] = [];
  if (l.embers > 0) lines.push(t("cmdov.yEmbers", "+{n} Embers", { n: l.embers }));
  if (l.suppliesScrap > 0) lines.push(t("cmdov.ySupplies", "+{n} Supplies (scrap)", { n: l.suppliesScrap }));
  if (l.chipset) lines.push(t("cmdov.yChipset", "+1 Chipset"));
  if (l.plasma > 0) lines.push(t("cmdov.yPlasma", "+{n} Plasma", { n: l.plasma }));
  if (l.warplate > 0) lines.push(t("cmdov.yWarplate", "+{n} Warplate", { n: l.warplate }));
  if (l.relicDust > 0) lines.push(t("cmdov.yDust", "+{n} Relic Dust", { n: l.relicDust }));
  if (l.relic) lines.push(t("cmdov.yRelic", "+1 Relic — to the Vault"));
  if (l.relicCore > 0) lines.push(t("cmdov.yRelicCore", "+{n} Relic Core", { n: l.relicCore }));
  if (l.codices > 0) lines.push(t("cmdov.yCodices", "+{n} Codices", { n: l.codices }));
  if (l.materialRace) {
    const race = RACES.find((r) => r.id === l.materialRace)?.name ?? l.materialRace;
    lines.push(t("cmdov.yMaterial", "+1 {race} material", { race }));
  }
  if (l.hazmat > 0) lines.push(t("cmdov.yHazmat", "+{n} Hazmat suits", { n: l.hazmat }));
  if (l.shots > 0) lines.push(t("cmdov.yShots", "+{n} Med shots", { n: l.shots }));
  return lines;
}

/** The Commit Supplies block inside one landed run's box (owner,
 *  Nov 24 2026: "any one of those — I want a button inside that box
 *  that… commits supplies… so you don't have to go to Exploration").
 *  The press fields the SAME run again — the landing record's own
 *  stamped target and team size — through the page's real launch
 *  verb (launchFn, handed down as onCommitSupplies): the pad's one
 *  price (expeditionBill via the eligibility mirror) and the pad's
 *  one refusal wording, so this box can never quote or refuse
 *  differently from the hangar. Since Nov 25 2026 the button is the
 *  shared CommitSuppliesButton: a short press opens the shortage
 *  pop-up (the ledger spelled there, build-then-commit beside the
 *  per-login toggle) instead of a static block on the face; spent
 *  or unmapped ground still says so on the face. Landings written
 *  before the stamp (no zoneId/scientists) carry no block at all —
 *  the record no longer remembers where the team went. */
function LandedCommit({
  state,
  landing,
  onCommitSupplies,
  onCraftExpedition,
}: {
  state: GameState;
  landing: ExpeditionLanding;
  onCommitSupplies: (zoneId: string, scientists: number) => void;
  /** The shared commit flow's BUILD step — the page's craft verb. */
  onCraftExpedition?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
}) {
  const t = useT();
  const lockRef = useRef(0);
  if (!landing.zoneId || !landing.scientists) return null;
  const zoneId = landing.zoneId;
  const scientists = landing.scientists;
  const blockLine = "mt-1.5 text-[12px] leading-snug text-amber-200";
  if (isRetiredId(state.siteEcology, zoneId)) {
    return (
      <p className={blockLine} data-testid={`co-commit-block-${landing.id}`}>
        {t("cmdov.groundRetired", "{zone} is spent — that ground has retired. New ground has risen on its slot.", {
          zone: landing.zoneName || landing.label,
        })}
      </p>
    );
  }
  const zone = zoneDefFor(state.siteEcology, zoneId);
  if (!zone) {
    return (
      <p className={blockLine} data-testid={`co-commit-block-${landing.id}`}>
        {t("cmdov.groundGone", "That ground is on no current map — it can't be committed to again.")}
      </p>
    );
  }
  const elig = engineHelpers.eligibility(state, zone);
  // Click Law: a hammering hand cannot stack a second commit — the
  // same 1.2s lock the launch pad keeps, over the page act() busy
  // guard, now wrapped around the shared flow's launch verb.
  const launchLocked = (z: string, s: number) => {
    const nowMs = Date.now();
    if (nowMs - lockRef.current < 1200) return;
    lockRef.current = nowMs;
    onCommitSupplies(z, s);
  };
  // COMMIT SUPPLIES IN EVERY BOX (owner, Nov 25 2026): the landed box
  // carries the SAME button and the SAME flow as every other site box
  // (One-Design) — eligible → the run fields again (deep ground
  // detours through the RiskModal inside the button); short → the
  // shortage pop-up with its ledger and build-then-commit, replacing
  // the old static NEED/HAVE/SHORT block that could only stare.
  return (
    <CommitSuppliesButton
      state={state}
      zone={zone}
      scientists={scientists}
      handlers={{ onLaunch: launchLocked, onCraft: onCraftExpedition }}
      label={t("cmdov.commitSupplies", "COMMIT {n} SUPPLIES", { n: elig.bill.totalSupplies.toLocaleString() })}
      testId={`co-commit-${landing.id}`}
      className="mt-1.5 min-h-[44px] rounded-lg bg-ember px-3 py-2 text-[13px] font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
    />
  );
}

export default function CommandOverview({
  state,
  now,
  onNavigate,
  onOpenTradingPost,
  onCommitSupplies,
  onCraftExpedition,
}: {
  state: GameState;
  now: number;
  onNavigate: (tab: CoTab) => void;
  onOpenTradingPost: () => void;
  /** The page's real launch verb (launchFn through act()) — a
   *  landed box's Commit Supplies press fields that run again.
   *  Unwired = the boxes carry no commit block. */
  onCommitSupplies?: (zoneId: string, scientists: number) => void;
  /** The shared commit flow's BUILD step (craftFn through act()) —
   *  a landed box's shortage pop-up builds at the bench in place. */
  onCraftExpedition?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
}) {
  const t = useT();
  const d = useMemo(() => commandOverview(state, now), [state, now]);
  const families = useMemo(() => raceFamilies(state.race ?? "watchers"), [state.race]);

  const go = (door: CoDoor) => {
    if ("scroll" in door) {
      const el =
        document.getElementById(door.scroll) ??
        document.querySelector(`[data-testid="${door.scroll}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (door.tab === "market") {
      onOpenTradingPost();
    } else {
      onNavigate(door.tab);
    }
  };

  const workLabel = (w: CoWorkRow): string => {
    switch (w.kind) {
      case "study":
        return w.studyKind === "chipset"
          ? t("cmdov.workStudyChipset", "Studying a Chipset")
          : t("cmdov.workStudyEmber", "Studying Embers");
      case "research": {
        // techName throws on an id no family knows (a retired tech on
        // an old save) — the board names the id plainly instead of
        // taking the whole Cradle page down with it.
        let tech = w.techId ?? "";
        try {
          tech = engineHelpers.techName(tech);
        } catch {
          /* the raw id stands */
        }
        return t("cmdov.workResearch", "Research: {tech}", { tech });
      }
      case "armory": {
        const fam = families.find((f) => f.id === w.familyId);
        return t("cmdov.workArmory", "Armory: {family} — Tier {tier}", {
          family: fam?.name ?? w.familyId ?? "",
          tier: w.toTier ?? 0,
        });
      }
      case "production":
        return t("cmdov.workProduction", "Bench: {name}", { name: w.name ?? "" });
      case "ship-personal":
        return t("cmdov.workShip", "Ship: {ship}", {
          ship: shipName(w.shipRace ?? state.race ?? "watchers", (w.shipClass ?? "scout") as ShipClass),
        });
      case "ship-alliance":
        return t("cmdov.workShipAlliance", "Alliance ship: {ship}", {
          ship: shipName(w.shipRace ?? state.race ?? "watchers", (w.shipClass ?? "scout") as ShipClass),
        });
      case "tier":
        return t("cmdov.workTier", "{building} — Tier {tier}", {
          building: t(`tiers.name.${w.buildingId}`, w.buildingId ?? ""),
          tier: w.toTier ?? 0,
        });
      case "deploy":
        return t("cmdov.workDeploy", "Deploying the {domain} program", {
          domain: t(`domain.${w.domainId}.name`, w.domainId ?? ""),
        });
    }
  };

  const movingTitle = (m: CoMovingRow): string =>
    m.kind === "battle"
      ? t("cmdov.battleLine", "Fight at {name}", { name: m.name }) +
        (m.otherName ? " " + t("cmdov.battleVs", "against {name}", { name: m.otherName }) : "")
      : m.purpose === "glean"
        ? t("cmdov.gleanLine", "Gleaning run on {name}", { name: m.name })
        : t("cmdov.raidLine", "Raid on {name}", { name: m.name });

  const rowBtn =
    "block w-full rounded-lg border border-line bg-surf-3/60 px-2.5 py-2 text-left transition-colors hover:border-ember/40 hover:bg-surf-3";
  const rowTitle = "text-[13px] font-medium text-text-1";
  const rowMeta = "mt-0.5 text-[11px] text-text-3";
  const sectionTitle = "mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-2";

  return (
    <Panel testid="command-overview" variant="hero" className="mb-3">
      <PanelHeader
        title={t("cmdov.title", "Command Overview")}
        sub={t("cmdov.sub", "Everything happening in your colony, on one board.")}
      />
      {/* The glance line: the whole colony in one breath, on its own
          line — as the header's right-hand slot it truncated the
          board's own title in the Cradle's narrow column (drive
          run 6's screenshot). */}
      <p className="mt-1 text-[11px] text-text-3" data-testid="co-counts">
        {t("cmdov.counts", "{out} out · {landed} landed · {working} working · {moving} moving", {
          out: d.counts.out,
          landed: d.counts.landed,
          working: d.counts.working,
          moving: d.counts.moving,
        })}
      </p>

      {/* ---- OUT ---------------------------------------------------- */}
      <div className="mt-2" data-testid="co-out">
        <h4 className={sectionTitle}>{t("cmdov.out", "Out")}</h4>
        {d.out.length === 0 ? (
          <button type="button" className={rowBtn} onClick={() => go({ tab: "expeditions" })}>
            <span className={rowMeta}>{t("cmdov.outEmpty", "No teams out. Every team is home.")}</span>
          </button>
        ) : (
          <div className="space-y-1.5">
            {d.out.map((r) => (
              <button key={r.id} type="button" className={rowBtn} data-testid={`co-out-${r.id}`} onClick={() => go(r.door)}>
                <span className={rowTitle}>
                  {t("cmdov.outLine", "{label} — {zone}", { label: r.label, zone: r.zoneName })}
                </span>
                <span className={`block ${rowMeta}`}>
                  {t("cmdov.outMeta", "{count} scientists · back in {left}", {
                    count: r.scientists,
                    left: fmtDuration(t, Math.max(0, r.returnsAt - now)),
                  })}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ---- LANDED -------------------------------------------------- */}
      <div className="mt-3" data-testid="co-landed">
        <h4 className={sectionTitle}>{t("cmdov.landed", "Landed")}</h4>
        {d.landed.length === 0 ? (
          <p className={rowMeta}>{t("cmdov.landedEmpty", "No teams have landed yet.")}</p>
        ) : (
          <div className="space-y-1.5">
            {d.landed.map((l) => {
              const yields = yieldLines(t, l);
              const a = expeditionAttrition(l);
              return (
                <div key={l.id} className={rowBtn} data-testid={`co-landed-${l.id}`}>
                  <button type="button" className="block w-full text-left" onClick={() => go({ tab: "expeditions" })}>
                    <span className={rowTitle}>
                      {l.zoneName ? t("cmdov.outLine", "{label} — {zone}", { label: l.label, zone: l.zoneName }) : l.label}
                    </span>
                    <span className={`block ${rowMeta}`}>{t(OUTCOME_TEXT[l.outcome][0], OUTCOME_TEXT[l.outcome][1])}</span>
                    {yields.length > 0 ? (
                      yields.map((y, i) => (
                        <span key={i} className="block text-[12px] text-ember">
                          {y}
                        </span>
                      ))
                    ) : l.outcome !== "lost" && l.outcome !== "lost-ground" ? (
                      <span className={`block ${rowMeta}`}>{t("cmdov.nothingBrought", "Brought nothing home.")}</span>
                    ) : null}
                  </button>
                  {/* THE ATTRITION LINE (owner, Nov 24 2026): what the
                      run cost and the percentage, small, standing
                      over the commit decision — the same reckoning
                      the report mail carries, off the same stamped
                      record (expedition-attrition.ts). Stands even
                      when the run lost nobody: none is an answer. */}
                  <p
                    className={`mt-1 text-[11px] ${a.lost > 0 ? "text-red-300" : "text-text-3"}`}
                    data-testid={`co-attrition-${l.id}`}
                  >
                    {a.lost > 0
                      ? a.sent != null && a.pct != null
                        ? t("cmdov.attritionLost", "Attrition — {lost} of {sent} scientists lost · {pct}%", {
                            lost: a.lost,
                            sent: a.sent,
                            pct: a.pct,
                          })
                        : t("cmdov.attritionLostNoSent", "Attrition — {lost} scientists lost", { lost: a.lost })
                      : t("cmdov.attritionNone", "Attrition — none · the whole team came home")}
                  </p>
                  {onCommitSupplies && (
                    <LandedCommit state={state} landing={l} onCommitSupplies={onCommitSupplies} onCraftExpedition={onCraftExpedition} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ---- WORKING ------------------------------------------------- */}
      <div className="mt-3" data-testid="co-working">
        <h4 className={sectionTitle}>{t("cmdov.working", "Working")}</h4>
        <div className="space-y-1.5">
          {d.working.map((w) => (
            <button key={`${w.kind}-${w.id}`} type="button" className={rowBtn} data-testid={`co-work-${w.kind}-${w.id}`} onClick={() => go(w.door)}>
              <span className={rowTitle}>{workLabel(w)}</span>
              <span className={`block ${rowMeta}`}>
                {w.readyAt <= now
                  ? t("cmdov.ready", "Ready now")
                  : t("cmdov.readyIn", "ready in {left}", { left: fmtDuration(t, w.readyAt - now) })}
              </span>
            </button>
          ))}
          {d.idle.map((k) => (
            <button key={k} type="button" className={rowBtn} data-testid={`co-idle-${k}`} onClick={() => go(IDLE_DOOR[k])}>
              <span className={rowMeta}>{t(IDLE_TEXT[k][0], IDLE_TEXT[k][1])}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ---- WAITING ------------------------------------------------- */}
      <div className="mt-3" data-testid="co-waiting">
        <h4 className={sectionTitle}>{t("cmdov.waiting", "Waiting for you")}</h4>
        {d.waiting ? (
          <button type="button" className={rowBtn} data-testid="co-waiting-claim" onClick={onOpenTradingPost}>
            <span className={rowTitle}>
              {t("cmdov.waitingLine", "{embers} Embers waiting at the Trading Post", { embers: d.waiting.embers })}
            </span>
            <span className={`block ${rowMeta}`}>
              {t("cmdov.waitingCount", "{count} rewards stacked up", { count: d.waiting.count })}
              {" · "}
              {t("cmdov.waitingDoor", "Claim at the Trading Post")}
            </span>
          </button>
        ) : (
          <p className={rowMeta}>{t("cmdov.waitingEmpty", "Nothing waiting for you.")}</p>
        )}
      </div>

      {/* ---- YOUR COMMANDS --------------------------------------------
          The Command Center door to the personal command book (owner,
          Nov 30 2026): Hans named the Command Center and Formations as
          the two places a player builds his own commands. The builder
          is the ONE shared panel — Formations and the War Room carry
          it with the squad-rename door; here it mounts on the same
          standing SquadBook without that door (renaming stays where
          the token lives, and the panel says so itself). */}
      <div className="mt-3" data-testid="command-center-your-commands">
        <h4 className={sectionTitle}>{t("cmdov.yourCommands", "Your commands")}</h4>
        <YourCommandsPanel squads={sanitizeSquadBook(state.squads)} />
      </div>

      {/* ---- MOVING -------------------------------------------------- */}
      <div className="mt-3" data-testid="co-moving">
        <h4 className={sectionTitle}>{t("cmdov.moving", "Moving")}</h4>
        {d.moving.length === 0 ? (
          <p className={rowMeta}>{t("cmdov.movingEmpty", "Nothing on the move — no raids out, no fights running.")}</p>
        ) : (
          <div className="space-y-1.5">
            {d.moving.map((m) => (
              <button key={`${m.kind}-${m.id}`} type="button" className={rowBtn} data-testid={`co-move-${m.kind}-${m.id}`} onClick={() => go(m.door)}>
                <span className={rowTitle}>{movingTitle(m)}</span>
                <span className={`block ${rowMeta}`}>
                  {m.kind === "raid" ? t(`cmdov.raidPhase.${m.phase}`, m.phase) : m.phase}
                  {m.heroName ? " · " + t("cmdov.heroRides", "{hero} rides along", { hero: m.heroName }) : ""}
                  {m.etaAt != null && m.etaAt > now
                    ? " · " + t("cmdov.nextIn", "next in {left}", { left: fmtDuration(t, m.etaAt - now) })
                    : ""}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}
