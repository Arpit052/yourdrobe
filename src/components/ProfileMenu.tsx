"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, Pencil, Users } from "lucide-react";
import type { Person } from "@/lib/types";
import Avatar from "./Avatar";

export type ProfileMenuActions = {
  people: Person[];
  current: Person;
  onSwitchTo: (p: Person) => void;
  onManage: () => void;
  onAllProfiles: () => void;
};

/**
 * Netflix-style profile menu: a caret next to the name opens quick switching,
 * so tapping the photo itself never changes profile by accident.
 */
export default function ProfileMenu({
  people,
  current,
  onSwitchTo,
  onManage,
  onAllProfiles,
  placement = "below",
  trigger,
}: ProfileMenuActions & { placement?: "below" | "right"; trigger: "caret" | "avatar" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const go = (fn: () => void) => {
    setOpen(false);
    fn();
  };
  const others = people.filter((p) => p.id !== current.id);

  return (
    <div ref={ref} className="relative">
      {trigger === "caret" ? (
        <button
          onClick={() => setOpen((o) => !o)}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/10 ${open ? "bg-white/10" : ""}`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Profile menu"
        >
          <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ type: "spring", stiffness: 400, damping: 26 }}>
            <ChevronDown size={18} />
          </motion.span>
        </button>
      ) : (
        <button onClick={() => setOpen((o) => !o)} className="group relative flex h-12 w-12 items-center justify-center" aria-haspopup="menu" aria-expanded={open} aria-label="Profile menu">
          <Avatar person={current} className="h-10 w-10 text-[10px] ring-2 ring-white/30 transition group-hover:ring-white" rounded="rounded-full" />
          <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-ink text-night">
            <ChevronDown size={10} strokeWidth={3} />
          </span>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.95, y: placement === "below" ? -6 : 0, x: placement === "right" ? -6 : 0 }}
            animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className={`liquid-strong absolute z-50 w-64 rounded-3xl p-2 ${placement === "below" ? "top-full left-0 mt-2 origin-top-left" : "top-0 left-full ml-3 origin-top-left"}`}
          >
            <div className="flex items-center gap-3 rounded-2xl px-2.5 py-2">
              <Avatar person={current} className="h-9 w-9 text-[10px]" rounded="rounded-xl" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{current.name}</span>
              <Check size={15} className="text-moss" />
            </div>
            {others.map((p) => (
              <button key={p.id} role="menuitem" onClick={() => go(() => onSwitchTo(p))} className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left text-sm transition hover:bg-white/10">
                <Avatar person={p} className="h-9 w-9 text-[10px]" rounded="rounded-xl" />
                <span className="truncate">{p.name}</span>
              </button>
            ))}
            <div className="my-1.5 h-px bg-white/10" />
            <button role="menuitem" onClick={() => go(onManage)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm transition hover:bg-white/10">
              <Pencil size={15} className="text-ink/70" /> Manage profiles
            </button>
            <button role="menuitem" onClick={() => go(onAllProfiles)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm transition hover:bg-white/10">
              <Users size={15} className="text-ink/70" /> Who&apos;s trying on?
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
