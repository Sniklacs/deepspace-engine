// THE CRATES BENCH — the Stores sheet's crate counter (owner 2026-11-08).
// Crates are the game's universal carry: pack one from stores, set a
// combo lock on it, haul it whole on a vehicle's rack. A found locked
// crate shows NO manifest (the spill lies blind) and offers exactly the
// two ruled doors — crack it with Hacking, or haul it home whole. The
// owner's own crates open by right. Every button stands always; the
// verbs refuse in plain words when a door is shut (Button Law).
import { useState } from "react";
import type { GameState } from "../../game/types";
import { CRATE_RESOURCE_IDS, crateManifestFor, vaultRemainingWords, type Crate } from "../../game/crates";
import { useT } from "../i18n/I18n";
import { sound } from "../../game/sound";

export type CrateVerbCall = {
  verb: "pack" | "lock" | "open" | "hack" | "haul" | "unload" | "vault";
  crateId?: string;
  combo?: string;
  vehicle?: "buggy" | "ship";
  entries?: { type: "resource" | "pack" | "medpack"; id: string; qty: number }[];
};

const BTN = "min-h-[44px] rounded-lg border border-line px-3 py-2 text-xs font-semibold text-text-1 bg-surf-3/40";

export default function CratesBench({ state, onCrateVerb }: {
  state: GameState;
  onCrateVerb?: (call: CrateVerbCall) => void;
}) {
  const t = useT();
  const crates = state.crates ?? [];
  const [combos, setCombos] = useState<Record<string, string>>({});
  const [packId, setPackId] = useState<string>("supplies");
  const [packQty, setPackQty] = useState<string>("10");
  const mine = (c: Crate) => c.ownerId === (state.gameId ?? "");
  const act = (call: CrateVerbCall) => {
    sound.click();
    onCrateVerb?.(call);
  };
  return (
    <div className="mt-3" data-testid="crates-bench">
      <h4 className="text-[13px] font-semibold text-text-1">{t("crate.title", "📦 Crates")}</h4>
      <p className="mt-0.5 text-[11px] leading-relaxed text-text-2">
        {t("crate.intro", "A crate carries anything that fits. Lock it with a combo, haul it whole on a rack — or crack a found one with Hacking, learned in the Lab.")}
      </p>
      {crates.length === 0 ? (
        <p className="mt-2 text-[11px] text-text-2">{t("crate.empty", "No crates yet — pack one below.")}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {crates.map((c) => {
            const manifest = crateManifestFor(state, c);
            const own = mine(c);
            return (
              <li key={c.id} className="rounded-xl border border-line bg-surf-3/40 px-3 py-2" data-testid="crate-row">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[13px] font-semibold text-text-1">
                    {own ? t("crate.yours", "Your crate") : t("crate.found", "A found crate")}
                  </span>
                  <span className="text-[11px] text-text-2">
                    {c.location === "stores" ? t("crate.inStores", "In stores")
                      : c.location === "rack-buggy" ? t("crate.onBuggy", "On the buggy's rack")
                      : c.location === "ground" ? t("crate.onGround", "Lying on the ground")
                      : t("crate.inShip", "In the ship's hold")}
                  </span>
                  <span className="ml-auto text-[11px] font-medium text-text-2">
                    {c.lock ? t("crate.locked", "Locked · Tier {n} combo", { n: c.lock.strength }) : t("crate.noLock", "No lock")}
                  </span>
                </div>
                {c.hack && (
                  <p className="mt-0.5 text-[11px] text-amber-200">{t("crate.hackRunning", "A crack is working on this lock…")}</p>
                )}
                {c.vault && (
                  <p className="mt-0.5 text-[11px] text-sky-200" data-testid={`crate-vault-line-${c.id}`}>
                    {t("crate.vaultLine", "In the unlock vault — {left} left of its 24 hours.", { left: vaultRemainingWords(c) })}
                  </p>
                )}
                {manifest ? (
                  <p className="mt-0.5 text-[11px] text-text-2">
                    {t("crate.contents", "Contents")}: {manifest.map((e) => `${e.qty} ${e.id}`).join(", ") || "—"}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-text-2">{t("crate.contentsUnseen", "Contents unseen — the crate is sealed.")}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" className={BTN} data-primary-action="crate" data-testid={`crate-open-${c.id}`} onClick={() => act({ verb: "open", crateId: c.id })}>
                    {t("crate.open", "Open")}
                  </button>
                  {!own && c.lock && (
                    <button type="button" className={BTN} data-testid={`crate-hack-${c.id}`} onClick={() => act({ verb: "hack", crateId: c.id })}>
                      {t("crate.crack", "Crack the lock")}
                    </button>
                  )}
                  {!own && c.lock && c.location === "stores" && !c.vault && (
                    <button type="button" className={BTN} data-testid={`crate-vault-${c.id}`} onClick={() => act({ verb: "vault", crateId: c.id })}>
                      {t("crate.vaultIt", "Unlock vault · 24h")}
                    </button>
                  )}
                  {c.location === "stores" || c.location === "ground" ? (
                    <>
                      <button type="button" className={BTN} data-primary-action="crate" data-testid={`crate-haul-buggy-${c.id}`} onClick={() => act({ verb: "haul", crateId: c.id, vehicle: "buggy" })}>
                        {t("crate.haulBuggy", "Haul · Buggy")}
                      </button>
                      <button type="button" className={BTN} data-testid={`crate-haul-ship-${c.id}`} onClick={() => act({ verb: "haul", crateId: c.id, vehicle: "ship" })}>
                        {t("crate.haulShip", "Haul · Ship")}
                      </button>
                    </>
                  ) : (
                    <button type="button" className={BTN} data-testid={`crate-unload-${c.id}`} onClick={() => act({ verb: "unload", crateId: c.id })}>
                      {t("crate.unload", "Unload to stores")}
                    </button>
                  )}
                </div>
                {own && !c.lock && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <input
                      value={combos[c.id] ?? ""}
                      onChange={(e) => setCombos((m) => ({ ...m, [c.id]: e.target.value.replace(/[^0-9]/g, "").slice(0, 8) }))}
                      inputMode="numeric"
                      placeholder={t("crate.comboPh", "Combo — 4 to 8 digits")}
                      aria-label={t("crate.comboPh", "Combo — 4 to 8 digits")}
                      className="min-h-[44px] w-44 rounded-lg border border-line bg-black/30 px-3 py-2 text-xs text-text-1"
                      data-testid={`crate-combo-${c.id}`}
                    />
                    <button
                      type="button"
                      className={BTN}
                      data-testid={`crate-lock-${c.id}`}
                      onClick={() => act({ verb: "lock", crateId: c.id, combo: combos[c.id] ?? "" })}
                    >
                      {t("crate.lockIt", "Set the lock")}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 rounded-xl border border-line bg-surf-3/40 px-3 py-2">
        <span className="text-[12px] font-semibold text-text-1">{t("crate.packTitle", "Pack a new crate")}</span>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <select
            value={packId}
            onChange={(e) => setPackId(e.target.value)}
            aria-label={t("crate.packKind", "What goes in")}
            className="min-h-[44px] rounded-lg border border-line bg-black/30 px-2 py-2 text-xs text-text-1"
            data-testid="crate-pack-kind"
          >
            {CRATE_RESOURCE_IDS.map((id) => (
              <option key={id} value={id}>{t(`resource.${id}`, id)}</option>
            ))}
          </select>
          <input
            value={packQty}
            onChange={(e) => setPackQty(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            inputMode="numeric"
            aria-label={t("crate.qty", "How many")}
            className="min-h-[44px] w-20 rounded-lg border border-line bg-black/30 px-3 py-2 text-xs text-text-1"
            data-testid="crate-pack-qty"
          />
          <button
            type="button"
            className={BTN}
            data-primary-action="crate"
            data-testid="crate-pack"
            onClick={() => act({ verb: "pack", entries: [{ type: "resource", id: packId, qty: Math.max(1, Math.floor(Number(packQty) || 0)) }] })}
          >
            {t("crate.packIt", "Pack it")}
          </button>
        </div>
      </div>
    </div>
  );
}
