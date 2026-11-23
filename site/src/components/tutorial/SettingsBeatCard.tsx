// SETTINGS BEAT CARD — the one telling (owner, Nov 8 2026): "make
// sure that people know what the settings area is — that they know
// that they can go and change things. That's very important."
//
// A small card in the school's chalk voice, spoken by the Adjutant
// like the Cradle's own first visit: it names Settings, says in one
// breath what lives there, and carries ONE working door — "Open
// Settings" takes the player straight there through the settings
// door's host. It is served exactly once per player (the record is
// ui-store's, beside the door prologue's), only into clear air on
// the Cradle, and either exit — the door or the dismiss — records it
// seen: done is done, and dismissed is seen; it never nags twice.
//
// THE EXIT LAW APPLIES: the ✕ stands from the first moment, ≥44px,
// one tap, and the "Not now" button says the same thing in words.
import { useT } from "../i18n/I18n";
import { adjutantPortrait } from "../../game/adjutant";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import { settleSettingsBeat } from "../../game/tutorial/ui-store";
import { requestSettingsOpen } from "../../game/settings-door";
import { sound } from "../../game/sound";

const BTN =
  "min-h-[44px] rounded-lg border border-line bg-surf-4 px-3 text-xs font-semibold text-text-2 hover:bg-surf-3 hover:text-text-1";
const BTN_PRIMARY =
  "min-h-[44px] flex-1 rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 text-sm font-bold text-amber-100 hover:bg-amber-400/25";

export default function SettingsBeatCard() {
  const t = useT();
  const adjutant = usePlayerAdjutant();
  const dismiss = () => {
    sound.click();
    settleSettingsBeat();
  };
  const openSettings = () => {
    sound.click();
    settleSettingsBeat();
    requestSettingsOpen();
  };
  return (
    <section
      data-testid="settings-beat-card"
      aria-label={t("settings.beat.title", "Your dials live in Settings")}
      className="rounded-xl border border-amber-200/40 bg-[#0d1420]/95 p-3.5 shadow-2xl"
    >
      {/* The Adjutant speaks — the Cradle's guide voice, the same
          speaker the home place's first visit rides. */}
      <div className="mb-2 flex items-center gap-2.5" data-testid="settings-beat-speaker">
        <img
          src={adjutantPortrait(adjutant)}
          alt=""
          className="h-10 w-10 rounded-full border border-amber-200/50 object-cover object-top"
        />
        <div className="leading-tight">
          <p className="text-sm font-bold text-text-1">{adjutant.def.name}</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200/80">
            {t("settings.beat.speaker", "Adjutant · one thing first")}
          </p>
        </div>
      </div>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-widest text-amber-200/80">
          ⚙ {t("walk.ui.firstVisit", "First visit")} · {t("settings.open", "Settings")}
        </p>
        <button
          type="button"
          data-testid="settings-beat-exit"
          onClick={dismiss}
          aria-label={t("settings.beat.close", "Close")}
          className="-mr-1.5 -mt-1.5 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-text-3 hover:bg-white/5 hover:text-text-1"
        >
          ✕
        </button>
      </div>
      <h3 className="mt-1 text-base font-bold text-text-1">
        {t("settings.beat.title", "Your dials live in Settings")}
      </h3>
      <p className="mt-1 text-sm leading-snug text-text-1" aria-live="polite">
        {t(
          "settings.beat.body",
          "Screen size, controls, sound — you can change all of it, any time. Make the game fit your hands.",
        )}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" data-testid="settings-beat-open" onClick={openSettings} className={BTN_PRIMARY}>
          {t("settings.beat.open", "Open Settings")}
        </button>
        <button type="button" data-testid="settings-beat-dismiss" onClick={dismiss} className={BTN}>
          {t("settings.beat.later", "Not now")}
        </button>
      </div>
    </section>
  );
}
