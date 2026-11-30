import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../i18n/I18n";
import { claimMusicSilence } from "../../game/music-silence";
import {
  PROLOGUE_AUDIO_SRC,
  PROLOGUE_END_S,
  PROLOGUE_ENDCARD_AT_S,
  PROLOGUE_SHOTS,
  prologueCaptionAt,
  prologueShotAt,
  type PrologueShot,
} from "../../game/prologue/prologue-film";

/**
 * THE PROLOGUE — the story beat on the door battle's exit (owner
 * directive, Nov 1 2026: battle first; stay and reuse it freely; when
 * the player EXITS, the story continues — the prologue brings them into
 * where they are and what they're doing; then the account).
 *
 * What plays is the owner's prologue film, rebuilt natively from its own
 * recipe (game/prologue/prologue-film.ts): Hans's recorded narration in
 * the graded LOUD master, the film's 17 painted shots on its own v2
 * timings, its captions verbatim. The 142 MB film master never ships;
 * this player weighs the 7 MB narration + art the game already carries.
 *
 * The stage speaks the intro's visual language (IntroSequence): pure
 * black, the art fading in slow, a caption line at the foot — and the
 * Exit Law holds from the first second: a visible Skip stands the whole
 * time, and finishing or skipping lands on the signup step, never a
 * trap. If the browser refuses autoplay sound, the film waits on a
 * "hear the story" tap instead of playing mute.
 */

const CROSSFADE_MS = 800;

interface Layer {
  shot: PrologueShot;
  id: number;
}

function ShotLayer({ layer, t }: { layer: Layer; t: number }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const raf = window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => setShown(true))
    );
    return () => window.cancelAnimationFrame(raf);
  }, []);
  const { shot } = layer;
  // The film's slow zoompan (1 → ~1.045 across the shot's window).
  const span = Math.max(0.1, shot.end - shot.start);
  const progress = Math.min(1, Math.max(0, (t - shot.start) / span));
  const scale = 1 + 0.045 * progress;
  const filter =
    shot.darken === "mid"
      ? "brightness(0.8) saturate(0.94)"
      : shot.darken === "deep"
        ? "brightness(0.58) saturate(0.92)"
        : undefined;
  return (
    <img
      src={shot.src}
      alt=""
      draggable={false}
      className="absolute inset-0 h-full w-full object-cover"
      style={{
        opacity: shown ? 1 : 0,
        transition: `opacity ${CROSSFADE_MS}ms ease, transform 300ms linear`,
        transform: `scale(${scale.toFixed(4)})`,
        filter,
      }}
    />
  );
}

export default function DoorPrologue({ onDone }: { onDone: () => void }) {
  const t = useT();

  // THE MUSIC SILENCE (owner order, Nov 8 2026): while this film is
  // showing, the landing/intro music is STOPPED — stopped, not ducked,
  // for the whole showing. The claim is taken here, at the film's own
  // mount seam, so EVERY door that shows it obeys without knowing:
  // the every-login serve, the Settings "Watch the Prologue" replay,
  // the Cradle menu replay, the door battle's exit. Release on
  // unmount restores the music to exactly the state it would have
  // had. The film's own narration — his voice with its woven bed,
  // exactly as produced — is never the claim's business: untouched,
  // ungated, at its own volume.
  useEffect(() => claimMusicSilence(), []);

  const [clock, setClock] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const [audioDead, setAudioDead] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const doneRef = useRef(false);
  const mountRef = useRef(Date.now());

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    const a = audioRef.current;
    if (a) {
      try {
        a.pause();
      } catch {
        /* ignore */
      }
    }
    onDone();
  }, [onDone]);

  // The narration drives the film's clock. Listeners attach once; the
  // play attempt happens on mount (the battle's exit tap is the user
  // gesture behind us — browsers that still refuse get the begin door).
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return undefined;
    a.volume = 1.0; // the graded LOUD master, at the owner's standing max
    const onEnded = () => finish();
    const onError = () => setAudioDead(true);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onError);
    void a
      .play()
      .then(() => setBlocked(false))
      .catch(() => setBlocked(true));
    const iv = window.setInterval(() => {
      if (!a.paused) setClock(a.currentTime);
    }, 200);
    // The stall watchdog: a fetch that neither errors nor delivers
    // (a hung connection — seen in the flow harness when its proxy
    // chain wedges mid-file) leaves play() pending forever: no error
    // event, no data, the film frozen on its first frame. If the
    // narration has not begun within 20 s, declare it dead and let
    // the wall-clock drive below carry the film — captions, art, and
    // an ending on schedule. (A refused-autoplay element still loads
    // its data, readyState ≥ 2, so the begin door is never pre-empted.)
    const watchdog = window.setTimeout(() => {
      if (a.paused && a.readyState < 2) setAudioDead(true);
    }, 20000);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(watchdog);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("error", onError);
      try {
        a.pause();
      } catch {
        /* ignore */
      }
    };
  }, [finish]);

  // If the audio can never play (missing file, dead codec), the film
  // still runs on a wall clock — silent, captioned, and it ENDS: the
  // story must never become a black room with no door.
  useEffect(() => {
    if (!audioDead) return undefined;
    const iv = window.setInterval(() => {
      const tNow = (Date.now() - mountRef.current) / 1000;
      setClock(tNow);
      if (tNow >= PROLOGUE_END_S) finish();
    }, 250);
    return () => window.clearInterval(iv);
  }, [audioDead, finish]);

  const begin = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    void a
      .play()
      .then(() => setBlocked(false))
      .catch(() => setAudioDead(true));
  }, []);

  const shot = prologueShotAt(clock);
  const caption = prologueCaptionAt(clock);
  const endcard = clock >= PROLOGUE_ENDCARD_AT_S;

  // Crossfade layers: keep the outgoing shot under the incoming one
  // until the fade completes, then drop it.
  const [layers, setLayers] = useState<Layer[]>([{ shot: PROLOGUE_SHOTS[0], id: 0 }]);
  const layerIdRef = useRef(0);
  useEffect(() => {
    setLayers((prev) => {
      if (prev[prev.length - 1].shot.name === shot.name) return prev;
      const next = [...prev.slice(-1), { shot, id: ++layerIdRef.current }];
      window.setTimeout(() => {
        setLayers((cur) => (cur.length > 1 ? cur.slice(cur.length - 1) : cur));
      }, CROSSFADE_MS + 100);
      return next;
    });
  }, [shot]);

  return (
    <div
      data-testid="door-prologue"
      className="fixed inset-0 z-50 overflow-hidden bg-black text-zinc-100"
    >
      <style>{`
        @keyframes prologue-caption-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes prologue-endcard-in { from { opacity: 0; } to { opacity: 1; } }
      `}</style>

      {layers.map((layer) => (
        <ShotLayer key={layer.id} layer={layer} t={clock} />
      ))}

      {/* A soft floor for the caption's legibility — the film burned its
          captions over the art with a dark border; this is the same read. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 to-transparent" />

      {endcard ? (
        <div
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
          style={{ animation: "prologue-endcard-in 1s ease-out" }}
        >
          <div className="whitespace-nowrap font-serif text-[1.65rem] font-bold tracking-[0.22em] text-white [text-shadow:0_2px_18px_rgba(0,0,0,0.8)] sm:text-5xl sm:tracking-[0.35em]">
            THE&nbsp;UNBOUND
          </div>
          <div className="mt-4 h-px w-56 bg-[#E8A33D]" />
          <div className="whitespace-nowrap mt-4 font-serif text-xl font-semibold tracking-[0.3em] text-[#E8A33D] [text-shadow:0_2px_18px_rgba(0,0,0,0.8)] sm:text-3xl sm:tracking-[0.45em]">
            SHATTERLANDS
          </div>
        </div>
      ) : null}

      {caption ? (
        <div
          key={caption.start}
          data-testid="door-prologue-caption"
          className="pointer-events-none absolute inset-x-0 bottom-24 flex justify-center px-6"
          style={{ animation: "prologue-caption-in 0.5s ease-out" }}
        >
          <p className="max-w-2xl text-center font-serif text-lg leading-relaxed text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.9)] sm:text-xl">
            {caption.text}
          </p>
        </div>
      ) : null}

      {/* The narration itself — the film's voice. Kept in the DOM (not a
          detached element) so its state is honestly readable: paused,
          currentTime, readyState. */}
      <audio
        ref={audioRef}
        data-testid="door-prologue-audio"
        src={PROLOGUE_AUDIO_SRC}
        preload="auto"
        className="hidden"
      />

      {blocked && !audioDead ? (
        <button
          type="button"
          data-testid="door-prologue-begin"
          onClick={begin}
          className="absolute left-1/2 top-1/2 flex min-h-[52px] -translate-x-1/2 -translate-y-1/2 items-center rounded-full border border-amber-300/60 bg-black/85 px-7 text-sm font-bold uppercase tracking-[0.25em] text-amber-200 shadow-2xl backdrop-blur-sm hover:bg-black"
        >
          {t("prologue.begin", "Tap to hear the story")}
        </button>
      ) : null}

      <button
        type="button"
        data-testid="door-prologue-skip"
        onClick={finish}
        className="absolute bottom-6 right-6 flex min-h-[44px] items-center rounded-full border border-white/15 bg-white/5 px-5 text-xs font-semibold uppercase tracking-[0.25em] text-zinc-300 backdrop-blur-sm hover:bg-white/10 hover:text-zinc-100"
      >
        {t("intro.skip", "Skip intro")}
      </button>

      <span className="sr-only">{t("prologue.playing", "The prologue is playing")}</span>
    </div>
  );
}
