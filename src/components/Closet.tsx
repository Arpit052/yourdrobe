"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, ImagePlus, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { CATEGORIES, COLORS, colorInName, COLOR_HEX, KINDS, OCCASIONS, guessKind, kindCategory, type Category, type Color, type Garment, type Occasion, FITS, WEARS } from "@/lib/types";
import { detectColor } from "@/lib/color";
import { compressImage } from "@/lib/image";
import { suggestOccasions } from "@/lib/occasions";
import { styleOf } from "@/lib/style";
import { uid } from "@/lib/store";
import { makeSampleCloset } from "@/lib/samples";
import { checkGarmentPhoto, type Check } from "@/lib/quality";

const DAY = 86400000;

export function wornLabel(g: Garment) {
  if (!g.lastWorn) return "Not worn yet";
  const d = Math.floor((Date.now() - g.lastWorn) / DAY);
  return d === 0 ? "Worn today" : d === 1 ? "Worn yesterday" : `Worn ${d} days ago`;
}

export default function Closet({
  closet,
  setCloset,
  editing,
  setEditing,
  onTryOn,
}: {
  closet: Garment[];
  setCloset: (c: Garment[]) => void;
  editing: Garment | null;
  setEditing: (g: Garment | null) => void;
  onTryOn: (g?: Garment) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<Category | "all">("all");
  const shown = filter === "all" ? closet : closet.filter((g) => g.category === filter);
  // Only edit a piece that's still in the closet (it may have been deleted meanwhile).
  const editingLive = editing && closet.some((x) => x.id === editing.id) ? editing : null;
  const formOpen = adding || !!editingLive;
  const closeForm = () => {
    setAdding(false);
    setEditing(null);
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-none sm:text-5xl">Closet</h1>
          <p className="mt-2 text-sm text-muted">
            {closet.length ? `${closet.length} ${closet.length === 1 ? "piece" : "pieces"}. Tap one to edit it.` : "Add the clothes you own to see them on you."}
          </p>
        </div>
        <div className="flex gap-2">
          {closet.length > 1 && (
            <button className="btn-ghost" onClick={() => onTryOn()}>
              <Sparkles size={15} /> Try them on
            </button>
          )}
          <button
            className="btn"
            onClick={() => {
              // "Add clothes" always opens a fresh, empty form.
              setEditing(null);
              setAdding(true);
            }}
          >
            <Plus size={16} /> Add clothes
          </button>
        </div>
      </div>

      <AnimatePresence>
        {formOpen && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden">
            <GarmentForm
              key={editingLive?.id ?? "new"}
              initial={editingLive}
              onCancel={closeForm}
              onSave={(g) => {
                if (editingLive) setCloset(closet.map((x) => (x.id === editingLive.id ? g : x)));
                else setCloset([g, ...closet]);
                closeForm();
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {closet.length > 0 && (
        <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto">
          <button className="chip shrink-0" data-on={filter === "all"} onClick={() => setFilter("all")}>All</button>
          {CATEGORIES.filter((c) => closet.some((g) => g.category === c.id)).map((c) => (
            <button key={c.id} className="chip shrink-0" data-on={filter === c.id} onClick={() => setFilter(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      )}

      {closet.length === 0 && !formOpen ? (
        <div className="rounded-[28px] border border-dashed border-line px-6 py-16 text-center">
          <ImagePlus className="mx-auto mb-3 text-muted" size={28} />
          <p className="font-display text-3xl">Nothing here yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
            Lay a piece flat on a bed or floor, take a photo from above, and add it. Or start with a sample closet to look around.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
            className="btn"
            onClick={() => {
              // "Add clothes" always opens a fresh, empty form.
              setEditing(null);
              setAdding(true);
            }}
          >
              <Plus size={16} /> Add clothes
            </button>
            <button className="btn-ghost" onClick={async () => setCloset(await makeSampleCloset())}>Use a sample closet</button>
          </div>
        </div>
      ) : (
        <motion.div layout className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          <AnimatePresence>
            {shown.map((g) => (
              <motion.article
                layout
                key={g.id}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="overflow-hidden rounded-3xl border border-line bg-card [contain:layout_paint]"
              >
                <button onClick={() => { setAdding(false); setEditing(g); }} className="group block aspect-square w-full bg-white" aria-label={`Edit ${g.title}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.image} alt={g.title} loading="lazy" decoding="async" className="h-full w-full object-contain p-3 transition duration-300 group-hover:scale-[1.04]" />
                </button>
                <div className="p-3">
                  <p className="truncate text-sm font-medium">{g.title}</p>
                  <p className="truncate text-xs text-muted">{g.kind ? `${g.kind}, ` : ""}{wornLabel(g).toLowerCase()}</p>
                  <button onClick={() => onTryOn(g)} className="btn mt-2.5 w-full py-2!">
                    <Sparkles size={14} /> Try on me
                  </button>
                  <div className="mt-1.5 flex gap-1.5">
                    <button onClick={() => { setAdding(false); setEditing(g); }} className="flex flex-1 items-center justify-center gap-1 rounded-full border border-line py-1.5 text-xs transition hover:border-ink/60" aria-label={`Edit ${g.title}`}>
                      <Pencil size={12} /> Edit
                    </button>
                    <button
                      onClick={() => {
                        if (!confirm(`Delete "${g.title}" from your closet?`)) return;
                        setCloset(closet.filter((x) => x.id !== g.id));
                        if (editing?.id === g.id) closeForm();
                      }}
                      className="flex flex-1 items-center justify-center gap-1 rounded-full border border-line py-1.5 text-xs text-clay transition hover:border-clay"
                      aria-label={`Delete ${g.title}`}
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}

function GarmentForm({ onSave, onCancel, initial }: { onSave: (g: Garment) => void; onCancel: () => void; initial: Garment | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<string | null>(initial?.image ?? null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState<Category>(initial?.category ?? "top");
  const [kind, setKind] = useState<string>(initial?.kind ?? (initial ? "" : "T-shirt"));
  const [kindTouched, setKindTouched] = useState(!!initial?.kind);
  const [fit, setFit] = useState<string>(initial?.fit ?? "Regular");
  const [source, setSource] = useState<string | undefined>(initial?.source);
  const [wear, setWear] = useState<string>(initial?.wear ?? "As in the photo");
  const [color, setColor] = useState<Color>(initial?.color ?? "black");
  const [autoColor, setAutoColor] = useState(false);
  const [colorTouched, setColorTouched] = useState(!!initial);
  const [occasions, setOccasions] = useState<Occasion[]>(initial?.occasions ?? ["casual"]);
  const [error, setError] = useState("");
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!image) return;
    checkGarmentPhoto(image).then((c) => alive && setChecks(c)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [image]);

  // Occasions follow the stylist's suggestion until the user picks their own.
  const [occTouched, setOccTouched] = useState(!!initial);
  const suggested = suggestOccasions({ kind, category, color, fit, title });
  const shownOcc = occTouched ? occasions : suggested;
  const toggle = (o: Occasion) => {
    const base = occTouched ? occasions : suggested;
    setOccTouched(true);
    setOccasions(base.includes(o) ? base.filter((x) => x !== o) : [...base, o]);
  };

  async function onFile(f?: File | null) {
    if (!f) return;
    if (!/^image\//.test(f.type)) return setError("That isn't an image. Use a JPG or PNG photo.");
    setError("");
    setChecks(null);
    try {
      const src = await compressImage(f, 1280);
      setImage(src);
      setSource(f.name);
      // Suggest the main colour from the photo; the user can still change it.
      detectColor(src)
        .then((c) => {
          // A colour in the name, or one already picked, beats a guess from the photo.
          if (c && !colorTouched && !colorInName(title)) {
            setColor(c);
            setAutoColor(true);
          }
        })
        .catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const nameOk = title.trim().length >= 3;
  const canSave = image && nameOk && shownOcc.length > 0;

  return (
    <div className="mb-8 grid gap-6 rounded-[28px] border border-line bg-white/5 p-4 sm:grid-cols-[240px_1fr] sm:p-5">
      <div>
        <button
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            onFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-dashed transition ${dragging ? "border-glow bg-white/10" : "border-line bg-white"} ${image ? "" : "bg-white/5!"}`}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="Garment" className="h-full w-full object-contain p-2" />
          ) : (
            <span className="px-6 text-center text-sm text-muted">
              <ImagePlus className="mx-auto mb-2" size={24} />
              Drop a photo here or tap to choose. Best: the garment alone, laid flat on a plain surface.
            </span>
          )}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {image && <QualityList checks={checks} />}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-display text-2xl">{initial ? "Edit piece" : "New piece"}</p>
          <button onClick={onCancel} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div>
          <label className="label" htmlFor="g-title">Name</label>
          <input id="g-title" className="field" placeholder="e.g. Tan corduroy jacket" value={title} maxLength={80} onChange={(e) => {
              setTitle(e.target.value);
              // Typing "sweater" or "jeans" picks the matching type, until you choose one yourself.
              const k = !kindTouched && guessKind(e.target.value);
              if (k) {
                setKind(k);
                setCategory(kindCategory(k));
              }
              const named = !colorTouched && colorInName(e.target.value);
              if (named) {
                setColor(named);
                setAutoColor(false);
              }
            }} />
          <p className={`mt-1.5 text-xs ${title && !nameOk ? "text-clay" : "text-muted"}`}>
            Colour, fabric and type make the try-on more accurate, like &ldquo;White linen shirt&rdquo;.
          </p>
          {(() => {
            const cut = styleOf({ title, kind, category, source } as Garment);
            return cut ? (
              <p className="mt-1.5 text-xs text-moss">Looks like {cut}: usually made for {cut === "womenswear" ? "women" : "men"}.</p>
            ) : null;
          })()}
        </div>
        <div>
          <span className="label">Type</span>
          <div className="mb-2 flex flex-wrap gap-1.5" role="tablist" aria-label="Category">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={category === c.id}
                onClick={() => {
                  setCategory(c.id);
                  setKindTouched(true);
                  if (!KINDS[c.id].includes(kind)) setKind(KINDS[c.id][0]);
                }}
                className={`rounded-full px-3.5 py-1.5 text-sm transition ${category === c.id ? "bg-ink text-night" : "bg-white/8 text-ink/80 hover:bg-white/15"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-2xl bg-white/5 p-2">
            {KINDS[category].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setKindTouched(true);
                }}
                className={`rounded-full border px-3 py-1 text-xs transition ${kind === k ? "border-glow bg-glow/15 text-ink" : "border-line text-ink/75 hover:border-ink/50"}`}
                aria-pressed={kind === k}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
        {FITS[category].length > 0 && (
        <div>
          <span className="label">Fit</span>
          <div className="flex flex-wrap gap-1.5">
            {FITS[category].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFit(f)}
                className={`rounded-full border px-3 py-1 text-xs transition ${fit === f ? "border-glow bg-glow/15 text-ink" : "border-line text-ink/75 hover:border-ink/50"}`}
                aria-pressed={fit === f}
              >
                {f}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted">Tells the try-on how loose or tight it should sit on you.</p>
        </div>
        )}
        {WEARS[category].length > 0 && (
          <div>
            <span className="label">How to wear it</span>
            <div className="flex flex-wrap gap-1.5">
              {WEARS[category].map((w) => (
                <button
                  key={w.label}
                  type="button"
                  onClick={() => setWear(w.label)}
                  className={`rounded-full border px-3 py-1 text-xs transition ${wear === w.label ? "border-glow bg-glow/15 text-ink" : "border-line text-ink/75 hover:border-ink/50"}`}
                  aria-pressed={wear === w.label}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">If the photo shows it worn an unusual way, like off one shoulder, pick how you want it on you.</p>
          </div>
        )}
        <div>
          <span className="label">
            Main colour: <span className="text-ink capitalize">{color}</span>
            {autoColor && <span className="ml-2 rounded-full bg-moss-soft px-2 py-0.5 text-[10px] text-moss">detected from photo</span>}
          </span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Main colour">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={c}
                title={c}
                onClick={() => {
                  setColor(c);
                  setAutoColor(false);
                  setColorTouched(true);
                }}
                className={`h-7 w-7 rounded-full ring-1 ring-white/20 transition ${color === c ? "scale-110 ring-2 ring-ink ring-offset-2 ring-offset-[#2a2430]" : "hover:scale-110"}`}
                style={{ background: COLOR_HEX[c] }}
              />
            ))}
          </div>
        </div>
        <div>
          <span className="label">
            Good for
            {!occTouched && <span className="ml-2 rounded-full bg-moss-soft px-2 py-0.5 text-[10px] text-moss">suggested from type, colour and fit</span>}
            {occTouched && JSON.stringify([...occasions].sort()) !== JSON.stringify([...suggested].sort()) && (
              <button type="button" onClick={() => setOccTouched(false)} className="ml-2 text-[11px] text-muted underline underline-offset-2 hover:text-ink">
                use suggestion
              </button>
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            {OCCASIONS.map((o) => (
              <button key={o.id} type="button" className="chip" data-on={shownOcc.includes(o.id)} onClick={() => toggle(o.id)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="text-sm text-clay">{error}</p>}
        <div className="flex gap-2 pt-1">
          <button
            className="btn"
            disabled={!canSave}
            onClick={() =>
              onSave({
                ...(initial ?? {}),
                id: initial?.id ?? uid(),
                title: title.trim(),
                category,
                kind: kind || undefined,
                fit: fit && fit !== "Regular" && FITS[category].includes(fit) ? fit : undefined,
                wear: WEARS[category].some((w) => w.label === wear && w.words) ? wear : undefined,
                source,
                color,
                occasions: shownOcc,
                image: image!,
                wearCount: initial?.wearCount ?? 0,
                lastWorn: initial?.lastWorn ?? null,
                addedAt: initial?.addedAt ?? Date.now(),
              })
            }
          >
            {initial ? "Save changes" : "Add to closet"}
          </button>
          <button className="btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export function QualityList({ checks }: { checks: Check[] | null }) {
  if (!checks)
    return (
      <p className="mt-3 flex items-center gap-2 text-xs text-muted">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/20 border-t-white" /> Checking the photo…
      </p>
    );
  const issues = checks.filter((c) => c.ok === false);
  const partial = checks.some((c) => c.ok === null);
  return (
    <div className="mt-3 rounded-2xl bg-white/5 p-3">
      <p className={`mb-2 text-xs font-medium ${issues.length ? "text-clay" : partial ? "text-ink/80" : "text-moss"}`}>
        {issues.length
          ? `${issues.length} thing${issues.length > 1 ? "s" : ""} to fix for an accurate try-on`
          : partial
            ? "Looks good so far"
            : "Great photo for try-on"}
      </p>
      <ul className="space-y-1.5">
        {checks.map((c) => (
          <li key={c.id} className="flex gap-2 text-xs">
            {c.ok === false ? <CircleAlert size={14} className="mt-px shrink-0 text-clay" /> : <CircleCheck size={14} className={`mt-px shrink-0 ${c.ok ? "text-moss" : "text-muted"}`} />}
            <span>
              <span className={c.ok === false ? "text-ink" : "text-ink/80"}>{c.label}</span>
              {c.ok === false && <span className="block text-muted">{c.tip}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
