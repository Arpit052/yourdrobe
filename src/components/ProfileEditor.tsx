"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, Check, Trash2 } from "lucide-react";
import { HUES, type Person, type PersonPhoto } from "@/lib/types";
import { uid } from "@/lib/store";
import Avatar, { hueBg } from "./Avatar";
import PhotoSlots, { addPhoto } from "./PhotoSlots";
import CameraCapture from "./CameraCapture";

export default function ProfileEditor({
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: Person | null;
  onSave: (p: Person) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [hue, setHue] = useState(() => initial?.hue ?? HUES[Math.floor(Math.random() * HUES.length)]);
  const [photos, setPhotosState] = useState<PersonPhoto[]>(initial?.photos ?? []);
  const [consent, setConsent] = useState(initial?.consent ?? false);
  const [wears, setWears] = useState<Person["wears"]>(initial?.wears);
  const [camera, setCamera] = useState(false);
  const setPhotos = (fn: (p: PersonPhoto[]) => PersonPhoto[]) => setPhotosState(fn);

  const draft: Person = { id: initial?.id ?? "draft", name: name || "You", hue, photos, wears, consent, createdAt: initial?.createdAt ?? 0 };
  const checking = photos.some((p) => !p.meta);
  const canSave = name.trim().length >= 1 && photos.length > 0 && consent;

  return (
    <motion.div
      className="fixed inset-0 z-40 overflow-y-auto"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="mx-auto flex min-h-full max-w-4xl flex-col justify-center px-4 py-10">
        <motion.div initial={{ y: 24, scale: 0.98 }} animate={{ y: 0, scale: 1 }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }} className="glass rounded-[36px] p-5 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <button onClick={onCancel} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10" aria-label="Back">
              <ArrowLeft size={18} />
            </button>
            <h1 className="font-display text-4xl leading-none sm:text-5xl">{initial ? "Edit profile" : "New profile"}</h1>
          </div>

          <div className="grid gap-8 md:grid-cols-[220px_1fr]">
            {/* Live preview of the profile tile */}
            <div className="flex flex-col items-center gap-3 md:items-start">
              <div className="relative">
                <span className="absolute -inset-6 rounded-full opacity-25 blur-2xl" style={{ background: hueBg(hue) }} />
                <Avatar person={draft} className="relative h-40 w-40 text-[1.6rem] shadow-2xl ring-2 ring-white/30" />
              </div>
              <p className="font-display text-3xl">{name || "Your name"}</p>
              <div className="flex gap-2" role="radiogroup" aria-label="Profile colour">
                {HUES.map((h) => (
                  <button
                    key={h}
                    onClick={() => setHue(h)}
                    role="radio"
                    aria-checked={hue === h}
                    aria-label={`Colour ${h}`}
                    className={`h-7 w-7 rounded-full transition ${hue === h ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-transparent" : "opacity-70 hover:opacity-100"}`}
                    style={{ background: hueBg(h) }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <label className="label" htmlFor="p-name">Name</label>
                <input id="p-name" className="field text-base" placeholder="Aarav" value={name} maxLength={24} autoFocus={!initial} onChange={(e) => setName(e.target.value)} />
              </div>

              <div>
                <span className="label">Usually wears</span>
                <div className="flex flex-wrap gap-2">
                  {([["menswear", "Menswear"], ["womenswear", "Womenswear"], ["both", "Both"]] as const).map(([v, l]) => (
                    <button key={v} type="button" className="chip" data-on={wears === v} onClick={() => setWears(wears === v ? undefined : v)} aria-pressed={wears === v}>
                      {l}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-muted">Optional. yourdrobe uses it to warn you before trying on a piece cut for a different body.</p>
              </div>

              <div>
                <span className="label">Photos for try-on</span>
                <PhotoSlots photos={photos} setPhotos={setPhotos} onCamera={() => setCamera(true)} />
              </div>

              <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border bg-white/5 p-3 text-sm transition ${photos.length && !consent ? "border-glow/70" : "border-line"}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#fbf7f2]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>
                  This person is 18 or older, these are their photos, and they agree to them being processed by the Clothsy AI try-on service.
                  <span className="mt-1 block text-xs text-muted">Photos are kept in this browser. They go to Clothsy AI when you open Try on, so your result starts faster.</span>
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  className="btn px-6"
                  disabled={!canSave}
                  onClick={() => onSave({ ...draft, id: initial?.id ?? uid(), name: name.trim(), createdAt: initial?.createdAt ?? Date.now() })}
                >
                  <Check size={16} /> {initial ? "Save profile" : "Create profile"}
                </button>
                <button className="btn-ghost" onClick={onCancel}>Cancel</button>
                {onDelete && (
                  <button
                    className="btn-ghost ml-auto text-clay hover:border-clay!"
                    onClick={() => confirm(`Delete ${initial?.name}'s profile, closet and looks?`) && onDelete()}
                  >
                    <Trash2 size={14} /> Delete profile
                  </button>
                )}
              </div>
              {!canSave && (
                <p className="text-xs text-muted">
                  {!name.trim() ? "Add a name. " : ""}
                  {!photos.length ? "Add at least one photo. " : ""}
                  {photos.length && !consent ? "Tick the consent box." : ""}
                  {checking ? " Photos are still being checked." : ""}
                </p>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {camera && (
        <CameraCapture
          title={name ? `${name}'s photo` : "Take a photo"}
          onClose={() => setCamera(false)}
          onCapture={(src) => {
            setCamera(false);
            addPhoto(src, setPhotos);
          }}
        />
      )}
    </motion.div>
  );
}
