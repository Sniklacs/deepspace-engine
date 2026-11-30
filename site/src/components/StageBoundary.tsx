// ============================================================================
// STAGE BOUNDARY — the eject fix (Beachhead pass, Nov 24 2026).
//
// Hans, on the production Beachhead (Nov 23 walk): the room "looks
// cool, then EJECTED me completely out of the game." The mechanism,
// confirmed by grep: there was NO error boundary anywhere in src —
// any render throw in any stage unmounted the entire app, and the
// player was out of the game. The throwers were scarred records (the
// beachhead scar family, healed at their owning ensures in the same
// pass), but the boundary is the standing law whatever the next
// thrower is: ONE ROOM'S THROW CAN NEVER EJECT THE PLAYER AGAIN.
//
// Scope, exactly: play.tsx wraps each full-stage branch of its stage
// chain — the Camp, the eleven operation rooms, the Circuit stage,
// and the Beachhead wide-war stage — and, since the same day's
// follow-up, the AppShell TAB WINDOWS: the tab faces inside the
// shell's else-branch stand behind this same boundary, one per tab
// (keyed by tab, so a caught window resets when the player switches
// away and back; its Back door leaves for the Cradle, or Camp from
// the Cradle itself). Each stage mounts its own boundary, so a caught stage
// resets when the player leaves and returns; the fallback face is
// the room's own: it names what happened in plain words, and its
// doors are Back (to the stage's own leave destination) and Try
// Again (the save heals on its next server read, so a retry can
// stand where the first attempt fell).
// ============================================================================
import { Component, type ReactNode } from "react";

interface StageBoundaryProps {
  /** the stage's tab id — names the stage in the log line */
  stage: string;
  /** the fallback's back door — the stage's own leave destination */
  onBack: () => void;
  backLabel: string;
  children: ReactNode;
}

interface StageBoundaryState {
  failed: boolean;
}

export default class StageBoundary extends Component<StageBoundaryProps, StageBoundaryState> {
  state: StageBoundaryState = { failed: false };

  static getDerivedStateFromError(): StageBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    // The scar is on the record: the console carries the stage and
    // the throw, so a field report can name both.
    console.error(`[stage-boundary] the ${this.props.stage} stage threw; the game stands`, error);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        className="flex flex-col items-center justify-center bg-[#070910] px-6 text-center text-gray-200"
        style={{ height: "100dvh" }}
        data-testid="stage-boundary-fallback"
        data-stage={this.props.stage}
      >
        <p className="text-lg font-semibold text-zinc-100">
          This ground hit a record it couldn&rsquo;t read.
        </p>
        <p className="mt-2 max-w-md text-sm leading-snug text-zinc-400">
          Your game stands — nothing was lost. The scar is on the record, and the save
          heals on its next read; this room just couldn&rsquo;t stand on it yet.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            data-testid="stage-boundary-back"
            onClick={this.props.onBack}
            className="flex min-h-[44px] items-center justify-center rounded-full border border-amber-300/40 bg-amber-950/60 px-5 text-sm font-bold text-amber-100 active:scale-[0.97]"
          >
            Back to {this.props.backLabel}
          </button>
          <button
            type="button"
            data-testid="stage-boundary-retry"
            onClick={() => this.setState({ failed: false })}
            className="flex min-h-[44px] items-center justify-center rounded-full border border-white/20 bg-black/50 px-5 text-sm font-bold text-zinc-200 active:scale-[0.97]"
          >
            Try this ground again
          </button>
        </div>
      </div>
    );
  }
}
