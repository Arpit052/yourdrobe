"use client";
import { useState } from "react";
import { Pencil, Repeat2, Sparkles } from "lucide-react";
import type { Garment, Look, Person, PersonPhoto } from "@/lib/types";
import Avatar, { hueBg } from "./Avatar";
import PhotoSlots, { addPhoto } from "./PhotoSlots";
import CameraCapture from "./CameraCapture";

export default function Me({
  person,
  updatePerson,
  closet,
  looks,
  goTo,
  onEditProfile,
  onSwitch,
}: {
  person: Person;
  updatePerson: (fn: (p: Person) => Person) => void;
  closet: Garment[];
  looks: Look[];
  goTo: (s: "studio" | "closet") => void;
  onEditProfile: () => void;
  onSwitch: () => void;
}) {
  const [camera, setCamera] = useState(false);
  const [now] = useState(() => Date.now());
  const setPhotos = (fn: (p: PersonPhoto[]) => PersonPhoto[]) => updatePerson((p) => ({ ...p, photos: fn(p.photos) }));

  const rewears = closet.reduce((s, g) => s + g.wearCount, 0);
  const forgotten = closet.filter((g) => !g.lastWorn || now - g.lastWorn > 30 * 86400000).length;
  const n = (c: Garment["category"]) => closet.filter((g) => g.category === c).length;
  const combos = (n("top") * n("bottom") + n("dress")) * (1 + n("layer"));
  const ready = person.photos.length > 0 && person.consent;

  return (
    <div className="space-y-8">
      {/* Profile header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="relative w-fit">
          <span className="absolute -inset-4 rounded-full opacity-50 blur-2xl" style={{ background: hueBg(person.hue) }} />
          <Avatar person={person} className="relative h-24 w-24 text-xl ring-2 ring-white/30 sm:h-28 sm:w-28" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-display truncate text-5xl leading-none sm:text-6xl">{person.name}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={onEditProfile}>
              <Pencil size={14} /> Edit name and colour
            </button>
            <button className="btn-ghost" onClick={onSwitch}>
              <Repeat2 size={14} /> Switch profile
            </button>
          </div>
        </div>
        {ready && (
          <button className="btn w-full sm:w-auto" onClick={() => goTo(closet.length ? "studio" : "closet")}>
            <Sparkles size={15} /> {closet.length ? "Try on outfits" : "Add clothes"}
          </button>
        )}
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section>
          <h2 className="font-display text-3xl">Photos</h2>
          <p className="mt-1 mb-4 text-sm text-muted">Try-ons are drawn on these. yourdrobe picks the best one for each outfit, like a full-length photo for trousers.</p>
          <PhotoSlots photos={person.photos} setPhotos={setPhotos} onCamera={() => setCamera(true)} />
          <label className={`mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border bg-white/5 p-3 text-sm transition ${person.photos.length && !person.consent ? "border-glow/70" : "border-line"}`}>
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#fbf7f2]" checked={person.consent} onChange={(e) => updatePerson((p) => ({ ...p, consent: e.target.checked }))} />
            <span>
              {person.name} is 18 or older, these are their photos, and they agree to them being processed by the Clothsy AI try-on service.
              <span className="mt-1 block text-xs text-muted">Photos stay in this browser and are only sent when you try something on.</span>
            </span>
          </label>
        </section>

        <section className="space-y-6">
          <div>
            <h2 className="font-display mb-3 text-3xl">{person.name}&apos;s closet in numbers</h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                [closet.length, "pieces"],
                [combos, "outfits they can make"],
                [rewears, "times rewore"],
                [looks.length, "looks saved"],
              ].map(([v, l]) => (
                <div key={l} className="rounded-2xl border border-line bg-white/5 p-4">
                  <div className="font-display text-4xl leading-none">{v}</div>
                  <div className="mt-1 text-xs text-muted">{l}</div>
                </div>
              ))}
            </div>
            {forgotten > 0 && (
              <p className="mt-3 rounded-2xl bg-moss-soft p-4 text-sm">
                {forgotten} {forgotten === 1 ? "piece hasn't" : "pieces haven't"} been worn in a month. Outfit ideas bring these up first, so they get rewore before anything new is bought.
              </p>
            )}
          </div>

        </section>
      </div>

      {camera && (
        <CameraCapture
          title={`${person.name}'s photo`}
          onClose={() => setCamera(false)}
          onCapture={(src) => {
            setCamera(false);
            addPhoto(src, setPhotos);
          }}
        />
      )}
    </div>
  );
}
