// circuit-signpost.test.ts — regression pins for the CIRCUIT SIGNPOST
// (owner 2026-10-24): every site entry outside the Circuit Map carries a
// small BUTTON — "More details in the Circuit Map" — that routes straight
// to the Circuit Map carrying the site's id; on arrival the clicked node
// is centered and ringed (clearing on the next interaction); and the
// trip remembers its origin, so the Circuit's back returns the player to
// the surface they left (picker reopened if they left from the picker).
// REPOINTED (Nov 23 2026): the Circuit's standalone destination is
// retired — the signpost now reads "More details in Operations" and the
// route lands in the Operations Room with the site selected + pulsed;
// the return leg remembers the origin exactly as before. The Circuit
// pins below that concern CircuitPage's ground-host machinery (the
// site-ground return path) still stand — that host did not retire.
// Source-pins follow the warroom-laws.test.ts precedent. Assertions use
// .includes() only — never toContain-family matchers (typecheck guard).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const button = read("CircuitDetailsButton.tsx");
const pad = read("SiteLaunchPad.tsx");
const circuit = read("CircuitPage.tsx");
const globe = read("WorldGlobe.tsx");
const worldMap = read("WorldMapView.tsx");
const play = read("../routes/play.tsx");
const ops = read("rooms/OperationsRoom.tsx");
const count = (src: string, needle: string) => src.split(needle).length - 1;

describe("the signpost button itself", () => {
  test("is a real button with a per-site testid and the owner's wording", () => {
    expect(button.includes("data-testid={`circuit-details-${zoneId}`}")).toBe(true);
    expect(button.includes('t("play.zones.circuitDetails", "More details in Operations")')).toBe(true);
  });
  test("holds the Button Law's 44px tap height", () => {
    expect(button.includes("min-h-11")).toBe(true);
  });
  test("never doubles as a site selection (stopPropagation before the route)", () => {
    expect(button.includes("e.stopPropagation()")).toBe(true);
    expect(button.includes("onOpen(zoneId)")).toBe(true);
  });
  test("the label is translated in every shipped catalogue", () => {
    for (const lang of ["en", "es", "fa", "pt-BR", "ru"]) {
      const cat = read(`../game/i18n/langs/${lang}.ts`);
      expect(cat.includes('"play.zones.circuitDetails"')).toBe(true);
    }
  });
});

describe("every site entry outside the Circuit carries the button", () => {
  test("Exploration: destination header, picker rows, mild rows, hangar rows (locked + unlocked)", () => {
    // destination header (the selected zone, under its yield line)
    expect(play.includes("<CircuitDetailsButton zoneId={selZone.id} onOpen={(z) => onOpenCircuit(z)} />")).toBe(true);
    // picker rows — launched from the picker, so the return reopens it
    expect(play.includes("<CircuitDetailsButton zoneId={z.id} onOpen={(id) => onOpenCircuit(id, true)} />")).toBe(true);
    // mild rows + hangar rows share the plain per-zone form (x3: mild, hangar locked, hangar unlocked)
    expect(count(play, "<CircuitDetailsButton zoneId={z.id} onOpen={(id) => onOpenCircuit(id)} />")).toBe(3);
  });
  test("the shared launch pad renders it only when a surface wires the route", () => {
    expect(pad.includes("onOpenCircuit?: (zoneId: string) => void")).toBe(true);
    expect(pad.includes("{onOpenCircuit && (")).toBe(true);
    expect(pad.includes("<CircuitDetailsButton zoneId={zone.id} onOpen={onOpenCircuit} />")).toBe(true);
  });
  test("the globe's site sheet wires it through WorldMapView → WorldGlobe → pad", () => {
    expect(worldMap.includes("onOpenCircuitSite?: (zoneId: string) => void")).toBe(true);
    expect(worldMap.includes("onOpenCircuitSite={onOpenCircuitSite}")).toBe(true);
    expect(globe.includes("onOpenCircuitSite?: (zoneId: string) => void")).toBe(true);
    expect(globe.includes("<SiteLaunchPad state={globeState} zone={marker.ref.zone} onLaunch={onLaunchExpedition} onCraft={onCraftSite} onOpenCircuit={onOpenCircuitSite} onPrepare={onPrepareSite ? (zone, sci) => onPrepareSite(zone.id, sci) : undefined} onQueueRun={onQueueExpedition} onDropQueuedRun={onDropQueuedRun} onClearExplorationQueue={onClearExplorationQueue} />")).toBe(true);
    expect(play.includes("onOpenCircuitSite={(z) => openCircuitForSite(z)}")).toBe(true);
  });
  test("the Circuit Map's own node sheet does NOT carry it (never points at itself)", () => {
    // The mount grew the Prepare doors (owner 2026-10-24) — it is pinned
    // by its parts now, and the never-points-at-itself rule below is the
    // assertion that carries this test's name.
    expect(circuit.includes("zone={padZone}")).toBe(true);
    expect(circuit.includes("onLaunch={onLaunchExpedition}")).toBe(true);
    expect(circuit.includes("onPrepare={onPrepareExpedition ? (zone, sci) => onPrepareExpedition(zone.id, sci) : undefined}")).toBe(true);
    expect(circuit.includes("onOpenCircuit")).toBe(false);
  });
});

describe("the route carries the site, and the arrival centers + rings its node", () => {
  test("play.tsx owns the one route: focus id + remembered origin + the Operations tab", () => {
    expect(play.includes("const openCircuitForSite = (zoneId: string, fromPicker = false) => {")).toBe(true);
    expect(play.includes("setOpsFocusZoneId(zoneId);")).toBe(true);
    expect(play.includes("setOpsReturn({ tab, picker: fromPicker });")).toBe(true);
    expect(play.includes('setTab("room-operations");')).toBe(true);
    expect(play.includes("focusZoneId={opsFocusZoneId}")).toBe(true);
    expect(play.includes("focusZoneId={circuitFocusZoneId}")).toBe(true);
  });
  test("the arrived site pulses in the tear, and the focus is consumed once", () => {
    expect(ops.includes("ops-focus-ring")).toBe(true);
    expect(ops.includes("onFocusConsumed?.()")).toBe(true);
    expect(play.includes("onFocusConsumed={() => setOpsFocusZoneId(null)}")).toBe(true);
  });
  test("the Circuit finds the node by zone id, zooms to it, and centers it", () => {
    expect(circuit.includes("focusZoneId?: string | null")).toBe(true);
    expect(circuit.includes("circuit.nodes.find((n) => n.zoneId === focusZoneId)")).toBe(true);
    expect(circuit.includes("setZoom(2);")).toBe(true);
    // centering is keyed on the focus node and size-guarded (a one-shot
    // pending flag was consumed by a transient mid-switch layout pass at
    // the wrong scale in the first drive — never again)
    expect(circuit.includes("const centeredForRef = useRef<string | null>(null);")).toBe(true);
    expect(circuit.includes("if (!focusNodeId || centeredForRef.current === focusNodeId) return;")).toBe(true);
    expect(circuit.includes("if (Math.abs(inner.clientWidth - ISLAND_W * scale) > 2) {")).toBe(true);
    expect(circuit.includes("if (++tries <= 30) raf = requestAnimationFrame(attempt);")).toBe(true);
    expect(circuit.includes("const c = islandPos(node.id);")).toBe(true);
    expect(circuit.includes("(c.x / ISLAND_W) * inner.clientWidth - stage.clientWidth / 2")).toBe(true);
    expect(circuit.includes("(c.y / ISLAND_H) * inner.clientHeight - stage.clientHeight / 2")).toBe(true);
    expect(circuit.includes("centeredForRef.current = focusNodeId;")).toBe(true);
  });
  test("the arrived node rings in the map's SMIL idiom, and the ring clears on interaction", () => {
    expect(circuit.includes('data-testid="circuit-focus-ring"')).toBe(true);
    expect(circuit.includes("{n.id === focusNodeId && (")).toBe(true);
    expect(circuit.includes("onPointerDown={() => { if (focusNodeId) setFocusNodeId(null); }}")).toBe(true);
    expect(circuit.includes("onClick={() => { setFocusNodeId(null); setSel(n.id === sel ? null : n.id); sound.tab(); }}")).toBe(true);
  });
  test("the focus is consumed once — a later plain entry never replays it", () => {
    expect(circuit.includes("onFocusConsumed?.();")).toBe(true);
    expect(play.includes("onFocusConsumed={() => setCircuitFocusZoneId(null)}")).toBe(true);
    expect(play.includes('if (t === "circuit") { setCircuitFocusZoneId(null); setCircuitOrigin(null); setCircuitSheetZoneId(null); }')).toBe(true);
  });
});

describe("the return leg remembers where the player came from", () => {
  test("the Circuit's close returns to the origin surface, not a generic landing", () => {
    expect(play.includes('const back = circuitOrigin?.tab ?? "colony";')).toBe(true);
    expect(play.includes("switchTab(back);")).toBe(true);
  });
  test("Operations' leave returns to the signpost's origin the same way", () => {
    expect(play.includes('const back = opsReturn?.tab ?? "camp";')).toBe(true);
    expect(play.includes("if (opsReturn?.picker) setExpPickerSignal(Date.now());")).toBe(true);
  });
  test("a picker-launched trip reopens the picker on return", () => {
    expect(play.includes("if (circuitOrigin?.picker) setExpPickerSignal(Date.now());")).toBe(true);
    expect(play.includes("pickerReopenSignal={expPickerSignal}")).toBe(true);
    expect(play.includes("if (pickerReopenSignal) {")).toBe(true);
    expect(play.includes("setPickerOpen(true);")).toBe(true);
    expect(play.includes("onPickerReopenConsumed?.();")).toBe(true);
  });
  test("the destination survives the trip (PlayPage owns expZoneId)", () => {
    expect(play.includes("onOpenCircuit={(z, fromPicker) => openCircuitForSite(z, fromPicker)}")).toBe(true);
  });
});
