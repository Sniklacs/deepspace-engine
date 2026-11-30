// settings-door pins: the request only lands while a host stands,
// the host flag is the render gate for host-only doors, and a release
// is idempotent (a double release never resurrects or double-lowers).
import { describe, expect, test } from "bun:test";
import {
  registerSettingsDoorHost,
  requestSettingsOpen,
  settingsDoorHostSnapshot,
  settingsOpenRequestsSnapshot,
  subscribeSettingsDoor,
} from "./settings-door";

describe("settings-door", () => {
  test("no host: a request is refused honestly and the flag reads down", () => {
    expect(settingsDoorHostSnapshot()).toBe(false);
    expect(requestSettingsOpen()).toBe(false);
  });

  test("host standing: requests land and count; the flag reads up", () => {
    const release = registerSettingsDoorHost();
    expect(settingsDoorHostSnapshot()).toBe(true);
    const before = settingsOpenRequestsSnapshot();
    expect(requestSettingsOpen()).toBe(true);
    expect(requestSettingsOpen()).toBe(true);
    expect(settingsOpenRequestsSnapshot()).toBe(before + 2);
    release();
    expect(settingsDoorHostSnapshot()).toBe(false);
    expect(requestSettingsOpen()).toBe(false);
  });

  test("a double release is a no-op, and subscribers hear the turns", () => {
    const heard: boolean[] = [];
    const unsub = subscribeSettingsDoor(() => heard.push(settingsDoorHostSnapshot()));
    const release = registerSettingsDoorHost();
    release();
    release();
    expect(settingsDoorHostSnapshot()).toBe(false);
    expect(heard).toEqual([true, false]);
    unsub();
  });
});
