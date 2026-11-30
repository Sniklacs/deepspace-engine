// device.test.ts — the device store's hydration contract (flow red E,
// 2026-10-22 fix wave). useSyncExternalStore compares snapshots by
// reference: a getServerSnapshot that mints a fresh object per call
// breaks that contract (React: "The result of getServerSnapshot should
// be cached to avoid an infinite loop") on every mount of the i18n
// provider. The other stores (window, chat) already keep a module-level
// SERVER_STATE; this pins the device store to the same discipline.
import { describe, expect, test } from "bun:test";
import {
  DEVICE_KEY,
  LEGACY_TEXT_SIZE_LARGE,
  LEGACY_TEXT_SIZE_LARGER,
  deviceDefaults,
  deviceServerSnapshot,
  deviceSnapshot,
  resetDeviceCache,
  setDeviceAutoFire,
  setDeviceAutoRun,
  setDeviceBurstAlerts,
  setDeviceHudText,
  setDeviceLookSens,
  setDeviceStickColor,
  setDeviceStickHome,
  setDeviceStickOpacity,
  setDeviceStickSize,
  setDeviceVoiceMicOpen,
} from "./device";

function fakeDevice(): Map<string, string> {
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
    location: { search: "" },
  };
  return store;
}

function dropDevice(): void {
  delete (globalThis as { window?: unknown }).window;
  resetDeviceCache();
}

describe("device server snapshot — cached, default-shaped", () => {
  test("the same reference comes back on every call", () => {
    expect(deviceServerSnapshot()).toBe(deviceServerSnapshot());
  });

  test("the snapshot is the defaults (the server has no device)", () => {
    const s = deviceServerSnapshot();
    const d = deviceDefaults();
    expect(s.lang).toBe(d.lang);
    expect(s.chosen).toBe(d.chosen);
    expect(s.quality).toBe(d.quality);
    expect(s.chatChime).toBe(d.chatChime);
    expect(s.burstAlerts).toBe(d.burstAlerts);
  });
});

describe("the fold-in: the retired text-size preset migrates into the HUD text dial (owner, Nov 10 2026)", () => {
  function seedRecord(store: Map<string, string>, rec: Record<string, unknown>): void {
    store.set(DEVICE_KEY, JSON.stringify(rec));
    resetDeviceCache();
  }

  test("the mapping pencils sit inside the dial's range", () => {
    expect(LEGACY_TEXT_SIZE_LARGE).toBe(1.15);
    expect(LEGACY_TEXT_SIZE_LARGER).toBe(1.3);
  });

  test("a device that never chose reads the design size (no migration)", () => {
    fakeDevice();
    try {
      resetDeviceCache();
      expect(deviceSnapshot().hudText).toBe(1);
    } finally {
      dropDevice();
    }
  });

  test("stored 'normal' is a no-op — the dial stays at the design size", () => {
    const store = fakeDevice();
    try {
      seedRecord(store, { textSize: "normal" });
      expect(deviceSnapshot().hudText).toBe(1);
    } finally {
      dropDevice();
    }
  });

  test("stored 'large' with no dial number of its own folds in at 1.15", () => {
    const store = fakeDevice();
    try {
      seedRecord(store, { textSize: "large" });
      expect(deviceSnapshot().hudText).toBe(LEGACY_TEXT_SIZE_LARGE);
    } finally {
      dropDevice();
    }
  });

  test("stored 'larger' with no dial number of its own folds in at 1.3 — the size carries over, never silently shrunk", () => {
    const store = fakeDevice();
    try {
      seedRecord(store, { textSize: "larger" });
      expect(deviceSnapshot().hudText).toBe(LEGACY_TEXT_SIZE_LARGER);
    } finally {
      dropDevice();
    }
  });

  test("an explicitly stored dial number WINS over the preset, both ways", () => {
    const store = fakeDevice();
    try {
      seedRecord(store, { textSize: "larger", hudText: 0.5 });
      expect(deviceSnapshot().hudText).toBe(0.5);
      seedRecord(store, { textSize: "normal", hudText: 1.25 });
      expect(deviceSnapshot().hudText).toBe(1.25);
    } finally {
      dropDevice();
    }
  });

  test("once the player sets the dial himself, the migrated record answers to the dial alone", () => {
    const store = fakeDevice();
    try {
      seedRecord(store, { textSize: "larger" });
      expect(deviceSnapshot().hudText).toBe(LEGACY_TEXT_SIZE_LARGER);
      setDeviceHudText(0.8);
      expect(deviceSnapshot().hudText).toBe(0.8);
      resetDeviceCache(); // next read comes from storage, not the session
      expect(deviceSnapshot().hudText).toBe(0.8);
      // the dead preset key may linger in storage, but nothing writes it anew
      const raw = JSON.parse(store.get(DEVICE_KEY) ?? "{}") as Record<string, unknown>;
      expect(raw.hudText).toBe(0.8);
    } finally {
      dropDevice();
    }
  });

  test("an unreadable preset value is no preset at all — the design size stands", () => {
    const store = fakeDevice();
    try {
      seedRecord(store, { textSize: "enormous" });
      expect(deviceSnapshot().hudText).toBe(1);
    } finally {
      dropDevice();
    }
  });
});

describe("the mic switch's standing position (owner 2026-11-08)", () => {
  test("default CLOSED on a device that never chose", () => {
    expect(deviceDefaults().voiceMicOpen).toBe(false);
  });

  test("the setter persists per device and the snapshot follows", () => {
    fakeDevice();
    try {
      resetDeviceCache();
      setDeviceVoiceMicOpen(true);
      expect(deviceSnapshot().voiceMicOpen).toBe(true);
      resetDeviceCache(); // next read comes from storage, not the session
      expect(deviceSnapshot().voiceMicOpen).toBe(true);
      setDeviceVoiceMicOpen(false);
      expect(deviceSnapshot().voiceMicOpen).toBe(false);
    } finally {
      dropDevice();
    }
  });
});

describe("the visible stick + auto instruments (owner's ruling, Nov 2 2026)", () => {
  test("defaults: a 112px ember stick at full opacity, no saved home, auto fire ON (Nov 20 2026 — the double-tap gesture must live by default), auto run ON", () => {
    const d = deviceDefaults();
    expect(d.stickSize).toBe(1);
    expect(d.stickOpacity).toBe(1);
    expect(d.stickColor).toBe("ember");
    expect(d.stickHome).toBeNull();
    expect(d.autoFire).toBe(true);
    expect(d.autoRun).toBe(true);
  });

  test("the SNAPSHOT reads auto fire ON from an empty record, and a stored OFF still wins (Nov 20 2026 — the snapshot coercion, not deviceDefaults, is what the pad reads)", () => {
    fakeDevice();
    try {
      resetDeviceCache();
      expect(deviceSnapshot().autoFire).toBe(true);
      setDeviceAutoFire(false);
      resetDeviceCache();
      expect(deviceSnapshot().autoFire).toBe(false);
      setDeviceAutoFire(true);
      resetDeviceCache();
      expect(deviceSnapshot().autoFire).toBe(true);
    } finally {
      dropDevice();
    }
  });

  test("every setter persists per device and the snapshot follows", () => {
    fakeDevice();
    try {
      resetDeviceCache();
      setDeviceStickSize(1.4);
      setDeviceStickOpacity(0.5);
      setDeviceStickColor("sky");
      setDeviceStickHome({ x: 0.82, y: 0.3 });
      setDeviceAutoFire(true);
      setDeviceAutoRun(false);
      const s = deviceSnapshot();
      expect(s.stickSize).toBe(1.4);
      expect(s.stickOpacity).toBe(0.5);
      expect(s.stickColor).toBe("sky");
      expect(s.stickHome).toEqual({ x: 0.82, y: 0.3 });
      expect(s.autoFire).toBe(true);
      expect(s.autoRun).toBe(false);
      resetDeviceCache(); // the next read comes from storage, not the session
      const r = deviceSnapshot();
      expect(r.stickSize).toBe(1.4);
      expect(r.stickHome).toEqual({ x: 0.82, y: 0.3 });
      expect(r.autoRun).toBe(false);
      setDeviceStickHome(null); // the reset: back to the default home
      expect(deviceSnapshot().stickHome).toBeNull();
    } finally {
      dropDevice();
    }
  });

  test("stored nonsense resolves to the defaults, never to a broken stick", () => {
    const store = fakeDevice();
    try {
      store.set(
        "dse.device.v1",
        JSON.stringify({
          stickSize: 99,
          stickOpacity: -2,
          stickColor: "plaid",
          stickHome: { x: 4, y: 0.5 },
          lookSens: 42,
        }),
      );
      resetDeviceCache();
      const s = deviceSnapshot();
      expect(s.stickSize).toBe(1.6); // clamped to the slider's top, not 99
      expect(s.stickOpacity).toBe(0.35); // clamped to the floor
      expect(s.stickColor).toBe("ember");
      expect(s.stickHome).toBeNull(); // out-of-range home is no home
      expect(s.lookSens).toBe(3); // the widened twirl range clamps at 3
      setDeviceLookSens(0.01);
      expect(deviceSnapshot().lookSens).toBe(0.3);
      setDeviceStickColor("plaid" as never);
      expect(deviceSnapshot().stickColor).toBe("ember"); // refused, unchanged
    } finally {
      dropDevice();
    }
  });
});

describe("burst alerts — the Settings toggle's wiring (owner 2026-10-27)", () => {
  test("default ON; the setter persists per device and the snapshot follows", () => {
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
      location: { search: "" },
    };
    try {
      resetDeviceCache();
      expect(deviceSnapshot().burstAlerts).toBe(true); // default ON
      setDeviceBurstAlerts(false);
      expect(deviceSnapshot().burstAlerts).toBe(false);
      resetDeviceCache(); // drop the cache: the next read comes from storage
      expect(deviceSnapshot().burstAlerts).toBe(false); // persisted, not session-only
      setDeviceBurstAlerts(true);
      expect(deviceSnapshot().burstAlerts).toBe(true);
    } finally {
      delete (globalThis as { window?: unknown }).window;
      resetDeviceCache();
    }
  });
});

// HUD DIALS (Nov 6 2026): the Display + Game Controls dials ride
// the same record — clamped, persisted, and stamped as CSS vars.
describe("device HUD dials", () => {
  test("clamps and round-trips hud scale, hud text, rotation, rail home", async () => {
    const { deviceSnapshot, setDeviceHudScale, setDeviceHudText, setDeviceRotSens, setDeviceRailHome, resetDeviceCache } =
      await import("./device");
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
      location: { search: "" },
    };
    try {
      resetDeviceCache();
      expect(deviceSnapshot().hudScale).toBe(1);
      expect(deviceSnapshot().hudText).toBe(1);
      expect(deviceSnapshot().rotSens).toBe(1);
      expect(deviceSnapshot().railHome).toBeNull();
      setDeviceHudScale(9);
      expect(deviceSnapshot().hudScale).toBe(1.5); // clamped to the dial's range
      setDeviceHudScale(0.75);
      setDeviceHudText(0.8);
      setDeviceRotSens(2.4);
      setDeviceRailHome({ x: 0.25, y: 0.4 });
      resetDeviceCache();
      const s = deviceSnapshot();
      expect(s.hudScale).toBe(0.75);
      expect(s.hudText).toBe(0.8);
      expect(s.rotSens).toBe(2.4);
      expect(s.railHome).toEqual({ x: 0.25, y: 0.4 });
      setDeviceRailHome(null);
      expect(deviceSnapshot().railHome).toBeNull();
    } finally {
      delete (globalThis as { window?: unknown }).window;
      resetDeviceCache();
    }
  });

  test("the down amendment: both size dials floor at 0.2 (owner, Nov 10 2026)", async () => {
    const { deviceSnapshot, setDeviceHudScale, setDeviceHudText, resetDeviceCache, HUD_SCALE_MIN, HUD_TEXT_MIN } =
      await import("./device");
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
      location: { search: "" },
    };
    try {
      resetDeviceCache();
      expect(HUD_SCALE_MIN).toBe(0.2);
      expect(HUD_TEXT_MIN).toBe(0.2);
      // A typed 0.2 stands exactly — the floor is his, not a clamp above it.
      setDeviceHudScale(0.2);
      setDeviceHudText(0.2);
      expect(deviceSnapshot().hudScale).toBe(0.2);
      expect(deviceSnapshot().hudText).toBe(0.2);
      // Below the floor clamps TO the floor, never below it.
      setDeviceHudScale(0.05);
      setDeviceHudText(0);
      expect(deviceSnapshot().hudScale).toBe(0.2);
      expect(deviceSnapshot().hudText).toBe(0.2);
      resetDeviceCache();
      const s = deviceSnapshot();
      expect(s.hudScale).toBe(0.2);
      expect(s.hudText).toBe(0.2);
    } finally {
      delete (globalThis as { window?: unknown }).window;
      resetDeviceCache();
    }
  });

  test("the boom zoom stands on the record (camera build, Nov 9 2026)", async () => {
    const { deviceSnapshot, setDeviceBoomZoom, resetDeviceCache } = await import("./device");
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
      location: { search: "" },
    };
    try {
      resetDeviceCache();
      // A device that never chose reads the shipped stand.
      expect(deviceSnapshot().boomZoomM).toBe(6.5);
      // The pinch/wheel's write clamps into the band at write.
      setDeviceBoomZoom(500);
      expect(deviceSnapshot().boomZoomM).toBe(60);
      setDeviceBoomZoom(1);
      expect(deviceSnapshot().boomZoomM).toBe(4);
      // And the zoom he set STANDS across a fresh read of the record.
      setDeviceBoomZoom(24);
      resetDeviceCache();
      expect(deviceSnapshot().boomZoomM).toBe(24);
    } finally {
      delete (globalThis as { window?: unknown }).window;
      resetDeviceCache();
    }
  });
});

describe("the radar's own size (owner, Nov 15 2026 — 'sizable by itself')", () => {
  test("default is the design size (1) — nobody's radar moves until he resizes it", async () => {
    const { deviceSnapshot, deviceDefaults, resetDeviceCache } = await import("./device");
    try {
      resetDeviceCache();
      expect(deviceSnapshot().radarScale).toBe(1);
      expect(deviceDefaults().radarScale).toBe(1);
    } finally {
      resetDeviceCache();
    }
  });

  test("the setter persists per device, clamps to the band, and never touches the HUD dials", async () => {
    const { deviceSnapshot, setDeviceRadarScale, resetDeviceCache, RADAR_SCALE_MIN, RADAR_SCALE_MAX } =
      await import("./device");
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
      location: { search: "" },
    };
    try {
      resetDeviceCache();
      // The band is the amendment's: floor ≈ a pocket glass, ceiling ≈
      // a disc a fingertip can pick one mark out of, on a phone.
      expect(RADAR_SCALE_MIN).toBeLessThan(0.5);
      expect(RADAR_SCALE_MAX).toBe(2.5);
      setDeviceRadarScale(99);
      expect(deviceSnapshot().radarScale).toBe(RADAR_SCALE_MAX); // clamped at write
      setDeviceRadarScale(0.01);
      expect(deviceSnapshot().radarScale).toBe(RADAR_SCALE_MIN);
      setDeviceRadarScale(1.8);
      resetDeviceCache();
      const s = deviceSnapshot();
      expect(s.radarScale).toBe(1.8); // stands across a fresh read
      // Decoupled: writing the radar never moves the HUD dials.
      expect(s.hudScale).toBe(1);
      expect(s.hudText).toBe(1);
      // A nonsense stored value resolves to the design size, never a broken radar.
      store.set("dse.device.v1", JSON.stringify({ radarScale: "huge" }));
      resetDeviceCache();
      expect(deviceSnapshot().radarScale).toBe(1);
    } finally {
      delete (globalThis as { window?: unknown }).window;
      resetDeviceCache();
    }
  });
});
