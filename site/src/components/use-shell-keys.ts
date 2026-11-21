// use-shell-keys.ts — THE SHELL KEYS (keyboard map, Hans Nov 21 2026).
//
// Mounted once in AppShell, over every /play surface. These are the keys
// that belong to the frame, not to any one surface:
//
//   Esc   — close the TOP window (the window store's own closeWindow).
//           The Exit Law on a key: when a window stands, Esc takes it
//           down and nothing else answers; when none stands, Esc passes
//           through to the surface's own back (the ground's door
//           guidance, a sheet's close, the map desk) untouched.
//   B / H — the Battles / Rallies windows: the FABs' exact bodies
//           (sound.click + openWindow), so the key and the button can
//           never drift apart.
//   M     — the star map: the Atlas button's exact standing rule
//           (it stands down on the world tab and in ground mode, so
//           does the key — a key is never a death-dodge off the ground).
//   Enter — write on comms: focus the standing comms text field (the
//           ground's hail field or the comms window's), opening the
//           comms window when no field stands.
//   V     — hold to talk, on the surfaces where no ground or battle mic
//           owns the key: the comms window's mic, through its own
//           toggle lane (down starts, up stops — and only a talk this
//           key started does this key stop).
//
// THE FOCUS GUARD stands over all of it: while the player types in any
// text field, these keys do nothing at all (Esc included — a field's
// own rules rule it). A standing modal dialog owns its keys too.
// Browser/OS chords (Ctrl/Alt/Cmd) are never game keys.

import { useEffect, useRef } from "react";
import {
  closeWindow,
  openWindow,
  windowSnapshot,
} from "../game/windows/window-store";
import { sound } from "../game/sound";
import {
  focusByTestId,
  isBrowserChord,
  isTypingTarget,
  overlayDialogStands,
  pressTestId,
  standingByTestId,
} from "../game/keyboard";
import type { Tab } from "../game/nav-slots";

export function useShellKeys(opts: {
  tab: Tab;
  groundMode: boolean;
  onSwitch: (tab: Tab) => void;
}): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  /** Did THIS key start the shell's talk? Only then may its release stop it. */
  const vTalkRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return; // the focus guard
      if (isBrowserChord(e)) return;
      if (overlayDialogStands()) return; // a sheet owns ALL its keys
      const { tab, groundMode, onSwitch } = optsRef.current;

      if (e.code === "Escape") {
        const open = windowSnapshot().windows.filter((w) => !w.minimized);
        if (open.length === 0) return; // the surface's own back answers
        const top = open.reduce((a, b) => (b.z > a.z ? b : a));
        closeWindow(top.id);
        sound.click();
        e.preventDefault();
        e.stopPropagation(); // one door answers — never two
        return;
      }

      if (e.repeat) return;

      switch (e.code) {
        case "KeyB":
          sound.click();
          openWindow("battles");
          e.preventDefault();
          break;
        case "KeyH":
          sound.click();
          openWindow("rallies");
          e.preventDefault();
          break;
        case "KeyM":
          // The Atlas's standing rule, exactly: not on the world tab,
          // not in ground mode (no map-jump off the ground — the door
          // is the way home there, and a key is never a death-dodge),
          // and not under a fullscreen battle (the scene covers the
          // Atlas there, so the key stands down with it).
          if (tab !== "world" && !groundMode && !standingByTestId("battle-scene-fullscreen")) {
            sound.click();
            onSwitch("world");
            e.preventDefault();
          }
          break;
        case "Enter": {
          // Write on comms: a standing field first (the ground's hail
          // field, the comms window's lane); open the window when none
          // stands, then focus the field it raises.
          if (focusByTestId("ground-comms-input")) {
            e.preventDefault();
            break;
          }
          if (focusByTestId("comms-window-input")) {
            e.preventDefault();
            break;
          }
          sound.click();
          openWindow("comms");
          e.preventDefault();
          requestAnimationFrame(() => {
            focusByTestId("comms-window-input");
          });
          break;
        }
        case "KeyV": {
          // Ground and battle own their mics (their own V handlers);
          // the shell's V talks only through the comms window's mic,
          // and only while that window stands. A battle owns V whenever
          // its console is in the tree at all — stashed or standing —
          // because its own handler raises the console to talk.
          if (groundMode) return;
          if (typeof document !== "undefined" && document.querySelector('[data-testid="voice-console"]')) return;
          if (pressTestId("comms-window-mic")) vTalkRef.current = true;
          break;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "KeyV") return;
      if (!vTalkRef.current) return;
      vTalkRef.current = false;
      // The toggle lane: the press that started the talk, pressed again,
      // ends it — the button's own stop.
      pressTestId("comms-window-mic");
    };
    // Capture phase: the shell is the frame — its Esc must be able to
    // take a window down before a surface's bubble-phase listener can
    // answer the same press with a second door.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, []);
}
