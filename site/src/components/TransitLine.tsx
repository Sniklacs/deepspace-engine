// ============================================================================
// THE TRANSIT LINE — a crossing in progress, standing on every
// surface (owner, Nov 13 2026: "I guess I'm flying but how would I
// know — it doesn't tell me, doesn't show me anything").
//
// Mounted once by the shell (play.tsx) beside ReturnToAvatar, so it
// stands over every tab and page branch the shell hosts — Cradle,
// world desk, War Room, the Circuit and beachhead pages, the battle
// board inside them. Hosts that COVER this float with their own
// full-screen frame (the z-[70] ArrivalPage) render the exported
// CrossingStack in their own frame instead — same read, same card.
// What it renders comes from ONE read
// (game/crossings.ts): every crossing of mine in progress — solo
// flight, raid parties out and home, rally jumps — one row each:
// destination, the live countdown, and the leg where a leg is ruled
// (the 2:00 crossings: out of the atmosphere / coming in; the raid's
// flat 5:00 legs carry no leg phrase, and none is invented).
//
// The row IS the door back: tap it and the tap signal
// (game/crossing-return.ts) routes the shell to the owning sheet or
// panel — the destination planet's sheet, the raid's desk entry,
// the rally muster board.
//
// Frame discipline (the Window Law, and the scene-is-primary
// ruling): the wrapper is pointer-events-none and only the rows
// themselves take taps — a row's real rect, nothing more; the stack
// stands at the screen's edge (above the nav; in ground mode a
// single compact row at the top), never over the field's center.
// This root stands OUTSIDE .app-shell (play.tsx mounts it as a
// sibling), so it is named into the dial scope by its testid in
// app.css, like the Return-to-Avatar floater before it — its words
// and padding ride the player's dials.
// ============================================================================
import { useEffect, useState, useSyncExternalStore } from "react";
import type { GameState } from "../game/types";
import { crossingsOf, type CrossingRead } from "../game/crossings";
import { crossingManifest, type CrossingManifestFacts } from "../game/crossing-manifest";
import { fmtEtaMs } from "../game/system-view";
import { requestCrossingReturn } from "../game/crossing-return";
import { requestRallyBoard } from "../game/rally-entry";
import { subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot } from "../game/ground-mode";
import { sound } from "../game/sound";
import { useT } from "./i18n/I18n";
import type { T } from "../game/i18n";

function rowText(t: T, c: CrossingRead): string {
  const eta = fmtEtaMs(c.msLeft);
  switch (c.kind) {
    case "solo":
      return c.leg === "in"
        ? t("solo.crossingIn", "Crossing to {world} — coming in · {eta} left", { world: c.toName, eta })
        : t("solo.crossingOut", "Crossing to {world} — out of the atmosphere · {eta} left", { world: c.toName, eta });
    case "raid-out":
      if (c.purpose === "glean") {
        return c.targetLabel
          ? t("transit.gleanOutTarget", "Gleaning run to {target} — flying to {world} · {eta} left", { target: c.targetLabel, world: c.toName, eta })
          : t("transit.gleanOut", "Gleaning run flying to {world} · {eta} left", { world: c.toName, eta });
      }
      return c.targetLabel
        ? t("transit.raidOutTarget", "Raid on {target} — flying to {world} · {eta} left", { target: c.targetLabel, world: c.toName, eta })
        : t("transit.raidOut", "Raid flying to {world} · {eta} left", { world: c.toName, eta });
    case "raid-back":
      return c.purpose === "glean"
        ? t("transit.gleanBack", "Gleaning run returning home · {eta} left", { eta })
        : t("transit.raidBack", "Raid returning home · {eta} left", { eta });
    case "rally":
      return c.leg === "in"
        ? t("transit.rallyIn", "Rally crossing to {world} — coming in · {eta} left", { world: c.toName, eta })
        : t("transit.rallyOut", "Rally crossing to {world} — out of the atmosphere · {eta} left", { world: c.toName, eta });
  }
}

function rowIcon(c: CrossingRead): string {
  if (c.kind === "solo") return "🚀";
  if (c.kind === "rally") return "🛡";
  if (c.purpose === "glean") return "🧹";
  return "⚔";
}

/**
 * THE MANIFEST CARD (owner-live, Nov 14 2026: "What the hell am I
 * taking?") — one tap on a crossing row opens what's aboard, ledger
 * style, one fact per line, read from the crossing's own state
 * (game/crossing-manifest.ts). The routing the row used to do on tap
 * lives on as the card's own door at its foot — nothing the row did
 * is lost, and the card closes by its ✕ or by taking the door.
 */
function ManifestCard({
  t,
  state,
  crossing,
  idPrefix,
  onGo,
  onClose,
}: {
  t: T;
  state: GameState;
  crossing: CrossingRead;
  idPrefix: string;
  onGo: () => void;
  onClose: () => void;
}) {
  const facts: CrossingManifestFacts | null = crossingManifest(state, crossing);
  const shipName = facts?.ship?.name ?? null;
  const shipClass = facts?.ship?.classId ?? null;
  const goLabel =
    crossing.kind === "solo"
      ? t("manifest.goSheet", "Go to the destination sheet")
      : crossing.kind === "rally"
        ? t("ops.goToRally", "Go to the rally")
        : t("ops.goToParty", "Go to the party");
  return (
    <div
      data-testid={`${idPrefix}-manifest`}
      className="pointer-events-auto max-h-[46dvh] w-[min(94vw,430px)] overflow-y-auto rounded-xl border border-sky-300/25 bg-[#0b1626]/95 px-3 py-2 text-left text-xs text-sky-50 shadow-xl backdrop-blur"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold">
          {rowIcon(crossing)} {rowText(t, crossing)}
        </p>
        <button
          type="button"
          data-testid={`${idPrefix}-manifest-close`}
          aria-label={t("manifest.close", "Close manifest")}
          onClick={() => {
            sound.click();
            onClose();
          }}
          className="shrink-0 rounded-md px-1.5 font-bold text-sky-200 transition hover:bg-sky-400/20 active:scale-95"
        >
          ✕
        </button>
      </div>
      {facts && (
        <div className="mt-1.5 flex flex-col gap-1">
          <p>
            {shipName
              ? shipClass
                ? t("manifest.shipLine", "Ship: {name} — {class} class", { name: shipName, class: shipClass })
                : t("manifest.shipNamed", "Ship: {name}", { name: shipName })
              : t("manifest.shipRole", "Ship: the command ship")}
            {facts.shipCount > 1 && (
              <span className="text-sky-200/85"> · {t("manifest.shipFleet", "{n} ships fly", { n: facts.shipCount })}</span>
            )}
          </p>
          {facts.noTroops ? (
            <p>{t("manifest.noTroops", "No troops aboard")}</p>
          ) : (
            <>
              <p className="font-semibold text-sky-200/90">{t("manifest.troopsHead", "Troops aboard:")}</p>
              {facts.troops.map((g) => (
                <p key={g.name} className="pl-2">
                  {g.byType
                    ? `${t(`comms.kind.${g.name}`, g.name.charAt(0).toUpperCase() + g.name.slice(1))} × ${g.count}`
                    : t("manifest.troopMember", "{name} — {count} troops", { name: g.name, count: g.count })}
                </p>
              ))}
            </>
          )}
          {facts.noCargo ? (
            <p>{t("manifest.noCargo", "No supplies or chipsets aboard — cargo does not cross")}</p>
          ) : (
            <>
              <p>{t("manifest.supplies", "Supplies aboard: {n}", { n: facts.supplies })}</p>
              <p>{t("manifest.chipsets", "Chipsets aboard: {n}", { n: facts.chipsets })}</p>
            </>
          )}
          {facts.buggyAboard ? (
            <p>{t("manifest.buggyAboard", "Your buggy rides aboard the ship")}</p>
          ) : facts.buggyCrosses ? (
            <p>{t("manifest.buggyCrosses", "Your buggy crosses with her")}</p>
          ) : null}
          {facts.rack.length > 0 && (
            <>
              <p className="font-semibold text-sky-200/90">{t("manifest.rackHead", "In her rack:")}</p>
              {facts.rack.map((e) => (
                <p key={e.id} className="pl-2">
                  {e.id} × {e.qty}
                </p>
              ))}
            </>
          )}
          <p className="text-sky-200/85">
            {facts.charge.kind === "none"
              ? t("manifest.noCharge", "No charge — the crossing takes nothing")
              : t("manifest.jumpCharge", "Jump charge, paid at launch: {fuel} fuel · {supplies} supplies", {
                  fuel: facts.charge.fuel,
                  supplies: facts.charge.supplies,
                })}
          </p>
        </div>
      )}
      <button
        type="button"
        data-testid={`${idPrefix}-manifest-go`}
        onClick={() => {
          sound.click();
          onGo();
        }}
        className="btn-std mt-2 w-full rounded-lg border border-sky-300/40 bg-sky-400/15 font-semibold text-sky-50 transition hover:bg-sky-400/25 active:scale-95"
      >
        {goLabel} ›
      </button>
    </div>
  );
}

/**
 * THE CROSSING STACK — the rows + manifest rendering, shared by
 * every host that must show a man's live crossings: the shell's
 * floating TransitLine below, and any full-screen host whose own
 * z-order covers that float (the ArrivalPage, CV.8 — the z-[70]
 * arrival host stood over the z-[45] line, so the landed player
 * saw nothing; the host renders THIS stack in its own frame
 * instead). One read (game/crossings.ts), one manifest card, one
 * routing — hosts differ only in placement and testid prefix,
 * never in what a crossing is or what its tap does.
 *
 * `onNavigate` fires after a manifest go-door routes: a host that
 * covers the shell (ArrivalPage) passes its own close, because the
 * shell's route switches tabs underneath — a door that opens its
 * sheet behind a standing host is a stranded door.
 */
export function CrossingStack({
  state,
  compact = false,
  cardBelow = false,
  idPrefix = "transit",
  rootClassName,
  rootTestId,
  onNavigate,
}: {
  state: GameState;
  /** One row + a "+n" chip — the ground's discipline. */
  compact?: boolean;
  /** The manifest card renders under the rows (frame hosts whose
   *  stack stands at the top) instead of above them (the shell's
   *  bottom stack, where above keeps it off the nav). */
  cardBelow?: boolean;
  /** Testid namespace: the shell's is "transit" (its proven ids do
   *  not move); a covering host namespaces its own copy so no id
   *  ever stands twice in the document. */
  idPrefix?: string;
  rootClassName?: string;
  rootTestId?: string;
  onNavigate?: () => void;
}) {
  const t = useT();
  // A 1 s local tick — DISPLAY only: the crossings' truth is the
  // server's stamps in state; this just re-reads them so the
  // countdown moves (the ReturnToAvatar pattern).
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  // The manifest stands open for ONE crossing at a time; it dies
  // with its row when the crossing lands.
  const [openId, setOpenId] = useState<string | null>(null);

  const crossings = crossingsOf(state, Date.now());
  if (crossings.length === 0) return null;
  const shown = compact ? crossings.slice(0, 1) : crossings;
  const open = openId ? crossings.find((c) => c.id === openId) ?? null : null;

  const route = (c: CrossingRead) => {
    if (c.kind === "solo") requestCrossingReturn({ kind: "solo", worldId: c.toWorldId });
    else if (c.kind === "raid-out" || c.kind === "raid-back") requestCrossingReturn({ kind: "raid", raidId: c.raidId });
    else requestRallyBoard();
    onNavigate?.();
  };
  const tap = (c: CrossingRead) => {
    sound.click();
    setOpenId((cur) => (cur === c.id ? null : c.id));
  };

  const card = open && (
    <ManifestCard
      t={t}
      state={state}
      crossing={open}
      idPrefix={idPrefix}
      onClose={() => setOpenId(null)}
      onGo={() => {
        setOpenId(null);
        route(open);
      }}
    />
  );

  return (
    <div data-testid={rootTestId} className={rootClassName}>
      {!cardBelow && card}
      {shown.map((c) => (
        <button
          key={c.id}
          type="button"
          data-testid={`${idPrefix}-line-${c.kind}`}
          data-crossing-id={c.id}
          onClick={() => tap(c)}
          className="stand-chip pointer-events-auto flex max-w-[min(94vw,430px)] items-center gap-2 text-xs font-semibold text-sky-100 shadow-lg transition hover:bg-sky-400/20 active:scale-95"
        >
          <span aria-hidden="true">{rowIcon(c)}</span>
          <span className="truncate">{rowText(t, c)}</span>
          <span aria-hidden="true" className="shrink-0 opacity-80">📋</span>
        </button>
      ))}
      {cardBelow && card}
      {compact && crossings.length > 1 && (
        <p className="stand-chip text-xs font-semibold text-sky-100/85">+{crossings.length - 1}</p>
      )}
    </div>
  );
}

export default function TransitLine({ state }: { state: GameState }) {
  // The ground owns its screen; the line still stands there (a man
  // mid-crossing walks his ground too), as one compact row at the
  // top instead of the shell's bottom stack.
  const groundMode = useSyncExternalStore(subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot);
  // The wrapper itself must RETIRE when the last crossing lands
  // (drive-proven: touchdown leaves no transit-line-float standing),
  // so the null gate lives here, on the same 1 s display tick the
  // stack runs — the stack re-reads for its rows regardless.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  if (crossingsOf(state, Date.now()).length === 0) return null;

  return (
    <div
      data-testid="transit-line-float"
      className={
        // z-[45]: above the content panels and FAB (z-40 — the planet
        // sheet won the z-tie and ate the line's taps, drive-proven
        // Nov 14), below the Return-to-Avatar floater (z-50 — the
        // return door outranks the line where their bands overlap on
        // a phone, drive-proven the same morning), and below window
        // frames/trays (68–69) and modal sheets (70/71).
        "pointer-events-none fixed inset-x-0 z-[45] flex flex-col items-center gap-1.5 px-3 " +
        (groundMode
          ? "top-[calc(env(safe-area-inset-top)+6px)]"
          : "bottom-[calc(var(--spacing-nav)+var(--dock-h,0px)+env(safe-area-inset-bottom)+8px)]")
      }
    >
      {/* display:contents — the stack's rows stay direct flex
          children of this wrapper, exactly the layout the crossing
          drives proved; the stack itself owns the rows + card. */}
      <CrossingStack state={state} compact={groundMode} cardBelow={groundMode} rootClassName="contents" />
    </div>
  );
}
