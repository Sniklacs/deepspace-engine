// HIVE STAMP SECTION — the Alliance page's door to the hive template
// (Wave 5 wiring, Nov 9 2026: stampHiveTemplateFn + Alliance.hiveStamp
// + hiveReadFor stood since Wave 5; this section is their surface).
//
// THE LAW IT SERVES (Q5 + Q1): a template is the band's shared ADVICE,
// stamped by the leader/officers, read by every member. It moves
// nothing: there is no write path from this section (or the verb it
// calls) to any colony's position — free roam outranks every stamp.
// The read shows each member their slot, their job, and their gap at
// THEIR Defense Systems level (Q10A) — foreign members scale on the
// level their last census published (defenses are public); a member
// whose level is not a public read for this viewer is NAMED unknown,
// never scaled on a guess (Wave 5 wiring, wire 3).
import { useMemo, useState } from "react";
import type { GameState } from "../../game/types";
import type { GameResult } from "../../game/api";
import { stampHiveTemplateFn } from "../../game/api";
import { memberRole, type Alliance } from "../../game/war/alliances";
import {
  HIVE_FORMATIONS,
  formationById,
  formationForHeadcount,
  hiveReadFor,
  type HiveStanding,
} from "../../game/hive-templates";
import { homeSectionOf, placedColoniesForState } from "../../game/hive-relocation";
import { sectionId } from "../../game/world-grid";
import { useT } from "../i18n/I18n";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

/** Loadout kinds in the owner's words (the formations sheet's names). */
const KIND_LABEL: Record<string, string> = {
  "chaingun": "Chaingun",
  "rocket-turret": "Thresher",
  "longeye-post": "Longeye Post",
  "plasma-lance": "Plasma Lance",
  "flak-turret": "Flak",
  "emp-turret": "EMP",
  "graviton-turret": "Gravitron",
  "aegis-interceptor": "Aegis Interceptor",
  "thunder-turret": "Thunder",
  "trebuchet": "Trebuchet",
};
const kindLabel = (k: string) => KIND_LABEL[k] ?? k;

export function HiveStampSection({
  state,
  alliance,
  me,
  token,
  onAction,
}: {
  state: GameState;
  alliance: Alliance;
  me: string;
  token?: string;
  onAction: Act;
}) {
  const t = useT();
  const role = memberRole(alliance, me);
  const canStamp = role === "leader" || role === "officer";
  const stamp = alliance.hiveStamp ?? null;
  const home = useMemo(() => homeSectionOf(state), [state]);

  // The standings this viewer's map knows: own home + own sub-colonies
  // + allied colonies (the placement read flags them by roster name).
  // Foreign levels ride the census read (wire 3) — null when no probe
  // ever published one.
  const standings = useMemo<HiveStanding[]>(() => {
    return placedColoniesForState(state)
      .filter((c) => c.own || c.allied)
      .map((c) => ({
        colonyId: c.id,
        ownerName: c.ownerName,
        section: c.section,
        defenseLevel: c.own ? (c.defenseLevel ?? 0) : (c.defenseLevel ?? null),
        isSubColony: !!c.own && c.id !== me,
      }));
  }, [state, me]);

  const read = useMemo(
    () => (stamp ? hiveReadFor(alliance, standings) : null),
    [alliance, standings, stamp],
  );

  // Members this viewer's map cannot place at all (never scouted, or
  // standing on another world): named, with the honest reason — the
  // read guesses nothing about them.
  const standingNames = useMemo(
    () => new Set(standings.map((s) => s.ownerName)),
    [standings],
  );
  const unmapped = alliance.members.filter((m) => !standingNames.has(m.colonyName));

  const myRead =
    read?.members.find((m) => m.colonyId === me) ??
    read?.outside.find((m) => m.colonyId === me) ??
    null;
  const stampedByName = stamp
    ? alliance.members.find((m) => m.colonyId === stamp.stampedBy)?.colonyName ?? stamp.stampedBy
    : null;
  const standingFormation = stamp ? formationById(stamp.formationId) : null;

  // ---- the stamp form (officers' door) ----
  const [formationId, setFormationId] = useState(
    () => stamp?.formationId ?? formationForHeadcount(alliance.members.length).id,
  );
  const [anchorCol, setAnchorCol] = useState(() => String(stamp?.anchorCol ?? home.col));
  const [anchorRow, setAnchorRow] = useState(() => String(stamp?.anchorRow ?? home.row));
  const [rotation, setRotation] = useState(() => stamp?.rotation ?? 0);
  const picked = formationById(formationId) ?? HIVE_FORMATIONS[0];

  const post = (fn: () => Promise<GameResult>, label: string) => {
    if (token) onAction(fn, label);
  };
  const doStamp = () => {
    const col = Math.floor(Number(anchorCol));
    const row = Math.floor(Number(anchorRow));
    if (!Number.isFinite(col) || !Number.isFinite(row) || col < 0 || row < 0) return;
    post(
      () =>
        stampHiveTemplateFn({
          data: { token: token!, allianceId: alliance.id, formationId, anchorCol: col, anchorRow: row, rotation },
        }),
      "hive-stamp",
    );
  };
  const doClear = () =>
    post(
      () =>
        stampHiveTemplateFn({
          data: { token: token!, allianceId: alliance.id, formationId: "", anchorCol: 0, anchorRow: 0, rotation: 0 },
        }),
      "hive-stamp-clear",
    );

  return (
    <section data-testid="alliance-hive-stamp" className="space-y-3 rounded-xl border border-line bg-surf-1 p-4">
      <div>
        <h4 className="text-sm font-bold text-text-1">🛡️ {t("alliance.hive.title", "Hive template")}</h4>
        <p className="mt-0.5 text-xs text-text-2">
          {t(
            "alliance.hive.adviceLine",
            "The band's shared advice for where to stand. A template moves nobody — free roam is law, and every member's ground stays their own choice.",
          )}
        </p>
      </div>

      {/* The standing stamp + the read — every member sees this. */}
      {stamp && standingFormation ? (
        <div className="space-y-2">
          <p className="text-sm text-text-1">
            <b>{standingFormation.name}</b>{" "}
            <span className="text-text-2">
              {t("alliance.hive.stampedLine", "· anchored at {section} · stamped by {name}", {
                section: sectionId({ col: stamp.anchorCol, row: stamp.anchorRow }),
                name: stampedByName ?? "",
              })}
            </span>
          </p>
          {read?.shortHanded && (
            <p className="text-xs font-semibold text-amber-200">
              {t("alliance.hive.shortHanded", "The band flies this formation short-handed — corners first, an inner slot stands empty before a core does.")}
            </p>
          )}
          {myRead?.slot ? (
            <div className="rounded-lg border border-line bg-surf-2/60 p-3 text-sm text-text-1">
              <p>
                {t("alliance.hive.mySlot", "Your slot: {job} at {section}.", {
                  job: myRead.slot.jobName,
                  section: sectionId(myRead.slot.section),
                })}
              </p>
              {myRead.levelUnknown ? (
                <p className="mt-1 text-xs text-text-2">
                  {t("alliance.hive.myLevelUnknown", "Your Defense Systems level isn't read here, so no loadout is scaled for you.")}
                </p>
              ) : (
                <>
                  <p className="mt-1 text-xs text-text-2">
                    {t("alliance.hive.myLoadout", "Your job fields: {kinds}", {
                      kinds: myRead.loadout.map(kindLabel).join(", ") || "—",
                    })}
                  </p>
                  {myRead.loadoutGap.length > 0 && (
                    <p className="mt-1 text-xs font-semibold text-amber-200">
                      {t("alliance.hive.myGap", "Still to unlock: {kinds}", {
                        kinds: myRead.loadoutGap.map(kindLabel).join(", "),
                      })}
                    </p>
                  )}
                </>
              )}
            </div>
          ) : myRead ? (
            <p className="text-sm text-text-2">
              {t("alliance.hive.myOutside", "You stand outside the stamped geometry — free roam, legal, always. The template advises; it never assigns.")}
            </p>
          ) : null}

          {read && (
            <>
              <ul className="grid gap-1 sm:grid-cols-2">
                {read.slots.map((s) => (
                  <li
                    key={sectionId(s.section)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surf-2/40 px-3 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-text-1">{s.jobName}</span>
                    <span className="text-text-2">
                      {s.standing
                        ? `${s.standing.ownerName}${s.standing.isSubColony ? t("alliance.hive.subMark", " (sub-colony)") : ""}`
                        : t("alliance.hive.slotOpen", "Open — an invitation")}
                    </span>
                    <span className="font-mono text-[10px] text-text-2">{sectionId(s.section)}</span>
                  </li>
                ))}
              </ul>
              {read.members.some((m) => m.loadoutGap.length > 0 || m.levelUnknown) && (
                <ul className="space-y-1 text-xs">
                  {read.members
                    .filter((m) => m.levelUnknown)
                    .map((m) => (
                      <li key={`unk-${m.colonyId}`} className="text-text-2">
                        {t("alliance.hive.memberLevelUnknown", "{name} — Defense Systems level is not a public read for you yet (not scouted, or another world). Their own screen scales their advice.", { name: m.ownerName })}
                      </li>
                    ))}
                  {read.members
                    .filter((m) => !m.levelUnknown && m.loadoutGap.length > 0)
                    .map((m) => (
                      <li key={`gap-${m.colonyId}`} className="text-amber-200/90">
                        {t("alliance.hive.memberGap", "{name} ({job}) still needs: {kinds}", {
                          name: m.ownerName,
                          job: m.slot?.jobName ?? "",
                          kinds: m.loadoutGap.map(kindLabel).join(", "),
                        })}
                      </li>
                    ))}
                </ul>
              )}
              {read.outside.length > 0 && (
                <p className="text-xs text-text-2">
                  {t("alliance.hive.outsideList", "Standing outside the geometry: {names}. Free roam — legal, always.", {
                    names: read.outside.map((m) => m.ownerName).join(", "),
                  })}
                </p>
              )}
            </>
          )}
          {unmapped.length > 0 && (
            <p className="text-xs text-text-2">
              {t("alliance.hive.unmappedList", "Not on your map yet: {names} — scout their ground to read their slot and level.", {
                names: unmapped.map((m) => m.colonyName).join(", "),
              })}
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-text-2">
          {t("alliance.hive.noStamp", "No template is stamped. Until one is, every member's ground is their own choice.")}
        </p>
      )}

      {/* The stamp door — leader/officers only (the judge refuses
          members in words server-side; members are told so here). */}
      {canStamp ? (
        <div className="space-y-2 rounded-lg border border-line bg-surf-2/60 p-3">
          <label className="block text-xs font-semibold uppercase tracking-wide text-text-2">
            {t("alliance.hive.formationLabel", "Formation")}
            <select
              className="mt-1 w-full rounded-lg border border-line bg-surf-1 px-3 py-2 text-sm normal-case tracking-normal text-text-1"
              value={formationId}
              onChange={(e) => setFormationId(e.target.value)}
              data-testid="hive-formation-select"
            >
              {HIVE_FORMATIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.minMembers}–{f.maxMembers >= 1000000 ? "∞" : f.maxMembers})
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs italic text-text-2">{picked.doctrine}</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-text-2">
              {t("alliance.hive.anchorCol", "Anchor col")}
              <input
                className="mt-1 w-24 rounded-lg border border-line bg-surf-1 px-3 py-2 text-sm text-text-1"
                inputMode="numeric"
                value={anchorCol}
                onChange={(e) => setAnchorCol(e.target.value)}
                aria-label={t("alliance.hive.anchorCol", "Anchor col")}
              />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-text-2">
              {t("alliance.hive.anchorRow", "Anchor row")}
              <input
                className="mt-1 w-24 rounded-lg border border-line bg-surf-1 px-3 py-2 text-sm text-text-1"
                inputMode="numeric"
                value={anchorRow}
                onChange={(e) => setAnchorRow(e.target.value)}
                aria-label={t("alliance.hive.anchorRow", "Anchor row")}
              />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-text-2">
              {t("alliance.hive.rotation", "Turn")}
              <select
                className="mt-1 rounded-lg border border-line bg-surf-1 px-3 py-2 text-sm normal-case tracking-normal text-text-1"
                value={rotation}
                onChange={(e) => setRotation(Number(e.target.value))}
                aria-label={t("alliance.hive.rotation", "Turn")}
              >
                <option value={0}>{t("alliance.hive.turn0", "No turn")}</option>
                <option value={1}>{t("alliance.hive.turn1", "Quarter turn")}</option>
                <option value={2}>{t("alliance.hive.turn2", "Half turn")}</option>
                <option value={3}>{t("alliance.hive.turn3", "Three-quarter turn")}</option>
              </select>
            </label>
            <button
              type="button"
              className="rounded-lg bg-acc px-4 py-2 text-sm font-semibold text-white"
              onClick={doStamp}
              data-testid="hive-stamp-button"
            >
              {stamp ? t("alliance.hive.restamp", "Re-stamp the template") : t("alliance.hive.stamp", "Stamp the template")}
            </button>
            {stamp && (
              <button
                type="button"
                className="rounded-lg border border-line px-4 py-2 text-sm text-text-2"
                onClick={doClear}
                data-testid="hive-stamp-clear"
              >
                {t("alliance.hive.clear", "Clear the stamp")}
              </button>
            )}
          </div>
          <p className="text-xs text-text-2">
            {t("alliance.hive.anchorNote", "The anchor is the formation's first section — its core stands inside the grid from there. Stamping advises the whole band at once; it moves no one.")}
          </p>
        </div>
      ) : (
        <p className="text-xs text-text-2">
          {t("alliance.hive.memberLine", "Your leader and officers stamp the band's template. The stamp is advice — your ground stays yours.")}
        </p>
      )}
    </section>
  );
}
