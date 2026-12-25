"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { Download, X } from "lucide-react";
import { AI_CAPTION } from "@/lib/ailabel";

/**
 * The try-on result full screen, whole and uncropped. With the original photo, a line can be
 * dragged across to compare before and after.
 */
export default function ResultViewer({ after, before, title, caption, onClose }: { after: string; before?: string; title: string; caption?: string; onClose: () => void }) {
  const [x, setX] = useState(before ? 50 : 100);
  const [ratio, setRatio] = useState(3 / 4);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (before && e.key === "ArrowLeft") setX((v) => Math.max(0, v - 5));
      if (before && e.key === "ArrowRight") setX((v) => Math.min(100, v + 5));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [before, onClose]);

  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setX(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };

  return createPortal(
    <motion.div className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-4 bg-black/85 p-3 backdrop-blur-md sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} role="dialog" aria-label={title}>
      <div className="flex w-full max-w-3xl items-center gap-3" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0 flex-1">
          <p className="font-display truncate text-3xl leading-none">{title}</p>
          {caption && <p className="mt-1 text-sm text-muted">{caption}</p>}
        </div>
        <a href={after} download={`yourdrobe-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`} className="btn-ghost h-10 w-10 justify-center p-0!" aria-label="Download" title="Download">
          <Download size={16} />
        </a>
        <button onClick={onClose} className="btn-ghost h-10 w-10 justify-center p-0!" aria-label="Close" title="Close">
          <X size={16} />
        </button>
      </div>

      <div
        ref={box}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          if (!before) return;
          drag.current = true;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          move(e.clientX);
        }}
        onPointerMove={(e) => drag.current && move(e.clientX)}
        onPointerUp={() => (drag.current = false)}
        className={`relative max-h-[78vh] max-w-full overflow-hidden rounded-3xl shadow-2xl ring-1 ring-white/15 select-none ${before ? "cursor-ew-resize touch-none" : ""}`}
        style={{ aspectRatio: ratio, height: "78vh" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={after} alt={`AI-generated preview: ${title}`} draggable={false} onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 3 / 4)} className="absolute inset-0 h-full w-full object-contain" />
        {before && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={before} alt="Before" draggable={false} className="absolute inset-0 h-full w-full object-contain" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} />
            <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.5)]" style={{ left: `${x}%` }}>
              <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-sm text-night shadow-lg">⇆</span>
            </span>
            <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs backdrop-blur">Before</span>
            <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs backdrop-blur">After</span>
          </>
        )}
      </div>
      <p className="text-center text-xs text-muted">{before && "Drag the line to compare. "}{AI_CAPTION}</p>
    </motion.div>,
    document.body,
  );
}
