"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check as CheckIcon, RotateCcw, Timer, X } from "lucide-react";
import { bodyFrame, smooth, toScreen, L, type Lm } from "@/lib/mirror";
import { loadPose } from "@/lib/pose";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";

type CheckId = "body" | "distance" | "center" | "front" | "light";
type Checks = Record<CheckId, boolean> & { tracking: boolean };

const CHECKS: { id: CheckId; ok: string; fix: string }[] = [
  { id: "body", ok: "Head to knees in view", fix: "Step back until your knees are in view" },
  { id: "distance", ok: "Good distance", fix: "Step back a little" },
  { id: "center", ok: "Centred", fix: "Move to the centre" },
  { id: "front", ok: "Facing the camera", fix: "Turn to face the camera" },
  { id: "light", ok: "Good light", fix: "Too dark, face a light" },
];
const NONE: Checks = { tracking: false, body: false, distance: false, center: false, front: false, light: true };
const clock = () => performance.now();

/**
 * Guided photo booth: checks the pose live, then takes a 3:4 full-resolution photo
 * on a timer (tap the shutter or raise your right hand).
 */
export default function CameraCapture({ onCapture, onClose, title = "Take a photo" }: { onCapture: (photo: string) => void; onClose: () => void; title?: string }) {
  const [on, setOn] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [guideOff, setGuideOff] = useState(false);
  const [checks, setChecks] = useState<Checks>(NONE);
  const [timer, setTimer] = useState(5);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [shot, setShot] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const counting = useRef(false);
  const startRef = useRef<() => void>(() => {});

  const ready = guideOff || (checks.tracking && CHECKS.every((c) => checks[c.id]));
  const fix = checks.tracking ? CHECKS.find((c) => !checks[c.id])?.fix : "Step into the frame";

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setOn(false);
  }, []);
  useEffect(() => stop, [stop]);

  const close = useCallback(() => {
    stop();
    onClose();
  }, [stop, onClose]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [close]);

  const guide = useCallback((pose: PoseLandmarker | null) => {
    const video = videoRef.current!;
    const probe = document.createElement("canvas");
    probe.width = 32;
    probe.height = 18;
    const pctx = probe.getContext("2d", { willReadFrequently: true })!;
    let last = -1, frame = 0, light = true, hudAt = 0;
    let sm: Lm[] | null = null;
    const raise = { since: 0, up: false };
    const tick = () => {
      if (!streamRef.current) return;
      const now = clock();
      if (video.readyState >= 2 && video.currentTime !== last) {
        last = video.currentTime;
        if (++frame % 15 === 0) {
          pctx.drawImage(video, 0, 0, 32, 18);
          const d = pctx.getImageData(0, 0, 32, 18).data;
          let sum = 0;
          for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          light = sum / (d.length / 4) > 55;
        }
        let c: Checks = { ...NONE, light };
        if (pose) {
          const res = pose.detectForVideo(video, now);
          const lms = res.landmarks[0] as Lm[] | undefined;
          res.close();
          if (lms) {
            sm = smooth(sm, lms, 0.5);
            const W = video.videoWidth, H = video.videoHeight;
            const s = toScreen(sm, W, H);
            const vis = (i: number) => sm![i].visibility ?? 1;
            const body = bodyFrame(s, vis);
            if (body) {
              const seen = (i: number) => vis(i) > 0.55 && s[i].y > 0 && s[i].y < H;
              c = {
                tracking: true,
                light,
                body: [L.nose, L.lShoulder, L.rShoulder, L.lHip, L.rHip, L.lKnee, L.rKnee].every(seen),
                distance: s[L.nose].y > H * 0.06 && body.torso < H * 0.42,
                center: body.shoulderMid.x > W * 0.3 && body.shoulderMid.x < W * 0.7,
                front: Math.abs(body.yaw) < 0.35,
              };
              const up = vis(L.rWrist) > 0.5 && s[L.rWrist].y < s[L.nose].y;
              if (up && !raise.up) raise.since = now;
              raise.up = up;
              if (up && now - raise.since > 600 && !counting.current) {
                raise.since = Infinity;
                startRef.current();
              }
            } else sm = null;
          } else sm = null;
        }
        if (now - hudAt > 150) {
          hudAt = now;
          setChecks(c);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  async function start() {
    setError("");
    setLoading("Starting camera…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: "user" }, audio: false });
      streamRef.current = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      setOn(true);
      setLoading("Loading pose guide…");
      let pose: PoseLandmarker | null = null;
      try {
        pose = await loadPose();
      } catch {
        setGuideOff(true);
      }
      guide(pose);
    } catch (e) {
      stop();
      const err = e as Error;
      setError(
        err.name === "NotAllowedError"
          ? "Camera permission was blocked. Allow camera access in your browser's address bar, then try again."
          : err.name === "NotFoundError"
            ? "No camera found. Upload a photo instead."
            : `Couldn't start the camera: ${err.message}`,
      );
    } finally {
      setLoading(null);
    }
  }

  function grab(): string | null {
    const v = videoRef.current;
    if (!v?.videoWidth) return null;
    const W = v.videoWidth, H = v.videoHeight;
    const cw = Math.min(W, Math.round(H * 0.75));
    const x0 = Math.round((W - cw) / 2);
    const s = Math.min(1, 1600 / H);
    const c = document.createElement("canvas");
    c.width = Math.round(cw * s);
    c.height = Math.round(H * s);
    const ctx = c.getContext("2d")!;
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, W - x0 - cw, 0, cw, H, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.92);
  }

  async function startTimer() {
    if (counting.current || shot) return;
    counting.current = true;
    for (let n = timer; n >= 1; n--) {
      setCountdown(n);
      await new Promise((r) => setTimeout(r, 1000));
    }
    setCountdown(null);
    counting.current = false;
    setFlash(true);
    setTimeout(() => setFlash(false), 260);
    setShot(grab());
  }
  useEffect(() => {
    startRef.current = startTimer;
  });

  return (
    <div className="fixed inset-0 z-[60] overflow-hidden bg-[#141210] text-white select-none">
      <video ref={videoRef} playsInline muted className={on ? "absolute inset-0 h-full w-full -scale-x-100 object-cover" : "hidden"} />

      {!on && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_30%,#3d352c,#141210_70%)] px-6 text-center">
          <h2 className="font-display text-5xl">{title}</h2>
          <p className="mt-3 max-w-md text-sm text-white/70">Prop your phone or laptop up at chest height, step 2 to 3 m back, and face a light. The camera tells you when you&apos;re in the right spot.</p>
          <button onClick={start} disabled={!!loading} className="btn mt-7 px-7 py-3.5">
            {loading ?? "Start camera"}
          </button>
          <p className="mt-4 text-xs text-white/40">The video stays on your device. Only the photo you keep is saved.</p>
          {error && <p className="mt-4 max-w-md rounded-2xl bg-clay-soft px-4 py-3 text-sm text-clay">{error}</p>}
        </div>
      )}

      {on && !guideOff && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-28">
          <svg viewBox="0 0 120 260" className={`h-[64vh] transition-colors duration-300 ${ready ? "text-emerald-300 drop-shadow-[0_0_18px_rgba(110,231,183,0.6)]" : "text-white/45"}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray={ready ? undefined : "7 6"} aria-hidden>
            <ellipse cx="60" cy="26" rx="17" ry="21" />
            <path d="M43 52 Q60 60 77 52 L100 62 Q108 66 108 78 L112 150 M43 52 L20 62 Q12 66 12 78 L8 150 M32 66 L33 140 L36 250 M88 66 L87 140 L84 250 M33 140 Q60 146 87 140 M60 146 L60 250" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}

      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/60 to-transparent p-3 sm:p-5">
        <button onClick={close} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 backdrop-blur hover:bg-black/60" aria-label="Close camera">
          <X size={18} />
        </button>
        {on && !guideOff && (
          <p className={`mt-1.5 rounded-full px-4 py-1.5 text-sm backdrop-blur ${ready ? "bg-emerald-400 font-semibold text-emerald-950" : "bg-black/55"}`}>
            {ready ? "Perfect. Raise your right hand or tap the shutter" : fix}
          </p>
        )}
        <div className="w-11" />
      </div>

      {on && !guideOff && (
        <ul className="absolute top-20 right-3 hidden flex-col gap-1.5 text-xs sm:right-5 sm:flex">
          {CHECKS.map((c) => {
            const ok = checks.tracking && checks[c.id];
            return (
              <li key={c.id} className={`flex items-center gap-2 rounded-full px-3 py-1.5 backdrop-blur transition ${ok ? "bg-emerald-400/90 text-emerald-950" : "bg-black/45 text-white/80"}`}>
                <span className="w-3 text-center">{ok ? "✓" : "•"}</span>
                {c.ok}
              </li>
            );
          })}
        </ul>
      )}

      {on && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-10 bg-gradient-to-t from-black/70 to-transparent pt-16 pb-8">
          <span className="w-12" />
          <button
            onClick={startTimer}
            disabled={countdown !== null}
            className={`group flex h-[78px] w-[78px] items-center justify-center rounded-full border-4 transition active:scale-95 disabled:opacity-50 ${ready ? "border-emerald-300" : "border-white"}`}
            aria-label="Start the timer and take the photo"
          >
            <span className={`h-[60px] w-[60px] rounded-full transition group-hover:scale-95 ${ready ? "bg-emerald-300" : "bg-white"}`} />
          </button>
          <button
            onClick={() => setTimer((t) => (t === 3 ? 5 : t === 5 ? 10 : 3))}
            className="flex h-12 w-12 flex-col items-center justify-center rounded-full bg-white/15 text-xs font-semibold backdrop-blur hover:bg-white/25"
            aria-label={`Timer ${timer} seconds`}
          >
            <Timer size={12} className="opacity-70" />
            {timer}s
          </button>
        </div>
      )}

      {countdown !== null && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span key={countdown} className="font-display animate-[pop_1s_ease-out] text-[11rem] leading-none drop-shadow-2xl">{countdown}</span>
          <span className="mt-2 rounded-full bg-black/50 px-4 py-1.5 text-sm">Stand straight, arms slightly out</span>
        </div>
      )}
      {flash && <div className="pointer-events-none absolute inset-0 bg-white" />}

      <AnimatePresence>
        {shot && (
          <motion.div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div initial={{ scale: 0.94, y: 20 }} animate={{ scale: 1, y: 0 }} className="glass-strong w-full max-w-sm rounded-[28px] p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shot} alt="Your photo" className="mx-auto max-h-[62vh] rounded-2xl object-contain" />
              <div className="mt-4 flex gap-2">
                <button
                  className="btn flex-1"
                  onClick={() => {
                    stop();
                    onCapture(shot);
                  }}
                >
                  <CheckIcon size={16} /> Use this photo
                </button>
                <button className="btn-ghost" onClick={() => setShot(null)}>
                  <RotateCcw size={14} /> Retake
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
