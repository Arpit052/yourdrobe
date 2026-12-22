"use client";
import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, CircleAlert, CircleCheck, ImagePlus, Trash2 } from "lucide-react";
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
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
                    <span className="block font-medium">{p.meta.full ? "Full length" : "Upper body"}</span>
                    {(() => {
                      const issues = p.meta.checks.filter((c) => c.ok === false).length;
                      return <span className={issues ? "text-clay" : "text-moss"}>{issues ? `${issues} tip${issues > 1 ? "s" : ""}` : "Great for try-on"}</span>;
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

      <p className="mt-3 text-xs text-muted">
        Add up to {MAX_PHOTOS} photos. yourdrobe picks the best one for each outfit{hasFull ? "" : ", and a full-length photo is needed for trousers and dresses"}.
      </p>
    </div>
  );
}
