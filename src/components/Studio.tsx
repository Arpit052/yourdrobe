"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, Download, Eye, Leaf, LoaderCircle, Maximize2, Pencil, Plus, RefreshCw, RotateCcw, Shirt, Sparkles, Trash2 } from "lucide-react";
import { guessKind, type Category, type Garment, type Look, type Person, type PersonPhoto } from "@/lib/types";
import { recommendLooks } from "@/lib/suggest";
import LookBuilder from "./LookBuilder";
import { LockedError, creditsNeeded, getPasscode, peekOutfit, setPasscode, tryOnOutfit, wakeUp, type TryOnResult, warmGarment, warmPhoto } from "@/lib/tryon";
import { pickPhoto } from "@/lib/pick";
import { preflight } from "@/lib/preflight";
import { getDisplay, type Display } from "@/lib/cutout";
import { loadCustom, saveCustom, uid } from "@/lib/store";
import { AI_CAPTION } from "@/lib/ailabel";
import Avatar from "./Avatar";
import ResultViewer from "./ResultViewer";
import ProfileMenu, { type ProfileMenuActions } from "./ProfileMenu";

type TabId = "outfits" | Category;
type Entry = { key: string; garments: Garment[]; label: string; reason?: string; custom?: boolean };
type Running = { key: string; step: number; total: number; title: string; photo: string; started: number; startsAt?: number };
// A short pause after pressing Try on, so an accidental press can be cancelled before any credit is used.
const GRACE_MS = 1000;
// A try-on keeps going if you look at another page of the app meanwhile; coming back picks it up again.
type Job = { entry: Entry; tab: TabId; photoId: string; running: Running; ctrl: AbortController; done: Promise<TryOnResult> };
const jobs = new Map<string, Job>();

export const STUDIO_TABS: { id: TabId; label: string }[] = [
  { id: "outfits", label: "Outfits" },
  { id: "top", label: "Tops" },
  { id: "bottom", label: "Bottoms" },
  { id: "dress", label: "Dresses" },
  { id: "layer", label: "Jackets" },
  { id: "shoes", label: "Shoes" },
  { id: "accessory", label: "Accessories" },
];
const NOUN: Record<Category, string> = { top: "top", bottom: "bottom", dress: "dress", layer: "jacket", shoes: "shoes", accessory: "accessory" };
const ORDER: Category[] = ["accessory", "layer", "top", "dress", "bottom", "shoes"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const now = () => performance.now();
const labelOf = (gs: Garment[]) => [...gs].sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category)).map((g) => g.title).join(" + ");
const idsKey = (gs: Garment[]) => gs.map((g) => g.id).sort().join();

/**
 * A garment on the studio plinth. Clean cut-outs float with a soft shadow; when a photo can't be cut
 * safely (garment colour close to the background), the whole photo is shown and multiplied onto the
 * light plinth, so its own background disappears and nothing of the garment is lost.
 */
function GarmentImage({ g, className = "" }: { g: Garment; className?: string }) {
  const key = `${g.id}:${g.image.length}`;
  const [shown, setShown] = useState<{ key: string; d: Display } | null>(null);
  useEffect(() => {
    let alive = true;
    getDisplay(key, g.image).then((d) => alive && setShown({ key, d }));
    return () => {
      alive = false;
    };
  }, [key, g.image]);
  const d = shown?.key === key ? shown.d : null;
  if (!d) return <span className={`block ${className}`} />;
  if (d.mode === "photo")
    return (
      <span className={`flex items-center justify-center ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={d.src} alt={g.title} draggable={false} className="max-h-full max-w-full rounded-2xl object-contain shadow-[0_18px_40px_-14px_rgba(40,30,20,0.45)]" />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={d.src}
      alt={g.title}
      draggable={false}
      className={`object-contain ${d.mode === "cut" ? "drop-shadow-[0_22px_22px_rgba(40,30,20,0.28)]" : ""} ${className}`}
    />
  );
}

function EntryArt({ e }: { e: Entry }) {
  if (e.garments.length === 1) return <GarmentImage g={e.garments[0]} className="h-full w-full" />;
  const sorted = [...e.garments].sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
  const clothes = sorted.filter((g) => g.category !== "shoes" && g.category !== "accessory");
  const extras = sorted.filter((g) => g.category === "shoes" || g.category === "accessory");
  return (
    <span className="flex h-full w-full items-center justify-center gap-[4%]">
      <span className={`flex h-full flex-col items-center justify-center ${extras.length ? "w-[68%]" : "w-full"}`}>
        {clothes.map((g, i) => (
          <GarmentImage key={g.id} g={g} className={`w-[82%] ${clothes.length > 2 ? "h-[34%]" : clothes.length === 2 ? "h-[48%]" : "h-[80%]"} ${i ? "-mt-[6%]" : ""}`} />
        ))}
      </span>
      {extras.length > 0 && (
        <span className="flex h-full w-[26%] flex-col items-center justify-center gap-[6%]">
          {extras.map((g) => (
            <GarmentImage key={g.id} g={g} className="h-[24%] w-full" />
          ))}
        </span>
      )}
    </span>
  );
}

export default function Studio({
  person,
  closet,
  demo,
  credits,
  initialFocus,
  onConsent,
  onSaveLook,
  onWear,
  onTried,
  onEdit,
  menu,
  goTo,
}: {
  person: Person;
  closet: Garment[];
  demo: boolean;
  credits: number | null;
  initialFocus?: Garment | null;
  onConsent: () => void;
  onSaveLook: (l: Look) => void;
  onWear: (ids: string[]) => void;
  onTried: () => void;
  onEdit: (g: Garment) => void;
  menu: Omit<ProfileMenuActions, "current">;
  goTo: (s: "closet" | "me") => void;
}) {
  const reduce = useReducedMotion();
  // Looks the person put together, then the stylist's few best ideas (not every possible pair).
  const [custom, setCustom] = useState<Entry[]>([]);
  const [building, setBuilding] = useState(false);
  const outfits = useMemo<Entry[]>(() => {
    const live = custom.map((c) => ({ ...c, garments: c.garments.map((g) => closet.find((x) => x.id === g.id)).filter((g): g is Garment => !!g) })).filter((c) => c.garments.length);
    const mine = new Set(live.map((c) => idsKey(c.garments)));
    const ideas = recommendLooks(closet, person)
      .filter((r) => !mine.has(idsKey(r.garments)))
      .map((r) => ({ key: `o:${idsKey(r.garments)}`, garments: r.garments, label: labelOf(r.garments), reason: r.reason }));
    return [...live, ...ideas];
  }, [closet, custom, person]);

  const entriesFor = (t: TabId): Entry[] => (t === "outfits" ? outfits : closet.filter((g) => g.category === t).map((g) => ({ key: g.id, garments: [g], label: g.title })));
  const tabs = STUDIO_TABS.filter((t) => entriesFor(t.id).length > 0);
  const [tab, setTab] = useState<TabId>(initialFocus?.category ?? "outfits");
  const activeTab = tabs.some((t) => t.id === tab) ? tab : tabs[0]?.id ?? "outfits";
  const entries = entriesFor(activeTab);
  const [indexes, setIndexes] = useState<Record<TabId, number>>(() => {
    const base = { outfits: 0, top: 0, bottom: 0, dress: 0, layer: 0, shoes: 0, accessory: 0 };
    if (!initialFocus) return base;
    const i = closet.filter((g) => g.category === initialFocus.category).findIndex((g) => g.id === initialFocus.id);
    return { ...base, [initialFocus.category]: Math.max(0, i) };
  });
  // Outfits built by hand are kept with the profile.
  useEffect(() => {
    let gone = false;
    loadCustom(person.id).then((sets) => {
      if (gone) return;
      const kept = sets.map((ids) => ids.map((id) => closet.find((g) => g.id === id)).filter((g): g is Garment => !!g)).filter((gs) => gs.length);
      setCustom((c) => (c.length ? c : kept.map((gs) => ({ key: `c:${idsKey(gs)}`, garments: gs, label: labelOf(gs), custom: true }))));
      // A hand-built outfit is being tried on right now: stay on its card.
      const at = kept.findIndex((gs) => `c:${idsKey(gs)}` === jobs.get(person.id)?.entry.key);
      if (at >= 0 && !initialFocus) setIndexes((s) => ({ ...s, outfits: at }));
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person.id]);
  const keepCustom = (next: Entry[]) => {
    setCustom(next);
    saveCustom(person.id, next.map((e) => e.garments.map((g) => g.id))).catch(() => {});
  };
  const idx = entries.length ? Math.min(indexes[activeTab], entries.length - 1) : 0;
  const current = entries[idx] as Entry | undefined;

  const select = (i: number) => {
    if (!entries.length) return;
    const n = ((i % entries.length) + entries.length) % entries.length;
    setIndexes((s) => ({ ...s, [activeTab]: n }));
  };

  /* ---------------- Which photo each card uses ---------------- */
  const [photoOverride, setPhotoOverride] = useState<Record<string, string>>({});
  const photoFor = (e: Entry): { photo: PersonPhoto; index: number; reason: string } | null => {
    const o = photoOverride[e.key];
    if (o) {
      const index = person.photos.findIndex((p) => p.id === o);
      if (index >= 0) return { photo: person.photos[index], index, reason: "Chosen by you" };
    }
    return pickPhoto(person, e.garments);
  };
  const currentPick = current ? photoFor(current) : null;

  /* ---------------- Results, flips and the running try-on ---------------- */
  const [results, setResults] = useState<Record<string, string>>({});
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const [running, setRunning] = useState<Running | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [lastRun, setLastRun] = useState<Record<string, { seconds: number; credits: number; clothsy: number }>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [worn, setWorn] = useState<Record<string, boolean>>({});
  const [peeking, setPeeking] = useState(false);
  const [askConsent, setAskConsent] = useState(false);
  const [askCode, setAskCode] = useState<{ wrong: boolean; fresh?: boolean } | null>(null);
  const [warn, setWarn] = useState<{ issues: string[]; fresh?: boolean; credits: number } | null>(null);
  // What the card in focus will cost, worked out from what's already been made.
  const [cost, setCost] = useState<{ key: string; n: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const [code, setCode] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ after: string; before?: string; title: string; caption?: string } | null>(null);
  const rkey = (e: Entry, p: PersonPhoto) => `${e.key}|${p.id}`;
  const saving = useRef<Record<string, Promise<string>>>({});
  const stopper = useRef<AbortController | null>(null);

  // Load earlier try-ons for the cards around you, free.
  const visibleKey = entries
    .filter((_, i) => Math.abs(i - idx) <= 1)
    .map((e) => {
      const pk = photoFor(e);
      return pk ? rkey(e, pk.photo) : "";
    })
    .join(";");
  useEffect(() => {
    let alive = true;
    const near = entries.filter((_, i) => Math.abs(i - idx) <= 1);
    near.forEach(async (e) => {
      const pk = photoFor(e);
      if (!pk) return;
      const k = rkey(e, pk.photo);
      if (results[k]) return;
      const img = await peekOutfit(person.id, pk.photo.src, e.garments);
      if (alive && img) setResults((r) => ({ ...r, [k]: img }));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleKey, person.id]);

  const costKey = current && currentPick ? `${current.key}|${currentPick.photo.id}|${Object.keys(results).length}` : "";
  useEffect(() => {
    if (!costKey || !current || !currentPick) return;
    let gone = false;
    creditsNeeded(person.id, currentPick.photo.src, current.garments).then((n) => !gone && setCost({ key: costKey, n }));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [costKey]);
  const costNow = cost && cost.key === costKey ? cost.n : null;

  // Upload the photo the next try-on will use in the background, so "Try on" starts straight away.
  const warmSrc = !demo && person.consent && currentPick ? currentPick.photo.src : "";
  useEffect(() => {
    if (warmSrc) warmPhoto(warmSrc);
  }, [warmSrc]);
  // The same for the clothes on the card in focus, so only the try-on itself is left to wait for.
  const warmKey = !demo && person.consent && current ? current.key : "";
  useEffect(() => {
    if (warmKey && current) current.garments.forEach(warmGarment);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warmKey]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsed((now() - running.started) / 1000), 100);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), Math.max(2200, toast.length * 65));
    return () => clearTimeout(t);
  }, [toast]);

  async function tryOn(opts: { fresh?: boolean; consented?: boolean; confirmed?: boolean } = {}) {
    if (!current || running || checking) return;
    const pk = photoFor(current);
    if (!pk) return goTo("me");
    if (!person.consent && !opts.consented) return setAskConsent(true);
    if (!demo) wakeUp();
    // Before spending credits, say if the photos are likely to give a weak result.
    if (!demo && !opts.confirmed) {
      setChecking(true);
      const issues = await preflight(person, pk.photo, current.garments).catch(() => []);
      setChecking(false);
      if (issues.length) {
        return setWarn({ issues, fresh: opts.fresh, credits: opts.fresh ? 1 : await creditsNeeded(person.id, pk.photo.src, current.garments) });
      }
    }
    setError("");
    const e = current;
    const ctrl = new AbortController();
    stopper.current = ctrl;
    setElapsed(0);
    // Grace period: nothing is sent yet, so cancelling now costs nothing.
    setRunning({ key: e.key, step: 1, total: e.garments.length, title: e.garments[0].title, photo: pk.photo.src, started: now(), startsAt: now() + GRACE_MS });
    const go = await new Promise<boolean>((resolve) => {
      const t = setTimeout(() => resolve(true), GRACE_MS);
      ctrl.signal.addEventListener("abort", () => {
        clearTimeout(t);
        resolve(false);
      });
    });
    if (!go) {
      setRunning(null);
      setToast("Cancelled. No credit used.");
      return;
    }
    const started = now();
    setElapsed(0);
    const job = { entry: e, tab: activeTab, photoId: pk.photo.id, ctrl, running: { key: e.key, step: 1, total: e.garments.length, title: e.garments[0].title, photo: pk.photo.src, started } } as Job;
    job.done = tryOnOutfit(person.id, pk.photo.src, e.garments, (step, total, g) => {
      job.running = { ...job.running, step, total, title: g.title };
      setRunning(job.running);
    }, { fresh: opts.fresh, signal: ctrl.signal });
    jobs.set(person.id, job);
    await follow(job, opts.fresh);
  }

  /** Show a try-on that is running, and its result when it's ready. */
  async function follow(job: Job, fresh?: boolean) {
    const { entry: e, ctrl } = job;
    const { started } = job.running;
    const k = `${e.key}|${job.photoId}`;
    stopper.current = ctrl;
    setRunning(job.running);
    try {
      const res = await job.done;
      setResults((r) => ({ ...r, [k]: res.image }));
      // The result shows straight from Clothsy; swap in the app's saved copy once it's here.
      saving.current[k] = res.settled;
      res.settled.then((img) => setResults((r) => (r[k] === res.image ? { ...r, [k]: img } : r))).catch(() => {});
      setLastRun((l) => ({ ...l, [k]: { seconds: (now() - started) / 1000, credits: res.creditsUsed, clothsy: res.clothsyMs / 1000 } }));
      setFlipped((f) => ({ ...f, [e.key]: true }));
      onTried();
    } catch (err) {
      if (ctrl.signal.aborted) {
        setToast(e.garments.length > 1 ? "Stopped. Pieces not started yet used no credit." : "Stopped. Try on again soon and it won't cost a second credit.");
      } else if (err instanceof LockedError) {
        setCode("");
        setAskCode({ wrong: Boolean(getPasscode()), fresh });
      } else setError((err as Error).message);
    } finally {
      if (jobs.get(person.id) === job) jobs.delete(person.id);
      setRunning(null);
      stopper.current = null;
    }
  }

  // Back from another page while a try-on is running: go to its card and keep showing it.
  useEffect(() => {
    const job = jobs.get(person.id);
    if (!job) return;
    let gone = false;
    const every = setInterval(() => setRunning((r) => (r && !gone ? job.running : r)), 500);
    queueMicrotask(() => {
      if (gone) return;
      if (!initialFocus) {
        setTab(job.tab);
        setIndexes((s) => ({ ...s, [job.tab]: Math.max(0, (job.tab === "outfits" ? outfits : closet.filter((g) => g.category === job.tab).map((g) => ({ key: g.id }))).findIndex((x) => x.key === job.entry.key)) }));
      }
      follow(job).finally(() => clearInterval(every));
    });
    return () => {
      gone = true;
      clearInterval(every);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- Keys, wheel, drag ---------------- */
  const keys = useRef({ tryOn, select, idx });
  useEffect(() => {
    keys.current = { tryOn, select, idx };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]") || document.querySelector("[role=dialog]")) return;
      const k = keys.current;
      if (e.key === "ArrowRight") k.select(k.idx + 1);
      else if (e.key === "ArrowLeft") k.select(k.idx - 1);
      else if (e.key === "Enter" && !t.closest("button")) k.tryOn();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const wheel = useRef({ acc: 0, lock: 0 });
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) return;
    wheel.current.acc += e.deltaX;
    const t = now();
    if (Math.abs(wheel.current.acc) > 60 && t > wheel.current.lock) {
      select(idx + Math.sign(wheel.current.acc));
      wheel.current.acc = 0;
      wheel.current.lock = t + 280;
    }
  };

  const stageRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 1000, h: 600 });
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = box.w < 640;
  const cardH = Math.max(260, Math.min(box.h - 8, narrow ? (box.w * 0.84 * 4) / 3 : 620));
  const cardW = (cardH * 3) / 4;
  const offsetOf = (i: number) => {
    const n = entries.length;
    const half = Math.floor(n / 2);
    return n > 2 ? ((i - idx + n + half) % n) - half : i - idx;
  };

  const single = current?.garments.length === 1 ? current.garments[0] : null;
  const curKey = current && currentPick ? rkey(current, currentPick.photo) : "";
  const curResult = curKey ? results[curKey] : undefined;
  const curFlipped = current ? !!flipped[current.key] && !!curResult : false;

  /* ---------------- Render ---------------- */
  return (
    <div className="flex h-full min-h-0 flex-col items-center">
      {/* Who's trying on */}
      <motion.header
        initial={reduce ? false : { opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
        className="liquid relative z-20 flex w-full max-w-[1180px] shrink-0 items-center gap-3 rounded-[28px] p-2.5 pr-3 sm:gap-4 sm:p-3 sm:pr-4"
      >
        <div className="relative shrink-0">
          <Avatar person={person} className="relative h-12 w-12 text-sm ring-2 ring-white/40 sm:h-14 sm:w-14" />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <div className="min-w-0">
            <p className="text-xs text-muted">Trying on as</p>
            <p className="font-display truncate text-[26px] leading-none sm:text-[34px]">{person.name}</p>
          </div>
          <div className="self-end">
            <ProfileMenu {...menu} current={person} trigger="caret" />
          </div>
        </div>

        {/* Photos: the one this card will use is lit */}
        <div className="hidden items-center gap-1.5 sm:flex">
          {person.photos.map((p, i) => {
            const used = currentPick?.photo.id === p.id;
            return (
              <button
                key={p.id}
                onClick={() =>
                  current &&
                  setPhotoOverride((o) => {
                    // Tapping the photo you picked again goes back to automatic choice.
                    if (o[current.key] === p.id) {
                      const n = { ...o };
                      delete n[current.key];
                      return n;
                    }
                    return { ...o, [current.key]: p.id };
                  })
                }
                className={`relative h-14 w-[42px] overflow-hidden rounded-lg transition ${used ? "ring-2 ring-glow" : "opacity-55 hover:opacity-100"}`}
                title={used ? `Using photo ${i + 1}: ${currentPick?.reason}` : `Use photo ${i + 1} for this`}
                aria-pressed={used}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                {p.meta?.full && <span className="absolute inset-x-0 bottom-0 bg-black/60 text-center text-[8px] leading-3">FULL</span>}
              </button>
            );
          })}
          {person.photos.length < 3 && (
            <button onClick={() => goTo("me")} className="flex h-14 w-[42px] items-center justify-center rounded-lg border border-dashed border-white/30 text-ink/60 transition hover:border-white hover:text-ink" aria-label="Add a photo" title="Add a photo">
              <Plus size={16} />
            </button>
          )}
        </div>
        <span className="mx-1 hidden h-10 w-px bg-white/15 sm:block" />
        {demo ? (
          <span className="rounded-full bg-clay-soft px-3 py-1 text-xs text-clay" title="Add CLOTHSY_API_KEY to .env.local for real try-ons">Demo</span>
        ) : (
          credits !== null && (
            <span className={`rounded-full px-3 py-1 text-xs ${credits < 10 ? "bg-clay-soft text-clay" : "bg-white/10 text-ink/80"}`} title="Try-on credits left">
              {credits} credits
            </span>
          )
        )}
      </motion.header>

      {/* Categories, and building a look by hand */}
      <div className="relative z-10 my-4 flex max-w-full shrink-0 items-center gap-2">
      <nav aria-label="Categories" className="liquid no-scrollbar flex min-w-0 gap-1 overflow-x-auto rounded-full p-1.5">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`relative shrink-0 rounded-full px-4 py-1.5 text-sm transition-colors sm:px-5 ${activeTab === t.id ? "text-night" : "text-ink/75 hover:text-ink"}`}>
            {activeTab === t.id && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span className="relative">{t.label}</span>
          </button>
        ))}
      </nav>
      {closet.length > 1 && (
        <button onClick={() => setBuilding(true)} className="liquid flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 text-sm transition hover:bg-white/10" title="Pick pieces yourself">
          <Shirt size={15} /> <span className="hidden sm:inline">Build a look</span><span className="sm:hidden">Build</span>
        </button>
      )}
      </div>

      {/* Cards */}
      <div ref={stageRef} className="relative min-h-0 w-full max-w-[1400px] flex-1 [perspective:1600px]" onWheel={onWheel}>
        {!entries.length ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="font-display text-4xl">{person.name}&apos;s closet is empty</p>
            <p className="mt-2 mb-5 max-w-sm text-sm text-muted">Add the clothes {person.name} owns, and they&apos;ll appear here ready to try on.</p>
            <button className="btn" onClick={() => goTo("closet")}>
              <Plus size={16} /> Add clothes
            </button>
          </div>
        ) : (
          <motion.div
            className="absolute inset-0"
            onPanEnd={(_, info) => {
              if (Math.abs(info.offset.x) > 60) select(idx - Math.sign(info.offset.x));
            }}
          >
            {entries.map((e, i) => {
              const o = offsetOf(i);
              const a = Math.abs(o);
              if (a > (narrow ? 1 : 2)) return null;
              const center = o === 0;
              const pk = photoFor(e);
              const k = pk ? rkey(e, pk.photo) : "";
              const res = k ? results[k] : undefined;
              const isFlipped = !!flipped[e.key] && !!res;
              const isRunning = running?.key === e.key;
              const x = o * (narrow ? box.w * 0.62 : cardW * 0.86 + (a > 1 ? cardW * 0.42 : 0));
              return (
                <motion.div
                  key={e.key}
                  className="absolute top-1/2 left-1/2"
                  style={{ width: cardW, height: cardH, zIndex: 10 - a, marginLeft: -cardW / 2, marginTop: -cardH / 2 }}
                  initial={reduce ? false : { opacity: 0, x: 0, scale: 0.7 }}
                  animate={{ opacity: a === 0 ? 1 : a === 1 ? 0.6 : 0.25, x, scale: center ? 1 : a === 1 ? 0.8 : 0.66, rotateY: -o * 14, filter: a > 0 ? `blur(${a * 1.2}px)` : "blur(0px)" }}
                  transition={{ type: "spring", stiffness: 170, damping: 24, mass: 0.9 }}
                  onClick={() => !center && select(i)}
                >
                  {/* Flipper */}
                  <motion.div
                    className="relative h-full w-full [transform-style:preserve-3d]"
                    animate={{ rotateY: isFlipped ? 180 : 0 }}
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 16, mass: 1.1 }}
                  >
                    {/* FRONT: the garment */}
                    <div className={`liquid absolute inset-0 flex flex-col overflow-hidden rounded-[32px] [backface-visibility:hidden] ${center ? "" : "cursor-pointer"}`}>
                      {isRunning && running ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={running.photo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
                          <div className="absolute inset-0 bg-night/30" />
                          {!reduce && (
                            <motion.span
                              className="absolute inset-x-0 h-40 bg-gradient-to-b from-transparent via-glow/45 to-transparent mix-blend-screen"
                              animate={{ top: ["-25%", "100%"] }}
                              transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut" }}
                            />
                          )}
                          <div className="absolute top-3 right-3 h-24 w-20 rounded-2xl bg-[#f3f0ea] p-1.5 shadow-lg">
                            <EntryArt e={e} />
                          </div>
                          <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-night/75 p-3 backdrop-blur-md">
                            <div className="mb-2 flex items-center justify-between text-xs">
                              <span className="flex min-w-0 items-center gap-1.5">
                                <LoaderCircle size={13} className="shrink-0 animate-spin" />
                                <span className="truncate">
                                  {running.startsAt && elapsed * 1000 < GRACE_MS ? `Starting in ${Math.max(0.1, (GRACE_MS - elapsed * 1000) / 1000).toFixed(1)}s` : `Dressing ${person.name} in ${running.title}`}
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                {!(running.startsAt && elapsed * 1000 < GRACE_MS) && <span className="tabular-nums text-muted">{elapsed.toFixed(1)}s</span>}
                                <button onClick={() => stopper.current?.abort()} className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium transition hover:bg-white/25" aria-label="Cancel this try-on">
                                  {running.startsAt && elapsed * 1000 < GRACE_MS ? "Cancel" : "Stop"}
                                </button>
                              </span>
                            </div>
                            {running.startsAt && elapsed * 1000 < GRACE_MS && <p className="mb-2 text-[11px] text-moss">Nothing sent yet: cancel now and no credit is used.</p>}
                            <div className="flex gap-1">
                              {Array.from({ length: running.total }).map((_, s) => (
                                <span key={s} className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
                                  <motion.span
                                    className="block h-full rounded-full bg-glow"
                                    initial={{ width: s < running.step - 1 ? "100%" : "0%" }}
                                    animate={{ width: s < running.step - 1 ? "100%" : s === running.step - 1 ? "85%" : "0%" }}
                                    transition={{ duration: s === running.step - 1 ? 22 : 0.3, ease: "easeOut" }}
                                  />
                                </span>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Studio plinth */}
                          <div className="relative mx-3 mt-3 h-[62%] overflow-hidden rounded-[24px] bg-[radial-gradient(120%_90%_at_50%_15%,#fbfaf7_0%,#efebe4_60%,#e3ddd3_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-30px_40px_-20px_rgba(120,100,80,0.18)]">
                            <span className="absolute inset-x-[18%] bottom-[7%] h-[6%] rounded-[50%] bg-black/10 blur-md" />
                            <motion.div
                              className="absolute inset-[7%] flex items-center justify-center mix-blend-multiply"
                              animate={center && !reduce ? { y: [0, -6, 0] } : { y: 0 }}
                              transition={center ? { duration: 5, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 }}
                            >
                              <EntryArt e={e} />
                            </motion.div>
                          </div>
                          <div className="relative mt-auto px-5 pb-5 text-center">
                            <p className="font-display truncate text-[clamp(22px,2.4vw,30px)] leading-tight">{e.label}</p>
                            <p className="mt-0.5 truncate text-xs text-muted">
                              {e.garments.length === 1
                                ? `${e.garments[0].color === "multi" ? "Multicolour" : cap(e.garments[0].color)} ${(guessKind(e.garments[0].title) ?? e.garments[0].kind ?? NOUN[e.garments[0].category]).toLowerCase()}`
                                : e.custom
                                  ? `Your look, ${e.garments.length} pieces`
                                  : `Stylist's pick, ${e.garments.length} pieces`}
                            </p>
                            {e.reason && center && <p className="mx-auto mt-1.5 line-clamp-2 max-w-[34ch] text-[11px] leading-snug text-moss">{e.reason}</p>}
                            {center && (
                              <div className="mt-4 flex justify-center gap-2">
                                {res ? (
                                  <button onClick={() => setFlipped((f) => ({ ...f, [e.key]: true }))} className="btn px-6">
                                    <Eye size={16} /> See it on {person.name}
                                  </button>
                                ) : (
                                  <button onClick={() => tryOn()} disabled={!!running || !pk} className="btn px-6">
                                    <Sparkles size={16} /> Try on {person.name}
                                    {!demo && costNow !== null && e.garments.length > 1 && (
                                      <span className="ml-1 rounded-full bg-night/10 px-2 py-0.5 text-[11px] font-medium">
                                        {costNow === 0 ? "free" : `${costNow} credit${costNow === 1 ? "" : "s"}`}
                                      </span>
                                    )}
                                  </button>
                                )}
                                {e.custom && (
                                  <button onClick={() => keepCustom(custom.filter((x) => x.key !== e.key))} disabled={!!running} className="btn-ghost h-11 w-11 p-0!" aria-label={`Remove ${e.label} from Outfits`} title="Remove from Outfits">
                                    <Trash2 size={15} />
                                  </button>
                                )}
                                {e.garments.length === 1 && (
                                  <button onClick={() => onEdit(e.garments[0])} className="btn-ghost h-11 w-11 p-0!" aria-label={`Edit ${e.label}`} title="Edit">
                                    <Pencil size={15} />
                                  </button>
                                )}
                              </div>
                            )}
                            {center && !pk && <p className="mt-2 text-xs text-clay">Add a photo of {person.name} first.</p>}
                            {center && res && <p className="mt-2 text-xs text-moss">Already tried on</p>}
                          </div>
                        </>
                      )}
                    </div>

                    {/* BACK: the try-on result */}
                    <div className="absolute inset-0 overflow-hidden rounded-[30px] bg-night ring-1 ring-white/20 [backface-visibility:hidden] [transform:rotateY(180deg)]">
                      {res && (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={center && peeking && pk ? pk.photo.src : res} alt={peeking && center ? `${person.name}, original photo` : `AI-generated preview of ${person.name} wearing ${e.label}`} className="absolute inset-0 h-full w-full object-cover" />
                          {isFlipped && !reduce && (
                            <motion.span
                              key={`sweep-${k}`}
                              className="pointer-events-none absolute inset-x-0 h-28 bg-gradient-to-b from-transparent via-glow/40 to-transparent mix-blend-screen"
                              initial={{ top: "-15%", opacity: 1 }}
                              animate={{ top: "105%", opacity: 0 }}
                              transition={{ duration: 1.4, delay: 0.35, ease: [0.65, 0, 0.35, 1] }}
                            />
                          )}
                          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/55 to-transparent p-3">
                            <span className="rounded-full bg-black/45 px-2.5 py-1 text-[11px] backdrop-blur">
                              {peeking && center ? "Before" : demo ? "Demo preview" : lastRun[k] ? (lastRun[k].credits ? `Ready in ${lastRun[k].seconds.toFixed(1)}s${lastRun[k].clothsy ? ` · Clothsy ${lastRun[k].clothsy.toFixed(1)}s` : ""}` : "From history") : "From history"}
                              {pk && !peeking && `, photo ${pk.index + 1}`}
                            </span>
                            {center && (
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => setViewing({ after: res, before: pk?.photo.src, title: e.label, caption: lastRun[k]?.credits ? `Ready in ${lastRun[k].seconds.toFixed(1)}s` : undefined })}
                                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 backdrop-blur hover:bg-black/65"
                                  aria-label="View full size"
                                  title="View full size"
                                >
                                  <Maximize2 size={15} />
                                </button>
                                <button onClick={() => setFlipped((f) => ({ ...f, [e.key]: false }))} className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 backdrop-blur hover:bg-black/65" aria-label="Show the garment" title="Show the garment">
                                  <RotateCcw size={15} />
                                </button>
                              </div>
                            )}
                          </div>
                          {demo && center && (
                            <p className="absolute inset-x-3 top-14 rounded-xl bg-night/75 p-2.5 text-[11px] leading-snug backdrop-blur">
                              Demo mode: the photo is unchanged. Add a Clothsy API key and the outfit appears on {person.name} here.
                            </p>
                          )}
                          {center && (
                            <div className="absolute inset-x-3 bottom-3 flex items-center gap-1.5 rounded-2xl bg-night/70 p-2 backdrop-blur-md">
                              <button
                                onClick={async () => {
                                  // Looks keep the app's own copy, never a link that expires.
                                  const image = res.startsWith("data:") ? res : await (saving.current[k] ?? Promise.resolve(res)).catch(() => res);
                                  onSaveLook({ id: uid(), name: e.label, garmentIds: e.garments.map((g) => g.id), image, before: pk?.photo.src, demo, createdAt: Date.now() });
                                  setSaved((s) => ({ ...s, [k]: true }));
                                  setToast("Saved to Looks");
                                }}
                                disabled={saved[k]}
                                className="btn h-9 min-w-0 flex-1 px-3 text-xs whitespace-nowrap"
                              >
                                <Plus size={14} /> {saved[k] ? "Saved" : "Save look"}
                              </button>
                              <button
                                onPointerDown={() => setPeeking(true)}
                                onPointerUp={() => setPeeking(false)}
                                onPointerLeave={() => setPeeking(false)}
                                className={`flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs transition ${peeking ? "bg-ink text-night" : "bg-white/10 hover:bg-white/20"}`}
                                title="Hold to see the original photo"
                              >
                                <Eye size={14} /> <span className="hidden sm:inline">Hold</span>
                              </button>
                              <button
                                onClick={() => {
                                  onWear(e.garments.map((g) => g.id));
                                  setWorn((w) => ({ ...w, [k]: true }));
                                  setToast("Logged as worn today");
                                }}
                                disabled={worn[k]}
                                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 disabled:opacity-40"
                                aria-label="Wearing it today"
                                title="Wearing it today"
                              >
                                <Leaf size={14} />
                              </button>
                              {!demo && (
                                <button onClick={() => tryOn({ fresh: true })} disabled={!!running} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 disabled:opacity-40" aria-label="Try again" title="Not quite right? Make a fresh try-on (1 credit)">
                                  <RefreshCw size={14} />
                                </button>
                              )}
                              <a href={res} download="yourdrobe-look.jpg" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20" aria-label="Download" title="Download">
                                <Download size={14} />
                              </a>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                </motion.div>
              );
            })}

            {entries.length > 1 && (
              <>
                <button onClick={() => select(idx - 1)} className="liquid absolute top-1/2 left-2 z-30 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full transition hover:bg-white/15 sm:flex" aria-label="Previous">
                  <ChevronLeft size={20} />
                </button>
                <button onClick={() => select(idx + 1)} className="liquid absolute top-1/2 right-2 z-30 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full transition hover:bg-white/15 sm:flex" aria-label="Next">
                  <ChevronRight size={20} />
                </button>
              </>
            )}
          </motion.div>
        )}
      </div>

      {/* Footer line */}
      <div className="relative z-20 mt-3 flex min-h-6 shrink-0 flex-col items-center gap-1 text-center text-xs text-muted">
        {error ? (
          <p className="rounded-full bg-clay-soft px-4 py-1.5 text-clay">{error}</p>
        ) : current && currentPick && !curFlipped ? (
          <p>
            {single ? `${single.title}` : current.label} on photo {currentPick.index + 1}: {currentPick.reason.toLowerCase()}.
            {person.photos.length > 1 && (
              <button
                className="ml-1.5 text-ink underline underline-offset-2 sm:hidden"
                onClick={() => setPhotoOverride((o) => ({ ...o, [current.key]: person.photos[(currentPick.index + 1) % person.photos.length].id }))}
              >
                Change photo
              </button>
            )}
            <span className="hidden lg:inline"> Use ← → or swipe to browse.</span>
          </p>
        ) : curFlipped && !demo ? (
          <p>{AI_CAPTION}</p>
        ) : (
          <p className="hidden lg:block">Use ← → or swipe to browse.</p>
        )}

      </div>

      {/* Consent, asked right where it's needed */}
      <AnimatePresence>
        {askConsent && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAskConsent(false)}>
            <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} className="glass-strong w-full max-w-md rounded-[28px] p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Confirm consent">
              <p className="font-display text-3xl">Before the first try-on</p>
              <p className="mt-2 text-sm text-ink/80">{person.name}&apos;s photo is sent to Clothsy AI to draw the outfit. Please confirm {person.name} is 18 or older and agrees to this.</p>
              <div className="mt-5 flex gap-2">
                <button
                  className="btn flex-1"
                  onClick={() => {
                    onConsent();
                    setAskConsent(false);
                    tryOn({ consented: true });
                  }}
                >
                  <Sparkles size={15} /> I agree, try it on
                </button>
                <button className="btn-ghost" onClick={() => setAskConsent(false)}>Not now</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Before spending credits: likely weak result */}
      <AnimatePresence>
        {warn && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setWarn(null)}>
            <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} className="glass-strong w-full max-w-md rounded-[28px] p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Check before trying on">
              <p className="font-display text-3xl">This may not come out well</p>
              <p className="mt-1 text-sm text-ink/75">Fixing these first saves credits:</p>
              <ul className="mt-3 space-y-2">
                {warn.issues.map((t) => (
                  <li key={t} className="rounded-2xl bg-white/6 p-3 text-sm leading-snug">{t}</li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  className="btn-ghost flex-1 justify-center"
                  onClick={() => {
                    setWarn(null);
                    // One piece: open it so it can be fixed straight away.
                    if (current && current.garments.length === 1) onEdit(current.garments[0]);
                  }}
                >
                  {current && current.garments.length === 1 ? "Edit this piece" : "Fix first"}
                </button>
                <button
                  className="btn flex-1 justify-center"
                  onClick={() => {
                    const fresh = warn.fresh;
                    setWarn(null);
                    tryOn({ fresh, consented: true, confirmed: true });
                  }}
                >
                  <Sparkles size={15} /> Try anyway · {warn.credits} credit{warn.credits === 1 ? "" : "s"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {building && (
        <LookBuilder
          person={person}
          closet={closet}
          initial={current && activeTab === "outfits" && current.custom ? current.garments : undefined}
          onClose={() => setBuilding(false)}
          onDone={(items) => {
            setBuilding(false);
            const entry: Entry = { key: `c:${idsKey(items)}`, garments: items, label: labelOf(items), custom: true };
            keepCustom([entry, ...custom.filter((x) => x.key !== entry.key)]);
            setTab("outfits");
            setIndexes((s) => ({ ...s, outfits: 0 }));
            setToast("Added to Outfits. Press Try on when ready.");
          }}
        />
      )}

      {viewing && <ResultViewer {...viewing} onClose={() => setViewing(null)} />}

      {/* Access code: the live site spends real credits only for people who have it */}
      <AnimatePresence>
        {askCode && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAskCode(null)}>
            <motion.form
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              className="glass-strong w-full max-w-md rounded-[28px] p-5"
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (!code.trim()) return;
                setPasscode(code.trim());
                const fresh = askCode.fresh;
                setAskCode(null);
                setTimeout(() => tryOn({ fresh, consented: true, confirmed: true }), 0);
              }}
              role="dialog"
              aria-label="Enter access code"
            >
              <p className="font-display text-3xl">Enter your access code</p>
              <p className="mt-2 text-sm text-ink/80">{askCode.wrong ? "That code didn't work. Check it and try again." : "Real try-ons on this site need an access code. Judges can find it in the submission notes."}</p>
              <input className="field mt-4" autoFocus type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Access code" aria-label="Access code" />
              <div className="mt-4 flex gap-2">
                <button type="submit" className="btn flex-1" disabled={!code.trim()}>
                  <Sparkles size={15} /> Unlock and try it on
                </button>
                <button type="button" className="btn-ghost" onClick={() => setAskCode(null)}>Not now</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      {/* On the page itself, so it sits just above the tab bar wherever the cards are */}
      {typeof document !== "undefined" && createPortal(
      <AnimatePresence>
        {toast && (
          <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="fixed bottom-24 left-1/2 z-50 w-max max-w-[92vw] -translate-x-1/2 rounded-3xl bg-ink px-4 py-2 text-center text-sm font-medium text-night shadow-xl sm:bottom-8" role="status">
            {toast}
          </motion.p>
        )}
      </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
