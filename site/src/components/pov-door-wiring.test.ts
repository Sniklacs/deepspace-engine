// pov-door-wiring.test.ts — source pins for the POV door (owner,
// Nov 30 2026: POV anytime, in any place, a floating button; the
// exit returns the player to exactly where he stood). The store's
// contracts are unit-tested in game/pov-request.test.ts; these pins
// hold the WIRING — the failure this build exists to fix was never
// a missing kernel, it was doors that existed and did not present:
// a mounted button, a router that notes the origin, hosts that
// consume and open, a GroundView that crosses and answers exits,
// and the Globe's center-on-home finally selecting the colony its
// own tab stands on. Source pins follow the PlanetSheet precedent.
// Run: bun test site/src/components/pov-door-wiring.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");

const play = read("../routes/play.tsx");
const button = read("PovButton.tsx");
const globe = read("WorldGlobe.tsx");
const ground = read("GroundView.tsx");
const cradle = read("screens/CradleScreen.tsx");
const homePage = read("HomeGroundPage.tsx");
const beachhead = read("BeachheadView.tsx");
const circuit = read("CircuitPage.tsx");
const sitePage = read("SiteGroundPage.tsx");
const subList = read("CradleSubColonies.tsx");
const subPage = read("SubColonySectionPage.tsx");
const arrival = read("ArrivalPage.tsx");

describe("the floating button stands on every surface", () => {
  test("play.tsx mounts PovButton once at the shell root, beside ReturnToAvatar", () => {
    expect(play).toContain('import PovButton from "../components/PovButton";');
    expect(play).toContain("<PovButton state={state} />");
    const rta = play.indexOf("<ReturnToAvatar");
    const pov = play.indexOf("<PovButton");
    expect(rta).toBeGreaterThan(-1);
    expect(pov).toBeGreaterThan(rta);
  });

  test("the button carries an enter face and an exit face (no dead end)", () => {
    expect(button).toContain('data-testid="pov-enter"');
    expect(button).toContain('data-testid="pov-exit"');
    expect(button).toContain("requestPovEntry(target)");
    expect(button).toContain("requestPovExit()");
  });

  test("the button never yields to ground mode — on the ground it IS the door", () => {
    expect(button).not.toContain("if (groundMode) return null");
    // It yields only to a door-crossed stand already up (no session).
    expect(button).toContain("if (standUp) return null");
  });

  test("the button's target is the presence stand, else the home ground", () => {
    expect(button).toContain("view.stand?.groundId ?? homeGroundOf(state)?.id ?? null");
  });
});

describe("the shell routes the entry and answers the exit (the Wire)", () => {
  test("the router notes the origin tab before switching, once per entry", () => {
    expect(play).toContain("notePovOrigin(req.nonce, tabRef.current)");
    expect(play).toContain("povNotedNonceRef.current === req.nonce");
    expect(play).toContain("subscribePovEntries(route)");
  });

  test("the router walks the presence router's own ground→tab table", () => {
    expect(play).toContain('gid === homeGroundOf(state)?.id || gid.startsWith("subsec-")');
    expect(play).toContain('gid.startsWith(SITE_GROUND_PREFIX)) switchTab("circuit")');
    expect(play).toContain('gid.startsWith("xw:")');
  });

  test("the exit answer restores the noted origin tab and ends the session", () => {
    expect(play).toContain("switchTab(s.originTab as Tab)");
    expect(play).toContain("endPovSession()");
    // An arrival page this door opened closes behind him.
    expect(play).toContain('if (s.groundId.startsWith("xw:")) setArrivalWorldId(null);');
  });
});

describe("every ground host consumes, opens in the stand, and closes on the session's end", () => {
  test("CradleScreen: home ground — consume, intent, session, wire back", () => {
    expect(cradle).toContain("consumePovEntry(req.nonce)");
    expect(cradle).toContain("startPovSession(homeId, req.nonce, povOriginFor(req.nonce))");
    expect(cradle).toContain("povIntent={povIntent}");
    expect(cradle).toContain("if (povIntent !== null && !povSessionSnapshot())");
    // The standing ground owns its own entry — the host skips it.
    expect(cradle).toContain("if (groundOpenRef.current) return;");
  });

  test("HomeGroundPage rides the intent into GroundView", () => {
    expect(homePage).toContain("povIntent={povIntent ?? null}");
  });

  test("BeachheadView: select, raise, intent, session, wire back", () => {
    expect(beachhead).toContain("consumePovEntry(req.nonce)");
    expect(beachhead).toContain("startPovSession(req.groundId, req.nonce, povOriginFor(req.nonce))");
    expect(beachhead).toContain("povIntent={povIntent}");
    expect(beachhead).toContain("if (onGroundRef.current && bhIdRef.current === req.groundId) return;");
  });

  test("CircuitPage → SiteGroundPage: site grounds", () => {
    expect(circuit).toContain("consumePovEntry(req.nonce)");
    expect(circuit).toContain("startPovSession(req.groundId, req.nonce, povOriginFor(req.nonce))");
    expect(circuit).toContain("povIntent={povIntent}");
    expect(sitePage).toContain("povIntent={povIntent ?? null}");
  });

  test("CradleSubColonies → SubColonySectionPage: sections", () => {
    expect(subList).toContain("consumePovEntry(req.nonce)");
    expect(subList).toContain("startPovSession(req.groundId, req.nonce, povOriginFor(req.nonce))");
    expect(subList).toContain("povIntent={povIntent}");
    expect(subPage).toContain("povIntent={povIntent ?? null}");
  });

  test("ArrivalPage: reads the entry before GroundView mounts, starts the session", () => {
    expect(arrival).toContain("req && req.groundId === record.id ? req.nonce : null");
    expect(arrival).toContain("startPovSession(record.id, req.nonce, povOriginFor(req.nonce))");
    expect(arrival).toContain("povIntent={povIntent}");
  });
});

describe("GroundView crosses, answers, and publishes the stand", () => {
  test("the host's intent crosses through the command door on mount", () => {
    expect(ground).toContain("crossDoor(commandDoorCrossing(scene.door))");
    expect(ground).toContain("povCrossedNonceRef.current === povIntent");
  });

  test("a standing ground consumes an entry naming its own ground, in place", () => {
    expect(ground).toContain("if (!req || req.groundId !== beachhead.id) return;");
    expect(ground).toContain("startPovSession(beachhead.id, req.nonce, null)");
    expect(ground).toContain("if (povIntent) return; // a host claimed this mount");
  });

  test("the stand's step-back asks the session's exit while a session stands", () => {
    expect(ground).toContain("const exitStand = () => {");
    expect(ground).toContain("if (s.originTab) {\n        requestPovExit();");
    expect(ground).toContain('if (camModeRef.current === "overland") exitStand();');
  });

  test("the stand publishes itself so the button can yield or wear the exit", () => {
    expect(ground).toContain('setPovStandUp(camMode === "overland")');
  });
});

describe("the Globe's own-colony tab now presents on centering", () => {
  test("centerOnHome selects home as it centers (button ≡ marker tap)", () => {
    const at = globe.indexOf("const centerOnHome = useCallback(");
    expect(at).toBeGreaterThan(-1);
    const body = globe.slice(at, at + 900);
    expect(body).toContain('setSelectedId("home")');
    expect(body).toContain("flyToPose(target.spin, target.tilt, view.current.scale)");
  });
});
