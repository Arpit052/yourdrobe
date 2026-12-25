"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Camera, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, ImagePlus, Maximize2, Trash2, X } from "lucide-react";
import { MAX_PHOTOS, type PersonPhoto } from "@/lib/types";
import { compressImage } from "@/lib/image";
import { analyzePersonPhoto } from "@/lib/quality";
import { uid } from "@/lib/store";

export type SetPhotos = (fn: (p: PersonPhoto[]) => PersonPhoto[]) => void;

/** Add a photo and check it in the background; the meta fills in when the check finishes. */
export async function addPhoto(src: string, setPhotos: SetPhotos) {
  const id = uid();
  setPhotos((p) => [...p, { id, src, meta: null, addedAt: Date.now() }].slice(0, MAX_PHOTOS));
  try {
    const meta = await analyzePersonPhoto(src);
    setPhotos((p) => p.map((x) => (x.id === id ? { ...x, meta } : x)));
  } catch {
    /* leave unchecked */
  }
}

export default function PhotoSlots({ photos, setPhotos, onCamera }: { photos: PersonPhoto[]; setPhotos: SetPhotos; onCamera: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<number | null>(null);

  async function onFiles(files: FileList | File[] | null | undefined) {
    if (!files) return;
    setError("");
    const room = MAX_PHOTOS - photos.length;
    for (const f of Array.from(files).slice(0, room)) {
      if (!/^image\//.test(f.type)) {
        setError("That isn't an image. Use a JPG or PNG photo.");
        continue;
      }
      try {
        addPhoto(await compressImage(f, 1600), setPhotos);
      } catch (e) {
        setError((e as Error).message);
      }
    }
  }

  const slots = Array.from({ length: MAX_PHOTOS }, (_, i) => photos[i] ?? null);
  const hasFull = photos.some((p) => p.meta?.full);

  return (
    <div>
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {slots.map((p, i) =>
          p ? (
            <motion.div layout key={p.id} className="group relative aspect-[3/4] overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/15">
              <button onClick={() => setView(i)} className="absolute inset-0 cursor-zoom-in" aria-label={`View photo ${i + 1}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                <span className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 opacity-0 backdrop-blur transition group-hover:opacity-100">
                  <Maximize2 size={15} />
                </span>
              </button>
              <div className="absolute inset-x-0 top-0 flex items-start justify-between p-1.5">
                <span className="rounded-full bg-black/55 px-2 py-0.5 text-[10px] backdrop-blur">{i + 1}</span>
                <button
                  onClick={() => setPhotos((list) => list.filter((x) => x.id !== p.id))}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 backdrop-blur transition hover:bg-clay hover:text-night"
                  aria-label={`Remove photo ${i + 1}`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <button onClick={() => setOpen(open === p.id ? null : p.id)} className="absolute inset-x-1.5 bottom-1.5 rounded-xl bg-black/60 px-2 py-1.5 text-left text-[11px] leading-tight backdrop-blur" aria-expanded={open === p.id}>
                {!p.meta ? (
                  <span className="flex items-center gap-1.5 text-ink/80">
                    <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-white/20 border-t-white" /> Checking…
                  </span>
                ) : (
                  <>
                    <span className="block font-medium">{p.meta.checks.some((c) => c.id === "pose") ? "Photo added" : p.meta.full ? "Full length" : "Upper body"}</span>
                    {(() => {
                      const issues = p.meta.checks.filter((c) => c.ok === false).length;
                      return <span className={issues ? "text-clay" : p.meta.checks.some((c) => c.ok === null) ? "text-muted" : "text-moss"}>{issues ? `${issues} tip${issues > 1 ? "s" : ""}` : p.meta.checks.some((c) => c.ok === null) ? "Pose not checked" : "Great for try-on"}</span>;
                    })()}
                  </>
                )}
              </button>
            </motion.div>
          ) : (
            <div key={`empty${i}`} className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line p-2 text-center">
              {i === photos.length ? (
                <>
                  <button
                    onClick={() => input.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      onFiles(e.dataTransfer.files);
                    }}
                    className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-xs text-ink/80 transition hover:text-ink"
                  >
                    <ImagePlus size={20} />
                    {i === 0 ? "Add a photo" : "Add another"}
                  </button>
                  <button onClick={onCamera} className="flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 text-[11px] text-ink/75 transition hover:bg-white/15 hover:text-ink">
                    <Camera size={12} /> Camera
                  </button>
                </>
              ) : (
                <span className="text-[11px] text-muted">Optional</span>
              )}
            </div>
          ),
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {error && <p className="mt-2 text-sm text-clay">{error}</p>}

      <AnimatePresence>
        {open &&
          (() => {
            const p = photos.find((x) => x.id === open);
            if (!p?.meta) return null;
            return (
              <motion.ul key={open} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-3 space-y-1.5 overflow-hidden rounded-2xl bg-white/5 p-3">
                {p.meta.checks.map((c) => (
                  <li key={c.id} className="flex gap-2 text-xs">
                    {c.ok === false ? <CircleAlert size={14} className="mt-px shrink-0 text-clay" /> : <CircleCheck size={14} className={`mt-px shrink-0 ${c.ok ? "text-moss" : "text-muted"}`} />}
                    <span>
                      {c.label}
                      {c.ok === false && <span className="block text-muted">{c.tip}</span>}
                    </span>
                  </li>
                ))}
              </motion.ul>
            );
          })()}
      </AnimatePresence>

      {view !== null && photos[view] && <PhotoViewer photos={photos} index={view} setIndex={setView} onRemove={(id) => setPhotos((list) => list.filter((x) => x.id !== id))} />}

      <p className="mt-3 text-xs text-muted">
        Add up to {MAX_PHOTOS} photos. yourdrobe picks the best one for each outfit{hasFull ? "" : ", and a full-length photo is needed for trousers and dresses"}.
      </p>
    </div>
  );
}

/** Full-screen look at your own photos: what you were wearing, and how each one does for try-ons. */
function PhotoViewer({ photos, index, setIndex, onRemove }: { photos: PersonPhoto[]; index: number; setIndex: (i: number | null) => void; onRemove: (id: string) => void }) {
  const p = photos[index];
  const go = (d: number) => setIndex((index + d + photos.length) % photos.length);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIndex(null);
      if (e.key === "ArrowRight") setIndex((index + 1) % photos.length);
      if (e.key === "ArrowLeft") setIndex((index - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, photos.length, setIndex]);
  const issues = p.meta?.checks.filter((c) => c.ok === false) ?? [];

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onClick={() => setIndex(null)}
      role="dialog"
      aria-label={`Photo ${index + 1} of ${photos.length}`}
    >
      <div className="flex max-h-full w-full max-w-5xl flex-col gap-4 md:flex-row" onClick={(e) => e.stopPropagation()}>
        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          <motion.img
            key={p.id}
            src={p.src}
            alt={`Photo ${index + 1}`}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-h-[62vh] w-auto max-w-full rounded-3xl object-contain shadow-2xl ring-1 ring-white/15 md:max-h-[86vh]"
          />
          {photos.length > 1 && (
            <>
              <button onClick={() => go(-1)} className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 backdrop-blur transition hover:bg-black/80" aria-label="Previous photo">
                <ChevronLeft size={20} />
              </button>
              <button onClick={() => go(1)} className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 backdrop-blur transition hover:bg-black/80" aria-label="Next photo">
                <ChevronRight size={20} />
              </button>
            </>
          )}
        </div>

        <aside className="liquid-strong flex w-full shrink-0 flex-col gap-3 rounded-3xl p-4 md:w-72">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">
              Photo {index + 1} of {photos.length}
            </span>
            <button onClick={() => setIndex(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20" aria-label="Close">
              <X size={16} />
            </button>
          </div>
          {p.meta ? (
            <>
              <div>
                <p className="font-display text-3xl leading-none">{p.meta.checks.some((c) => c.id === "pose") ? "Photo added" : p.meta.full ? "Full length" : "Upper body"}</p>
                <p className="mt-1 text-sm text-muted">{p.meta.full ? "Used for everything, including trousers, skirts and dresses." : "Used for tops and jackets. Add a full-length photo for trousers and dresses."}</p>
              </div>
              <ul className="space-y-1.5">
                {p.meta.checks.map((c) => (
                  <li key={c.id} className="flex gap-2 text-xs">
                    {c.ok === false ? <CircleAlert size={14} className="mt-px shrink-0 text-clay" /> : <CircleCheck size={14} className={`mt-px shrink-0 ${c.ok ? "text-moss" : "text-muted"}`} />}
                    <span>
                      {c.label}
                      {c.ok === false && <span className="block text-muted">{c.tip}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <p className={`text-xs ${issues.length ? "text-clay" : "text-moss"}`}>{issues.length ? "Fix the tips above for a better try-on." : "Great photo for try-ons."}</p>
            </>
          ) : (
            <p className="text-sm text-muted">Checking this photo…</p>
          )}
          <button
            onClick={() => {
              if (!confirm("Remove this photo?")) return;
              onRemove(p.id);
              setIndex(photos.length > 1 ? Math.max(0, index - 1) : null);
            }}
            className="btn-ghost mt-auto justify-center text-clay hover:border-clay!"
          >
            <Trash2 size={14} /> Remove photo
          </button>
        </aside>
      </div>
    </motion.div>,
    document.body,
  );
}
