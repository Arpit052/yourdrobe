"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, Leaf, Sparkles, Trash2, X } from "lucide-react";
import type { Garment, Look } from "@/lib/types";
import { AI_CAPTION } from "@/lib/ailabel";

export default function Looks({
  looks,
  closet,
  setLooks,
  onWear,
  goTo,
}: {
  looks: Look[];
  closet: Garment[];
  setLooks: (l: Look[]) => void;
  onWear: (ids: string[]) => void;
  goTo: () => void;
}) {
  const [open, setOpen] = useState<Look | null>(null);
  const [logged, setLogged] = useState<string | null>(null);

  if (looks.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <p className="font-display text-4xl sm:text-5xl">No saved looks yet</p>
        <p className="mx-auto mt-3 mb-6 max-w-sm text-sm text-muted">Try an outfit on and tap Save look. Your favourites collect here, ready for any morning.</p>
        <button className="btn" onClick={goTo}>
          <Sparkles size={15} /> Try something on
        </button>
      </div>
    );
  }

  const piecesOf = (l: Look) => l.garmentIds.map((id) => closet.find((g) => g.id === id)).filter(Boolean) as Garment[];

  return (
    <div>
      <h1 className="font-display text-4xl leading-none sm:text-5xl">Looks</h1>
      <p className="mt-2 mb-6 text-sm text-muted">Outfits you&apos;ve already seen on yourself.</p>
      <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4">
        {looks.map((l) => {
          const items = piecesOf(l);
          return (
            <motion.button
              layoutId={`look-${l.id}`}
              key={l.id}
              onClick={() => setOpen(l)}
              className="group relative mb-3 block w-full overflow-hidden rounded-3xl border border-line text-left sm:mb-4"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.image} alt={`AI-generated preview: ${l.name}`} loading="lazy" decoding="async" className="w-full transition duration-500 group-hover:scale-[1.03]" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-10">
                <span className="block truncate text-sm font-medium">{l.name}</span>
                <span className="mt-1 flex -space-x-2">
                  {items.map((g) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={g.id} src={g.image} alt="" className="h-7 w-7 rounded-full border border-white/40 bg-white object-contain" />
                  ))}
                </span>
              </span>
              {l.demo && <span className="absolute top-2 left-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px]">Demo</span>}
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
            <motion.div layoutId={`look-${open.id}`} className="glass-strong w-full max-w-md overflow-hidden rounded-[32px]" onClick={(e) => e.stopPropagation()}>
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={open.image} alt={`AI-generated preview: ${open.name}`} className="max-h-[65vh] w-full bg-black/40 object-contain" />
                <button onClick={() => setOpen(null)} className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 backdrop-blur" aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <div className="p-4">
                <p className="font-display text-2xl">{open.name}</p>
                <p className="text-xs text-muted">Saved {new Date(open.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}{open.demo ? "" : `. ${AI_CAPTION}`}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    className="btn"
                    disabled={logged === open.id || piecesOf(open).length === 0}
                    onClick={() => {
                      onWear(piecesOf(open).map((g) => g.id));
                      setLogged(open.id);
                    }}
                  >
                    <Leaf size={15} /> {logged === open.id ? "Logged for today" : "Wearing it today"}
                  </button>
                  <a className="btn-ghost" href={open.image} download="yourdrobe-look.jpg">
                    <Download size={14} /> Download
                  </a>
                  <button
                    className="btn-ghost text-clay hover:border-clay!"
                    onClick={() => {
                      setLooks(looks.filter((x) => x.id !== open.id));
                      setOpen(null);
                    }}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
