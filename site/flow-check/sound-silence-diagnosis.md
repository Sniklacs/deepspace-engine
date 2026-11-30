# SOUND SILENCE — diagnosis note (owner field report, 2026-10-25)

Owner, on the live production build (9e60f23) on his Android device:
**NO sound at all** — not quiet sound, none. This note is the diagnosis
record; fixes land as separate commits after the drive evidence is in.

## The audio estate (code survey, pre-drive)

Three independent output paths exist:

1. **SoundManager** (`src/game/sound.ts`) — its own AudioContext, created
   in `start()`, master gain → limiter → destination. Every SFX method
   calls `start()` first, so a sound attempted inside a gesture handler
   creates/resumes the context inside that gesture. Mute is a persisted
   device setting (`localStorage unbound.muted.v1`); if it reads "1",
   the manager is born muted, `ensure()`-equivalents refuse, and the
   master gain is staged 0.
2. **audio-core** (`src/game/audio/audio-core.ts`) — a SECOND, separate
   AudioContext (module-level singleton), master 0.9 → compressor →
   destination + cathedral convolver send. Used by StarMap/WorldGlobe
   via `ui-sounds.ts`, and by the battle mix via `zoom-audio.ts` /
   `battle-sfx.ts` (through SoundManager's battle bus for the bus, but
   zoom-audio imports audio-core's `ac()`). `ensure()` returns null when
   `sound.muted`, creates the context on first use — whenever that use
   happens to be — and calls `ctx.resume()` if suspended.
3. **HTMLAudio elements** (`IntroSequence`) — the intro voice clip
   (`/audio/intro-hell.m4a`) and the intro music chain
   (`intro-track-1/2.m4a`). These do NOT consult the mute at all; they
   are governed purely by the browser's media autoplay policy.

## Entry path (returning player)

`/` → IntroSequence gate (LandingCollage) → TAP TO ENTER = `begin()`:
`sound.prime()` (creates SoundManager ctx + a click, inside the tap) →
voice clip plays → dark 4s → reveal: `startIntroMusic()` from a
`useEffect` (NOT a gesture handler) → done: StarMap mounts →
`setTimeout(() => playEntrance(), 600)` (StarMap.tsx:1133 — a TIMER,
not a gesture) creates the audio-core context → world taps call
`playSelect()` etc. from pointer handlers → Claim → `/play`, whose
first-pointerdown effect calls `sound.prime()` again.

## Suspects, ranked before the drive

- **S1 — audio-core context born suspended and never truly resumed.**
  Its first creation happens on the entrance timer (no gesture). On
  Android Chrome a context created outside a gesture starts `suspended`;
  `resume()` outside a gesture is a no-op promise rejection. Later
  gesture-path calls DO call `resume()` again, so this alone should
  recover on the first world tap — the drive must confirm or kill this.
- **S2 — persisted mute inherited.** If the owner's device profile holds
  `unbound.muted.v1=1` (one accidental tap on any of the three mute
  toggles, any time in the past), paths 1 and 2 are totally silent
  forever, across every update, with the only visible trace a speaker
  icon state he may never have connected to the silence. Path 3 (intro
  voice/music) ignores the mute — so S2 predicts he DID hear the intro
  voice and music but nothing else. (His report says "no sound at all",
  which argues against S2 alone — unless he skipped the intro.)
- **S3 — intro media never plays on Android.** Voice `play()` is called
  inside the tap (should be allowed). Music `play()` is called from an
  effect ~9–20s after the last gesture; Chrome's sticky activation
  should cover it, but the fade-in interval writes `first.volume` only
  inside the `play().then()` — a rejected play leaves musicChainActive
  true with a paused element at volume 0, silently.
- **S4 — master staging.** SoundManager SFX peak ≈0.15 (−16 dBFS),
  audio-core master 0.9 with tone gains ~0.1. On a small speaker in a
  noisy room these read quiet — the owner's LOUDNESS LAW complaint —
  but they are NOT silence. Staging is reported separately from the
  headline defect, per orders.
- **S5 — two contexts, one destination policy.** Android Chrome limits
  concurrent WebAudio contexts/outputs on some low-power devices; a
  suspended-first context plus a running one can interact badly. The
  drive watches both contexts' states independently.

## Drive plan (proof, not code-reading)

`flow-check/sound-silence-check.mjs`: fresh profile, local vite server,
Chromium with DEFAULT autoplay policy (no relaxation flags). An init
script wraps `AudioContext` before any page code runs: every context
created is registered, every `connect()` to a `destination` is tapped
through an AnalyserNode, and a rAF sampler records the peak |sample|
reaching each destination — objective PCM evidence, per context.
Journey: gate → real tap TAP TO ENTER → observe voice element + ctx
states → wait out the intro WITHOUT skipping (music must start) →
StarMap → entrance timer → real tap on a world (playSelect) → drag
(whoosh) → Claim toward /play. Verdict per checkpoint from states +
destination peaks, before any fix.

## Drive findings (2026-10-25, `sound-silence-check.mjs`, this branch)

BEFORE the fixes — fresh profile, default autoplay policy, real taps,
destination tapped through analysers on BOTH contexts:

- Gate → TAP TO ENTER: SoundManager context created RUNNING; the prime
  click's PCM reached the destination (peak 0.037 — quiet, see staging).
- Intro voice clip: playing (9.3s, currentTime advancing). Intro music:
  playing at the StarMap (vol 0.8, advancing). Both live in DETACHED
  `new Audio()` elements — the first drive draft read the DOM, found
  none, and reported false failures; the probe now registers elements
  at construction.
- StarMap entrance (timer-fired, no gesture): the audio-core context
  was created RUNNING in headless (sticky activation from the gate
  tap), entrance PCM peak 0.81. World tap select: 0.26.
- Conclusion for the entry path as driven: it SOUNDS. Suspects S1/S3
  do not reproduce in standards Chromium once a real gesture lands.

What DOES produce total silence, proven in the same drive:

- **The persisted mute (S2) — mechanism PROVEN.** With
  `unbound.muted.v1=1` the context is created and RUNNING, yet the
  destination peak is exactly 0.0000 across the whole entry journey.
  Compounding trap: the only paths that ignore the mute are the intro
  voice and music — and a tap on the black intro screens calls
  `finish()`, which stops BOTH. A muted-profile player who taps through
  the intro hears literally nothing, forever, and nothing at the door
  said the game was muted. Three speaker toggles write this setting
  (StarMap, battle controls, play header); any one past tap persists
  across every update. → Fix 3 (42aab8c): the gate states it —
  "SOUND IS OFF — TAP TO TURN IT ON" — honored, never auto-unmuted,
  one tap from fixed. Drive legs C8/C7/C8b/C9 prove: pill shown, the
  setting still silences until tapped, the tap un-mutes (persisted
  "0"), and entry sound returns (peak 0.20).
- **Mid-session suspension (S1's live form).** Before the fixes,
  nothing re-resumed a context Android suspended mid-session except a
  sound method happening to run inside a tap handler — and the battle
  mix never even checked: `battle-sfx.live()` gated on ctx/bus/mute
  but NOT `ctx.state`, so after an interruption (audio focus, screen
  off, a call) the bed and one-shots scheduled into a frozen clock
  indefinitely: total battle silence while the battle played on. →
  Fix 1 (66f4ab1): live() refuses a non-running context and attempts a
  throttled resume. → Fix 2 (ad07b43): the unlock keeper — every
  pointerdown/keydown (capture) and tab return re-resumes EVERY live
  context (audio-core's registers on creation). Drive legs C6s/C6k
  prove it: both contexts force-suspended, ONE tap that plays no sound
  (the beta bar) → both RUNNING again.
- **Staging (separate, per orders).** The SoundManager click family
  measured ≈0.04 peak at the destination vs the star map's 0.81 —
  the quiet half of the game on a small speaker. → Staging commit
  (41336fb): master 1.0 → 1.25 into the existing −8 dB limiter.
  After-drive click peak 0.046 at the same sampler; the recovery leg's
  entry click measured 0.20. Reported, not conflated with silence.

AFTER the fixes, the full drive is **15 PASS · 0 FAIL** (baseline
behaviors unchanged: voice, music, entrance 0.82, select 0.26, muted
silence honored, zero page JS exceptions).

## NOT proven locally (device-only, stated plainly)

- **End-to-end battle PCM on this build.** The audio-depth rig needs
  a database-backed served world + its signed-in profile; this
  worktree has neither (no DATABASE_URL, no local Postgres). The
  battle mix's unit suites pass (below) and fix 1 lands at the mix's
  own uniform gate, but no live battle was driven in this run.
- **The owner's actual device state.** Whether HIS profile carries
  the persisted mute can only be read on his device. Fix 3 makes the
  answer visible to him at the door the next time he opens the game:
  if the pill is there, that was it; if it is not and silence persists
  after these fixes, the remaining suspect is device-side (media
  volume/audio-focus state), which no code in this repo controls.

## Verification record

- Drive: `flow-check/sound-silence-check.mjs` — before: entry path
  sounding, muted leg peak 0.0000 (mechanism proven). After: 15/15.
- Typecheck guard: **137 diagnostics / TS2339 74 / 0 undefined — exact
  baseline, OK** (tree includes the hero-skin crew's interleaved
  commits; see the branch note in the final report).
- Tests: `bun test src/game/audio/ src/game/war/` — 1043 pass, 3 fail.
  The 3 failures (starmap server-coverage pin, battle-comms pin,
  battle-wave-1014 pin) fail IDENTICALLY at the untouched base
  9e60f23 (A/B worktree run: 46 pass / 3 fail on those files) —
  pre-existing stale source pins from the satview line, NOT these
  fixes. All audio behavior suites (action-sounds, spatial,
  zoom-audio) pass.
