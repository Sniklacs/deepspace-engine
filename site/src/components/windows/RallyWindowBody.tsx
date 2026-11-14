// RallyWindowBody — the RALLY WINDOW (owner, Nov 11 2026): the live
// muster in a true Window-Law frame. Roster, every member's forces, the
// clock while it runs — and no timer at all once the rally stands in
// the field. Renders RallyDetail (components/RallyMusterPanel) so the
// window and the alliance board read one truth.
import type { GameState } from "../../game/types";
import { rallyOf } from "../../game/war/rallies";
import { RallyDetail } from "../RallyMusterPanel";
import type { Act } from "../comms-host";

export function RallyWindowBody({ state, now, rallyId, token, onAction }: {
  state: GameState;
  now: number;
  rallyId: string;
  token?: string;
  onAction?: Act;
}) {
  const me = state.gameId ?? "";
  const rally = rallyOf(state, rallyId);
  if (!rally?.muster) {
    return <p className="px-3 py-2 text-xs text-text-2">That rally is gone.</p>;
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <RallyDetail
        state={state}
        now={now}
        me={me}
        rally={rally}
        token={token}
        onAction={onAction ?? (() => {})}
      />
    </div>
  );
}
