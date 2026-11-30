// FORGE VIEWS — the room and the rack (owner 2026-09-26).
//
// Presentation only, from the existing design system (Panel / ActionButton /
// RowButton / Tooltip, tokens only — no new visual language). Two surfaces:
//
//   • ForgeRoom — the facility in the Cradle: what it costs, what the colony
//     holds, the recovered-AI gate with its numbers, the roll, the odds, the
//     grade floor, the last piece it rendered, and the racks with melt-down.
//   • ForgedRack — the Armory's "Forged pieces" section: every rolled item with
//     its grade, its stats, its power against the earnable ceiling, where it is
//     (Cradle / in transit / field) and the melt-down valve.
//
// NOTHING here rolls anything. The roll is a server operation (api.ts →
// engine.forgeRoll): the client sends a recipe id and a request id and receives
// an item it did not choose. Every number rendered below is read from state or
// from the shared config tables (forge.ts), never invented here.
//
// Every player-facing string is a catalogue key (five languages, same commit).
import { useState } from "react";
import { Panel, PanelHeader } from "./ui/Panel";
import PageBanner from "./PageBanner";
import { ActionButton } from "./ui/ActionButton";
import { RowButton } from "./ui/RowButton";
import { useT } from "./i18n/I18n";
import type { T } from "../game/i18n/types";
import { weaponThumbUrl } from "./HeroCard";
import { MaterialTag } from "./MaterialSheet";
import { openMaterialSheet } from "../game/material-sheet";
import {
  FORGE_GRADES,
  FORGE_RECIPES,
  forgeCeilingPower,
  forgeGrade,
  forgeGradeChances,
  meltRefund,
  type ForgeItem,
  type ForgeRecipe,
} from "../game/forge";
import { DOMAIN_BY_ID } from "../game/zones";
import type { GameState } from "../game/types";
import {
  NAMING_WARNING,
  barrelLabel,
  leverDef,
  leverLabel,
  type RelicAttribute,
  type RelicPublicView,
} from "../game/relics";

/** A unique-ish request id for one roll: the server keys idempotency on it, so a
 *  double-submit replays the FIRST result instead of buying a second roll. */
export function forgeRequestId(): string {
  return `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function shortDuration(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** One item's card: identity, grade, stats, power against the ceiling, and where
 *  it is. `onMelt` is undefined where melting makes no sense (the Armory's
 *  read-only list uses the same card with the button). */
export function ForgedPieceCard({
  item,
  now,
  onMelt,
  busy,
}: {
  item: ForgeItem;
  now: number;
  onMelt?: (itemId: string) => void;
  busy?: boolean;
}) {
  const t = useT();
  const grade = forgeGrade(item.grade);
  const ceiling = item.ceilingAtRoll || forgeCeilingPower();
  const refund = meltRefund(item);
  const whereParams = item.transit ? { time: shortDuration(item.transit.arriveAt - now) } : undefined;
  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="min-w-0 text-sm font-semibold text-text-1">{item.name}</p>
        <span className="pill shrink-0 border border-amber-400/40 bg-amber-400/10 text-amber-100">
          {t(`forge.grade.${grade.id}`)}
        </span>
      </div>
      <p className="mt-0.5 text-[11px] text-text-3">
        {t("forge.resultSub", { grade: t(`forge.grade.${grade.id}`), power: item.power })}
      </p>
      <p className="mt-1 text-[11px] text-text-3">{t("forge.ceiling", { power: item.power, ceiling })}</p>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-text-2">
        {(["power", "precision", "guard", "logistics"] as const).map((axis) => (
          <p key={axis}>
            <span className="text-text-3">{t(`forge.stat.${axis}`)}</span>
            <b className="num ms-1 text-text-1">{item.stats[axis]}</b>
          </p>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-text-3">
        {t(`forge.where.${item.location}`, whereParams)}
      </p>
      <p className="mt-0.5 text-[11px] text-text-3">{t("forge.unique")}</p>
      {onMelt && item.location !== "transit" ? (
        <div className="mt-2">
          <ActionButton
            size="sm"
            variant="secondary"
            label={t("forge.melt")}
            sub={t("forge.meltSub", { warplate: refund.warplate, supplies: refund.supplies })}
            busy={busy}
            sound="spend"
            onClick={() => onMelt(item.id)}
            testid="forge-melt"
          />
        </div>
      ) : null}
    </div>
  );
}

/** One recipe: what it consumes, what it guarantees, what it might give. */
function RecipeCard({
  state,
  recipe,
  onRoll,
  busy,
}: {
  state: GameState;
  recipe: ForgeRecipe;
  onRoll: (recipeId: string, requestId: string) => void;
  busy?: boolean;
}) {
  const t = useT();
  const r = state.resources;
  const domainName = t(`domain.${recipe.unlock.domain}.name`, DOMAIN_BY_ID[recipe.unlock.domain].name);
  const have = state.deployedDomains[recipe.unlock.domain] ?? 0;
  const unlocked = have >= recipe.unlock.level;
  const chances = forgeGradeChances(recipe);
  const enough =
    Math.floor(r.warplate ?? 0) >= recipe.cost.warplate &&
    Math.floor(r.supplies) >= recipe.cost.supplies &&
    Math.floor(r.embers) >= recipe.cost.embers;
  const locked = !unlocked || !enough;
  const reason = !unlocked
    ? t("forge.needs", { domain: domainName, level: recipe.unlock.level, have })
    : !enough
      ? t("forge.none")
      : undefined;
  const costSub = t("forge.rollSub", {
    warplate: recipe.cost.warplate,
    supplies: recipe.cost.supplies,
    embers: recipe.cost.embers,
  });
  // LEDGER RULE (owner, Oct 22 2026): a locked card shows the ledger AND
  // the lock — the ActionButton swaps sub→reason when locked, which used
  // to hide the cost numerals behind the reason alone. The locked reason
  // therefore carries both lines: what the roll costs first, then why it
  // can't be pressed. A player reads the price without unlocking anything.
  const lockedReason =
    locked && reason ? (
      <>
        {costSub}
        <span className="block">{reason}</span>
      </>
    ) : undefined;
  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-3">
      <div className="flex items-start gap-3">
        <img
          src={weaponThumbUrl(state.race ?? "watchers", recipe.family)}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="h-16 w-16 shrink-0 rounded-xl border border-white/10 object-cover"
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text-1">{t(`forge.recipe.${recipe.id}`)}</p>
          <p className="text-[11px] text-text-3">{t(`forge.recipe.${recipe.id}Sub`)}</p>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-text-3">{t("forge.cost")}</p>
      {/* the balances are doors (owner 2026-10-14): tap any of them and the
          material's explanation box opens — what it is, what it's for, how
          you get more. Warplate above all: it had no explanation anywhere. */}
      <div className="mt-1 flex flex-wrap gap-2">
        <MaterialTag id="warplate" label={t("forge.warplate")} amount={r.warplate ?? 0} count={Math.floor(r.warplate ?? 0)} />
        <MaterialTag id="supplies" label={t("ribbon.supplies")} amount={Math.floor(r.supplies)} count={Math.floor(r.supplies)} />
        <MaterialTag id="embers" label={t("ribbon.embers")} amount={Math.floor(r.embers)} count={Math.floor(r.embers)} />
      </div>
      <p className="mt-2 text-[11px] text-text-3">
        {t("forge.floor", { grade: t(`forge.grade.${forgeGrade(recipe.minGrade).id}`) })}
      </p>
      <p className="mt-1 text-[11px] text-text-3">
        {t("forge.odds")}
      </p>
      <div className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] text-text-2">
        {FORGE_GRADES.map((g, i) =>
          chances[i] > 0 ? (
            <span key={g.id} className="chip border border-line">
              {t(`forge.grade.${g.id}`)}
              <b className="num ms-1 text-text-1">{Math.round(chances[i] * 100)}%</b>
            </span>
          ) : null,
        )}
      </div>
      <div className="mt-2">
        <ActionButton
          full
          label={t("forge.roll")}
          sub={costSub}
          icon="flame"
          locked={locked}
          reason={lockedReason}
          busy={busy}
          sound="forge"
          onClick={() => onRoll(recipe.id, forgeRequestId())}
          testid={`forge-roll-${recipe.id}`}
        />
      </div>
    </div>
  );
}

/**
 * THE ROOM — the Forge in the Cradle. Shows the stock, both recipes with their
 * real costs and odds, the recovered-AI gate (with numbers, never a hard-lock),
 * the most recent piece and the racks.
 */
export function ForgeRoom({
  state,
  now,
  onRoll,
  onMelt,
  busy,
  onRelicDraw,
  onRelicRename,
}: {
  state: GameState;
  now: number;
  onRoll: (recipeId: string, requestId: string) => void;
  onMelt: (itemId: string) => void;
  busy?: boolean;
  /** THE RELIC BARREL (owner, Oct 27 2026): wired from play.tsx to the
   *  server doors in api.ts. Absent only where the room is embedded
   *  without them — the panel then does not render at all. */
  onRelicDraw?: () => Promise<{ ok: boolean; relic?: { id: string }; error?: string } | undefined>;
  onRelicRename?: (relicId: string, name: string) => Promise<{ ok: boolean; error?: string } | undefined>;
}) {
  const t = useT();
  const items = state.forgeItems ?? [];
  const warplate = Math.floor(state.resources.warplate ?? 0);
  const newest = [...items].sort((a, b) => (b.provenance?.rolledAt ?? 0) - (a.provenance?.rolledAt ?? 0))[0];
  return (
    <div className="space-y-3">
      <PageBanner
        image="/art/pages/forge-banner.webp"
        raceId={state.race}
        skinDir="forge"
        title={t("forge.title")}
        sub={t("forge.sub")}
        className="rounded-xl"
      />
      <Panel testid="forge-room">
        <PanelHeader
          eyebrow={t("forge.warplate")}
          title={t("forge.roll", "Light the Forge")}
          right={
            <button
              type="button"
              onClick={() => openMaterialSheet({ id: "warplate", count: warplate })}
              aria-label={t("material.explain", "What is {name}? What is it for, and how do I get it?", { name: t("forge.warplate") })}
              className="pill border border-amber-400/40 bg-amber-400/10 text-amber-100"
            >
              <b className="num">{warplate}</b>
              <span className="ms-1">{t("forge.warplate")}</span>
              <span aria-hidden="true" className="ms-1 opacity-70">ⓘ</span>
            </button>
          }
        />
        <p className="mt-2 text-[11px] text-text-3">{t("forge.warplateSub")}</p>
        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-text-2">
          {[0, 1, 2, 3].map((tier) => (
            <span key={tier} className="chip border border-line">
              {t(`forge.depth.${tier}`)}
            </span>
          ))}
        </div>
        {warplate === 0 ? (
          <p className="mt-1 text-[11px] text-amber-200">{t("forge.none")}</p>
        ) : null}
      </Panel>

      {newest && newest.provenance?.rolledAt ? (
        <Panel variant="tinted" testid="forge-last">
          <PanelHeader
            eyebrow={t("forge.result")}
            title={newest.name}
            sub={t("forge.resultSub", {
              grade: t(forgeGrade(newest.grade).labelKey),
              power: newest.power,
            })}
          />
          <div className="mt-2">
            <ForgedPieceCard item={newest} now={now} onMelt={onMelt} busy={busy} />
          </div>
        </Panel>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {FORGE_RECIPES.map((recipe) => (
          <RecipeCard key={recipe.id} state={state} recipe={recipe} onRoll={onRoll} busy={busy} />
        ))}
      </div>

      <Panel testid="forge-racks">
        <PanelHeader title={t("forge.rack")} sub={t("forge.shipNote")} />
        {items.length === 0 ? (
          <p className="mt-2 text-sm text-text-3">{t("forge.rackEmpty")}</p>
        ) : (
          /* THE RACK STANDS IN THE ROOM'S OWN FLOW — this list used to
             live in a max-h-[55vh] nested scroller walled off by
             overscroll-contain ("same inner scroll as the Armory rack",
             owner 2026-10-01). Convicted by drive (2026-10-24, 390×844,
             12 pieces seeded): a 464px window over 3,034px of pieces —
             two pieces already overflow it — and every thumb-drag on the
             rack scrolled the box or died at its edge while the room
             never moved: the same trap that froze the Exploration bench
             (WorkshopShelf, a1b6709). The room is one scroll; the rack
             is a section on it, never a trap. */
          <div className="mt-2 space-y-2">
            {items.map((it) => (
              <ForgedPieceCard key={it.id} item={it} now={now} onMelt={onMelt} busy={busy} />
            ))}
          </div>
        )}
      </Panel>

      {onRelicDraw && onRelicRename ? (
        <RelicBarrelPanel state={state} busy={busy} onRelicDraw={onRelicDraw} onRelicRename={onRelicRename} />
      ) : null}
    </div>
  );
}

/** THE RACK — the Armory's forged-gear section. Read-only except melt-down: a
 *  forged piece IS a weapon of this colony (it rides the same four stats and the
 *  same unit power the battle engine prices a kit with). */
export function ForgedRack({
  state,
  now,
  onMelt,
  busy,
}: {
  state: GameState;
  now: number;
  onMelt: (itemId: string) => void;
  busy?: boolean;
}) {
  const t = useT();
  const items = state.forgeItems ?? [];
  const ceiling = forgeCeilingPower();
  if (items.length === 0) {
    return (
      <Panel testid="armory-forged">
        <PanelHeader title={t("forge.armory")} sub={t("forge.armorySub")} />
        <p className="mt-2 text-sm text-text-3">{t("forge.armoryEmpty")}</p>
      </Panel>
    );
  }
  return (
    <Panel testid="armory-forged">
      <PanelHeader
        title={t("forge.armory")}
        sub={t("forge.armorySub")}
        right={
          <span className="chip border border-line text-text-2">
            <b className="num text-text-1">{items.length}</b>
          </span>
        }
      />
      <p className="mt-1 text-[11px] text-text-3">{t("forge.ceiling", { power: ceiling, ceiling })}</p>
      {/* THE RACK STANDS IN THE PAGE'S OWN FLOW — this list used to
          scroll inside its own box (owner 2026-10-01: header and count
          stay put; a long legend shelf no longer pushes the page down),
          a max-h-[55vh] nested scroller walled off by overscroll-contain.
          Convicted by drive (2026-10-24, 390×844, 12 pieces seeded): a
          464px window over 3,034px of pieces — two pieces already
          overflow it — and thumb-drags starting on the rack at its top
          edge moved the page 0px across four drags: the same trap that
          froze the Exploration bench (WorkshopShelf, a1b6709), and the
          Forge room rack was copied from it. The page is one scroll; the
          rack is a section on it, never a trap. */}
      <div className="mt-2 space-y-2">
        {items.map((it) => (
          <ForgedPieceCard key={it.id} item={it} now={now} onMelt={onMelt} busy={busy} />
        ))}
      </div>
    </Panel>
  );
}

/** The client view of a relic: the record as the public view ships it
 *  (relics.relicPublicView) — raw/veiled truth included; the XP, the
 *  readings book and the hidden fourth never ship. */
type RelicView = RelicPublicView;

/** THE DESCRIPTOR LINE (forge doc §9): barrel + purse — the gamble's
 *  shape. For a raw relic this IS its presentation (it has no name);
 *  for a cooked relic it is the line under the name: where it was
 *  drawn from, and the purse it was born to. */
function relicDescriptorLine(r: RelicView, t: T): string {
  return t("forge.relic.barrelLine", "{barrel} · {tier} purse · {points} points", {
    barrel: barrelLabel(r.barrelId),
    tier: r.purseTier,
    points: r.purse,
  });
}

/** One attribute as a plain shelf line — lever label (the engine's own
 *  words), magnitude in the lever's honest unit, scope, trigger. A rider
 *  riding the attribute is spoken too — by its PRESENCE, on any host
 *  (owner ruling, Oct 27 03:26: a converted rider fights, so the shelf
 *  names it exactly as it names a counter-born one). */
function relicAttrLine(attr: RelicAttribute): string {
  const unit = leverDef(attr.lever).unit;
  const mag = unit === "pct" ? `+${attr.magnitude}%` : `${attr.magnitude} ${unit}`;
  const scope = attr.scope.troopKind
    ? `${attr.scope.kind} · ${attr.scope.troopKind}`
    : attr.scope.flank || attr.scope.kind;
  const trig = attr.trigger.pct != null ? `${attr.trigger.kind} ${attr.trigger.pct}%` : attr.trigger.kind;
  let line = `${leverLabel(attr.lever)} — ${mag} · ${scope} · ${trig}`;
  if (attr.rider) {
    const rUnit = leverDef(attr.rider.lever).unit;
    const rMag = rUnit === "pct" ? `+${attr.rider.magnitude}%` : `${attr.rider.magnitude} ${rUnit}`;
    line += ` · rider: ${leverLabel(attr.rider.lever)} — ${rMag}`;
  }
  return line;
}

/** The name the SYSTEM once dealt this relic (old-law records only —
 *  the migration struck it into the name history). A new-law relic
 *  never had one: the system names nothing. */
function relicSystemName(r: RelicView): string | null {
  return r.nameHistory[r.nameHistory.length - 1] ?? null;
}

// ===========================================================================
// THE RELIC BARREL & THE VAULT (owner, Oct 27 2026 — the wiring that makes
// the Forge ready to fire a relic to name). The engine has held relics
// since Oct 22 (the barrel draw, the Vault, the Naming Law) but shipped
// with NO surface: the public view reached the client and no component
// read it, and renameRelic had no door. This panel is that surface, in
// the Forge room where the owner asked for it:
//   • the barrel — one draw button; a pull is a FIND, never a purchase,
//     so the ledger line says so plainly: no cost, no choosing;
//   • the Vault — every relic the colony holds, birth name and spoken
//     name kept distinct, attributes in the open (hidden XP never ships);
//   • the naming — the ceremony popup below.
// ===========================================================================
function RelicBarrelPanel({
  state,
  busy,
  onRelicDraw,
  onRelicRename,
}: {
  state: GameState;
  busy?: boolean;
  onRelicDraw: () => Promise<{ ok: boolean; relic?: { id: string }; error?: string } | undefined>;
  onRelicRename: (relicId: string, name: string) => Promise<{ ok: boolean; error?: string } | undefined>;
}) {
  const t = useT();
  const rs = state.relics;
  const relics = ((rs?.relics ?? []) as unknown as RelicView[]).slice().sort((a, b) => a.bornAt - b.bornAt);
  const dust = Math.floor(rs?.dust ?? 0);
  const [drawnId, setDrawnId] = useState<string | null>(null);
  const [namingId, setNamingId] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const drawn = drawnId ? relics.find((r) => r.id === drawnId) : undefined;
  const naming = namingId ? relics.find((r) => r.id === namingId && !r.keeperName) : undefined;

  const draw = async () => {
    if (drawing || busy) return;
    setDrawing(true);
    try {
      const res = await onRelicDraw();
      if (res?.ok && res.relic?.id) setDrawnId(res.relic.id);
    } finally {
      setDrawing(false);
    }
  };

  return (
    <Panel testid="relic-vault">
      <PanelHeader
        eyebrow={t("forge.relic.eyebrow", "The Vault")}
        title={t("forge.relic.title", "The Relic Barrel")}
        sub={t("forge.relic.sub", "What the barrel gives, the Vault keeps — season after season.")}
        right={
          <span data-testid="relic-dust" className="pill border border-purple-400/40 bg-purple-400/10 text-purple-100">
            <b className="num">{dust.toLocaleString()}</b>
            <span className="ms-1">{t("forge.relic.dust", "Relic Dust")}</span>
          </span>
        }
      />
      <p className="mt-2 text-[11px] text-text-3">
        {t("forge.relic.law", "A pull is a find, never a purchase — no cost, no choosing, nothing sold. What the barrel gives is what you carry.")}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ActionButton
          testid="relic-draw"
          label={t("forge.relic.draw", "Draw from the barrel")}
          busy={drawing || !!busy}
          onClick={draw}
        />
        <span className="text-[11px] text-text-2">
          {t("forge.relic.count", "{n} relics in the Vault", { n: relics.length })}
        </span>
      </div>

      {drawn ? (
        <div data-testid="relic-pulled" className="mt-3 rounded-lg border border-purple-400/40 bg-purple-400/10 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-purple-200">
            {t("forge.relic.pulledEyebrow", "The barrel gives")}
          </p>
          <p className="mt-1 text-base font-semibold text-text-1">
            {drawn.keeperName ?? t("forge.relic.rawTitle", "A raw relic — unnamed, sealed")}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-amber-100/80">{relicDescriptorLine(drawn, t)}</p>
          {drawn.raw ? (
            <p className="mt-1 text-xs text-text-2">
              {t("forge.relic.rawNote", "It carries nothing yet — its tribute is unfixed. Name it to cook it: its attributes attach at the naming, and an Oracle's reading will show you what woke.")}
            </p>
          ) : (
            <ul className="mt-1 space-y-0.5 text-xs text-text-2">
              {drawn.attributes.map((a, i) => (
                <li key={i}>{relicAttrLine(a)}</li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {relics.length === 0 ? (
        <p className="mt-3 text-sm text-text-3">{t("forge.relic.empty", "The Vault is empty — no relic has answered the barrel yet.")}</p>
      ) : (
        <div className="mt-3 space-y-2">
          {relics.map((r) => (
            <RelicCard key={r.id} relic={r} onName={() => setNamingId(r.id)} />
          ))}
        </div>
      )}

      {naming ? (
        <RelicNamingPopup
          relic={naming}
          busy={busy}
          onClose={() => setNamingId(null)}
          onRename={onRelicRename}
        />
      ) : null}
    </Panel>
  );
}

/** One relic on the Vault shelf (forge doc §9). RAW: no name — the
 *  descriptor is its presentation, its attribute area says plainly
 *  that nothing has settled, and the cooking door stands open.
 *  COOKED: its keeper's name, its descriptor line, and its attributes
 *  — veiled until an Oracle reads it, open forever after. The naming
 *  door exists only while raw: cooking is once, ever. */
function RelicCard({ relic: r, onName }: { relic: RelicView; onName: () => void }) {
  const t = useT();
  const systemName = relicSystemName(r);
  return (
    <div data-testid={`relic-card-${r.id}`} data-naming={r.keeperName ? "cooked" : "raw"} className="rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <b className="text-sm text-text-1">{r.keeperName ?? t("forge.relic.rawTitle", "A raw relic — unnamed, sealed")}</b>
        <span className="chip border border-line text-text-2">
          {t("forge.relic.purse", "{tier} purse · {points} points", { tier: r.purseTier, points: r.purse })}
        </span>
        {r.rackedHeroId ? (
          <span className="chip border border-line text-text-2">{t("forge.relic.racked", "Racked")}</span>
        ) : null}
      </div>
      <p className="mt-1 text-[11px] text-text-3">
        {r.keeperName
          ? t("forge.relic.namedKeeper", "Cooked — named by its keeper")
          : t("forge.relic.unnamed", "Raw — no keeper has named it")}
        {systemName ? ` · ${t("forge.relic.systemName", "The system once called it")}: ${systemName}` : ""}
      </p>
      <p className="mt-0.5 text-[11px] font-semibold text-amber-100/80">{relicDescriptorLine(r, t)}</p>
      {r.raw ? (
        <p className="mt-1 text-xs text-text-2">
          {t("forge.relic.rawNote", "It carries nothing yet — its tribute is unfixed. Name it to cook it: its attributes attach at the naming, and an Oracle's reading will show you what woke.")}
        </p>
      ) : r.veiled ? (
        <p className="mt-1 text-xs text-text-2">
          {t("forge.relic.veiled", "Three attributes ride in it, sealed to your eyes — an Oracle's reading opens them.")}
        </p>
      ) : (
        <ul className="mt-1 space-y-0.5 text-xs text-text-2">
          {r.attributes.map((a, i) => (
            <li key={i}>{relicAttrLine(a)}</li>
          ))}
        </ul>
      )}
      {!r.keeperName ? (
        <button
          type="button"
          data-testid={`relic-name-open-${r.id}`}
          onClick={onName}
          className="mt-2 min-h-[44px] rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-100"
        >
          {t("forge.relic.nameBtn", "Cook it — give it a name")}
        </button>
      ) : null}
    </div>
  );
}

/** THE NAMING — the ceremony popup (owner rulings, Oct 22 2026). It puts
 *  the raw relic's descriptor and the owner's own warning (NAMING_WARNING, engine
 *  copy, verbatim) in front of the keeper BEFORE he speaks, states the
 *  shape of a name, and gives him TWO ways out that speak nothing: the
 *  ✕ and "Not yet" (the Exit Law — a naming is never forced). Only the
 *  confirm button calls the server, and the engine's verdict — spoken
 *  or refused, with its reason — is what the popup shows. */
function RelicNamingPopup({
  relic,
  busy,
  onClose,
  onRename,
}: {
  relic: RelicView;
  busy?: boolean;
  onClose: () => void;
  onRename: (relicId: string, name: string) => Promise<{ ok: boolean; error?: string } | undefined>;
}) {
  const t = useT();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const words = value.trim() ? value.trim().split(/\s+/).filter(Boolean).length : 0;

  const submit = async () => {
    if (speaking || busy) return;
    setSpeaking(true);
    setError(null);
    try {
      const res = await onRename(relic.id, value);
      if (res && res.ok) {
        onClose();
        return;
      }
      setError(res?.error || t("forge.relic.nameFailed", "The name was refused."));
    } finally {
      setSpeaking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/75 p-3 sm:items-center" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label={t("forge.relic.close", "Close")}
        className="absolute inset-0 h-full w-full cursor-default"
        onClick={onClose}
      />
      <div data-testid="relic-name-popup" className="relative w-full max-w-md rounded-xl border border-line bg-[#12101d] p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-text-1">{t("forge.relic.nameTitle", "Cook this relic")}</h3>
          <button
            type="button"
            aria-label={t("forge.relic.close", "Close")}
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-lg border border-line px-2 text-text-2"
          >
            ✕
          </button>
        </div>
        <p className="mt-1 text-sm text-text-2">
          {t("forge.relic.rawTitle", "A raw relic — unnamed, sealed")} · <b className="text-text-1">{relicDescriptorLine(relic, t)}</b>
        </p>
        <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
          {NAMING_WARNING}
        </p>
        <p className="mt-2 text-[11px] text-text-3">
          {t("forge.relic.nameRules", "At most three words — first, middle, last. No titles, no suffixes. Once spoken, a name is never changed.")}
        </p>
        <input
          data-testid="relic-name-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("forge.relic.namePlaceholder", "Speak its name")}
          maxLength={40}
          className="mt-3 min-h-[44px] w-full rounded-lg border border-line bg-black/40 px-3 py-2 text-sm text-text-1"
        />
        <p className="mt-1 text-[11px] text-text-3">{words}/3</p>
        {error ? (
          <p data-testid="relic-name-error" className="mt-2 text-sm text-red-300">{error}</p>
        ) : null}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            data-testid="relic-name-cancel"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-lg border border-line px-4 py-2.5 text-sm text-text-2"
          >
            {t("forge.relic.cancel", "Not yet")}
          </button>
          <button
            type="button"
            data-testid="relic-name-confirm"
            onClick={submit}
            disabled={speaking || !!busy || words === 0}
            className="min-h-[44px] flex-1 rounded-lg bg-ember px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50"
          >
            {t("forge.relic.confirm", "Speak the name")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The Cradle's door to the room (a RowButton in the home's own idiom). */
export function ForgeDoor({
  state,
  onOpen,
}: {
  state: GameState;
  onOpen: () => void;
}) {
  const t = useT();
  const items = (state.forgeItems ?? []).length;
  return (
    <RowButton
      icon="flame"
      title={t("forge.open")}
      sub={t("forge.openSub")}
      chip={
        <span className="chip border border-line text-text-2">
          <b className="num text-text-1">{items}</b>
        </span>
      }
      onClick={onOpen}
    />
  );
}
