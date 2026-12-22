"use client";
import type { Person } from "@/lib/types";

/** The best head-and-shoulders crop this profile has. */
export function avatarOf(p: Person): string | null {
  const withAvatar = p.photos.filter((x) => x.meta?.avatar);
  if (withAvatar.length) return withAvatar.reduce((a, b) => ((b.meta?.score ?? 0) > (a.meta?.score ?? 0) ? b : a)).meta!.avatar;
  return p.photos[0]?.src ?? null;
}

export const hueBg = (h: number) => `linear-gradient(140deg, hsl(${h} 70% 62%), hsl(${(h + 40) % 360} 55% 38%))`;

export default function Avatar({ person, className = "", rounded = "rounded-[28%]" }: { person: Person; className?: string; rounded?: string }) {
  const src = avatarOf(person);
  const initials = person.name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  return (
    <span className={`relative block overflow-hidden ${rounded} ${className}`} style={{ background: hueBg(person.hue) }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={person.name} draggable={false} className={`h-full w-full object-cover ${person.photos.some((p) => p.meta?.avatar === src) ? "" : "object-[50%_12%]"}`} />
      ) : (
        <span className="font-display flex h-full w-full items-center justify-center text-[2.2em] text-white/95">{initials}</span>
      )}
    </span>
  );
}
