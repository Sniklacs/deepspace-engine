// SQUADS PANEL — the Barracks' standing-squad editor (owner Oct 22
// 2026). The five buses are standing squads: here a commander names
// them, rebuilds their composition from the real garrison, reads how
// they're developing — and posts the BARRACKS HERO (owner revision,
// Oct 22 2026): one of his own heroes holds the Barracks, the
// military training arm, and seasons with training experience from
// the arm's work. A Dream Squad needs every member Elite AND a
// Barracks hero seasoned to the bar; the gate is shown in one line
// wherever it binds, with Go buttons to the Barracks hero and to
// Arena practice (THE BUTTON IS ALWAYS THERE).
//
// Laws held: every action is a ≥44px button; gates explain themselves
// in one line, never as dead buttons; the ledger (garrison counts,
// other squads' assignments, the hero's experience, field cap) is on
// the rows BEFORE any save; assignment spends nothing — mustering is
// the only troop purchase, priced on its own buttons.
import { useMemo, useState } from "react";
import type { GameState } from "../game/types";
import type { ManeuverVector } from "../game/war/war-types";
import {
  TROOP_TYPES,
  emptyRoster,
  label,
  rosterCount,
  type TroopRoster,
  type TroopTier,
  type TroopType,
} from "../game/war/troops";
import {
  applySquadPresetChange,
  sanitizeSquadPresetBook,
  squadPresetModuleLabel,
  type SquadPresetBook,
  type SquadPresetChange,
  type SquadPresetResult,
} from "../game/war/squad-presets";
import { partFittedOn } from "../game/modifiers";
import { eliteOrAboveCount } from "../game/war/troop-xp";
import {
  DEPLOY_CAP,
  picksPower,
  type DeploymentPick,
} from "../game/war/deploy-loadout";
import {
  SQUAD_VECTORS,
  defaultSquadName,
  dreamGateForSquad,
  dreamGateForSquadLive,
  sanitizeSquadBook,
  sanitizeSquadName,
  squadDisplayName,
  squadNameCollision,
  squadOf,
  type SquadBook,
  type StandingSquad,
} from "../game/war/squads";
import {
  BARRACKS_DREAM_XP,
  sanitizeBarracksHero,
  trainXpOf,
} from "../game/war/barracks-hero";
import { assignedEscortId, escortCandidates } from "../game/escort";

/** The Barracks view this panel reads: the holder is the ONE
 *  assignment system's "barracks" post (escort.ts — since the merge
 *  the Barracks is a field like any other); the training record is
 *  the field's own locked-in ledger (barracks-hero.ts). */
interface BarracksView {
  heroId: string | null;
  trainXp: Record<string, number>;
}
import { useT } from "./i18n/I18n";

interface SquadsPanelProps {
  state: GameState;
  now: number;
  onRenameSquad?: (vector: ManeuverVector, name: string) => void;
  onSetSquadComposition?: (vector: ManeuverVector, picks: DeploymentPick[]) => void;
  /** SQUAD PRESETS (owner Nov 26 2026): the preset book's one door —
   *  a standing squad saved WITH its module, stamped whole or not at
   *  all. Optional — without it the section still reads; its verdict
   *  names the shut door instead of posting. */
  onSquadPreset?: (change: SquadPresetChange) => void;
  onAssignBarracksHero?: (heroId: string | null) => void;
  /** The Dream gate's second Go path: leave for the Arena, where
   *  practice runs season the Barracks hero. Optional — without it
   *  the gate line stands with the Barracks Go alone. */
  onGoToArena?: () => void;
}

const TIERS: TroopTier[] = [1, 2, 3, 4];

function scrollToBarracksHero() {
  document.getElementById("squads-barracks-hero")?.scrollIntoView({ block: "start", behavior: "smooth" });
}

export default function SquadsPanel({
  state,
  onRenameSquad,
  onSetSquadComposition,
  onSquadPreset,
  onAssignBarracksHero,
  onGoToArena,
}: SquadsPanelProps) {
  const t = useT();
  const book: SquadBook = useMemo(() => sanitizeSquadBook(state.squads), [state.squads]);
  const presetBook: SquadPresetBook = useMemo(
    () => sanitizeSquadPresetBook(state.squadPresets),
    [state.squadPresets],
  );
  const barracksRecord = useMemo(() => sanitizeBarracksHero(state.barracksHero), [state.barracksHero]);
  const barracks: BarracksView = {
    heroId: assignedEscortId(state, "barracks"),
    trainXp: barracksRecord.trainXp,
  };
  const heroCandidates = useMemo(
    () => escortCandidates(state).map((c) => ({ id: c.id, name: c.name })),
    [state.prologue?.heroes, state.earnedHeroes],
  );
  const barracksHeroName = barracks.heroId
    ? (heroCandidates.find((h) => h.id === barracks.heroId)?.name ?? barracks.heroId)
    : null;
  const roster = state.troops?.home.roster ?? null;

  // Garrison counts per type×tier (the ledger every row reads).
  const owned = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of roster?.cohorts ?? []) {
      const k = `${c.type}:${c.tier}`;
      m.set(k, (m.get(k) ?? 0) + c.count);
    }
    return m;
  }, [roster]);

  // Troops other squads already ride, per type×tier.
  const assignedElsewhere = (except: ManeuverVector) => {
    const m = new Map<string, number>();
    for (const s of book.squads) {
      if (s.vector === except) continue;
      for (const p of s.picks) {
        const k = `${p.type}:${p.tier}`;
        m.set(k, (m.get(k) ?? 0) + p.count);
      }
    }
    return m;
  };

  const totalAssigned = book.squads.reduce((n, s) => n + s.picks.reduce((x, p) => x + p.count, 0), 0);
  const totalOwned = roster ? rosterCount(roster) : 0;

  return (
    <section
      className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 p-4"
      aria-label={t("squads.title", "Your Squads")}
      data-testid="squads-panel"
    >
      <h2 className="text-lg font-bold text-amber-100">{t("squads.title", "Your Squads")}</h2>
      <p className="mt-1 text-sm text-zinc-400">
        {t("squads.sub", "Five standing squads — name them, build them, make them specials. What you assign here is what deploys.")}
      </p>
      <p className="mt-2 text-xs text-zinc-500">
        {t("squads.fieldLine", "Assigned {assigned} of {total} troops · field cap {cap}", {
          assigned: totalAssigned,
          total: totalOwned,
          cap: DEPLOY_CAP,
        })}
      </p>
      <div className="mt-3 space-y-3">
        {SQUAD_VECTORS.map((vector) => (
          <SquadCard
            key={vector}
            squad={squadOf(book, vector)}
            book={book}
            roster={roster}
            state={state}
            barracksHeroName={barracksHeroName}
            owned={owned}
            elsewhere={assignedElsewhere(vector)}
            onRenameSquad={onRenameSquad}
            onSetSquadComposition={onSetSquadComposition}
            presetBook={presetBook}
            onSquadPreset={onSquadPreset}
            onGoToArena={onGoToArena}
          />
        ))}
      </div>

      <BarracksHeroSection
        barracks={barracks}
        candidates={heroCandidates}
        onAssignBarracksHero={onAssignBarracksHero}
        onGoToArena={onGoToArena}
      />
    </section>
  );
}

function SquadCard({
  squad,
  book,
  roster,
  state,
  barracksHeroName,
  owned,
  elsewhere,
  onRenameSquad,
  onSetSquadComposition,
  presetBook,
  onSquadPreset,
  onGoToArena,
}: {
  squad: StandingSquad;
  book: SquadBook;
  roster: TroopRoster | null;
  state: GameState;
  barracksHeroName: string | null;
  owned: Map<string, number>;
  elsewhere: Map<string, number>;
  onRenameSquad?: (vector: ManeuverVector, name: string) => void;
  onSetSquadComposition?: (vector: ManeuverVector, picks: DeploymentPick[]) => void;
  presetBook: SquadPresetBook;
  onSquadPreset?: (change: SquadPresetChange) => void;
  onGoToArena?: () => void;
}) {
  const t = useT();
  const [nameDraft, setNameDraft] = useState(squad.name);
  const [nameSaved, setNameSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DeploymentPick[]>(squad.picks);
  const [compSaved, setCompSaved] = useState(false);
  // Squad presets (owner Nov 26 2026): the save draft, the last
  // verdict (rendered in place with its ledger), the row being
  // renamed — the fitting window's furniture, at this panel's scale.
  const [presetName, setPresetName] = useState("");
  const [presetResult, setPresetResult] = useState<SquadPresetResult | null>(null);
  const [renamingPreset, setRenamingPreset] = useState<string | null>(null);
  const [presetRenameDraft, setPresetRenameDraft] = useState("");
  const fittedPart = partFittedOn(state, { kind: "squad", ref: squad.vector });
  const fittedModule = fittedPart
    ? { lines: [...fittedPart.lines], remnant: fittedPart.remnant === true }
    : null;

  /** The preset door (the fitting window's law): the verb is
   *  deterministic, so it is first proven against a clone of the
   *  records it touches — the verdict (and its NEED / HAVE / SHORT
   *  ledger) renders here in place, and only a passed proof posts
   *  through the host's door. */
  const doPreset = (change: SquadPresetChange): SquadPresetResult => {
    if (!onSquadPreset) {
      const r: SquadPresetResult = {
        ok: false,
        error: t("squadPresets.readOnly", "Presets can't move from this chair."),
      };
      setPresetResult(r);
      return r;
    }
    const probe = structuredClone({
      modifiers: (state as unknown as { modifiers?: unknown }).modifiers,
      squadPresets: state.squadPresets,
    }) as unknown as GameState;
    const r = applySquadPresetChange(probe, structuredClone(book), change, roster ?? emptyRoster());
    setPresetResult(r);
    if (r.ok) onSquadPreset(change);
    return r;
  };

  // The gate judges the troops this squad would ACTUALLY field —
  // resolved live against the roster's earned ranks (troop-xp.ts).
  const gate = roster
    ? dreamGateForSquadLive(book, squad.vector, state, roster)
    : dreamGateForSquad(book, squad.vector, state);
  const assignedCount = squad.picks.reduce((n, p) => n + p.count, 0);
  const cleanedDraft = sanitizeSquadName(nameDraft) ?? "";
  const collision =
    cleanedDraft && cleanedDraft.toLowerCase() !== squad.name.trim().toLowerCase()
      ? squadNameCollision(book, squad.vector, cleanedDraft)
      : null;

  const draftCount = (type: TroopType, tier: TroopTier) =>
    draft.find((p) => p.type === type && p.tier === tier)?.count ?? 0;
  const setDraftCount = (type: TroopType, tier: TroopTier, count: number) => {
    setCompSaved(false);
    setDraft((prev) => {
      const next = prev.filter((p) => !(p.type === type && p.tier === tier));
      if (count > 0) next.push({ type, tier, count });
      return next;
    });
  };
  const maxFor = (type: TroopType, tier: TroopTier) => {
    const k = `${type}:${tier}`;
    return Math.max(0, (owned.get(k) ?? 0) - (elsewhere.get(k) ?? 0));
  };
  // Rows: every type×tier the garrison holds or this squad already rides.
  const rows: { type: TroopType; tier: TroopTier }[] = [];
  for (const type of TROOP_TYPES) {
    for (const tier of TIERS) {
      const k = `${type}:${tier}`;
      if ((owned.get(k) ?? 0) > 0 || draftCount(type, tier) > 0) rows.push({ type, tier });
    }
  }

  return (
    <article className="rounded-lg bg-zinc-800/60 p-3" data-testid={`squad-card-${squad.vector}`}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 className="text-base font-bold text-white">{squadDisplayName(squad)}</h3>
        <span className="text-xs text-zinc-500">{defaultSquadName(squad.vector)}</span>
        {gate.dream && (
          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-200">
            {t("squads.dreamBadge", "🌟 DREAM SQUAD")}
          </span>
        )}
        {assignedCount > 0 && (
          <span className="text-xs text-zinc-400">
            {t("squads.assigned", "{n} assigned", { n: assignedCount })} ·{" "}
            {t("squads.power", "⚡{n}", { n: Math.round(picksPower(squad.picks)) })}
          </span>
        )}
        {barracksHeroName && (
          <span className="text-xs text-sky-300">
            {t("barracksHero.holdsChip", "🎖 {name} holds the Barracks", { name: barracksHeroName })}
          </span>
        )}
      </div>

      {/* Development + the Dream gate, judged on the real ranks and
          the Barracks hero's seasoning — one line wherever it binds. */}
      {squad.picks.length === 0 ? (
        <>
          <p className="mt-1 text-xs text-zinc-400">{t("squads.doctrine", "Doctrine auto-fill — this squad forms from your battle picks at deploy.")}</p>
          <p className="mt-1 text-xs text-zinc-500">{t("squads.dreamJudge", "Assign a composition to judge this squad for Dream Squad.")}</p>
        </>
      ) : gate.dream ? (
        <p className="mt-1 text-xs font-semibold text-amber-200">{t("squads.dreamLine", "Every member Elite or above: +20% damage · +20% defense · +20% health · +40% attrition · +15% speed.")}</p>
      ) : gate.ranksDream && !gate.barracksHeroAssigned ? (
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-amber-300">
          <span>{t("barracksHero.dreamNeedsHero", "Dream Squad: every member is Elite — it still needs a hero holding the Barracks, seasoned to {bar} training experience.", { bar: BARRACKS_DREAM_XP })}</span>
          <button type="button" onClick={scrollToBarracksHero} className="min-h-[44px] rounded-md border border-amber-500/60 px-3 font-semibold text-amber-100">
            {t("barracksHero.go", "Go to the Barracks hero")}
          </button>
        </p>
      ) : gate.ranksDream && !gate.barracksHeroOk ? (
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-amber-300">
          <span>{t("barracksHero.dreamNeedsXp", "Dream Squad: {name} needs {remaining} more training experience ({xp} of {bar}) — building troops, making formations, and Arena practice season him.", {
            name: barracksHeroName ?? "your Barracks hero",
            remaining: Math.max(0, BARRACKS_DREAM_XP - gate.barracksTrainXp),
            xp: gate.barracksTrainXp,
            bar: BARRACKS_DREAM_XP,
          })}</span>
          <button type="button" onClick={scrollToBarracksHero} className="min-h-[44px] rounded-md border border-amber-500/60 px-3 font-semibold text-amber-100">
            {t("barracksHero.go", "Go to the Barracks hero")}
          </button>
          {onGoToArena && (
            <button type="button" onClick={onGoToArena} className="min-h-[44px] rounded-md border border-sky-500/60 px-3 font-semibold text-sky-100">
              {t("barracksHero.goArena", "Go to Arena practice")}
            </button>
          )}
        </p>
      ) : (
        <p className="mt-1 text-xs text-zinc-500">
          {t("squads.dreamWhy", "{below} of {total} members below Elite — one member under Elite kills the whole Dream bonus.", {
            below: gate.belowElite,
            total: gate.total,
          })}
        </p>
      )}

      {/* Rename */}
      <div className="mt-3 flex flex-wrap items-stretch gap-2">
        <label className="sr-only" htmlFor={`squad-name-${squad.vector}`}>
          {t("squads.nameLabel", "Squad name")}
        </label>
        <input
          id={`squad-name-${squad.vector}`}
          data-testid={`squad-name-input-${squad.vector}`}
          className="min-h-[44px] min-w-0 flex-1 rounded-md border border-zinc-600 bg-zinc-900 px-3 text-sm text-white placeholder:text-zinc-500"
          placeholder={defaultSquadName(squad.vector)}
          value={nameDraft}
          maxLength={64}
          onChange={(e) => {
            setNameDraft(e.target.value);
            setNameSaved(false);
          }}
        />
        <button
          type="button"
          data-testid={`squad-name-save-${squad.vector}`}
          className="min-h-[44px] rounded-md border border-amber-500/60 bg-amber-500/15 px-4 text-sm font-semibold text-amber-100"
          onClick={() => {
            onRenameSquad?.(squad.vector, nameDraft.trim());
            setNameSaved(true);
          }}
        >
          {t("squads.saveName", "Save name")}
        </button>
        {squad.name.trim() && (
          <button
            type="button"
            className="min-h-[44px] rounded-md border border-zinc-600 px-3 text-sm text-zinc-300"
            onClick={() => {
              onRenameSquad?.(squad.vector, "");
              setNameDraft("");
              setNameSaved(true);
            }}
          >
            {t("squads.clearName", "Clear name")}
          </button>
        )}
      </div>
      {collision && (
        <p className="mt-1 text-xs text-amber-300">
          {t("squads.collision", "Another squad already carries this name — voice orders to that name will be ambiguous and not heard.")}
        </p>
      )}
      {nameSaved && <p className="mt-1 text-xs text-emerald-300">{t("squads.saved", "Saved.")}</p>}

      {/* Composition editor */}
      <div className="mt-3">
        <button
          type="button"
          data-testid={`squad-edit-toggle-${squad.vector}`}
          className="min-h-[44px] rounded-md border border-zinc-600 px-4 text-sm font-semibold text-zinc-100"
          onClick={() => setEditing((e) => !e)}
          aria-expanded={editing}
        >
          {t("squads.rebuild", "Rebuild squad")}
        </button>
        {editing && (
          <div className="mt-2 space-y-2">
            {rows.length === 0 && (
              <p className="text-xs text-zinc-500">{t("squads.inGarrison", "{n} in garrison", { n: 0 })}</p>
            )}
            {rows.map(({ type, tier }) => {
              const k = `${type}:${tier}`;
              const count = draftCount(type, tier);
              const max = maxFor(type, tier);
              return (
                <div key={k} className="flex items-center gap-2 rounded-md bg-zinc-900/60 px-2 py-1">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-zinc-100">
                      {label(type)} <span className="font-semibold text-emerald-300">T{tier}</span>
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {t("squads.inGarrison", "{n} in garrison", { n: owned.get(k) ?? 0 })}
                      {roster && eliteOrAboveCount(roster, type, tier) > 0 &&
                        ` · ${t("squads.eliteInGarrison", "{n} Elite or above", { n: eliteOrAboveCount(roster, type, tier) })}`}
                      {(elsewhere.get(k) ?? 0) > 0 &&
                        ` · ${t("squads.assignedElsewhere", "{n} assigned to other squads", { n: elsewhere.get(k) ?? 0 })}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove one ${label(type)} T${tier}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-zinc-600 text-lg text-zinc-100"
                    onClick={() => setDraftCount(type, tier, Math.max(0, count - 1))}
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-sm font-bold text-white" data-testid={`squad-pick-${squad.vector}-${type}-${tier}`}>
                    {count}
                  </span>
                  <button
                    type="button"
                    aria-label={`Add one ${label(type)} T${tier}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-zinc-600 text-lg text-zinc-100"
                    onClick={() => setDraftCount(type, tier, Math.min(max, count + 1))}
                  >
                    +
                  </button>
                </div>
              );
            })}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                data-testid={`squad-comp-save-${squad.vector}`}
                className="min-h-[44px] rounded-md border border-amber-500/60 bg-amber-500/15 px-4 text-sm font-semibold text-amber-100"
                onClick={() => {
                  onSetSquadComposition?.(squad.vector, draft);
                  setCompSaved(true);
                }}
              >
                {t("squads.saveComposition", "Save composition")}
              </button>
              <button
                type="button"
                className="min-h-[44px] rounded-md border border-zinc-600 px-3 text-sm text-zinc-300"
                onClick={() => {
                  onSetSquadComposition?.(squad.vector, []);
                  setDraft([]);
                  setCompSaved(true);
                }}
              >
                {t("squads.resetDoctrine", "Back to doctrine")}
              </button>
              {compSaved && <span className="self-center text-xs text-emerald-300">{t("squads.saved", "Saved.")}</span>}
            </div>
          </div>
        )}
      </div>

      {/* Squad presets — the Completion Law stands where the work
          finishes: a rebuilt squad offers its save here, and the
          book's picker stamps a saved squad onto this bus whole. */}
      <div className="mt-4 border-t border-zinc-700/60 pt-3" data-testid={`squad-presets-${squad.vector}`}>
        <h4 className="text-sm font-bold text-amber-100">{t("squadPresets.title", "Squad presets")}</h4>
        {squad.picks.length > 0 ? (
          <>
            <p className="mt-1 text-xs text-zinc-400">
              {t("squadPresets.savePrompt", "Save this squad — with its module — as a preset?")}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {fittedModule
                ? t("squadPresets.moduleAboard", "Module aboard: {name}", { name: squadPresetModuleLabel(fittedModule) })
                : t("squadPresets.noModule", "No module fitted — the preset saves the squad bare.")}
            </p>
            <div className="mt-2 flex flex-wrap items-stretch gap-2">
              <label className="sr-only" htmlFor={`squad-preset-name-${squad.vector}`}>
                {t("squadPresets.nameLabel", "Preset name")}
              </label>
              <input
                id={`squad-preset-name-${squad.vector}`}
                data-testid={`squad-preset-name-${squad.vector}`}
                className="min-h-[44px] min-w-0 flex-1 rounded-md border border-zinc-600 bg-zinc-900 px-3 text-sm text-white placeholder:text-zinc-500"
                placeholder={t("squadPresets.namePh", "Preset name…")}
                value={presetName}
                maxLength={40}
                onChange={(e) => setPresetName(e.target.value)}
              />
              <button
                type="button"
                data-testid={`squad-preset-save-${squad.vector}`}
                className="min-h-[44px] rounded-md border border-amber-500/60 bg-amber-500/15 px-4 text-sm font-semibold text-amber-100"
                onClick={() => {
                  const name = presetName.trim();
                  if (!name) return;
                  const r = doPreset({ type: "save-preset", vector: squad.vector, name });
                  if (r.ok) setPresetName("");
                }}
              >
                {t("squadPresets.save", "Save preset")}
              </button>
            </div>
          </>
        ) : (
          <p className="mt-1 text-xs text-zinc-500">
            {t("squadPresets.savePromptEmpty", "Build a composition and you can save it — with its module — as a preset.")}
          </p>
        )}

        {Object.keys(presetBook.presets).length === 0 ? (
          <p className="mt-2 text-xs text-zinc-500">{t("squadPresets.empty", "No squad presets yet.")}</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {Object.entries(presetBook.presets).map(([name, preset]) => (
              <li key={name} className="rounded-md bg-zinc-900/60 px-2 py-1.5">
                {renamingPreset === name ? (
                  <span className="flex flex-wrap items-stretch gap-2">
                    <input
                      data-testid={`squad-preset-rename-input-${squad.vector}`}
                      className="min-h-[44px] min-w-0 flex-1 rounded-md border border-zinc-600 bg-zinc-900 px-3 text-sm text-white"
                      aria-label={t("squadPresets.nameLabel", "Preset name")}
                      value={presetRenameDraft}
                      maxLength={40}
                      onChange={(e) => setPresetRenameDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      data-testid={`squad-preset-rename-save-${squad.vector}`}
                      className="min-h-[44px] rounded-md border border-amber-500/60 bg-amber-500/15 px-3 text-sm font-semibold text-amber-100"
                      onClick={() => {
                        const to = presetRenameDraft.trim();
                        if (to) doPreset({ type: "rename-preset", name, to });
                        setRenamingPreset(null);
                      }}
                    >
                      {t("squadPresets.renameSave", "Save name")}
                    </button>
                    <button
                      type="button"
                      data-testid={`squad-preset-rename-cancel-${squad.vector}`}
                      className="min-h-[44px] rounded-md border border-zinc-600 px-3 text-sm text-zinc-300"
                      onClick={() => setRenamingPreset(null)}
                    >
                      {t("squadPresets.cancel", "Cancel")}
                    </button>
                  </span>
                ) : (
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-zinc-100">{name}</span>
                      <span className="block truncate text-[11px] text-zinc-500">
                        {t("squadPresets.summary", "{n} troops · {module}", {
                          n: preset.picks.reduce((sum, p) => sum + p.count, 0),
                          module: preset.module
                            ? squadPresetModuleLabel(preset.module)
                            : t("squadPresets.bare", "no module"),
                        })}
                      </span>
                    </span>
                    <span className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        data-testid={`squad-preset-apply-${squad.vector}-${name}`}
                        className="min-h-[44px] rounded-md border border-amber-500/60 bg-amber-500/15 px-3 text-xs font-semibold text-amber-100"
                        onClick={() => doPreset({ type: "apply-preset", vector: squad.vector, name })}
                      >
                        {t("squadPresets.apply", "Stamp")}
                      </button>
                      <button
                        type="button"
                        data-testid={`squad-preset-rename-${squad.vector}-${name}`}
                        className="min-h-[44px] rounded-md border border-zinc-600 px-3 text-xs text-zinc-300"
                        onClick={() => {
                          setRenamingPreset(name);
                          setPresetRenameDraft(name);
                        }}
                      >
                        {t("squadPresets.rename", "Rename")}
                      </button>
                      <button
                        type="button"
                        data-testid={`squad-preset-delete-${squad.vector}-${name}`}
                        className="min-h-[44px] rounded-md border border-zinc-600 px-3 text-xs text-zinc-300"
                        onClick={() => doPreset({ type: "delete-preset", name })}
                      >
                        {t("squadPresets.delete", "Strike")}
                      </button>
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* The last verdict — refusals carry their ledger in place. */}
        {presetResult ? (
          <div
            className={`mt-2 rounded-md border px-3 py-2 ${presetResult.ok ? "border-emerald-300/30 bg-emerald-400/10" : "border-red-300/30 bg-red-400/10"}`}
            data-testid={`squad-preset-result-${squad.vector}`}
          >
            <p className="text-xs text-zinc-100">{presetResult.ok ? presetResult.note : presetResult.error}</p>
            {!presetResult.ok && presetResult.ledger && presetResult.ledger.length > 0 ? (
              <table className="mt-1.5 w-full text-[11px] text-zinc-300">
                <thead>
                  <tr className="text-left text-zinc-500">
                    <th className="pr-2 font-medium"></th>
                    <th className="pr-2 font-medium">{t("squadPresets.need", "NEED")}</th>
                    <th className="pr-2 font-medium">{t("squadPresets.have", "HAVE")}</th>
                    <th className="font-medium">{t("squadPresets.short", "SHORT")}</th>
                  </tr>
                </thead>
                <tbody>
                  {presetResult.ledger.map((l, i) => (
                    <tr key={i}>
                      <td className="pr-2">{l.label}</td>
                      <td className="pr-2">{l.need}</td>
                      <td className="pr-2">{l.have}</td>
                      <td className={l.short > 0 ? "font-semibold text-red-200" : ""}>{l.short}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function BarracksHeroSection({
  barracks,
  candidates,
  onAssignBarracksHero,
  onGoToArena,
}: {
  barracks: BarracksView;
  candidates: { id: string; name: string }[];
  onAssignBarracksHero?: (heroId: string | null) => void;
  onGoToArena?: () => void;
}) {
  const t = useT();
  const xp = trainXpOf(barracks, barracks.heroId);
  const holder = barracks.heroId ? (candidates.find((h) => h.id === barracks.heroId) ?? null) : null;
  const ready = !!holder && xp >= BARRACKS_DREAM_XP;
  const pct = Math.min(1, xp / BARRACKS_DREAM_XP);

  return (
    <div id="squads-barracks-hero" className="mt-5 border-t border-zinc-700/60 pt-4" data-testid="barracks-hero-section">
      <h3 className="text-base font-bold text-amber-100">{t("barracksHero.title", "The Barracks Hero")}</h3>
      <p className="mt-1 text-sm text-zinc-400">
        {t("barracksHero.sub", "One of your heroes holds the Barracks — the military training arm. The formations and the War Room answer to him. He gains training experience from building troops, making formations, and running Arena practice, and at {bar} he can put Dream Squads together.", { bar: BARRACKS_DREAM_XP })}
      </p>

      {holder ? (
        <div className="mt-3 rounded-lg bg-zinc-800/60 p-3" data-testid="barracks-hero-current">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-sm font-bold text-white">{holder.name}</span>
            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-xs font-bold text-sky-200">
              {t("barracksHero.holdsChip", "🎖 {name} holds the Barracks", { name: holder.name })}
            </span>
            <span className="text-xs text-zinc-400">
              {t("barracksHero.xpLine", "{xp} training experience", { xp })}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-700">
            <div className="h-full rounded-full bg-amber-400/80" style={{ width: `${pct * 100}%` }} />
          </div>
          {ready ? (
            <p className="mt-2 text-xs font-semibold text-amber-200">
              {t("barracksHero.ready", "🌟 {name} can put Dream Squads together.", { name: holder.name })}
            </p>
          ) : (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span>{t("barracksHero.progress", "{xp} of {bar} training experience — {remaining} to go. Building troops, making formations, and Arena practice season him.", {
                xp,
                bar: BARRACKS_DREAM_XP,
                remaining: BARRACKS_DREAM_XP - xp,
              })}</span>
              {onGoToArena && (
                <button type="button" onClick={onGoToArena} className="min-h-[44px] rounded-md border border-sky-500/60 px-3 font-semibold text-sky-100">
                  {t("barracksHero.goArena", "Go to Arena practice")}
                </button>
              )}
            </p>
          )}
          <div className="mt-2">
            <button
              type="button"
              data-testid="barracks-hero-unassign"
              className="min-h-[44px] rounded-md border border-zinc-600 px-3 text-sm text-zinc-300"
              onClick={() => onAssignBarracksHero?.(null)}
            >
              {t("barracksHero.unassign", "Stand down")}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-zinc-500">
          {t("barracksHero.vacant", "The Barracks stands empty — no hero holds it, so nobody seasons and no Dream Squad can be put together.")}
        </p>
      )}

      {candidates.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">{t("barracksHero.none", "No heroes yet — heroes are earned, never bought. Earn one and the Barracks is his.")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {candidates.map((h) => {
            const hx = trainXpOf(barracks, h.id);
            const isHolder = barracks.heroId === h.id;
            return (
              <li key={h.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-zinc-800/60 p-3" data-testid={`barracks-hero-row-${h.id}`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{h.name}</p>
                  <p className="text-xs text-zinc-500">
                    {hx > 0
                      ? t("barracksHero.heroXp", "{xp} training experience — locked in, his own", { xp: hx })
                      : t("barracksHero.heroNoXp", "No training experience yet")}
                  </p>
                </div>
                {isHolder ? (
                  <span className="text-xs font-semibold text-sky-200">{t("barracksHero.holding", "Holding the Barracks")}</span>
                ) : (
                  <button
                    type="button"
                    data-testid={`barracks-hero-assign-${h.id}`}
                    className="min-h-[44px] rounded-md border border-sky-500/60 bg-sky-500/15 px-4 text-sm font-semibold text-sky-100"
                    onClick={() => onAssignBarracksHero?.(h.id)}
                  >
                    {t("barracksHero.assign", "Assign to the Barracks")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
