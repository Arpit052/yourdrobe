"use client";
import { useEffect, useRef, useState } from "react";
import { motion, useAnimationFrame, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import type { Garment, Look } from "@/lib/types";
import { makeSampleCloset } from "@/lib/samples";
import Wordmark from "./Wordmark";

/** One garment on the orbit, on the same light plinth as the cards in the studio. */
function OrbitCard({ g, setRef }: { g: Garment; setRef: (el: HTMLDivElement | null) => void }) {
  return (
    <div
      ref={setRef}
      className="absolute top-1/2 left-1/2 grid h-[clamp(84px,14vh,132px)] w-[clamp(72px,12vh,112px)] place-items-center rounded-[22px] bg-[radial-gradient(120%_90%_at_50%_15%,#fbfaf7_0%,#efebe4_60%,#e3ddd3_100%)] opacity-0 shadow-[inset_0_1px_0_#fff,0_18px_40px_-18px_rgba(0,0,0,0.7)] will-change-transform"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={g.image} alt="" draggable={false} className="h-[78%] w-[78%] object-contain mix-blend-multiply" />
    </div>
  );
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const SPIN = 0.3; // radians per second

/**
 * Welcome screen. Your clothes circle around your photo; when the piece from your latest look
 * comes round to the front, it flies into the photo and a band of light reveals you wearing it.
 * A new visitor sees an outline with sample clothes.
 */
export default function Landing({ closet, photo, look, onEnter }: { closet: Garment[]; photo: string | null; look: Look | null; onEnter: () => void }) {
  const reduce = useReducedMotion();
  const [samples, setSamples] = useState<Garment[]>([]);

  // The look to reveal: a real try-on with a photo to start from.
  const before = look ? (look.before ?? photo) : null;
  const reveal = look && before && photo ? look : null;
  const star = reveal ? closet.find((g) => reveal.garmentIds.includes(g.id)) : undefined;

  // Your own clothes first (the look's piece leading), topped up with sample ones so the circle feels full.
  const own = star ? [star, ...closet.filter((g) => g.id !== star.id)] : closet;
  const pieces = [...own, ...samples].slice(0, 8);

  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const ring = useRef<HTMLDivElement>(null);
  const after = useRef<HTMLImageElement>(null);
  const band = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);

  useEffect(() => {
    if (closet.length < 8) makeSampleCloset().then((list) => setSamples(list.slice(0, 8 - closet.length)));
  }, [closet.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Enter" && onEnter();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEnter]);

  useAnimationFrame((now) => {
    const box = ring.current?.getBoundingClientRect();
    if (!box) return;
    start.current ??= now;
    const t = reduce ? 0 : (now - start.current) / 1000;
    const W = Math.min(box.width / 2 - 60, 520);
    const H = Math.min(70, W * 0.16);
    // Cards fade out while passing your photo, so nothing ever covers you.
    const gap = box.height * 0.375 + 40;
    const n = refs.current.length || 1;
    const cycle = (Math.PI * 2) / SPIN;
    const L = (t % cycle) / cycle; // 0 = the look's piece is at the front

    // Before → after: hold, the piece flies in and the light reveals the look, hold, back again.
    let p = 0;
    if (reveal && !reduce) p = L < 0.06 ? 0 : L < 0.18 ? ease((L - 0.06) / 0.12) : L < 0.62 ? 1 : L < 0.74 ? 1 - ease((L - 0.62) / 0.12) : 0;
    if (reveal && reduce) p = 1;
    if (after.current) after.current.style.clipPath = `inset(0 0 ${100 - p * 100}% 0)`;
    if (band.current) {
      band.current.style.top = `calc(${p * 100}% - 3.5rem)`;
      band.current.style.opacity = p > 0 && p < 1 ? "1" : "0";
    }
    if (label.current) label.current.style.opacity = p > 0.98 ? "1" : "0";

    refs.current.forEach((el, i) => {
      if (!el) return;
      const a = t * SPIN + (i / n) * Math.PI * 2;
      const x = Math.sin(a) * W;
      const y = Math.cos(a) * H + (reduce ? 0 : Math.sin(t * 0.8 + i) * 4);
      const front = (Math.cos(a) + 1) / 2;
      const clear = Math.min(1, Math.max(0, (Math.abs(x) - gap) / 90));
      let tx = x;
      let ty = y;
      let s = 0.66 + front * 0.36;
      let op = (0.4 + front * 0.6) * clear;
      // The look's piece flies into the photo as the reveal begins.
      if (i === 0 && star && !reduce && L >= 0.03 && L < 0.16) {
        const k = ease((L - 0.03) / 0.13);
        tx = (1 - k) * W * 0.55;
        ty = (1 - k) * 30;
        s = 1 - k * 0.55;
        op = 1 - k;
      }
      el.style.transform = `translate(-50%, -50%) translate(${tx}px, ${ty}px) scale(${s})`;
      el.style.opacity = String(op);
      el.style.zIndex = String(Math.cos(a) > 0 ? 30 : 5);
      el.style.filter = front < 0.4 ? `blur(${(0.4 - front) * 6}px)` : "none";
    });
  });

  return (
    <motion.div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden px-6"
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.08, filter: "blur(10px)" }}
      transition={{ duration: 0.6, ease: [0.7, 0, 0.3, 1] }}
    >
      <svg viewBox="22 8 156 184" className="absolute top-[max(1.25rem,env(safe-area-inset-top))] left-5 z-40 h-12 w-auto sm:top-7 sm:left-8 sm:h-14" aria-hidden>
        <path d="M100 8 A78 78 0 0 1 178 86 V168 A24 24 0 0 1 154 192 H46 A24 24 0 0 1 22 168 V86 A78 78 0 0 1 100 8Z" fill="#fbf7f2" />
        <path transform="translate(100 106) scale(.74) translate(-100 -110)" d="M34 52 L100 108 L166 52 M100 108 V146 A23 23 0 0 1 54 146" fill="none" stroke="#1c1820" strokeWidth="21" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div ref={ring} className="relative h-[46vh] w-full max-w-6xl">
        {pieces.map((g, i) => (
          <OrbitCard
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
          {reveal && star && (
            <div
              ref={label}
              className="absolute -top-11 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-night/70 px-3.5 py-1.5 text-xs whitespace-nowrap opacity-0 backdrop-blur-md transition-opacity duration-500"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-moss" />
              Your look: {star.title}
            </div>
          )}
          <div className="relative aspect-[3/4] h-full overflow-hidden rounded-t-[999px] rounded-b-[32px] ring-1 ring-white/25 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.8),0_0_120px_rgba(255,200,170,0.15)]">
            {photo ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={reveal ? before! : photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
                {reveal && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img ref={after} src={reveal.image} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: "inset(0 0 100% 0)" }} />
                )}
              </>
            ) : (
              <div className="glass flex h-full w-full items-center justify-center">
                <svg viewBox="0 0 120 260" className="h-[70%] text-white/55" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                  <ellipse cx="60" cy="26" rx="17" ry="21" />
                  <path
                    d="M43 52 Q60 60 77 52 L100 62 Q108 66 108 78 L112 150 M43 52 L20 62 Q12 66 12 78 L8 150 M32 66 L33 140 L36 250 M88 66 L87 140 L84 250 M33 140 Q60 146 87 140 M60 146 L60 250"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            )}
            {reveal ? (
              <span ref={band} className="pointer-events-none absolute inset-x-0 h-28 bg-gradient-to-b from-transparent via-glow/60 to-transparent opacity-0 mix-blend-screen" />
            ) : (
              !reduce && (
                <motion.span
                  className="pointer-events-none absolute inset-x-0 h-28 bg-gradient-to-b from-transparent via-glow/40 to-transparent mix-blend-screen"
                  animate={{ top: ["-25%", "110%"] }}
                  transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 1.6, ease: "easeInOut" }}
                />
              )
            )}
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative z-40 mt-10 flex flex-col items-center text-center"
      >
        <h1>
          <Wordmark className="h-auto w-[clamp(15rem,32vw,27rem)]" />
        </h1>
        <p className="mt-4 max-w-lg text-[clamp(1rem,1.6vw,1.2rem)] leading-relaxed text-ink/75">See your own clothes on you before you get dressed.</p>
        <button onClick={onEnter} className="btn group mt-8 px-8 py-3.5 text-base">
          {photo ? "Open yourdrobe" : "Get started"}
          <ArrowRight size={18} className="transition group-hover:translate-x-1" />
        </button>
        <p className="mt-4 text-xs text-muted">Make a profile, add your clothes, and try any outfit on in seconds.</p>
      </motion.div>
    </motion.div>
  );
}
