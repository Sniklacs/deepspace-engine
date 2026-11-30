// settings-door.ts — THE SETTINGS DOOR'S SIGNAL (owner, Nov 8 2026:
// "make sure that people know what the settings area is — that they
// know that they can go and change things. That's very important.").
//
// The Settings SHEET has exactly one home: routes/play.tsx owns its
// open state and renders the one sheet (with the player's avatar
// section and the shell's mute wired in). But the DOORS to it stand on
// surfaces play.tsx does not render — the ground rail inside
// GroundView, the teaching beat's "Open Settings" button — so those
// surfaces cannot call a prop. They ask here instead, the same shape
// as the door-guide registry in ground-mode.ts: a surface REQUESTS,
// the host (play.tsx) is subscribed for its mounted life and opens
// its one sheet.
//
// The HOST FLAG is the honest half of the pair: play.tsx raises it
// while its subscription lives, and a door that only works when a
// host stands (the ground rail's tab) renders only while the flag
// stands — a button that can do nothing is never shown (Button Law).
// House store pattern: a plain subscribe/getSnapshot module, no
// provider, no React in the signal itself.

let hostMounted = false;
let requests = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken subscriber must not break the door */
    }
  }
}

export function subscribeSettingsDoor(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Is a host standing — a mounted play.tsx that will answer a
 *  request by opening its Settings sheet? Doors that exist only to
 *  make this request render only while this reads true. */
export function settingsDoorHostSnapshot(): boolean {
  return hostMounted;
}

export function settingsDoorHostServerSnapshot(): boolean {
  return false;
}

/** The host's side of the registry: play.tsx raises the flag on
 *  mount and lowers it on unmount, through the returned release. */
export function registerSettingsDoorHost(): () => void {
  if (!hostMounted) {
    hostMounted = true;
    emit();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (hostMounted) {
      hostMounted = false;
      emit();
    }
  };
}

/** Ask for the Settings sheet. Returns true when a host stood to hear
 *  it (the sheet will open); false when no host is mounted, so a
 *  caller that must answer the tap some other way can tell. */
export function requestSettingsOpen(): boolean {
  if (!hostMounted) return false;
  requests += 1;
  emit();
  return true;
}

/** How many requests have been made while a host stood — the host
 *  watches this counter; a change is a request arriving. */
export function settingsOpenRequestsSnapshot(): number {
  return requests;
}
