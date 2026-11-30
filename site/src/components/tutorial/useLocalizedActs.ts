import { useMemo } from "react";
import { useT } from "../i18n/I18n";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import { localizeActs } from "../../game/tutorial/localize";
import type { TutAct } from "../../game/tutorial/framework";

/** The tutorial curriculum in the language in force, taught by THIS
 *  planet's adjutant — the one read of the school every surface shares,
 *  so the card, the Learn home and the folded chip never disagree about
 *  the words. (game/tutorial/localize.ts carries the key scheme.) */
export function useLocalizedActs(): readonly TutAct[] {
  const t = useT();
  const adjutant = usePlayerAdjutant();
  return useMemo(() => localizeActs(t.lang, adjutant.def.name), [t.lang, adjutant.def.name]);
}
