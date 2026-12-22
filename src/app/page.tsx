"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { Bookmark, LayoutGrid, Settings as SettingsIcon, Shirt, UserRound } from "lucide-react";
import type { Garment, Look, Person } from "@/lib/types";
import {
  clearEverything,
  deleteProfileData,
  loadCloset,
  loadLastProfile,
  loadLooks,
  saveLastProfile,
  loadProfiles,
  migrateLegacy,
  saveCloset,
  saveLooks,
  saveProfiles,
} from "@/lib/store";
import { analyzePersonPhoto } from "@/lib/quality";
import Studio from "@/components/Studio";
import Closet from "@/components/Closet";
import Looks from "@/components/Looks";
import Me from "@/components/Me";
import Landing from "@/components/Landing";
import ProfilePicker from "@/components/ProfilePicker";
import ProfileEditor from "@/components/ProfileEditor";
import ProfileMenu from "@/components/ProfileMenu";
import SettingsPage from "@/components/SettingsPage";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from "@/lib/settings";

type Section = "studio" | "closet" | "looks" | "me" | "settings";
type Stage = "landing" | "picker" | "app";
const NAV: { id: Section; label: string; Icon: typeof Shirt }[] = [
  { id: "studio", label: "Try on", Icon: Shirt },
  { id: "closet", label: "Closet", Icon: LayoutGrid },
  { id: "looks", label: "Looks", Icon: Bookmark },
  { id: "me", label: "Profile", Icon: UserRound },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
];

/** A blurred copy of the active person's photo becomes the room around the glass. */
function Backdrop({ photo }: { photo: string | null }) {
  const reduce = useReducedMotion();
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[radial-gradient(120%_90%_at_20%_10%,#4a3d45_0%,#2a2230_45%,#16131a_100%)]" aria-hidden>
      <AnimatePresence>
        {photo && (
          <motion.img
            key={photo.length}
            src={photo}
            alt=""
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.62 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
            className="absolute inset-0 h-full w-full scale-125 object-cover blur-[70px] saturate-[1.3]"
          />
        )}
      </AnimatePresence>
      {!reduce && (
        <>
          <motion.div className="absolute -top-40 -left-32 h-[44rem] w-[44rem] rounded-full bg-[#ffb88a]/30 blur-[130px]" animate={{ x: [0, 80, 0], y: [0, 60, 0] }} transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }} />
          <motion.div className="absolute -right-32 -bottom-40 h-[40rem] w-[40rem] rounded-full bg-[#a993ff]/28 blur-[130px]" animate={{ x: [0, -70, 0], y: [0, -50, 0] }} transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }} />
          <motion.div className="absolute top-1/3 left-1/2 h-[30rem] w-[30rem] -translate-x-1/2 rounded-full bg-[#7fd6c0]/12 blur-[140px]" animate={{ scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }} transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }} />
        </>
      )}
      <div className="absolute inset-0 bg-[#16131a]/25" />
      <div className="absolute inset-0 bg-[radial-gradient(85%_65%_at_50%_45%,transparent,rgba(10,8,12,0.55))]" />
    </div>
  );
}

const bestPhoto = (p: Person | undefined) =>
  p?.photos.length ? p.photos.reduce((a, b) => ((b.meta?.score ?? 0) > (a.meta?.score ?? 0) ? b : a)).src : null;

export default function Home() {
  const [ready, setReady] = useState(false);
  const [stage, setStage] = useState<Stage>("landing");
  const [people, setPeople] = useState<Person[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ id: string | null } | null>(null);
  const [section, setSection] = useState<Section>("studio");
  const [closet, setClosetState] = useState<Garment[]>([]);
  const [looks, setLooksState] = useState<Look[]>([]);
  const [status, setStatus] = useState<{ demo: boolean; credits: number | null }>({ demo: true, credits: null });
  const [editingGarment, setEditingGarment] = useState<Garment | null>(null);
  const [focus, setFocus] = useState<{ g: Garment | null; n: number }>({ g: null, n: 0 });
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [welcome, setWelcome] = useState<{ person: Person; closet: Garment[]; look: Look | null } | null>(null);
  const [pickerManage, setPickerManage] = useState(false);
  const setSettings = (next: Settings) => {
    setSettingsState(next);
    saveSettings(next);
  };
  const reduce = useReducedMotion() || settings.reduceMotion;

  const person = people.find((p) => p.id === activeId);

  const refreshStatus = useCallback(
    () =>
      fetch("/api/status")
        .then((r) => r.json())
        .then(setStatus)
        .catch(() => {}),
    [],
  );

  const updatePerson = useCallback((id: string, fn: (p: Person) => Person) => {
    setPeople((list) => list.map((p) => (p.id === id ? fn(p) : p)));
  }, []);

  // Load profiles (moving any older single-user data into a first profile).
  useEffect(() => {
    (async () => {
      let list = await loadProfiles();
      if (!list.length) list = (await migrateLegacy()) ?? [];
      const prefs = await loadSettings();
      setSettingsState(prefs);
      if (!prefs.showWelcome) setStage("picker");
      setPeople(list);
      // The welcome screen shows whoever used the app last: their photo, their clothes, their latest look.
      const lastId = await loadLastProfile();
      const last = list.find((p) => p.id === lastId) ?? list[0];
      if (last) {
        const [c, l] = await Promise.all([loadCloset(last.id), loadLooks(last.id)]);
        setWelcome({ person: last, closet: c, look: l.find((x) => !x.demo) ?? null });
      }
      setReady(true);
      // Photos saved before checks existed get checked now, quietly.
      for (const p of list)
        for (const ph of p.photos)
          if (!ph.meta || ph.meta.face === undefined)
            analyzePersonPhoto(ph.src)
              .then((meta) => updatePerson(p.id, (x) => ({ ...x, photos: x.photos.map((y) => (y.id === ph.id ? { ...y, meta } : y)) })))
              .catch(() => {});
    })();
    refreshStatus();
  }, [refreshStatus, updatePerson]);

  useEffect(() => {
    if (ready) saveProfiles(people);
  }, [people, ready]);

  async function enterAs(p: Person, to?: Section) {
    saveLastProfile(p.id);
    const [c, l] = await Promise.all([loadCloset(p.id), loadLooks(p.id)]);
    setClosetState(c);
    setLooksState(l);
    setActiveId(p.id);
    setFocus((f) => ({ g: null, n: f.n + 1 }));
    setEditingGarment(null);
    setSection(to ?? (!p.photos.length || !p.consent ? "me" : c.length ? "studio" : "closet"));
    setStage("app");
  }

  const setCloset = (next: Garment[]) => {
    setClosetState(next);
    if (activeId) saveCloset(activeId, next);
  };
  const setLooks = (next: Look[]) => {
    setLooksState(next);
    if (activeId) saveLooks(activeId, next);
  };
  const markWorn = (ids: string[]) => {
    const t = Date.now();
    setCloset(closet.map((g) => (ids.includes(g.id) ? { ...g, wearCount: g.wearCount + 1, lastWorn: t } : g)));
  };
  const saveLook = (look: Look) => {
    setLooks([look, ...looks]);
    refreshStatus();
  };

  const menu = {
    people,
    onSwitchTo: (p: Person) => enterAs(p, "studio"),
    onManage: () => {
      setPickerManage(true);
      setStage("picker");
    },
    onAllProfiles: () => {
      setPickerManage(false);
      setStage("picker");
    },
  };

  const editorPerson = editor?.id ? people.find((p) => p.id === editor.id) ?? null : null;
  const backdrop = stage === "app" ? bestPhoto(person) : bestPhoto(people.find((p) => p.id === welcome?.person.id) ?? people[0]);

  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? "always" : "user"}>
    <div className={`relative flex h-dvh flex-col overflow-hidden ${settings.reduceMotion ? "calm" : ""}`}>
      <Backdrop photo={backdrop} />

      <AnimatePresence mode="wait">
        {ready && stage === "landing" && <Landing
            key="landing"
            closet={welcome?.closet ?? []}
            photo={welcome ? bestPhoto(people.find((p) => p.id === welcome.person.id) ?? welcome.person) : null}
            look={welcome?.look ?? null}
            onEnter={() => setStage("picker")}
          />}
        {ready && stage === "picker" && !editor && (
          <ProfilePicker
            key="picker"
            people={people}
            startInManage={pickerManage}
            onPick={(p) => {
              setPickerManage(false);
              enterAs(p);
            }}
            onAdd={() => setEditor({ id: null })}
            onEdit={(p) => setEditor({ id: p.id })}
          />
        )}
        {editor && (
          <ProfileEditor
            key={`editor-${editor.id ?? "new"}`}
            initial={editorPerson}
            onCancel={() => setEditor(null)}
            onDelete={
              editorPerson
                ? async () => {
                    await deleteProfileData(editorPerson.id);
                    setPeople((l) => l.filter((x) => x.id !== editorPerson.id));
                    if (activeId === editorPerson.id) {
                      setActiveId(null);
                      setStage("picker");
                    }
                    setEditor(null);
                  }
                : undefined
            }
            onSave={(p) => {
              const isNew = !people.some((x) => x.id === p.id);
              setPeople((l) => (isNew ? [...l, p] : l.map((x) => (x.id === p.id ? p : x))));
              setEditor(null);
              if (isNew) enterAs(p, "closet");
            }}
          />
        )}
      </AnimatePresence>

      {stage === "app" && person && !editor && (
        <>
          {/* Side rail (desktop) / tab bar (mobile) */}
          <motion.nav
            aria-label="Main"
            initial={reduce ? false : { opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="liquid fixed bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full p-1.5 sm:top-1/2 sm:bottom-auto sm:left-5 sm:translate-x-0 sm:-translate-y-1/2 sm:flex-col"
          >
            <div className="hidden sm:block">
              <ProfileMenu {...menu} current={person} trigger="avatar" placement="right" />
            </div>
            <span className="mx-2 hidden h-px w-7 bg-white/15 sm:block" />
            {NAV.map(({ id, label, Icon }) => {
              const on = section === id;
              return (
                <button
                  key={id}
                  onClick={() => {
                    setEditingGarment(null);
                    setSection(id);
                  }}
                  aria-current={on ? "page" : undefined}
                  className={`group relative flex h-12 w-14 flex-col items-center justify-center rounded-full transition-colors sm:w-12 ${on ? "text-night" : "text-ink/75 hover:text-ink"}`}
                  title={label}
                >
                  {on && <motion.span layoutId="rail-on" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <Icon size={19} className="relative" />
                  <span className="relative mt-0.5 text-[10px] sm:hidden">{label}</span>
                  <span className="pointer-events-none absolute left-full ml-3 hidden rounded-full bg-night/80 px-2.5 py-1 text-xs whitespace-nowrap text-ink opacity-0 transition group-hover:opacity-100 sm:block">{label}</span>
                </button>
              );
            })}
          </motion.nav>

          <main className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pt-4 pb-24 sm:pt-6 sm:pr-6 sm:pb-6 sm:pl-24">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${person.id}:${section}`}
                initial={reduce ? false : { opacity: 0, scale: 0.985, filter: "blur(6px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={reduce ? undefined : { opacity: 0, scale: 0.985, filter: "blur(6px)" }}
                transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
                className="flex min-h-0 flex-1 flex-col"
              >
                {section === "studio" ? (
                  <Studio
                    key={focus.n}
                    person={person}
                    closet={closet}
                    demo={status.demo}
                    credits={status.credits}
                    initialFocus={focus.g}
                    onConsent={() => updatePerson(person.id, (p) => ({ ...p, consent: true }))}
                    onSaveLook={saveLook}
                    onWear={markWorn}
                    onTried={refreshStatus}
                    onEdit={(g) => {
                      setEditingGarment(g);
                      setSection("closet");
                    }}
                    menu={menu}
                    goTo={setSection}
                  />
                ) : (
                  <div className="liquid relative mx-auto min-h-0 w-full max-w-6xl flex-1 overflow-hidden rounded-[32px] sm:rounded-[40px]">
                  <div className="no-scrollbar h-full overflow-y-auto p-5 sm:p-8">
                    {section === "closet" && (
                      <Closet
                        closet={closet}
                        setCloset={setCloset}
                        editing={editingGarment}
                        setEditing={setEditingGarment}
                        onTryOn={(g) => {
                          setFocus((f) => ({ g: g ?? null, n: f.n + 1 }));
                          setSection("studio");
                        }}
                      />
                    )}
                    {section === "looks" && <Looks looks={looks} closet={closet} setLooks={setLooks} onWear={markWorn} goTo={() => setSection("studio")} />}
                    {section === "me" && (
                      <Me
                        person={person}
                        updatePerson={(fn) => updatePerson(person.id, fn)}
                        closet={closet}
                        looks={looks}
                        goTo={setSection}
                        onEditProfile={() => setEditor({ id: person.id })}
                        onSwitch={() => setStage("picker")}
                      />
                    )}
                    {section === "settings" && (
                      <SettingsPage
                        person={person}
                        status={status}
                        settings={settings}
                        setSettings={setSettings}
                        onDeleteProfile={async () => {
                          await deleteProfileData(person.id);
                          setPeople((l) => l.filter((x) => x.id !== person.id));
                          setActiveId(null);
                          setStage("picker");
                        }}
                        onDeleteEverything={async () => {
                          await clearEverything();
                          setPeople([]);
                          setClosetState([]);
                          setLooksState([]);
                          setActiveId(null);
                          setStage("picker");
                        }}
                      />
                    )}
                  </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </>
      )}
    </div>
    </MotionConfig>
  );
}
