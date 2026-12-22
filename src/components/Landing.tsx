"use client";
import { useEffect, useRef, useState } from "react";
import { motion, useAnimationFrame, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import type { Garment } from "@/lib/types";
import { makeSampleCloset } from "@/lib/samples";
import { getCutout } from "@/lib/cutout";

/** One garment on the orbit; it floats free of its background when it can. */
function OrbitItem({ g, setRef }: { g: Garment; setRef: (el: HTMLDivElement | null) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getCutout(`${g.id}:${g.image.length}`, g.image).then((s) => alive && setSrc(s));
    return () => {
      alive = false;
    };
  }, [g]);
  return (
    <div ref={setRef} className="absolute top-1/2 left-1/2 h-[clamp(70px,13vh,140px)] w-[clamp(70px,13vh,140px)] will-change-transform">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src ?? g.image}
        alt=""
        draggable={false}
        className={`h-full w-full object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,0.5)] ${src ? "" : "rounded-2xl bg-white p-2"}`}
      />
    </div>
  );
}

export default function Landing({ closet, photo, onEnter }: { closet: Garment[]; photo: string | null; onEnter: () => void }) {
  const reduce = useReducedMotion();
  const [samples, setSamples] = useState<Garment[]>([]);
  const pieces = (closet.length >= 4 ? closet : [...closet, ...samples]).slice(0, 8);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (closet.length < 4) makeSampleCloset().then(setSamples);
  }, [closet.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Enter" && onEnter();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEnter]);

  // Garments circle slowly around you, nearer ones larger and sharper.
  useAnimationFrame((t) => {
    const box = ring.current?.getBoundingClientRect();
    if (!box) return;
    const R = Math.min(box.width * 0.42, 520);
    const n = refs.current.length || 1;
    const base = reduce ? 0.4 : t / 9000;
    refs.current.forEach((el, i) => {
      if (!el) return;
      const a = base * Math.PI * 2 + (i / n) * Math.PI * 2;
      const depth = (Math.sin(a) + 1) / 2; // 0 = far, 1 = near
      const x = Math.cos(a) * R;
      const y = Math.sin(a) * R * 0.14 + (reduce ? 0 : Math.sin(t / 1400 + i) * 6);
      const s = 0.55 + depth * 0.55;
      el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${s})`;
      el.style.zIndex = String(depth > 0.5 ? 30 : 5);
      el.style.opacity = String(0.35 + depth * 0.65);
      el.style.filter = depth < 0.35 ? `blur(${(0.35 - depth) * 8}px)` : "none";
    });
  });

  return (
    <motion.div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden px-6"
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.08, filter: "blur(10px)" }}
      transition={{ duration: 0.6, ease: [0.7, 0, 0.3, 1] }}
    >
      {/* The orbit, with you at its centre */}
      <div ref={ring} className="relative h-[46vh] w-full max-w-6xl">
        {pieces.map((g, i) => (
          <OrbitItem
            key={g.id}
            g={g}
            setRef={(el) => {
              refs.current[i] = el;
            }}
          />
        ))}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 30, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}
          className="absolute top-1/2 left-1/2 z-20 h-full -translate-x-1/2 -translate-y-1/2"
        >
          <div className="relative aspect-[3/4] h-full overflow-hidden rounded-[32px] ring-1 ring-white/25 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.8)]">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="glass flex h-full w-full items-center justify-center">
                <svg viewBox="0 0 120 260" className="h-[78%] text-white/55" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                  <ellipse cx="60" cy="26" rx="17" ry="21" />
                  <path
                    d="M43 52 Q60 60 77 52 L100 62 Q108 66 108 78 L112 150 M43 52 L20 62 Q12 66 12 78 L8 150 M32 66 L33 140 L36 250 M88 66 L87 140 L84 250 M33 140 Q60 146 87 140 M60 146 L60 250"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            )}
            {!reduce && (
              <motion.span
                className="pointer-events-none absolute inset-x-0 h-28 bg-gradient-to-b from-transparent via-glow/40 to-transparent mix-blend-screen"
                animate={{ top: ["-25%", "110%"] }}
                transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 1.6, ease: "easeInOut" }}
              />
            )}
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative z-40 mt-8 flex flex-col items-center text-center"
      >
        <h1 className="font-display text-[clamp(3.5rem,9vw,7.5rem)] leading-[0.9] tracking-tight">yourdrobe</h1>
        <p className="mt-4 max-w-lg text-[clamp(1rem,1.6vw,1.2rem)] leading-relaxed text-ink/75">
          See your own clothes on you before you get dressed.
        </p>
        <button onClick={onEnter} className="btn group mt-8 px-8 py-3.5 text-base">
          {photo ? "Open yourdrobe" : "Get started"}
          <ArrowRight size={18} className="transition group-hover:translate-x-1" />
        </button>
        <p className="mt-4 text-xs text-muted">Make a profile, add your clothes, and try any outfit on in seconds.</p>
      </motion.div>
    </motion.div>
  );
}
