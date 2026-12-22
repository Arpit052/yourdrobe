"use client";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Pencil, Plus } from "lucide-react";
import type { Person } from "@/lib/types";
import Avatar, { hueBg } from "./Avatar";

const MAX_PROFILES = 6;

export default function ProfilePicker({
  people,
  onPick,
  onAdd,
  onEdit,
  startInManage = false,
}: {
  startInManage?: boolean;
  people: Person[];
  onPick: (p: Person) => void;
  onAdd: () => void;
  onEdit: (p: Person) => void;
}) {
  const reduce = useReducedMotion();
  const [manage, setManage] = useState(startInManage);
  const [hover, setHover] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);

  function pick(p: Person) {
    if (manage) return onEdit(p);
    if (chosen) return;
    setChosen(p.id);
    setTimeout(() => onPick(p), reduce ? 0 : 650);
  }

  return (
    <motion.div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-y-auto px-6 py-16"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25 } }}
    >
      <motion.h1
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: chosen ? 0 : 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
        className="font-display text-center text-[clamp(2.6rem,6vw,4.5rem)] leading-none"
      >
        {manage ? "Manage profiles" : "Who’s trying on?"}
      </motion.h1>

      <div className="mt-12 flex max-w-4xl flex-wrap items-start justify-center gap-6 sm:gap-10">
        {people.map((p, i) => {
          const isChosen = chosen === p.id;
          const dim = (hover && hover !== p.id && !manage) || (chosen && !isChosen);
          return (
            <motion.button
              key={p.id}
              onClick={() => pick(p)}
              onHoverStart={() => setHover(p.id)}
              onHoverEnd={() => setHover(null)}
              onFocus={() => setHover(p.id)}
              onBlur={() => setHover(null)}
              initial={reduce ? false : { opacity: 0, y: 30, scale: 0.9 }}
              animate={{
                opacity: chosen && !isChosen ? 0 : dim ? 0.45 : 1,
                y: 0,
                scale: isChosen ? 1.18 : hover === p.id ? 1.06 : 1,
                filter: dim ? "saturate(0.6)" : "saturate(1)",
              }}
              transition={{ type: "spring", stiffness: 260, damping: 22, delay: chosen ? 0 : reduce ? 0 : 0.15 + i * 0.07 }}
              className="group relative flex w-[clamp(110px,16vw,170px)] flex-col items-center gap-3 outline-none"
              aria-label={manage ? `Edit ${p.name}` : `Try on as ${p.name}`}
            >
              <span className="relative block aspect-square w-full">
                <motion.span
                  className="absolute -inset-5 rounded-full blur-2xl"
                  style={{ background: hueBg(p.hue) }}
                  animate={{ opacity: hover === p.id || isChosen ? 0.75 : 0 }}
                  transition={{ duration: 0.35 }}
                />
                <Avatar person={p} className="relative h-full w-full text-[clamp(1rem,2vw,1.6rem)] shadow-[0_25px_50px_-15px_rgba(0,0,0,0.7)] ring-1 ring-white/20 transition group-hover:ring-2 group-hover:ring-white/80 group-focus-visible:ring-2 group-focus-visible:ring-glow" />
                {manage && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-[28%] bg-black/45">
                    <Pencil size={26} />
                  </span>
                )}
              </span>
              <span className={`max-w-full truncate text-base transition ${hover === p.id ? "text-ink" : "text-ink/70"}`}>{p.name}</span>
              {!manage && p.photos.length === 0 && <span className="-mt-2 text-[11px] text-clay">Needs a photo</span>}
            </motion.button>
          );
        })}

        {people.length < MAX_PROFILES && !chosen && (
          <motion.button
            onClick={onAdd}
            initial={reduce ? false : { opacity: 0, y: 30, scale: 0.9 }}
            animate={{ opacity: hover && !manage ? 0.45 : 1, y: 0, scale: 1 }}
            whileHover={{ scale: 1.06 }}
            transition={{ type: "spring", stiffness: 260, damping: 22, delay: reduce ? 0 : 0.15 + people.length * 0.07 }}
            className="group flex w-[clamp(110px,16vw,170px)] flex-col items-center gap-3 outline-none"
            aria-label="Add a profile"
          >
            <span className="flex aspect-square w-full items-center justify-center rounded-[28%] border-2 border-dashed border-white/30 text-white/60 transition group-hover:border-white group-hover:text-white group-focus-visible:border-glow">
              <Plus size={40} strokeWidth={1.5} />
            </span>
            <span className="text-base text-ink/70 group-hover:text-ink">Add profile</span>
          </motion.button>
        )}
      </div>

      {people.length > 0 && !chosen && (
        <motion.button
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          onClick={() => setManage((m) => !m)}
          className={`mt-14 rounded-full border px-6 py-2.5 text-sm tracking-wide transition ${manage ? "border-ink bg-ink text-night" : "border-white/35 text-ink/70 hover:border-white hover:text-ink"}`}
        >
          {manage ? "Done" : "Manage profiles"}
        </motion.button>
      )}
    </motion.div>
  );
}
