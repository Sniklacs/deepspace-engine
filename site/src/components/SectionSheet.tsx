// THE SECTION SHEET (Site Sections — owner Oct 27 2026): on the
// Circuit Map's site sheet (the detail surface — picker rows stay
// clean per the SITE KNOWLEDGE law), the site's ground states what
// it IS: a true section, a mile of ground, its deposits in the dirt,
// how far apart the dig points stand against the hero's real clocks,
// who's working it (five parties at once), and the guns standing on
// it with their honest geometry (§12): point guns guard a dig point,
// siege guns cover the whole section and reach across neighbours —
// both facts stated separately, every reach in plain miles, so a
// neighbour can read where fire can fall before anyone fires.
// Ledger style, short lines, like the stability read.
import type { GameState, Zone } from "../game/types";
import { lifeFor } from "../game/living-sites";
import { turretPackStateOf } from "../game/turret-packs";
import {
  SECTION_WORKER_CAP,
  activeSectionWorkers,
  burstManagedMs,
  fmtReachMiles,
  fmtSectionClock,
  sectionCrossings,
  sectionLayout,
  sectionTurretSpec,
  sectionTurretsOf,
  turretCoverageFrac,
  turretDiscSections,
  turretRangeM,
  type SectionDepositKind,
} from "../game/site-sections";
import { useT } from "./i18n/I18n";
import type { T } from "../game/i18n/types";

const KIND_LABEL: Record<SectionDepositKind, { key: string; en: string }> = {
  embers: { key: "sections.depEmbers", en: "Ember seams" },
  chipsets: { key: "sections.depChipsets", en: "Chipset vein" },
  warplate: { key: "sections.depWarplate", en: "Warplate seams" },
  "relic-dust": { key: "sections.depDust", en: "Relic Dust seams" },
  "relic-core": { key: "sections.depCore", en: "Relic Core seam" },
};

function depositList(t: T, zone: Zone): string {
  const counts = new Map<SectionDepositKind, number>();
  for (const d of sectionLayout(zone).deposits) counts.set(d.kind, (counts.get(d.kind) ?? 0) + 1);
  return [...counts.entries()]
    .map(([kind, n]) => {
      const label = KIND_LABEL[kind];
      return n > 1 ? `${t(label.key, label.en)} ×${n}` : t(label.key, label.en);
    })
    .join(" · ");
}

export default function SectionSheet({
  state,
  zone,
  now,
  className = "",
}: {
  state: GameState;
  zone: Zone;
  now?: number;
  className?: string;
}) {
  const t = useT();
  const at = now ?? Date.now();
  const layout = sectionLayout(zone);
  const clocks = sectionCrossings();
  const life = lifeFor(state.siteEcology, zone.id);
  const workers = activeSectionWorkers(life, at);
  const packs = turretPackStateOf(state);
  const turrets = sectionTurretsOf(packs, zone.id);
  // The widest FIELD OF FIRE is a weapon's fact (§12): sensors and
  // fields have reach, but they hold no field of fire — a radar's
  // detection disc named as "fire" would be a lie on the sheet.
  // (Before the ranges re-base the widest read included them; at
  // the old numbers a Radar Tower already out-read the Trebuchet.)
  const widest = turrets
    .filter((x) => x.status === "live")
    .map((x) => {
      const spec = sectionTurretSpec(x.kind);
      return {
        name: spec?.name ?? x.kind,
        weapon: spec?.weapon ?? false,
        rangeM: turretRangeM(x.kind),
        frac: turretCoverageFrac(x.kind),
        disc: turretDiscSections(x.kind),
      };
    })
    .filter((x) => x.weapon && x.frac > 0)
    .sort((a, b) => b.frac - a.frac || b.rangeM - a.rangeM)[0];
  // NEIGHBOUR RANGE TRANSPARENCY (§12, owner Oct 27 ~04:54): every
  // live gun's reach, in plain miles, readable before anyone fires
  // — one line per kind, longest first. The sheet lists the
  // viewer's OWN guns (learn-by-fire stands for everyone else's);
  // the format is the grid's uniform language of distance.
  const fireReach = [...new Map(
    turrets
      .filter((x) => x.status === "live")
      .map((x) => ({ kind: x.kind, name: sectionTurretSpec(x.kind)?.name ?? x.kind, rangeM: turretRangeM(x.kind), weapon: sectionTurretSpec(x.kind)?.weapon ?? false }))
      .filter((x) => x.weapon && x.rangeM > 0)
      .sort((a, b) => b.rangeM - a.rangeM)
      .map((x) => [x.kind, x] as const),
  ).values()];
  const hopSec = Math.round(burstManagedMs(layout.meanHopM) / 1000);
  return (
    <div className={`space-y-1 text-[12px] leading-snug ${className}`} data-testid="section-sheet">
      <p>
        <span className="text-gray-400">{t("sections.title", "The Section")}</span>{" "}
        <span className="font-semibold text-emerald-200">{t("sections.size", "1 mile × 1 mile · 640 acres")}</span>
      </p>
      <p className="text-gray-300">{t("sections.deposits", "In the ground: {list}", { list: depositList(t, zone) })}</p>
      {layout.deposits.length > 1 && (
        <p className="text-gray-400">
          {t("sections.hop", "Dig points stand ~{m} m apart — a burst and a settled run between them (~{sec} s).", {
            m: Math.round(layout.meanHopM),
            sec: hopSec,
          })}
        </p>
      )}
      <p className="text-gray-400">
        {t("sections.crossing", "A hero runs the mile in {run} (burst off the line: {burst}); a Chorus patrol crosses in {patrol}.", {
          run: fmtSectionClock(clocks.heroRunMs),
          burst: fmtSectionClock(clocks.heroBurstManagedMs),
          patrol: fmtSectionClock(clocks.chorusPatrolMs),
        })}
      </p>
      {life && workers.length > 0 && (
        // LEARN BY FIRE / satellite honesty: presence yes, headcount
        // never. The sheet says the ground is worked — and says FULL
        // only when the cap itself is the fact (the same fact the
        // launch refusal states). It never counts other colonies.
        <p className="text-gray-300">
          {workers.length >= SECTION_WORKER_CAP
            ? t("sections.workedFull", "Fully worked — five parties are on this ground.")
            : t("sections.worked", "Being worked — room for more parties.")}
        </p>
      )}
      {turrets.length > 0 && (
        <p className="text-gray-300">
          {t("sections.turrets", "Your guns on this section: {list}", {
            list: turrets
              .map((x) => {
                const name = sectionTurretSpec(x.kind)?.name ?? x.kind;
                return x.status === "live" ? name : `${name} (${t("sections.turretBuilding", "raising")})`;
              })
              .join(" · "),
          })}
        </p>
      )}
      {widest && widest.frac < 1 && (
        <p className="text-gray-400">
          {t("sections.coverage", "Widest field of fire: {name} covers ~{pct}% of the section — a gun guards a dig point, not the whole mile.", {
            name: widest.name,
            pct: Math.max(1, Math.round(widest.frac * 100)),
          })}
        </p>
      )}
      {widest && widest.frac >= 1 && (
        <p className="text-gray-400">
          {t("sections.coverageReach", "Widest field of fire: {name} covers the whole section — its fire reaches {miles} mi, a disc across ~{disc} sections of ground.", {
            name: widest.name,
            miles: fmtReachMiles(widest.rangeM),
            disc: Math.round(widest.disc),
          })}
        </p>
      )}
      {fireReach.length > 0 && (
        <p className="text-gray-400">
          {t("sections.fireReach", "Where fire can fall from this section: {list}", {
            list: fireReach.map((x) => `${x.name} — ${fmtReachMiles(x.rangeM)} mi`).join(" · "),
          })}
        </p>
      )}
    </div>
  );
}
