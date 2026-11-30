// CommandsWindowBody — THE COMMANDS WINDOW (owner 2026-11-11).
//
// "Commands" / "Help" — the FIRST command Hans named — opens the full
// list: every standard command the ear knows AND the player's own
// enrolled phrases, each with one short line saying what it does.
// Readable anytime, mid-battle included; it lives in the standing
// Window-Law frame (drag / minimize / close / opacity) like every
// other window. The list reads the SAME sources the ear reads —
// STANDARD_COMMANDS for the floor, the personal command book for his
// own words — so what the window promises is what the ear can hear.

import { useEffect, useState } from "react";
import { useT } from "../i18n/I18n";
import { STANDARD_COMMANDS } from "../../game/war/standard-commands";
import {
  COMMAND_BOOK_EVENT,
  loadCommandBook,
  type CommandBook,
} from "../../game/war/command-book";
import { personalActionLabel } from "../YourCommandsPanel";

export function CommandsWindowBody() {
  const t = useT();
  const [book, setBook] = useState<CommandBook>(() => loadCommandBook());
  useEffect(() => {
    const refresh = () => setBook(loadCommandBook());
    window.addEventListener(COMMAND_BOOK_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(COMMAND_BOOK_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return (
    <div data-testid="commands-window" className="flex max-h-full flex-col gap-3 overflow-y-auto p-3 text-left">
      <p className="text-[11px] leading-snug text-white/70">
        {t("cmd.windowIntro", "Say a squad's name — or “all squads” — before an order to choose who hears it. With no name, your selected squad takes it. Your own phrases are heard first, in your own words.")}
      </p>
      <div>
        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-200/80">
          {t("cmd.standardTitle", "Standard commands")}
        </p>
        <ul className="flex flex-col gap-1.5">
          {STANDARD_COMMANDS.map((c) => (
            <li key={c.id} className="rounded-lg bg-white/5 px-2.5 py-2">
              <p className="text-[13px] font-semibold text-white">{t(c.sayKey, c.sayFallback)}</p>
              <p className="text-[11px] leading-snug text-white/65">{t(c.doesKey, c.doesFallback)}</p>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/80">
          {t("cmd.yoursTitle", "Your commands")}
        </p>
        {book.commands.length === 0 ? (
          <p className="rounded-lg bg-white/5 px-2.5 py-2 text-[11px] leading-snug text-white/65" data-testid="commands-window-none">
            {t("cmd.yoursNone", "None yet. Build your own in Formations → Your Commands, or in the War Room — your voice, your dialect, your words.")}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {book.commands.map((c) => (
              <li key={c.id} className="rounded-lg bg-amber-300/10 px-2.5 py-2" data-testid="commands-window-personal">
                <p className="text-[13px] font-semibold text-amber-100">“{c.phrase}”</p>
                <p className="text-[11px] leading-snug text-white/65">{personalActionLabel(t, c)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
