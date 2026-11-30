// AllianceKitty — the war band's shared purse (owner 2026-10-16).
//
// "When you join alliance there's got to be a kitty, like an overflow of
// supplies that can be divvied up to anybody per the owner or the leader
// of the alliance — awards, rewards, if somebody's trying to do something
// and grow, a leader can dip into the kitty and give anybody rewards."
//
// One section on the alliance home: the balance as a real panel, a
// contribute flow for every member, an award flow for the leader alone
// (the server enforces leader-only on the canonical record — this UI
// merely doesn't offer what the server would refuse), and the Kitty
// Book: the ledger of every movement, readable by the whole war band.
//
// Ledger Rule (owner 2026-10-16): before any tap, the player sees what
// they HOLD, what it COSTS, what REMAINS — both flows print that line
// above their button. Click Law: posts ride the shell's act() lockout,
// the local pending state disables the button until the book itself
// shows the line, and the receipt prints only once the ledger confirms.
import { useEffect, useState } from "react";
import type { Alliance, KittyLedgerEntry } from "../game/war/alliances";
import {
  ensureKitty,
  kittyDistributionSettings,
  kittyRecipients,
  memberRole,
  type KittyDistributionMode,
  type KittyDistributionScope,
} from "../game/war/alliances";
import type { GameState } from "../game/types";
import type { GameResult } from "../game/api";
import { contributeKittyFn, grantKittyFn, setKittyDistributionFn } from "../game/api";
import { useT } from "./i18n/I18n";
import { Bdi } from "./ui/Bdi";
import { BTN_PRIMARY, BTN_SECONDARY } from "./ui/button-classes";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

const QUICK_AMOUNTS = [100, 500, 1000] as const;

function fmtWhen(at: number): string {
  const d = new Date(at);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function parseAmount(raw: string): number {
  return Math.max(0, Math.floor(Number(raw) || 0));
}

interface Pending {
  kind: "contribution" | "grant";
  amount: number;
  /** Contribution: the giver (me). Grant: the recipient. */
  colonyId: string;
  at: number;
}

export function AllianceKittySection({
  alliance,
  me,
  state,
  token,
  onAction,
}: {
  alliance: Alliance;
  me: string;
  state: GameState;
  token?: string;
  onAction: Act;
}) {
  const t = useT();
  const kitty = ensureKitty(alliance);
  const balance = kitty.supplies;
  const ledger = kitty.ledger;
  const isLeader = memberRole(alliance, me) === "leader";
  const held = Math.floor(state.resources.supplies ?? 0);

  const [amount, setAmount] = useState("");
  const [gTarget, setGTarget] = useState("");
  const [gAmount, setGAmount] = useState("");
  const [gNote, setGNote] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  // Auto-distribution editor (leader): the saved rule rides the alliance
  // record; the editor reseeds whenever the saved rule changes (our own
  // save landing, or the mirror converging on a newer rule).
  const dist = kittyDistributionSettings(alliance);
  const [dMode, setDMode] = useState<KittyDistributionMode>(dist.mode);
  const [dPercent, setDPercent] = useState("");
  const [dScope, setDScope] = useState<KittyDistributionScope>(dist.scope);
  const [dList, setDList] = useState<string[]>(dist.recipientIds);
  const [distSavePending, setDistSavePending] = useState(false);
  const [distReceipt, setDistReceipt] = useState(false);
  const savedDistKey = `${dist.mode}|${dist.percent}|${dist.scope}|${dist.recipientIds.join(",")}`;
  const [seededDistKey, setSeededDistKey] = useState(savedDistKey);
  useEffect(() => {
    if (seededDistKey === savedDistKey) return;
    setSeededDistKey(savedDistKey);
    setDMode(dist.mode);
    setDScope(dist.scope);
    setDList(dist.recipientIds);
    setDPercent("");
    if (distSavePending) {
      setDistSavePending(false);
      setDistReceipt(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedDistKey, seededDistKey, distSavePending]);

  const effPercent = dPercent === "" ? dist.percent : Math.min(100, Math.max(1, parseAmount(dPercent) || dist.percent));
  const previewRecipients = kittyRecipients(alliance, { mode: dMode, percent: effPercent, scope: dScope, recipientIds: dList });
  const distPool = Math.floor((balance * effPercent) / 100);
  const distShare = previewRecipients.length > 0 ? Math.floor(distPool / previewRecipients.length) : 0;

  const saveDist = () => {
    if (!token || pending) return;
    setDistReceipt(false);
    setDistSavePending(true);
    onAction(
      () =>
        setKittyDistributionFn({
          data: { token, allianceId: alliance.id, mode: dMode, percent: effPercent, scope: dScope, recipientIds: dList },
        }),
      "setKittyDistribution",
    );
  };

  const give = parseAmount(amount);
  const giveValid = give > 0 && give <= held;
  const targetId = alliance.members.some((m) => m.colonyId === gTarget)
    ? gTarget
    : (alliance.members.find((m) => m.colonyId !== me)?.colonyId ?? alliance.members[0]?.colonyId ?? "");
  const award = parseAmount(gAmount);
  const awardValid = award > 0 && award <= balance && targetId !== "";

  // The receipt prints when the BOOK shows the line — the ledger is the
  // confirmation, not the tap (Click Law: a receipt, not a hope).
  useEffect(() => {
    if (!pending) return;
    const hit = ledger.find(
      (e) =>
        e.kind === pending.kind &&
        e.colonyId === pending.colonyId &&
        e.amount === pending.amount &&
        e.at >= pending.at - 5000 &&
        (pending.kind === "contribution" || e.byColonyId === me),
    );
    if (!hit) return;
    setReceipt(
      pending.kind === "contribution"
        ? t("kitty.receiptIn", "✓ You put {n} 📦 into the kitty — it's in the book below.", { n: pending.amount.toLocaleString() })
        : t("kitty.receiptOut", "✓ You awarded {n} 📦 to {name} — it's in the book below.", {
            n: pending.amount.toLocaleString(),
            name: hit.colonyName,
          }),
    );
    setPending(null);
    setAmount("");
    setGAmount("");
    setGNote("");
  }, [ledger, pending, me, t]);

  const contribute = () => {
    if (!token || !giveValid || pending) return;
    setReceipt(null);
    setPending({ kind: "contribution", amount: give, colonyId: me, at: Date.now() });
    onAction(() => contributeKittyFn({ data: { token, allianceId: alliance.id, amount: give } }), "contributeKitty");
  };

  const grant = () => {
    if (!token || !awardValid || pending) return;
    setReceipt(null);
    setPending({ kind: "grant", amount: award, colonyId: targetId, at: Date.now() });
    onAction(
      () => grantKittyFn({ data: { token, allianceId: alliance.id, targetId, amount: award, note: gNote.trim() || undefined } }),
      "grantKitty",
    );
  };

  const line = (e: KittyLedgerEntry): string => {
    if (e.kind === "contribution")
      return `🐷 ${t("kitty.gaveLine", "{name} put {n} 📦 in", { name: e.colonyName, n: e.amount.toLocaleString() })}`;
    if (e.kind === "grant")
      return `🎁 ${t("kitty.gotLine", "{name} received {n} 📦 from {by}", {
        name: e.colonyName,
        n: e.amount.toLocaleString(),
        by: e.byColonyName || "the leader",
      })}${e.note ? ` — “${e.note}”` : ""}`;
    if (e.kind === "distribution")
      return `📤 ${e.note ?? t("kitty.dist.bookLine", "Auto-distribution paid {n} 📦 in equal shares", { n: e.amount.toLocaleString() })}`;
    return `↩️ ${t("kitty.returnedLine", "An award of {n} 📦 to {name} came back — their colony couldn't take it", {
      name: e.colonyName,
      n: e.amount.toLocaleString(),
    })}`;
  };

  const inputCls =
    "min-h-tap w-full rounded-lg border border-line bg-surf-2 px-3 py-2.5 text-sm text-text-1";

  return (
    <div data-testid="alliance-kitty" className="space-y-4 rounded-xl border border-amber-900/50 bg-surf-1 p-4">
      <div>
        <h4 className="flex items-center gap-2 text-base font-bold text-text-1">
          <span aria-hidden>🐷</span> {t("kitty.title", "The Kitty")}
        </h4>
        <p className="mt-1 text-xs text-text-2">
          {t(
            "kitty.sub",
            "The war band's shared purse. Anybody can fill it — the leader can award supplies from it to any member who's putting in the work.",
          )}
        </p>
        <p className="mt-3">
          <Bdi dir="ltr" className="num text-4xl font-black text-amber-300">
            {balance.toLocaleString()}
          </Bdi>{" "}
          <span className="text-sm font-semibold text-text-2">📦 {t("kitty.balance", "in the kitty")}</span>
        </p>
      </div>

      {/* Contribute — every member. */}
      <div className="space-y-2 rounded-lg border border-line bg-surf-2/60 p-3">
        <p className="text-xs font-semibold text-text-1">
          {t("kitty.youHold", "You hold {n} 📦", { n: held.toLocaleString() })}
        </p>
        <div className="flex flex-wrap gap-2">
          {QUICK_AMOUNTS.map((q) => (
            <button
              key={q}
              type="button"
              className={`${BTN_SECONDARY} border-line text-text-1 hover:bg-white/10`}
              onClick={() => setAmount(String(q))}
            >
              {q.toLocaleString()}
            </button>
          ))}
          <button
            type="button"
            className={`${BTN_SECONDARY} border-line text-text-1 hover:bg-white/10`}
            onClick={() => setAmount(String(held))}
          >
            {t("kitty.all", "All")}
          </button>
        </div>
        <input
          type="number"
          min="0"
          inputMode="numeric"
          placeholder={t("kitty.amount", "Amount")}
          aria-label={t("kitty.amount", "Amount")}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={inputCls}
        />
        <p className={`text-xs ${give > held ? "font-semibold text-red-400" : "text-text-2"}`}>
          {t("kitty.givingLine", "You hold {held} 📦 · giving {give} · you'll keep {left}", {
            held: held.toLocaleString(),
            give: give.toLocaleString(),
            left: Math.max(0, held - give).toLocaleString(),
          })}
        </p>
        <button
          type="button"
          className={`${BTN_PRIMARY} w-full`}
          disabled={!giveValid || pending !== null}
          onClick={contribute}
          data-testid="kitty-contribute"
        >
          🐷 {t("kitty.contribute", "Put into the kitty")}
          {give > 0 ? ` — ${give.toLocaleString()} 📦` : ""}
        </button>
      </div>

      {/* Award — the leader alone (enforced server-side as well). */}
      {isLeader ? (
        <div className="space-y-2 rounded-lg border border-amber-800/50 bg-surf-2/60 p-3">
          <h5 className="text-xs font-semibold uppercase tracking-wide text-amber-200">
            🎁 {t("kitty.awardTitle", "Award from the kitty")}
          </h5>
          <select
            aria-label={t("kitty.awardTo", "Award to")}
            value={targetId}
            onChange={(e) => setGTarget(e.target.value)}
            className={inputCls}
          >
            {alliance.members.map((m) => (
              <option key={m.colonyId} value={m.colonyId}>
                {m.colonyName}
                {m.colonyId === me ? " (you)" : ""}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            {QUICK_AMOUNTS.map((q) => (
              <button
                key={q}
                type="button"
                className={`${BTN_SECONDARY} border-line text-text-1 hover:bg-white/10`}
                onClick={() => setGAmount(String(q))}
              >
                {q.toLocaleString()}
              </button>
            ))}
            <button
              type="button"
              className={`${BTN_SECONDARY} border-line text-text-1 hover:bg-white/10`}
              onClick={() => setGAmount(String(balance))}
            >
              {t("kitty.all", "All")}
            </button>
          </div>
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder={t("kitty.amount", "Amount")}
            aria-label={t("kitty.amount", "Amount")}
            value={gAmount}
            onChange={(e) => setGAmount(e.target.value)}
            className={inputCls}
          />
          <input
            type="text"
            maxLength={120}
            placeholder={t("kitty.notePlaceholder", "Why? (optional — it goes in the book)")}
            aria-label={t("kitty.notePlaceholder", "Why? (optional — it goes in the book)")}
            value={gNote}
            onChange={(e) => setGNote(e.target.value)}
            className={inputCls}
          />
          <p className={`text-xs ${award > balance ? "font-semibold text-red-400" : "text-text-2"}`}>
            {t("kitty.awardLine", "Kitty holds {held} 📦 · awarding {give} · kitty keeps {left}", {
              held: balance.toLocaleString(),
              give: award.toLocaleString(),
              left: Math.max(0, balance - award).toLocaleString(),
            })}
          </p>
          <button
            type="button"
            className={`${BTN_PRIMARY} w-full`}
            disabled={!awardValid || pending !== null}
            onClick={grant}
            data-testid="kitty-grant"
          >
            🎁 {t("kitty.award", "Award supplies")}
            {award > 0 ? ` — ${award.toLocaleString()} 📦` : ""}
          </button>
        </div>
      ) : (
        <p className="rounded-lg border border-line bg-surf-2/60 p-3 text-xs text-text-2">
          {t(
            "kitty.leaderOnly",
            "Only the leader can award from the kitty — every award is written in the book below for the whole war band to see.",
          )}
        </p>
      )}

      {/* Auto-distribution — the leader sets the standing rule once; the
          purse pays out on its own (server-side, on the advance path). */}
      {isLeader ? (
        <div className="space-y-2 rounded-lg border border-line bg-surf-2/60 p-3">
          <h5 className="text-xs font-semibold uppercase tracking-wide text-amber-200">
            📤 {t("kitty.dist.title", "Auto-distribution")}
          </h5>
          <p className="text-xs text-text-2">
            {t(
              "kitty.dist.sub",
              "A standing rule you set once: the kitty pays out on its own — daily or weekly, no leader online needed. Every payout is an equal share, written in the book like any award.",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["daily", t("kitty.dist.daily", "Daily distribution")],
                ["weekly", t("kitty.dist.weekly", "Weekly distribution")],
                ["none", t("kitty.dist.none", "No distribution")],
                ["manual", t("kitty.dist.manual", "Manual distribution")],
              ] as [KittyDistributionMode, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={dMode === id}
                className={`${BTN_SECONDARY} ${dMode === id ? "border-amber-400 bg-amber-400/15 text-amber-200" : "border-line text-text-1 hover:bg-white/10"}`}
                onClick={() => {
                  setDMode(id);
                  setDistReceipt(false);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {(dMode === "daily" || dMode === "weekly") && (
            <>
              <label className="block text-xs font-semibold text-text-1">
                {t("kitty.dist.percent", "Percent of the kitty per payout")} — {effPercent}%
              </label>
              <input
                type="number"
                min="1"
                max="100"
                inputMode="numeric"
                placeholder={String(dist.percent)}
                aria-label={t("kitty.dist.percent", "Percent of the kitty per payout")}
                value={dPercent}
                onChange={(e) => {
                  setDPercent(e.target.value);
                  setDistReceipt(false);
                }}
                className={inputCls}
              />
              <p className="text-xs font-semibold text-text-1">{t("kitty.dist.paysWho", "Who gets paid")}</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["all", t("kitty.dist.scopeAll", "All members")],
                    ["officers", t("kitty.dist.scopeOfficers", "Officers only")],
                    ["list", t("kitty.dist.scopeList", "Pick members")],
                  ] as [KittyDistributionScope, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={dScope === id}
                    className={`${BTN_SECONDARY} ${dScope === id ? "border-amber-400 bg-amber-400/15 text-amber-200" : "border-line text-text-1 hover:bg-white/10"}`}
                    onClick={() => {
                      setDScope(id);
                      setDistReceipt(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {dScope === "list" && (
                <div className="space-y-1">
                  {alliance.members.map((m) => (
                    <label
                      key={m.colonyId}
                      className="flex min-h-tap items-center gap-2 rounded-lg border border-line bg-surf-2/60 px-3 py-2 text-sm text-text-1"
                    >
                      <input
                        type="checkbox"
                        checked={dList.includes(m.colonyId)}
                        onChange={(e) => {
                          setDList(e.target.checked ? [...dList, m.colonyId] : dList.filter((x) => x !== m.colonyId));
                          setDistReceipt(false);
                        }}
                      />
                      {m.colonyName}
                      {m.colonyId === me ? " (you)" : ""}
                    </label>
                  ))}
                </div>
              )}
              <p className="text-xs text-text-2">
                {t("kitty.dist.preview", "Kitty holds {held} 📦 · a payout takes {pool} ({pct}%) · {share} 📦 each to {count} · kitty keeps {left}", {
                  held: balance.toLocaleString(),
                  pool: distPool.toLocaleString(),
                  pct: effPercent,
                  share: distShare.toLocaleString(),
                  count: previewRecipients.length,
                  left: Math.max(0, balance - distShare * previewRecipients.length).toLocaleString(),
                })}
              </p>
            </>
          )}
          {dMode === "manual" && (
            <p className="text-xs text-text-2">{t("kitty.dist.manualLine", "Manual: nothing pays out on its own — you award by hand, above.")}</p>
          )}
          {dMode === "none" && (
            <p className="text-xs text-text-2">
              {t("kitty.dist.noneLine", "Off: the kitty never pays out on its own, whatever the percentage says.")}
            </p>
          )}
          <button
            type="button"
            className={`${BTN_PRIMARY} w-full`}
            disabled={pending !== null}
            onClick={saveDist}
            data-testid="kitty-dist-save"
          >
            📤 {t("kitty.dist.save", "Save distribution rule")}
          </button>
          {distReceipt && (
            <p className="rounded-lg border border-emerald-800/60 bg-emerald-950/30 px-3 py-2 text-sm font-semibold text-emerald-300" role="status">
              {t("kitty.dist.saved", "✓ Rule saved — payouts will show in the book below.")}
            </p>
          )}
          <p className="text-xs text-text-2">
            {dist.lastRunAt
              ? t("kitty.dist.lastRun", "Last auto-distribution: {when} — {note}", {
                  when: fmtWhen(dist.lastRunAt),
                  note: dist.lastRunNote ?? "",
                })
              : t("kitty.dist.neverRan", "No auto-distribution has run yet.")}
          </p>
          {(dist.mode === "daily" || dist.mode === "weekly") && (
            <p className="text-xs text-text-2">
              {dist.mode === "daily"
                ? t("kitty.dist.nextDaily", "Next payout: the next day rollover (UTC), when any member loads the game.")
                : !dist.lastRunAt
                  ? t("kitty.dist.nextFirst", "Next payout: on the next load — it hasn't run yet.")
                  : Date.now() - dist.lastRunAt >= 7 * 86_400_000
                    ? t("kitty.dist.nextWeeklySoon", "Next payout: due on the next load — a full week has passed.")
                    : t("kitty.dist.nextWeekly", "Next payout: {when}, when any member loads the game.", {
                        when: fmtWhen(dist.lastRunAt + 7 * 86_400_000),
                      })}
            </p>
          )}
        </div>
      ) : dist.mode !== "manual" ? (
        <p className="rounded-lg border border-line bg-surf-2/60 p-3 text-xs text-text-2">
          {t("kitty.dist.memberLine", "Distribution: {mode} · {pct}% of the kitty per payout, set by your leader.", {
            mode: dist.mode,
            pct: dist.percent,
          })}
          {dist.lastRunNote ? ` ${dist.lastRunNote}` : ""}
        </p>
      ) : null}

      {receipt && (
        <p className="rounded-lg border border-emerald-800/60 bg-emerald-950/30 px-3 py-2 text-sm font-semibold text-emerald-300" role="status">
          {receipt}
        </p>
      )}

      {/* The Kitty Book — the trust ledger, readable by every member. */}
      <div>
        <h5 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-2">
          📖 {t("kitty.book", "The Kitty Book")}
        </h5>
        {ledger.length === 0 ? (
          <p className="text-xs text-text-2">
            {t("kitty.bookEmpty", "Nothing in the book yet — the first gift writes the first line.")}
          </p>
        ) : (
          <ul className="space-y-1">
            {ledger.slice(0, 12).map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-line bg-surf-2/60 px-3 py-2 text-sm text-text-1"
              >
                <span>{line(e)}</span>
                <span className="text-[11px] text-text-3">
                  <Bdi dir="ltr">{fmtWhen(e.at)}</Bdi>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
