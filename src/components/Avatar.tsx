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
  const initial = (person.name.trim()[0] ?? "?").toUpperCase();
  return (
    <span
      className={`relative block overflow-hidden ${rounded} ${className}`}
      style={
        src
          ? undefined
          : {
              // Frosted glass with a soft glow of the profile's colour, until there's a photo.
              background: "linear-gradient(150deg, rgba(255,255,255,0.22), rgba(255,255,255,0.05))",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.4), inset 0 0 0 1px rgba(255,255,255,0.22)",
              backdropFilter: "blur(20px)",
            }
      }
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={person.name} draggable={false} className={`h-full w-full object-cover ${person.photos.some((p) => p.meta?.avatar === src) ? "" : "object-[50%_12%]"}`} />
      ) : (
        <>
          <span
            aria-hidden
            className="absolute -left-[10%] top-[30%] h-[120%] w-[120%] opacity-55 blur-[18%]"
            style={{ background: `radial-gradient(closest-side, hsl(${person.hue} 62% 58%), transparent)`, filter: "blur(14px)" }}
          />
          <span className="font-display relative flex h-full w-full items-center justify-center text-[2.6em] leading-none text-white/95">{initial}</span>
        </>
      )}
    </span>
  );
}
