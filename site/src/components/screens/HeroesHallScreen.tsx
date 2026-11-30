// HeroesHallScreen — the Heroes & Leaders Hall (owner 2026-10-12).
//
// One module, one page: the spot that shows the colony's heroes and leaders —
// their attributes, their tiers, and how they level with experience. The Hall
// DISPLAYS the systems that own the numbers (heroes-data / hero-xp /
// leader-xp / war playbook, joined by game/heroes-hall.ts); it invents no
// figure of its own, and it sells nothing — heroes are earned by deeds or an
// Oracle's vouch, leaders grow on what they survive, and the unwon stand in
// this Hall as silhouettes with the deed that wins them written underneath.
// The one store thread that reaches in here (owner 2026-10-22): EXPERIENCE
// PACKS bought in the Ledger are APPLIED from an earned hero's card — the
// Hall is where heroes are managed — with the Ledger line read before the
// confirming tap. Nothing is bought on this page; the strip only walks the
// player to the Ledger for more packs.
//
// APPOINTING (owner 2026-10-23): the Hall also POSTS heroes — the wizard
// rule, the control where the player is standing. Each earned hero's card
// reads their current post and carries an Appoint control that writes
// through the ONE escort assignment (game/escort.ts) the Loadout desk
// writes: same registry, second door. One hero, one post; appointing
// elsewhere moves them; the desk and the Hall read the same truth.
//
// CLAIMING (owner 2026-10-23): the Hall is also where a completed deed's
// champion is NAMED. claimHeroFn/claimHeroVouchFn existed server-side with
// no client caller — a multi-hero deed completed and the earn walk
// dead-ended here. Now a completed, unclaimed deed raises a claim strip
// at the head of the heroes section and a Claim button on each pool
// hero's locked card, and an Oracle-vouch-eligible hero carries the
// vouch claim on his card. All reads come from the ledger itself
// (hero-earn), all writes go through the two server fns.
//
// Skin: the CradleSkin template (race skin behind, content above), at a
// lower opacity than the Cradle home — this is a roster/inspection page and
// the text has to stay readable on a phone.
//
// Card frames (owner, Oct 20 2026): every character's box carries a hard
// light frame, a drop shadow, and the race-accent edge (the Panel accent
// prop) — over the skin, the faint `line` border washed out and one hero
// bled into the next while reading. A card must read as one character's
// ground, start to finish, and nothing else's.
import { useState, type ReactNode } from "react";
import { Panel } from "../ui/Panel";
import { Icon } from "../icons";
import CradleSkin from "../CradleSkin";
import { useT } from "../i18n/I18n";
import { Bdi } from "../ui/Bdi";
import { engineHelpers } from "../../game/client-utils";
import { getRace, raceText } from "../../game/races";
import { SPECIALTY_LABEL } from "../../game/research";
import { DEED_BY_ID, DEED_CATALOG, HERO_BY_ID, deedText, heroText, skillText } from "../../game/heroes-data";
import { heroPortraitSrc } from "../../game/hero-art";
import { deedClaimed, deedCompleted, heroVouchStatus } from "../../game/hero-earn";
import { ORACLE_BY_ID, type OracleId } from "../../game/oracles";
import { KILL_RANKS_CONFIG } from "../../game/kill-ranks";
import {
  ESCORT_FIELDS,
  assignedEscortId,
  escortCandidates,
  fieldOfHero,
  type EscortFieldId,
} from "../../game/escort";
import {
  placementFieldLabel,
  recommendedFieldsFor,
  type HeroPlacement,
} from "../../game/hero-placement";
import {
  HERO_SPECIALIZATION_BY_ID,
  canChooseHeroSpec,
  heroLevel,
  heroXpForLevel,
  specText,
  type HeroUnit,
} from "../../game/hero-xp";
import type { HeroAttributes } from "../../game/heroes-data";
import { SPECIALIZATION_BY_ID, SPECIALIZATION_MILESTONE, MAX_LEVEL } from "../../game/leader-xp";
import {
  buildHeroRoster,
  deedTierLadder,
  levelLadder,
  HERO_XP_SOURCE_ROWS,
  LEADER_XP_SOURCE_ROWS,
  HALL_DAILY_XP_CAP,
  type HeroHallEntry,
} from "../../game/heroes-hall";
import { XP_PACKS, HERO_XP_ROAD_TOTAL } from "../../game/store-offers";
import type { GameState, Leader } from "../../game/types";
import type { PrologueFate } from "../../game/prologue/prologue-state";
import type { T } from "../../game/i18n/types";

const HERO_ATTRS = ["power", "guard", "craft", "presence"] as const;
const LEADER_ATTRS = ["research", "economy", "combat", "engineering"] as const;

function XpBar({ pct, accent }: { pct: number; accent?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surf-3" role="presentation">
      <div
        className="h-full rounded-full bg-ember"
        style={{ width: `${Math.max(0, Math.min(100, pct))}%`, ...(accent ? { background: accent } : {}) }}
      />
    </div>
  );
}

function SectionTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="space-y-0.5">
      <h3 className="text-[15px] font-semibold text-text-1">{children}</h3>
      {sub ? <p className="text-[11px] leading-snug text-text-3">{sub}</p> : null}
    </div>
  );
}

// ---- Leaders ---------------------------------------------------------------
function LeaderCard({ leader, t, accent }: { leader: Leader; t: T; accent?: string }) {
  const level = engineHelpers.leaderLevel(leader);
  const toNext = engineHelpers.xpToNext(leader);
  const spec = leader.specialization ? SPECIALIZATION_BY_ID[leader.specialization] : null;
  return (
    <Panel
      variant="raised"
      accent={accent}
      className="space-y-2 p-3"
      style={{ borderColor: "rgba(255,255,255,0.32)", boxShadow: "0 10px 24px rgba(0,0,0,0.55)" }}
      testid={`hall-leader-${leader.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-text-1">{leader.name}</p>
          <p className="text-[11px] text-text-3">{leader.title ?? SPECIALTY_LABEL[leader.specialty]}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="chip border border-line text-text-2">{t("hall.level", { n: level })}</span>
          <span className="text-[10px] uppercase tracking-wide text-text-3">{t(`hall.status.${leader.status}`, leader.status)}</span>
        </div>
      </div>
      <XpBar pct={engineHelpers.xpProgress(leader) * 100} accent={accent} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-text-3">
        <span>{toNext === null ? t("hall.xpMaxed") : t("hall.xpToNext", { n: toNext, level: level + 1 })}</span>
        <span>{t("hall.todayXp", { x: engineHelpers.todayXp(leader), cap: HALL_DAILY_XP_CAP })}</span>
        {(leader.unspentPoints ?? 0) > 0 ? (
          <span className="text-ember-soft">{t("hall.unspentPoints", { n: leader.unspentPoints })}</span>
        ) : null}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {LEADER_ATTRS.map((attr) => (
          <div key={attr} className="rounded-lg border border-line bg-surf-3/60 px-1.5 py-1 text-center">
            <div className="text-[12px] font-semibold text-text-1">
              <Bdi dir="ltr" className="num">{leader.attributes[attr]}</Bdi>
            </div>
            <div className="truncate text-[9px] uppercase tracking-wide text-text-3">{t(`rviews.attrLabel.${attr}`, attr)}</div>
          </div>
        ))}
      </div>
      {spec ? (
        <p className="text-[11px] text-text-2">
          {spec.icon} <b>{specText(t, spec.id, "mandate", spec.mandate)}</b>
        </p>
      ) : (
        <p className="text-[11px] text-text-3">
          {level >= SPECIALIZATION_MILESTONE
            ? t("hall.specPending", { n: SPECIALIZATION_MILESTONE })
            : t("hall.specAtLevel", { n: SPECIALIZATION_MILESTONE })}
        </p>
      )}
    </Panel>
  );
}

// ---- Heroes ----------------------------------------------------------------
function HeroAttrs({ attrs, t, base }: { attrs: HeroAttributes; t: T; base?: boolean }) {
  return (
    <div className="space-y-1">
      <p className="text-[10px] uppercase tracking-wide text-text-3">{base ? t("hall.startAttrs") : t("hall.attrs")}</p>
      <div className="grid grid-cols-4 gap-1.5">
        {HERO_ATTRS.map((attr) => (
          <div key={attr} className="rounded-lg border border-line bg-surf-3/60 px-1.5 py-1 text-center">
            <div className="text-[12px] font-semibold text-text-1">
              <Bdi dir="ltr" className="num">{attrs[attr] ?? 0}</Bdi>
            </div>
            <div className="truncate text-[9px] uppercase tracking-wide text-text-3">{t(`hall.attr.${attr}`, attr)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function HeroSkills({ entry, t }: { entry: HeroHallEntry; t: T }) {
  const { def } = entry;
  if (def.skills.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-[10px] uppercase tracking-wide text-text-3">{t("hall.skills")}</p>
      {def.skills.map((skill) => (
        <p key={skill.id} className="text-[11px] leading-snug text-text-2">
          <b className="text-text-1">{skillText(t, skill, "name", skill.name)}</b>
          {" — "}
          {skillText(t, skill, "effect", skill.effect)}
        </p>
      ))}
    </div>
  );
}

// ---- Recommended fields (owner 2026-10-24) ---------------------------------
// The placement matrix (game/hero-placement.ts) on the hero's own box:
// every field the hero ranks in, with the rank AND the field's depth —
// "Exploration · #2 of 5" — so a player measures the hero against the
// whole ladder without leaving the card. Best first. DISPLAY ONLY:
// nothing here appoints, pre-selects, or defaults anything. A hero with
// no ranks in the matrix shows no block at all — no empty box.
export function RecommendedFieldsList({ recs, t }: { recs: readonly HeroPlacement[]; t: T }) {
  if (recs.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-[10px] uppercase tracking-wide text-text-3">{t("hall.recFields")}</p>
      {recs.map((r) => (
        <p key={r.field} className="text-[11px] leading-snug text-text-2">
          <b className="text-text-1">{placementFieldLabel(t, r.field)}</b>
          {" · "}
          {t("hall.recRank", { rank: r.rank, depth: r.depth })}
        </p>
      ))}
    </div>
  );
}

function HeroRecommendedFields({ heroId, t }: { heroId: string; t: T }) {
  const recs = recommendedFieldsFor(heroId);
  if (recs.length === 0) return null;
  return (
    <div data-testid={`hall-recfields-${heroId}`}>
      <RecommendedFieldsList recs={recs} t={t} />
    </div>
  );
}

/** The hero's painted face (portraits wave, Oct 28 2026 — game/hero-art
 *  is the one resolver). A hero with no portrait renders no img at all:
 *  no borrowed faces, no placeholder box. */
function HeroPortrait({ heroId }: { heroId: string }) {
  const src = heroPortraitSrc(heroId);
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      loading="lazy"
      data-testid={`hall-portrait-${heroId}`}
      className="h-16 w-[43px] shrink-0 rounded-md border border-line object-cover"
    />
  );
}

function EarnedHeroCard({ entry, fate, t, accent, footer, post }: { entry: HeroHallEntry; fate: PrologueFate | null; t: T; accent?: string; footer?: ReactNode; post?: EscortFieldId | null }) {
  const { def } = entry;
  const unit = entry.unit as HeroUnit;
  const level = heroLevel(unit);
  const atCap = level >= MAX_LEVEL;
  const curFloor = heroXpForLevel(level);
  const nextFloor = heroXpForLevel(level + 1);
  const pct = atCap || nextFloor <= curFloor ? 100 : ((unit.xp - curFloor) / (nextFloor - curFloor)) * 100;
  const earnedDeed = DEED_BY_ID[unit.earnedBy];
  const spec = unit.specialization ? HERO_SPECIALIZATION_BY_ID[unit.specialization] : null;
  return (
    <Panel
      variant="raised"
      accent={accent}
      className="space-y-2 p-3"
      style={{ borderColor: "rgba(255,255,255,0.32)", boxShadow: "0 10px 24px rgba(0,0,0,0.55)" }}
      testid={`hall-hero-${def.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <HeroPortrait heroId={def.id} />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-text-1">{heroText(t, def, "name", def.name)}</p>
            <p className="text-[11px] italic leading-snug text-text-3">{heroText(t, def, "identity", def.identity)}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="chip border border-line text-text-2">{t("hall.level", { n: level })}</span>
          <span className="text-[10px] uppercase tracking-wide text-text-3">
            {t(`hall.role.${def.role}`, def.role)} · {t(`hall.tier.${entry.tier}`, entry.tier)}
          </span>
        </div>
      </div>
      <p className="text-[11px] text-text-2" data-testid={`hall-post-${def.id}`}>
        {post ? (
          <span className="font-medium text-text-1">{t("escort.ofField", { field: t(`escort.field.${post}`) })}</span>
        ) : (
          <span className="text-text-3">{t("hall.appoint.unposted", "Unposted")}</span>
        )}
      </p>
      <XpBar pct={pct} accent={accent} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-text-3">
        <span>{atCap ? t("hall.xpMaxed") : t("hall.xpToNext", { n: nextFloor - unit.xp, level: level + 1 })}</span>
        {(unit.unspentPoints ?? 0) > 0 ? (
          <span className="text-ember-soft">{t("hall.unspentPoints", { n: unit.unspentPoints })}</span>
        ) : null}
        {/* NOW → NEXT: what the next level grants, stated up front. */}
        {!atCap ? (
          <span data-testid={`hall-next-${def.id}`}>
            {level + 1 >= SPECIALIZATION_MILESTONE && !unit.specialization
              ? t("nownext.heroNextSpec", "Level {n} grants: +1 attribute point · the specialization choice opens", { n: level + 1 })
              : t("nownext.heroNext", "Level {n} grants: +1 attribute point", { n: level + 1 })}
          </span>
        ) : null}
      </div>
      <HeroAttrs attrs={unit.attributes} t={t} />
      <p className="text-[11px] text-text-2" data-testid={`hall-killranks-${def.id}`}>
        ⚔ {t("hall.killRanks", { n: entry.killRanks, pct: entry.killRankBonusPct })}
      </p>
      {/* Kill ranks have NO cap (owner-ruled) — the next rank's worth
          is stated, and the absence of a top is stated with it. */}
      <p className="text-[11px] text-text-3" data-testid={`hall-killrank-next-${def.id}`}>
        {t("nownext.killRankNext", "Next rank: +{pct}% to all attributes · ranks have no cap", { pct: entry.killRankBonusPct + KILL_RANKS_CONFIG.bonusPerRank * 100 })}
      </p>
      <HeroSkills entry={entry} t={t} />
      <HeroRecommendedFields heroId={def.id} t={t} />
      {spec ? (
        <p className="text-[11px] text-text-2">
          {spec.icon} <b>{specText(t, spec.id, "mandate", spec.mandate)}</b>
        </p>
      ) : canChooseHeroSpec(unit) ? (
        <p className="text-[11px] text-text-3">{t("hall.specPending", { n: SPECIALIZATION_MILESTONE })}</p>
      ) : null}
      {earnedDeed ? (
        <p className="text-[11px] text-text-3">{t("hall.earnedBy", { deed: deedText(t, earnedDeed, "name", earnedDeed.name) })}</p>
      ) : null}
      {fate ? (
        <p className="border-t border-line pt-1.5 text-[11px] italic text-amber-200/80">
          {fate === "fallen" ? t("hall.fate.fallen") : t("hall.fate.unfound")}
        </p>
      ) : null}
      {footer}
    </Panel>
  );
}

function LockedHeroCard({ entry, t, accent, footer }: { entry: HeroHallEntry; t: T; accent?: string; footer?: ReactNode }) {
  const { def, paths } = entry;
  return (
    <Panel
      variant="inset"
      accent={accent}
      className="space-y-2 p-3 opacity-80"
      style={{ borderColor: "rgba(255,255,255,0.24)", boxShadow: "0 10px 24px rgba(0,0,0,0.5)" }}
      testid={`hall-hero-locked-${def.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <HeroPortrait heroId={def.id} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-text-2">
              <Icon name="lock" size={12} className="shrink-0 text-text-3" aria-hidden="true" />
              {heroText(t, def, "name", def.name)}
            </p>
            <p className="text-[11px] italic leading-snug text-text-3">{heroText(t, def, "identity", def.identity)}</p>
          </div>
        </div>
        <span className="shrink-0 text-[10px] uppercase tracking-wide text-text-3">
          {t(`hall.role.${def.role}`, def.role)} · {t(`hall.tier.${entry.tier}`, entry.tier)}
        </span>
      </div>
      <HeroAttrs attrs={def.baseAttributes} t={t} base />
      <HeroSkills entry={entry} t={t} />
      <HeroRecommendedFields heroId={def.id} t={t} />
      <div className="space-y-1 border-t border-line pt-1.5">
        <p className="text-[10px] uppercase tracking-wide text-text-3">{t("hall.deedPath")}</p>
        {paths.deeds.map((deed, i) => (
          <p key={deed.id} className="text-[11px] leading-snug text-text-2">
            <b className="text-text-1">
              {i === 0
                ? deedText(t, deed, "name", deed.name)
                : t("hall.alsoVia", { deed: deedText(t, deed, "name", deed.name) })}
            </b>
            {": "}
            {deedText(t, deed, "condition", deed.condition)}
          </p>
        ))}
        <p className="text-[11px] leading-snug text-text-3">{t("hall.vouchPath")}</p>
      </div>
      {footer}
    </Panel>
  );
}

// ---- Appointing (owner 2026-10-23) ------------------------------------------
// The Hall's own door on the ONE escort assignment: the Appoint button is
// always on the card (never a dead button — a hero who cannot be posted
// gets the one-line reason on tap), and the picker names each field with
// the hero who holds it now, so a replacement is never a surprise.
function AppointBlock({
  heroId,
  heroName,
  holders,
  nameOf,
  open,
  note,
  busy,
  t,
  onAppointTap,
  onPickField,
}: {
  heroId: string;
  heroName: string;
  /** field → the hero id holding it now, read live from the registry. */
  holders: Partial<Record<EscortFieldId, string | null>>;
  nameOf: (id: string) => string;
  open: boolean;
  note: string | null;
  busy?: boolean;
  t: T;
  onAppointTap: () => void;
  onPickField: (field: EscortFieldId) => void;
}) {
  return (
    <div className="space-y-2 border-t border-line pt-2">
      <button
        type="button"
        data-testid={`hall-appoint-${heroId}`}
        disabled={busy}
        aria-disabled={busy}
        aria-expanded={open}
        onClick={onAppointTap}
        className="btn-std flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 text-xs font-semibold text-text-1 disabled:opacity-70"
      >
        <Icon name="march" size={14} className="shrink-0 text-ember-soft" />
        {t("hall.appoint", "Appoint")}
      </button>
      {note ? (
        <p className="text-[11px] leading-snug text-text-3" data-testid={`hall-appoint-note-${heroId}`}>
          {note}
        </p>
      ) : null}
      {open ? (
        <div className="space-y-1.5" data-testid={`hall-appoint-picker-${heroId}`}>
          <p className="text-[11px] text-text-3">{t("hall.appoint.pick", { hero: heroName })}</p>
          {ESCORT_FIELDS.map((field) => {
            const holderId = holders[field] ?? null;
            const mine = holderId === heroId;
            return (
              <button
                key={field}
                type="button"
                data-testid={`hall-appoint-field-${heroId}-${field}`}
                disabled={busy}
                aria-disabled={busy}
                onClick={() => onPickField(field)}
                className="btn-std flex w-full items-center justify-between gap-2 rounded-md border border-line bg-surf-3/60 text-left disabled:opacity-70"
              >
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold capitalize text-text-1">
                    {t(`escort.field.${field}`)}
                  </span>
                  <span className="block truncate text-[11px] text-text-3">
                    {holderId ? t("hall.appoint.heldBy", { name: nameOf(holderId) }) : t("escort.unassigned")}
                  </span>
                </span>
                {mine ? (
                  <span className="chip shrink-0 border border-line text-text-2">{t("hall.appoint.current")}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

// ---- Claiming (owner 2026-10-23) --------------------------------------------
// One 44px claim control, shared by the claim strip and the locked cards:
// the deed claim and the Oracle-vouch claim wear the same shape, and the
// busy state follows the XP-pack/Appoint house pattern (disabled while
// its own claim is in flight, never a dead control otherwise).
function ClaimButton({ testid, busy, label, onTap }: {
  testid: string;
  busy?: boolean;
  label: string;
  onTap: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={testid}
      disabled={busy}
      aria-disabled={busy}
      onClick={onTap}
      className="btn-std flex w-full items-center justify-center gap-1.5 rounded-md border border-amber-300/40 bg-amber-400/15 text-xs font-semibold text-amber-100 hover:bg-amber-400/25 disabled:opacity-70"
    >
      <Icon name="scroll" size={14} className="shrink-0 text-ember-soft" />
      {label}
    </button>
  );
}

// ---- The screen --------------------------------------------------------------
export default function HeroesHallScreen({
  state,
  onApplyXpPack,
  onOpenStore,
  xpBusyKey,
  onAssignField,
  assignBusy,
  onClaimHero,
  onClaimVouch,
  claimBusyKey,
}: {
  state: GameState;
  now: number;
  /** Apply one held Experience Pack to one hero in the LIVE earned roster
   *  (owner 2026-10-22). Absent = the Hall renders read-only, as before. */
  onApplyXpPack?: (packId: string, heroId: string) => void;
  /** The Go path to the Ledger, where packs are bought. */
  onOpenStore?: () => void;
  /** `${packId}:${heroId}` while an application is in flight. */
  xpBusyKey?: string | null;
  /** Post one hero to one field through the ONE escort assignment — the
   *  same write the Loadout desk makes (owner 2026-10-23). Absent = the
   *  Hall shows posts but appoints nobody. */
  onAssignField?: (field: EscortFieldId, heroId: string | null) => void;
  /** An assignment (or another act) is in flight. */
  assignBusy?: boolean;
  /** Name the champion of a completed, unclaimed deed (owner 2026-10-23)
   *  — the Hall's door on hero-earn's claimHeroFromDeed. Absent = deeds
   *  show their paths but no claim is offered. */
  onClaimHero?: (deedId: string, heroId: string) => void;
  /** Claim a hero by their race Oracle's vouch (hero-earn's
   *  claimHeroVouch). Absent = the vouch path shows as words only. */
  onClaimVouch?: (heroId: string) => void;
  /** `${deedId}:${heroId}` or `vouch:${heroId}` while a claim flies. */
  claimBusyKey?: string | null;
}) {
  const t = useT();
  const [armedPackKey, setArmedPackKey] = useState<string | null>(null);
  const [packGateKey, setPackGateKey] = useState<string | null>(null);
  const [appointOpenFor, setAppointOpenFor] = useState<string | null>(null);
  const [appointNote, setAppointNote] = useState<{ heroId: string; text: string } | null>(null);
  const packsHeld = state.storeOffers?.xpPacks ?? {};
  const liveHeroIds = new Set((state.earnedHeroes ?? []).map((h) => h.id));
  const race = state.race ? getRace(state.race) : null;
  const accent = race?.accent;
  const leaders = state.leaders ?? [];
  const prologueHeroes = state.prologue?.heroes ?? [];
  const fateById = new Map(prologueHeroes.map((h) => [h.id, h.fate]));
  // The Hall lights up for BOTH hero records: the prologue's sealed height
  // squad and the heroes earned in live play (hero-earn.ts grants them into
  // state.earnedHeroes). buildHeroRoster's by-id Map lets the LIVE record
  // win an id collision — a hero earned back into service shows their
  // standing instance (level, XP); fate display still reads the prologue
  // map above.
  const roster = buildHeroRoster([...prologueHeroes, ...(state.earnedHeroes ?? [])]);
  const earned = roster.filter((e) => e.earned);
  const locked = roster.filter((e) => !e.earned);
  const tiers = deedTierLadder();
  const ladder = levelLadder();
  const bestLeaderLevel = leaders.reduce((m, l) => Math.max(m, engineHelpers.leaderLevel(l)), 0);

  // NAME YOUR CHAMPION (owner 2026-10-23): a deed whose pool holds more
  // than one hero completes in the ledger and waits — the colony names
  // its champion (R2: player choice, never a roll). These reads are the
  // ledger's own (hero-earn's deedCompleted/deedClaimed, legacy aliases
  // included), so a deed latched under a retired id still offers its
  // claim here. A deed whose whole pool already stands earned offers
  // nothing — there is no champion left to name from it.
  const rosterEarnedIds = new Set(roster.filter((e) => e.earned).map((e) => e.def.id));
  const claimable = onClaimHero
    ? DEED_CATALOG.filter(
        (d) => d.tier !== "vouch" && d.unlocks.length > 1 && deedCompleted(state, d.id) && !deedClaimed(state, d.id),
      )
        .map((deed) => ({
          deed,
          pool: deed.unlocks
            .map((id) => HERO_BY_ID[id])
            .filter((h): h is NonNullable<typeof h> => !!h && !rosterEarnedIds.has(h.id)),
        }))
        .filter((c) => c.pool.length > 0)
    : [];

  // APPOINTING (owner 2026-10-23): the registry read the desk reads — the
  // escort pool (earned, standing heroes), each field's current holder,
  // and the name a holder answers to. All reads, no second registry.
  const candidates = escortCandidates(state);
  const candidateIds = new Set(candidates.map((c) => c.id));
  const candidateName = new Map(candidates.map((c) => [c.id, c.name]));
  const nameOf = (id: string): string => candidateName.get(id) ?? HERO_BY_ID[id]?.name ?? id;
  const holders: Partial<Record<EscortFieldId, string | null>> = {};
  for (const f of ESCORT_FIELDS) holders[f] = assignedEscortId(state, f);

  const handleAppointTap = (heroId: string) => {
    if (assignBusy) return;
    if (!candidateIds.has(heroId)) {
      // The one gate the Hall can meet: a hero outside the escort pool
      // (the fallen above all) holds no post. The button stays, the tap
      // explains — one line, never a dead control.
      setAppointNote({ heroId, text: t("hall.appoint.gateFallen") });
      setAppointOpenFor(null);
      return;
    }
    setAppointNote(null);
    setAppointOpenFor((cur) => (cur === heroId ? null : heroId));
  };
  const handlePickField = (heroId: string, heroName: string, field: EscortFieldId) => {
    if (assignBusy) return;
    if (assignedEscortId(state, field) === heroId) {
      setAppointNote({ heroId, text: t("hall.appoint.already", { hero: heroName }) });
      return;
    }
    // The desk's own semantics, unchanged: assignFieldHero moves the
    // hero (clearing any old post) and seats them over any holder.
    setAppointNote(null);
    setAppointOpenFor(null);
    onAssignField?.(field, heroId);
  };

  return (
    <CradleSkin raceId={state.race} opacity={0.55}>
      <main className="mx-auto w-full max-w-6xl space-y-3 px-3 py-3 sm:px-4" data-testid="heroes-hall">
        <header className="space-y-1 pt-1">
          <h2 className="text-lg font-bold text-text-1">{t("hall.title", "Heroes & Leaders")}</h2>
          <p className="text-[12px] text-text-2">{t("hall.sub")}</p>
          <p className="text-[11px] leading-snug text-text-3">{t("hall.doctrine")}</p>
        </header>

        {/* ---- Leaders ---------------------------------------------------- */}
        <section className="space-y-2" aria-label={t("hall.leadersTitle")}>
          <SectionTitle>{t("hall.leadersTitle")}</SectionTitle>
          {leaders.length === 0 ? (
            <Panel variant="inset" className="p-3">
              <p className="text-[12px] text-text-3">{t("hall.leadersEmpty")}</p>
            </Panel>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {leaders.map((l) => (
                <LeaderCard key={l.id} leader={l} t={t} accent={accent} />
              ))}
            </div>
          )}
        </section>

        {/* ---- Heroes ------------------------------------------------------ */}
        <section className="space-y-2" aria-label={t("hall.heroesTitle")}>
          {/* The wave note names the PLAYER's own race (owner 2026-11-13:
              it read "the Watchers' roster" on every world) — the race
              name rides the existing cfg.races.<id>.name keys. */}
          <SectionTitle sub={t("hall.waveNote", { race: race ? raceText(t, race, "name", race.name) : "" })}>
            {t("hall.heroesTitle")}
          </SectionTitle>
          {claimable.length > 0 ? (
            <div className="space-y-2" data-testid="hall-claim-strip">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-200">
                {t("hall.claim.heading", "Name your champion")}
              </p>
              <p className="text-[11px] text-text-3">
                {t("hall.claim.sub", "A deed stands complete and its champion unnamed. The choice is yours — never a roll.")}
              </p>
              {claimable.map(({ deed, pool }) => (
                <Panel key={deed.id} variant="raised" className="space-y-2 p-3" testid={`hall-claim-deed-${deed.id}`}>
                  <p className="text-[12px] text-text-2">
                    {t("hall.claim.deedLine", { deed: deedText(t, deed, "name", deed.name) })}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {pool.map((def) => (
                      <ClaimButton
                        key={def.id}
                        testid={`hall-claim-${deed.id}-${def.id}`}
                        busy={claimBusyKey === `${deed.id}:${def.id}`}
                        label={t("hall.claim.button", { hero: heroText(t, def, "name", def.name) })}
                        onTap={() => onClaimHero?.(deed.id, def.id)}
                      />
                    ))}
                  </div>
                </Panel>
              ))}
            </div>
          ) : null}
          {earned.length > 0 ? (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-2">{t("hall.earnedTitle")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {earned.map((e) => {
                  const unit = e.unit as HeroUnit | undefined;
                  // Experience Packs apply only to the LIVE earned roster —
                  // a prologue record is a portrait here, not a hero in
                  // service, and the server refuses it the same way.
                  const heldHere =
                    onApplyXpPack && unit && liveHeroIds.has(unit.id)
                      ? XP_PACKS.filter((p) => (packsHeld[p.id] ?? 0) > 0)
                      : [];
                  const xpFooter =
                    unit && heldHere.length > 0 ? (
                      <div className="space-y-2 border-t border-line pt-2">
                        {heldHere.map((p) => {
                          const key = `${p.id}:${unit.id}`;
                          const busy = xpBusyKey === key;
                          const maxed = unit.xp >= HERO_XP_ROAD_TOTAL;
                          return (
                            <div key={p.id} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px] text-text-3">
                                <span>{t(`store.xppack.${p.id}.name`, p.name)}</span>
                                <span>{t("store.extraction.held", "Held: {n}", { n: packsHeld[p.id] ?? 0 })}</span>
                              </div>
                              {packGateKey === key ? (
                                <p className="text-[11px] leading-snug text-text-3">
                                  {t("store.xp.maxed", "Already at the top of the road — a pack would be wasted on them.")}
                                </p>
                              ) : null}
                              <button
                                type="button"
                                data-testid={`hall-xppack-apply-${p.id}-${unit.id}`}
                                disabled={busy}
                                aria-disabled={busy}
                                onClick={() => {
                                  if (busy) return;
                                  if (maxed) {
                                    setPackGateKey(key);
                                    setArmedPackKey(null);
                                    return;
                                  }
                                  if (armedPackKey === key) {
                                    setArmedPackKey(null);
                                    onApplyXpPack?.(p.id, unit.id);
                                  } else {
                                    setArmedPackKey(key);
                                    setPackGateKey(null);
                                  }
                                }}
                                className="btn-std flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 text-xs font-semibold text-text-1 disabled:opacity-70"
                              >
                                <Icon name="scroll" size={14} className="shrink-0 text-ember-soft" />
                                {busy
                                  ? t("store.buying", "Buying…")
                                  : armedPackKey === key
                                    ? t("hall.xp.confirm", "Tap again to confirm — {hero} gains {xp}", {
                                        hero: heroText(t, e.def, "name", e.def.name),
                                        xp: p.xp,
                                      })
                                    : t("hall.xp.applyBtn", "Apply {pack} (+{xp})", {
                                        pack: t(`store.xppack.${p.id}.name`, p.name),
                                        xp: p.xp,
                                      })}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : undefined;
                  const displayName = unit
                    ? (candidateName.get(unit.id) ?? heroText(t, e.def, "name", e.def.name))
                    : "";
                  const appointNode =
                    unit && onAssignField ? (
                      <AppointBlock
                        heroId={unit.id}
                        heroName={displayName}
                        holders={holders}
                        nameOf={nameOf}
                        open={appointOpenFor === unit.id}
                        note={appointNote?.heroId === unit.id ? appointNote.text : null}
                        busy={assignBusy}
                        t={t}
                        onAppointTap={() => handleAppointTap(unit.id)}
                        onPickField={(field) => handlePickField(unit.id, displayName, field)}
                      />
                    ) : null;
                  const footer =
                    appointNode || xpFooter ? (
                      <>
                        {appointNode}
                        {xpFooter}
                      </>
                    ) : undefined;
                  return (
                    <EarnedHeroCard
                      key={e.def.id}
                      entry={e}
                      fate={fateById.get(e.def.id) ?? null}
                      t={t}
                      accent={accent}
                      footer={footer}
                      post={unit ? fieldOfHero(state, unit.id) : null}
                    />
                  );
                })}
              </div>
            </>
          ) : null}
          {locked.length > 0 ? (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-2">{t("hall.lockedTitle")}</p>
              <p className="text-[11px] text-text-3">{t("hall.lockedNote")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {locked.map((e) => {
                  // The same claim, standing on the hero's own card: every
                  // completed, unclaimed deed whose pool holds this hero
                  // offers its Claim here, and the Oracle's vouch offers
                  // its own when her favor stands deep enough (hero-earn
                  // reads it; the server re-verifies at claim time).
                  const myDeeds = claimable.filter((c) => c.deed.unlocks.includes(e.def.id));
                  const vouch =
                    onClaimVouch && (state as { oracles?: unknown }).oracles
                      ? heroVouchStatus(state, e.def)
                      : null;
                  const footer =
                    myDeeds.length > 0 || vouch?.eligible ? (
                      <div className="space-y-2 border-t border-line pt-2">
                        {myDeeds.map(({ deed }) => (
                          <ClaimButton
                            key={deed.id}
                            testid={`hall-card-claim-${deed.id}-${e.def.id}`}
                            busy={claimBusyKey === `${deed.id}:${e.def.id}`}
                            label={t("hall.claim.button", { hero: heroText(t, e.def, "name", e.def.name) })}
                            onTap={() => onClaimHero?.(deed.id, e.def.id)}
                          />
                        ))}
                        {vouch?.eligible ? (
                          <>
                            <p className="text-[11px] leading-snug text-text-3">
                              {t("hall.claim.vouchReady", {
                                oracle: ORACLE_BY_ID[vouch.oracleId as OracleId]?.name ?? vouch.oracleId,
                              })}
                            </p>
                            <ClaimButton
                              testid={`hall-vouch-${e.def.id}`}
                              busy={claimBusyKey === `vouch:${e.def.id}`}
                              label={t("hall.claim.vouchButton", "Claim by the Oracle's vouch")}
                              onTap={() => onClaimVouch?.(e.def.id)}
                            />
                          </>
                        ) : null}
                      </div>
                    ) : undefined;
                  return <LockedHeroCard key={e.def.id} entry={e} t={t} accent={accent} footer={footer} />;
                })}
              </div>
            </>
          ) : null}
        </section>

        {/* ---- Experience Packs (owner 2026-10-22): the held counts and
            the Go path to the Ledger. Application itself lives on each
            earned hero's card above — where the hero is managed. ---- */}
        {onApplyXpPack || onOpenStore ? (
          <section className="space-y-2" aria-label={t("hall.xp.heading", "Experience Packs")}>
            <SectionTitle sub={t("hall.xp.sub", "Bought seasoning, applied by your own hand. Experience from a pack is locked in — it never washes away.")}>
              {t("hall.xp.heading", "Experience Packs")}
            </SectionTitle>
            <Panel className="space-y-2 p-3" testid="hall-xp-packs">
              {XP_PACKS.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-text-2">
                    {t(`store.xppack.${p.id}.name`, p.name)}
                    <span className="text-text-3"> · +{p.xp}</span>
                  </span>
                  <span className="text-text-3">{t("store.extraction.held", "Held: {n}", { n: packsHeld[p.id] ?? 0 })}</span>
                </div>
              ))}
              {onOpenStore ? (
                <button
                  type="button"
                  data-testid="hall-xp-get"
                  onClick={onOpenStore}
                  className="btn-std flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 text-xs font-semibold text-text-1"
                >
                  <Icon name="ledger" size={14} className="shrink-0 text-ember-soft" />
                  {t("hall.xp.get", "Get packs in the Ledger")}
                </button>
              ) : null}
            </Panel>
          </section>
        ) : null}

        {/* ---- Deed tiers --------------------------------------------------- */}
        <section className="space-y-2" aria-label={t("hall.tierTitle")}>
          <SectionTitle sub={t("hall.tierSub")}>{t("hall.tierTitle")}</SectionTitle>
          <Panel className="divide-y divide-line p-0" testid="hall-deed-tiers">
            {tiers.map((row) => (
              <div key={row.tier} className="space-y-1 px-3 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[12px] font-semibold text-text-1">{t(`hall.tier.${row.tier}`, row.tier)}</p>
                  <span className="text-[10px] text-text-3">
                    {row.weeks !== null ? t("hall.tierWeeks", { n: row.weeks }) : t("hall.tierVouchWeeks")}
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-text-2">
                  {row.deeds.map((d) => deedText(t, d, "name", d.name)).join(" · ")}
                </p>
                {row.heroIds.length > 0 ? (
                  <p className="text-[11px] text-text-3">
                    {t("hall.tierHeroes", {
                      names: row.heroIds
                        .map((id) => {
                          const def = roster.find((e) => e.def.id === id)?.def;
                          return def ? heroText(t, def, "name", def.name) : id;
                        })
                        .join(", "),
                    })}
                  </p>
                ) : null}
              </div>
            ))}
          </Panel>
        </section>

        {/* ---- Level ladder -------------------------------------------------- */}
        <section className="space-y-2" aria-label={t("hall.ladderTitle")}>
          <SectionTitle sub={t("hall.ladderSub", { n: SPECIALIZATION_MILESTONE })}>{t("hall.ladderTitle")}</SectionTitle>
          <Panel className="divide-y divide-line p-0" testid="hall-level-ladder">
            {ladder.map((row) => (
              <div
                key={row.level}
                className={`space-y-0.5 px-3 py-2 ${row.level === bestLeaderLevel ? "bg-ember/5" : ""}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[12px] font-semibold text-text-1">
                    {t("hall.level", { n: row.level })}
                    {row.level === bestLeaderLevel ? (
                      <span className="ml-2 text-[10px] font-medium uppercase tracking-wide text-ember-soft">
                        {t("hall.ladderYouHere")}
                      </span>
                    ) : null}
                  </p>
                  <span className="text-[10px] text-text-3">{t("hall.ladderXp", { n: row.xpRequired })}</span>
                </div>
                {row.isMilestone ? (
                  <p className="text-[11px] leading-snug text-amber-200/90">{t("hall.ladderMilestone")}</p>
                ) : null}
                <p className="text-[11px] leading-snug text-text-3">
                  {row.newPlays.length > 0
                    ? t("hall.ladderPlays", { names: row.newPlays.map((p) => p.name).join(", ") })
                    : t("hall.ladderPlaysNone")}
                </p>
              </div>
            ))}
          </Panel>
        </section>

        {/* ---- How XP is earned ---------------------------------------------- */}
        <section className="space-y-2" aria-label={t("hall.xpTitle")}>
          <SectionTitle sub={t("hall.xpCapNote", { cap: HALL_DAILY_XP_CAP })}>{t("hall.xpTitle")}</SectionTitle>
          <div className="grid gap-2 sm:grid-cols-2">
            <Panel className="space-y-1.5 p-3" testid="hall-xp-leaders">
              <p className="text-[12px] font-semibold text-text-1">{t("hall.xpLeaderTitle")}</p>
              {LEADER_XP_SOURCE_ROWS.map((row) => (
                <div key={row.id} className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="text-text-2">{t(`hall.xpSrc.${row.id}`)}</span>
                  <b className="shrink-0 text-text-1">
                    <Bdi dir="ltr" className="num">{t("hall.xpAmount", { n: row.xp })}</Bdi>
                  </b>
                </div>
              ))}
            </Panel>
            <Panel className="space-y-1.5 p-3" testid="hall-xp-heroes">
              <p className="text-[12px] font-semibold text-text-1">{t("hall.xpHeroTitle")}</p>
              {HERO_XP_SOURCE_ROWS.map((row) => (
                <div key={row.id} className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="text-text-2">{t(`hall.xpSrc.${row.id}`)}</span>
                  <b className="shrink-0 text-text-1">
                    <Bdi dir="ltr" className="num">{t("hall.xpAmount", { n: row.xp })}</Bdi>
                  </b>
                </div>
              ))}
            </Panel>
          </div>
        </section>
      </main>
    </CradleSkin>
  );
}
