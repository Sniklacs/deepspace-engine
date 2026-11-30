import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import StarMap from "~/components/StarMap";
import BetaSignupPanel from "~/components/BetaSignupPanel";
import BetaSignupDoor from "~/components/BetaSignupDoor";
import LandingCollage from "~/components/LandingCollage";
import SiteFooter from "~/components/shell/SiteFooter";
import { useT } from "~/components/i18n/I18n";
import { sound } from "~/game/sound";
import { musicSilenceClaimed, onMusicSilenceChange } from "~/game/music-silence";
import { commsDuckFactor, subscribeCommsDuck } from "~/game/audio/comms-duck";
import type { KnownServer } from "~/game/servers";
import { resolveDoorTarget } from "~/game/portal-doors";
import { buildDoorArrivalUrl } from "~/game/door-stash";
import { deviceSnapshot } from "~/game/i18n";
import { IS_PORTAL_BUILD } from "~/game/site-origin";
import { introServedThisSession, markIntroServed } from "~/game/intro-served";

/**
 * Hans's intro sequence (owner-directed, Oct 11 2026; front door rebuilt
 * Oct 25 2026 — the Art-First ruling: "redo the whole freaking front
 * page… make it art").
 *
 *   gate   → THE COLLAGE (LandingCollage): the artwork IS the first page —
 *            the full title over the game's art, moving like weather.
 *            Its TAP TO ENTER is also the user gesture browsers require
 *            for audio.
 *   voice  → black screen + Hans's voice clip ("My friends... get ready for... HELL!")
 *   dark   → 4s of darkness after the clip
 *   reveal → music starts; 2s later the solar system fades in
 *   done   → StarMap (planet/race select) is the landing page
 *
 * Skippable at every step after the gate (tap anywhere / Skip button).
 */

type Phase = "gate" | "voice" | "dark" | "reveal" | "done";

const VOICE_SRC = "/audio/intro-hell.m4a";
const DARK_PAUSE_MS = 4000; // Hans: 3–5s of darkness after the clip
const MUSIC_LEAD_MS = 5000; // music starts 5s before the solar system fades in — let it breathe
const VOICE_TIMEOUT_MS = 14000; // safety if the clip can't play / onended never fires
const FADE_MS = 1600;

/**
 * Hans's intro music program (owner-directed, Oct 13 2026): two of his
 * tracks back to back — Track 8 first, then Track 10 — then the pair loops.
 * Both at the same program level; the old two-layer mix is gone.
 */
const INTRO_TRACK_SRCS = ["/audio/intro-track-1.m4a", "/audio/intro-track-2.m4a"] as const;
const MUSIC_VOLUME = 1.0; // MAXED 2026-11-01 (owner's order) — was 0.8, the old main loop's program level
/** The AUDIO PRIORITY LAW (owner 2026-11-11): the music's live level is
 *  its program level folded by the comms duck — while the player is on
 *  comms (mic open or a voice room joined), the music steps out of the
 *  way to COMMS_DUCK_LEVEL and returns when comms closes. The silence
 *  claims (the prologue law) still STOP it outright; the duck only
 *  ever scales what plays. */
function musicLevel(): number {
  return MUSIC_VOLUME * commsDuckFactor();
}
let introTrackEls: HTMLAudioElement[] | null = null;
let musicChainActive = false;
let musicFadeTimer: number | null = null;

function getIntroTrackEls(): HTMLAudioElement[] {
  if (!introTrackEls) {
    introTrackEls = INTRO_TRACK_SRCS.map((src) => {
      const el = new Audio(src);
      el.preload = "auto";
      el.volume = MUSIC_VOLUME;
      return el;
    });
    // Hard cut at the seam: when one track ends, the next starts; after the
    // second, the pair loops back to the first. Chained on `ended` only —
    // no timers to drift, nothing to glitch.
    introTrackEls[0].onended = () => {
      if (musicChainActive) playIntroTrack(1);
    };
    introTrackEls[1].onended = () => {
      if (musicChainActive) playIntroTrack(0);
    };
  }
  return introTrackEls;
}

function playIntroTrack(index: 0 | 1): void {
  // Never advance the chain while a music silence claim stands (the
  // prologue film is up — see suspendIntroMusic below).
  if (musicSilenceClaimed()) return;
  const el = getIntroTrackEls()[index];
  try {
    el.currentTime = 0;
    el.volume = musicLevel();
    void el.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

/** The slow fade-in the old main loop had, from the element's
 *  current volume to the program level — read LIVE each tick, so a
 *  comms duck landing mid-fade bends the target instead of fighting. */
function fadeInTrack(el: HTMLAudioElement): void {
  if (musicFadeTimer !== null) window.clearInterval(musicFadeTimer);
  let v = el.volume;
  musicFadeTimer = window.setInterval(() => {
    const target = musicLevel();
    v += 0.05;
    if (v >= target) {
      el.volume = target;
      if (musicFadeTimer !== null) window.clearInterval(musicFadeTimer);
      musicFadeTimer = null;
    } else {
      el.volume = v;
    }
  }, 200);
}

/** On a comms-duck change, walk every live track element to the new
 *  level in small steps (no clicks) — down when comms opens, back up
 *  to the full program level when it closes. */
let duckRampTimer: number | null = null;
function rampIntroVolumes(): void {
  if (!introTrackEls) return;
  if (duckRampTimer !== null) window.clearInterval(duckRampTimer);
  duckRampTimer = window.setInterval(() => {
    const target = musicLevel();
    let settled = true;
    for (const el of introTrackEls ?? []) {
      if (el.paused) continue;
      const d = target - el.volume;
      if (Math.abs(d) <= 0.04) {
        el.volume = target;
      } else {
        el.volume += Math.sign(d) * 0.04;
        settled = false;
      }
    }
    if (settled) {
      if (duckRampTimer !== null) window.clearInterval(duckRampTimer);
      duckRampTimer = null;
    }
  }, 40);
}

function startIntroMusic(): void {
  // THE MUSIC SILENCE CLAIM: if the prologue film is standing, the
  // start is deferred — the intent is remembered and honored when the
  // last claim releases, so the landing ends up with exactly the
  // music state it would have had.
  if (musicSilenceClaimed()) {
    deferredMusicStart = true;
    musicChainActive = true;
    return;
  }
  try {
    musicChainActive = true;
    const first = getIntroTrackEls()[0];
    first.currentTime = 0;
    first.volume = 0;
    void first.play().then(() => {
      // Same slow fade-in the old main loop had.
      fadeInTrack(first);
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

/** Go FULLSCREEN (Hans, Oct 12 2026): no browser chrome, all game.
 *  Must be called from a user gesture (the entry taps qualify). */
function goFullscreen(): void {
  try {
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      void el.requestFullscreen({ navigationUI: "hide" }).catch(() => {
        void el.requestFullscreen().catch(() => {});
      });
    }
  } catch {
    /* ignore */
  }
}

function stopIntroMusic(): void {
  // Kill the chain first so a pending `ended` can never start the next
  // track, then stop BOTH elements — including the one not yet playing.
  // An explicit stop also wins over any standing silence claim: a
  // later release must never resurrect music the player stopped.
  musicSnapshot = null;
  deferredMusicStart = false;
  musicChainActive = false;
  if (musicFadeTimer !== null) {
    window.clearInterval(musicFadeTimer);
    musicFadeTimer = null;
  }
  try {
    if (introTrackEls) {
      for (const el of introTrackEls) {
        el.pause();
        el.currentTime = 0;
      }
    }
  } catch {
    /* ignore */
  }
}

/**
 * THE MUSIC SILENCE CLAIM (owner order, Nov 8 2026 — "When the
 * prologue plays or is showing, stop the music"): while the prologue
 * film stands — through ANY door (the every-login serve, the Settings
 * replay, the Cradle replay, the door battle's exit) — this landing
 * music is STOPPED. The film takes the claim itself at its mount seam
 * (game/music-silence.ts), so no door can forget; this module only
 * obeys the transitions.
 *
 * Suspending snapshots exactly what was playing; releasing restores
 * exactly that — the playing track resumes where it stood, a start
 * that was deferred by the claim begins, and music that was NOT on is
 * never turned on. The film's own narration (his voice with its woven
 * bed, exactly as produced) is a different asset on a different
 * element and is never touched here.
 */
let musicSnapshot: { chainWasActive: boolean; playingIndex: number } | null = null;
let deferredMusicStart = false;

function suspendIntroMusic(): void {
  if (musicSnapshot) return;
  let playingIndex = -1;
  try {
    if (introTrackEls) {
      for (let i = 0; i < introTrackEls.length; i++) {
        if (!introTrackEls[i].paused && !introTrackEls[i].ended) playingIndex = i;
      }
    }
  } catch {
    /* ignore */
  }
  musicSnapshot = { chainWasActive: musicChainActive, playingIndex };
  musicChainActive = false;
  if (musicFadeTimer !== null) {
    window.clearInterval(musicFadeTimer);
    musicFadeTimer = null;
  }
  try {
    if (introTrackEls) {
      for (const el of introTrackEls) el.pause();
    }
  } catch {
    /* ignore */
  }
}

function resumeIntroMusic(): void {
  const snap = musicSnapshot;
  musicSnapshot = null;
  if (deferredMusicStart) {
    deferredMusicStart = false;
    startIntroMusic();
    return;
  }
  if (!snap || !snap.chainWasActive || snap.playingIndex < 0) return;
  musicChainActive = true;
  try {
    const el = getIntroTrackEls()[snap.playingIndex];
    void el.play().then(() => {
      // A fade cut short by the claim completes on the way back.
      if (el.volume < musicLevel()) fadeInTrack(el);
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

// AUDIO PRIORITY LAW (owner 2026-11-11): comms claims duck the music
// to COMMS_DUCK_LEVEL; the last release walks it back to full.
subscribeCommsDuck(() => rampIntroVolumes());

onMusicSilenceChange((claimed) => {
  if (claimed) suspendIntroMusic();
  else resumeIntroMusic();
});

// The served-memory check runs before the first paint on the client
// (a layout effect), so a returning arrival never flashes the gate;
// on the server it is a plain effect and the gate renders as before.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export default function IntroSequence() {
  const t = useT();
  const navigate = useNavigate();
  // Hans's standing design: the intro serves at every login. His
  // Nov 22 2026 order kills only the REPEAT: within one session the
  // opening serves at most once — every later arrival at the landing
  // (back out of the game, a reload, the home doors) goes straight to
  // the StarMap. The memory is session-scoped (game/intro-served.ts),
  // so a fresh session serves it again.
  const [phase, setPhase] = useState<Phase>("gate");
  const [fadedIn, setFadedIn] = useState(false);

  // The session memory, read + written at mount: if the opening has
  // already served this session, stand the StarMap up immediately
  // (faded in, no gate, no film); either way, this mount is a serve —
  // remember it so no later arrival in the session repeats it.
  useIsomorphicLayoutEffect(() => {
    if (introServedThisSession()) {
      setFadedIn(true);
      setPhase("done");
    }
    markIntroServed();
  }, []);
  // The persisted device mute, tracked live: a player whose device
  // record says "muted" gets a silent game with the cause stated at
  // the door (see the gate render) instead of silence with no surface.
  const [muted, setMuted] = useState(sound.muted);
  useEffect(() => sound.onMuteChange(setMuted), []);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const later = useCallback(
    (ms: number, fn: () => void) => {
      timersRef.current.push(window.setTimeout(fn, ms));
    },
    []
  );

  const stopVoice = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      try {
        a.pause();
      } catch {
        /* ignore */
      }
      audioRef.current = null;
    }
  }, []);

  const finish = useCallback(() => {
    clearTimers();
    stopVoice();
    stopIntroMusic();
    setPhase("done");
  }, [clearTimers, stopVoice]);

  // Begin the sequence: this tap is the user gesture that unlocks audio.
  const begin = useCallback(() => {
    sound.prime();
    goFullscreen();
    setPhase("voice");
    try {
      const a = new Audio(VOICE_SRC);
      audioRef.current = a;
      a.onended = () => {
        audioRef.current = null;
        setPhase("dark");
      };
      a.onerror = () => {
        audioRef.current = null;
        setPhase("dark");
      };
      void a.play().catch(() => setPhase("dark"));
      // Safety net: never trap the player on a black screen.
      later(VOICE_TIMEOUT_MS, () => {
        if (audioRef.current) {
          stopVoice();
          setPhase("dark");
        }
      });
    } catch {
      setPhase("dark");
    }
  }, [later, stopVoice]);

  // Phase machine: dark → (music) → reveal → done.
  useEffect(() => {
    if (phase === "dark") {
      later(DARK_PAUSE_MS, () => setPhase("reveal"));
    } else if (phase === "reveal") {
      startIntroMusic();
      later(MUSIC_LEAD_MS, () => {
        setPhase("done");
      });
    } else if (phase === "done") {
      // Let the StarMap mount, then fade it in.
      const raf = window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => setFadedIn(true))
      );
      return () => window.cancelAnimationFrame(raf);
    }
    return undefined;
  }, [phase, later]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopVoice();
    };
  }, [clearTimers, stopVoice]);

  const handleServerPick = useCallback(
    (server: KnownServer) => {
      // Same origin = this server: continue into the game. Otherwise the
      // server lives on its own deployment — navigate there. THE HUB LAW
      // (Nov 12 2026): on the portal build there is no local game, so the
      // door law (game/portal-doors.ts) sends EVERY pick away to the
      // world's own origin.
      const door = resolveDoorTarget(server, window.location.origin, IS_PORTAL_BUILD);
      if (door.kind === "local") {
        void navigate({ to: "/play" });
        return;
      }
      // THE CROSSING (funnel fix, Nov 25 2026): an away door does not
      // land on the world's front step — that re-ran the whole funnel
      // (enter, intro, pick, claim again) and lost the gate-picked
      // language, because stash and language are per-origin. The claim
      // goes straight to the world's /play carrying both (door-stash.ts).
      window.location.href = buildDoorArrivalUrl(server, deviceSnapshot().lang);
    },
    [navigate]
  );

  if (phase === "done") {
    return (
      <div
        className="relative min-h-screen bg-[#070910] text-gray-200 transition-opacity ease-out"
        style={{ opacity: fadedIn ? 1 : 0, transitionDuration: `${FADE_MS}ms` }}
      >
        <StarMap onSelect={handleServerPick} />
        {/* The Early Access door (owner 2026-10-25): the beta signup panel
            rides the landing scene's lower edge, above the footer line.
            Self-contained component — it ports to the collage landing as-is.
            THE DOOR STAYS CLEAR (owner hit the trap 2026-10-25): the panel
            mounts COLLAPSED — the expanded card covered the StarMap's world
            picks and blocked entry outright. It also stacks BELOW the map's
            own sheets (hint z-6, world detail z-7): StarMap renders in this
            same stacking context, so z-0 keeps the bar over the canvas
            (z-auto, earlier in the DOM) while every pick surface the map
            raises paints over the bar — a signup never gates the way in. */}
        <div className="absolute inset-x-0 bottom-12 z-0 flex justify-center px-3">
          <div className="w-full max-w-md">
            <BetaSignupPanel defaultCollapsed />
          </div>
        </div>
        {/* The quiet bottom line (owner 2026-10-24): the landing scene is
            full-screen, so the copyright notice rides its bottom edge as a
            slim overlay — present on the page, never a chrome bar eating
            the scene. Only the About door takes taps. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/70 to-transparent">
          <SiteFooter className="pointer-events-none text-zinc-400" />
        </div>
      </div>
    );
  }

  // THE GATE — the collage is the front page now (owner, Oct 25 2026).
  if (phase === "gate") {
    return (
      <>
        <LandingCollage t={t} onEnter={begin} />
        {/* THE BETA DOOR STANDS ON THE SPLASH TOO (owner ruling, Nov 18
            2026): docked above the collage's TAP TO ENTER door (its top
            edge stands 104px off the bottom; this bar spans 112–156px),
            clear of the muted-only sound pill at bottom-40, above the
            collage (z-50) and below nothing the visitor needs. One tap
            opens the signup panel right here; Hide returns the splash
            exactly as it stood. */}
        <BetaSignupDoor className="fixed inset-x-0 bottom-28 z-[60]" />
        {muted ? (
          // THE MUTE TRAP, disarmed (owner field report 2026-10-25: "no
          // sound at all"). The mute is a persisted DEVICE setting — one
          // tap on any of the game's speaker toggles, any time in the
          // past, silences every update since, and nothing at the door
          // said so: the prime click is silent, and a player who taps
          // through the black intro screens (finish() stops the voice
          // and the music — the two paths that ignore the mute) lands in
          // a game with literally no sound and no visible cause. The
          // setting is still honored — never auto-unmuted — but it is
          // STATED at the door, one tap from fixed.
          <button
            type="button"
            data-testid="gate-sound-on"
            onClick={() => setMuted(sound.toggleMute())}
            className="fixed bottom-40 left-1/2 z-[60] flex min-h-[44px] -translate-x-1/2 items-center justify-center whitespace-nowrap rounded-full border border-amber-300/60 bg-black/85 px-5 text-sm font-bold tracking-wider text-amber-200 shadow-2xl backdrop-blur-sm hover:bg-black"
          >
            {t("intro.soundOff", "SOUND IS OFF — TAP TO TURN IT ON")}
          </button>
        ) : null}
      </>
    );
  }

  const skipLabel = t("intro.skip", "Skip intro");

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black text-zinc-100"
      onPointerDown={() => {
        // Any tap during the sequence skips it — never trap the player.
        finish();
      }}
    >
      {/* voice / dark / reveal: pure black. The drama is the absence. */}
      <span className="sr-only">{t("intro.playing", "Intro playing")}</span>
      <button
        type="button"
        onClick={finish}
        className="absolute bottom-8 flex min-h-[44px] items-center rounded-full border border-white/15 bg-white/5 px-5 text-xs font-semibold uppercase tracking-[0.25em] text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
      >
        {skipLabel}
      </button>
      {/* THE BETA DOOR STANDS ON THE FILM TOO (owner ruling, Nov 18
          2026): docked above the Skip pill (Skip spans 32–76px off the
          bottom; this bar spans 96–140px), pointer-shielded — the whole
          screen is a tap-to-skip surface, and opening the signup must
          never skip the film. Hide folds the panel back and the film
          stands exactly where it was. */}
      <BetaSignupDoor
        shieldPointerDown
        className="absolute inset-x-0 bottom-24 z-10"
      />
    </div>
  );
}
