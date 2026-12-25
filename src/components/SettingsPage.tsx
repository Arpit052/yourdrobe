"use client";
import { useState } from "react";
import { CircleCheck, CircleDashed, Trash2 } from "lucide-react";
import type { Person } from "@/lib/types";
import type { Settings } from "@/lib/settings";
import { clearTryOnCache } from "@/lib/store";

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left transition hover:bg-white/5">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-moss" : "bg-white/15"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

export default function SettingsPage({
  person,
  status,
  settings,
  setSettings,
  onDeleteProfile,
  onDeleteEverything,
}: {
  person: Person;
  status: { demo: boolean; credits: number | null };
  settings: Settings;
  setSettings: (s: Settings) => void;
  onDeleteProfile: () => void;
  onDeleteEverything: () => void;
}) {
  const [note, setNote] = useState("");

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <h1 className="font-display text-5xl leading-none sm:text-6xl">Settings</h1>

      <section>
        <h2 className="font-display mb-3 text-3xl">Try-on service</h2>
        <div className="flex items-start gap-3 rounded-[24px] border border-line bg-white/5 p-4">
          {status.demo ? <CircleDashed size={20} className="mt-0.5 shrink-0 text-clay" /> : <CircleCheck size={20} className="mt-0.5 shrink-0 text-moss" />}
          <div className="text-sm">
            {status.demo ? (
              <>
                <p className="font-medium">Demo mode</p>
                <p className="mt-1 text-muted">
                  No Clothsy API key yet, so try-ons return the original photo. Add <code className="rounded bg-white/10 px-1">CLOTHSY_API_KEY=…</code> to a file named{" "}
                  <code className="rounded bg-white/10 px-1">.env.local</code> in the project folder and restart the app.
                </p>
              </>
            ) : (
              <>
                <p className="font-medium">Connected to Clothsy AI</p>
                <p className="mt-1 text-muted">
                  {status.credits !== null ? `${status.credits} try-on credits left. ` : ""}Each garment costs one credit; looks you&apos;ve already made reopen for free.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <section>
        <h2 className="font-display mb-3 text-3xl">Preferences</h2>
        <div className="divide-y divide-white/8 rounded-[24px] border border-line bg-white/5 p-1">
          <Switch on={settings.showWelcome} onChange={(v) => setSettings({ ...settings, showWelcome: v })} label="Welcome screen" hint="Show the welcome screen each time yourdrobe opens." />
          <Switch on={settings.reduceMotion} onChange={(v) => setSettings({ ...settings, reduceMotion: v })} label="Reduce motion" hint="Calmer animations, no floating clothes. Also follows your device setting." />
        </div>
      </section>

      <section>
        <h2 className="font-display mb-3 text-3xl">Data</h2>
        <p className="mb-3 text-sm text-muted">Photos, closets, looks and try-ons are stored only in this browser. Your photo and the piece in focus are sent to Clothsy AI when you open Try on.</p>
        <div className="space-y-2 rounded-[24px] border border-line bg-white/5 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="btn-ghost"
              onClick={async () => {
                await clearTryOnCache(person.id);
                setNote(`${person.name}'s try-on history cleared.`);
              }}
            >
              Clear {person.name}&apos;s try-on history
            </button>
            <button className="btn-ghost text-clay hover:border-clay!" onClick={() => confirm(`Delete ${person.name}'s profile, photos, closet and looks?`) && onDeleteProfile()}>
              <Trash2 size={14} /> Delete {person.name}&apos;s profile
            </button>
          </div>
          <div className="h-px bg-white/10" />
          <button
            className="btn-ghost text-clay hover:border-clay!"
            onClick={() => confirm("Delete every profile, photo, closet, look and try-on from this browser? This can't be undone.") && onDeleteEverything()}
          >
            <Trash2 size={14} /> Delete all data
          </button>
          {note && <p className="pt-1 text-sm text-moss">{note}</p>}
        </div>
      </section>

      <p className="text-xs text-muted">yourdrobe, built for HackTheFashion Global&apos;26 with the Clothsy AI try-on API.</p>
    </div>
  );
}
