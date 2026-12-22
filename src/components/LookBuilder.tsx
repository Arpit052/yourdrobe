"use client";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { Check, Sparkles, TriangleAlert, X } from "lucide-react";
import { CATEGORIES, type Category, type Garment, type Person } from "@/lib/types";
import { lookWarnings } from "@/lib/suggest";
import { styleNote } from "@/lib/style";

const MAX_ACCESSORIES = 2;

/**
 * Put a look together by hand: any top, bottom or dress, a jacket, shoes and accessories from the closet.
 * The stylist checks the combination as you go and says if something doesn't go together.
 */
export default function LookBuilder({ person, closet, initial, onDone, onClose }: { person: Person; closet: Garment[]; initial?: Garment[]; onDone: (items: Garment[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<Garment[]>(initial ?? []);
  const has = (g: Garment) => picked.some((x) => x.id === g.id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function toggle(g: Garment) {
    if (has(g)) return setPicked((p) => p.filter((x) => x.id !== g.id));
    setPicked((p) => {
      let next = p;
      // One of each, except accessories; a dress replaces a top and bottom, and the other way round.
      if (g.category === "accessory") {
        const acc = p.filter((x) => x.category === "accessory");
        if (acc.length >= MAX_ACCESSORIES) next = p.filter((x) => x.id !== acc[0].id);
      } else next = p.filter((x) => x.category !== g.category);
      if (g.category === "dress") next = next.filter((x) => x.category !== "top" && x.category !== "bottom");
      if (g.category === "top" || g.category === "bottom") next = next.filter((x) => x.category !== "dress");
      return [...next, g];
    });
  }

  const groups = CATEGORIES.map((c) => ({ ...c, items: closet.filter((g) => g.category === c.id) })).filter((c) => c.items.length);
  const hasMain = picked.some((g) => g.category === "top" || g.category === "bottom" || g.category === "dress" || g.category === "layer");
  const warnings = useMemo(() => [...lookWarnings(picked), ...picked.map((g) => styleNote(person, g)).filter((x): x is string => !!x)], [picked, person]);
  const note: Partial<Record<Category, string>> = {
    shoes: "Shoes need a photo that shows your feet.",
    accessory: `Up to ${MAX_ACCESSORIES}. Caps, watches and bags are newer for the try-on service, so results can vary more than with clothes.`,
  };

  return createPortal(
    <motion.div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-2 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} role="dialog" aria-label="Build a look">
      <motion.div
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="liquid-strong flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-[32px]"
      >
        <header className="flex items-center gap-3 px-5 pt-5 sm:px-7">
          <div className="min-w-0 flex-1">
            <p className="font-display text-4xl leading-none">Build a look</p>
            <p className="mt-1 text-sm text-muted">Pick anything from {person.name}&apos;s closet. Layers go on in the order you&apos;d get dressed.</p>
          </div>
          <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20" aria-label="Close">
            <X size={16} />
          </button>
        </header>

        <div className="no-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
          {groups.map((c) => (
            <section key={c.id}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-medium">{c.label}</h3>
                {note[c.id] && <span className="text-right text-[11px] text-muted">{note[c.id]}</span>}
              </div>
              <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
                {c.items.map((g) => {
                  const on = has(g);
                  return (
                    <button
                      key={g.id}
                      onClick={() => toggle(g)}
                      aria-pressed={on}
                      className={`group relative w-28 shrink-0 overflow-hidden rounded-2xl text-left ring-2 transition sm:w-32 ${on ? "ring-ink" : "ring-transparent hover:ring-white/40"}`}
                    >
                      <span className="block aspect-square bg-[radial-gradient(120%_90%_at_50%_15%,#fbfaf7_0%,#efebe4_60%,#e3ddd3_100%)] p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={g.image} alt="" className="h-full w-full object-contain mix-blend-multiply transition duration-300 group-hover:scale-105" />
                      </span>
                      <span className="block truncate bg-black/30 px-2 py-1.5 text-xs">{g.title}</span>
                      {on && (
                        <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-night">
                          <Check size={13} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <footer className="border-t border-white/10 bg-black/20 px-5 py-4 sm:px-7">
          {warnings.length > 0 && (
            <ul className="mb-3 space-y-1">
              {warnings.map((w) => (
                <li key={w} className="flex gap-2 text-xs text-clay">
                  <TriangleAlert size={13} className="mt-px shrink-0" />
                  {w}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-sm text-muted">
              {picked.length ? (
                <>
                  <span className="text-ink">{picked.length} piece{picked.length > 1 ? "s" : ""}</span>, up to {picked.length} credit{picked.length > 1 ? "s" : ""} (pieces you&apos;ve already tried are free)
                </>
              ) : (
                "Choose a few pieces to start."
              )}
            </p>
            <button className="btn" disabled={!hasMain} onClick={() => onDone(picked)}>
              <Sparkles size={15} /> Add to Outfits
            </button>
          </div>
        </footer>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
