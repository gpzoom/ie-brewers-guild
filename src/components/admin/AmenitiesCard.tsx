import { useEffect, useState } from "react";
import { getMemberAmenityState, saveMemberAmenities, type AmenityState } from "@/lib/members/amenities.server";
import { AMENITIES, amenityLabels, type AmenityKey } from "@/lib/members/amenities";
import { sectionLabelClass } from "@/components/admin/basics/ui";
import { cn } from "@/lib/utils";

/**
 * Amenities (owner, 2026-12-01; docs/superpowers/specs/2026-12-01-brewery-amenities-design.md).
 * The brewery's own people confirm: the first Save makes them public, then each
 * tick saves straight away. Google's pre-ticks show until then. A Guild admin
 * (Edit as them) only saves suggestions; nothing they tick goes public.
 */

type ViewProps = {
  state: AmenityState;
  ticked: Set<AmenityKey>;
  busy: boolean;
  message: { kind: "ok" | "error"; text: string } | null;
  onToggle: (key: AmenityKey) => void;
  onSave: () => void;
};

export function AmenitiesCardView({ state, ticked, busy, message, onToggle, onSave }: ViewProps) {
  const instant = state.canConfirm && state.confirmed;
  const note = !state.canConfirm
    ? "Your checks are suggestions. They go public when the brewery saves them."
    : instant
      ? "Each change saves as you check or uncheck a box."
      : state.suggestions.length > 0
        ? "Google suggests the checked ones. Look them over and save."
        : "Check what applies, then save.";
  const publicNow = state.confirmed ? amenityLabels(state.amenities, false) : [];

  return (
    <section id="amenities" className="flex scroll-mt-6 flex-col gap-3" aria-labelledby="amenities-heading">
      <h2 id="amenities-heading" className={cn(sectionLabelClass, "font-sans")}>
        Amenities
      </h2>
      <p className="text-[13px] text-ink-muted">
        What beer fans can expect. Shown on your profile, and AI tools use it to recommend you. {note}
      </p>
      <div className="grid grid-cols-1 gap-2 rounded-[12px] border border-canvas-border bg-white p-3 sm:grid-cols-2">
        {AMENITIES.map((a) => (
          <label key={a.key} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-[8px] px-2 hover:bg-canvas-2">
            <input
              type="checkbox"
              checked={ticked.has(a.key)}
              // Not `disabled`: a disabled box drops keyboard focus mid-save.
              aria-disabled={busy}
              onChange={() => {
                if (!busy) onToggle(a.key);
              }}
              className="size-[18px] accent-ink"
            /><span className="text-[14px] text-ink">{a.label}</span>
          </label>
        ))}
      </div>
      {!state.canConfirm && (
        <p className="text-[12px] text-ink-muted">
          {publicNow.length > 0 ? `Public now: ${publicNow.join(", ")}` : "Nothing is public yet."}
        </p>
      )}
      {!instant && (
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={onSave}
            className="inline-flex min-h-10 items-center rounded-md bg-ink px-5 text-sm font-semibold text-white disabled:opacity-60"
          >{state.canConfirm ? "Save" : "Save suggestions"}</button>
        </div>
      )}
      {/* Always mounted, so screen readers announce "Saved." when it fills in. */}
      <p role="status" aria-live="polite" className={cn("min-h-[1lh] text-[13px]", message?.kind === "error" ? "text-[#B42318]" : "text-ink-muted")}>
        {message?.text ?? ""}
      </p>
    </section>
  );
}

export function AmenitiesCard({ memberId }: { memberId: string }) {
  const [state, setState] = useState<AmenityState | null>(null);
  const [ticked, setTicked] = useState<Set<AmenityKey>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<ViewProps["message"]>(null);

  useEffect(() => {
    let live = true;
    getMemberAmenityState({ data: { memberId } })
      .then((s) => {
        if (!live) return;
        setState(s);
        setTicked(new Set(s.canConfirm && s.confirmed ? s.amenities : s.suggestions));
      })
      .catch(() => live && setMessage({ kind: "error", text: "Couldn't load amenities — refresh to try again." }));
    return () => {
      live = false;
    };
  }, [memberId]);

  if (!state) {
    return message ? <p className="text-[13px] text-[#B42318]">{message.text}</p> : null;
  }

  async function save(next: Set<AmenityKey>, previous: Set<AmenityKey>) {
    setBusy(true);
    setMessage(null);
    try {
      const { result } = await saveMemberAmenities({ data: { memberId, amenities: [...next] } });
      setState((s) =>
        s && (result === "confirmed" ? { ...s, amenities: [...next], confirmed: true } : { ...s, suggestions: [...next] }),
      );
      setMessage({ kind: "ok", text: result === "confirmed" ? "Saved." : "Suggestions saved." });
    } catch (err) {
      setTicked(previous);
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Couldn't save — try again." });
    } finally {
      setBusy(false);
    }
  }

  function onToggle(key: AmenityKey) {
    const previous = ticked;
    const next = new Set(ticked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setTicked(next);
    if (state?.canConfirm && state.confirmed) void save(next, previous);
  }

  return (
    <AmenitiesCardView
      state={state}
      ticked={ticked}
      busy={busy}
      message={message}
      onToggle={onToggle}
      onSave={() => void save(ticked, ticked)}
    />
  );
}
