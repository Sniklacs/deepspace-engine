// SiteFooter — the quiet bottom line (owner ruling 2026-10-24): the
// copyright notice lives at the bottom — on the landing page and at the
// foot of the in-game shell. Owner cut the About surface (2026-10-24):
// "just want the copyright." Deliberately
// small and plain: a legal line, not a chrome bar; it never eats the scene.
//
// The holder name comes from game/legal.ts (one line to change there).
import { COPYRIGHT_HOLDER, COPYRIGHT_YEAR } from "../../game/legal";
import { useT } from "../i18n/I18n";

export default function SiteFooter({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <footer
      data-testid="site-footer"
      className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-4 py-2.5 text-center text-[11px] leading-snug text-text-3 ${className}`}
    >
      <span>
        {t("legal.copyrightLine", "© {year} {holder}. All rights reserved.", {
          year: COPYRIGHT_YEAR,
          holder: COPYRIGHT_HOLDER,
        })}
      </span>
    </footer>
  );
}
