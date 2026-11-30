// RowButton / EmptyRow — the shell's list row (game-ui-shell-spec §5.3).
//
// icon + title + sub + chip, always a real button that opens a sheet
// or a modal. Its height rides THE COMPACT STANDARD (owner, Nov 12
// 2026): the standard's min-height and padding with tightened line
// leading — ~42px at dial 1 for a two-line row, priced by the HUD
// dial thereafter (it stood 48–52px on the old 44/48 floors).
// EmptyRow states an absence in one honest line — it is never a
// disabled button.
import type { ReactNode } from "react";
import { Icon } from "../icons";
import type { IconName } from "../icons";
import { playAction } from "../../game/audio/action-sounds";

export function RowButton({
  icon,
  title,
  sub,
  chip,
  onClick,
  testid,
  tone = "default",
}: {
  icon: IconName;
  title: ReactNode;
  sub?: ReactNode;
  chip?: ReactNode;
  onClick: () => void;
  testid?: string;
  tone?: "default" | "destructive";
}) {
  return (
    <button
      type="button"
      data-testid={testid}
      aria-haspopup="dialog"
      onClick={() => { playAction("open"); onClick(); }}
      className={`flex w-full items-center gap-3 rounded-xl border text-start transition-colors ${
        tone === "destructive"
          ? "btn-primary-std border-danger/40 bg-danger/5 text-danger-soft hover:bg-danger/10"
          : "btn-std border-line bg-surf-3/60 text-text-1 hover:bg-surf-4"
      }`}
    >
      <Icon
        name={icon}
        size={18}
        className={`shrink-0 ${tone === "destructive" ? "text-danger-soft" : "text-ember-soft"}`}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold leading-tight">{title}</span>
        {sub ? <span className="block truncate text-[11px] leading-tight text-text-3">{sub}</span> : null}
      </span>
      {chip ? <span className="shrink-0">{chip}</span> : null}
    </button>
  );
}

export function EmptyRow({ icon, text }: { icon: IconName; text: string }) {
  return (
    <p className="flex min-h-tap items-center gap-3 rounded-xl border border-dashed border-line px-3 py-2 text-[12px] text-text-3">
      <Icon name={icon} size={18} className="shrink-0 text-text-3" aria-hidden="true" />
      {text}
    </p>
  );
}
