"use client";

export type Pt = { x: number; y: number };
/** Normalised MediaPipe-style landmark (x, y in 0..1 of the un-mirrored frame). */
export type Lm = { x: number; y: number; z: number; visibility?: number };

// MediaPipe Pose landmark indices
export const L = {
  nose: 0,
  lShoulder: 11, rShoulder: 12,
  lElbow: 13, rElbow: 14,
  lWrist: 15, rWrist: 16,
  lIndex: 19, rIndex: 20,
  lHip: 23, rHip: 24,
  lKnee: 25, rKnee: 26,
  lAnkle: 27, rAnkle: 28,
} as const;

const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const len = (a: Pt) => Math.hypot(a.x, a.y);
const norm = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};

/** Landmarks → mirrored screen pixels (selfie view, like a real mirror). */
export function toScreen(lms: Lm[], w: number, h: number): Pt[] {
  return lms.map((p) => ({ x: (1 - p.x) * w, y: p.y * h }));
}

/** Exponential smoothing so garments don't jitter. */
export function smooth(prev: Lm[] | null, next: Lm[], a = 0.55): Lm[] {
  if (!prev || prev.length !== next.length) return next;
  return next.map((p, i) => ({
    x: prev[i].x + (p.x - prev[i].x) * a,
    y: prev[i].y + (p.y - prev[i].y) * a,
    z: prev[i].z + (p.z - prev[i].z) * a,
    visibility: p.visibility,
  }));
}

export type Body = {
  shoulderMid: Pt;
  hipMid: Pt;
  down: Pt; // unit vector, shoulders → hips
  across: Pt; // unit vector, screen-left shoulder → screen-right shoulder
  torso: number; // shoulder-to-hip length in px
  shoulderW: number;
  yaw: number; // radians, + = turning to the user's left
};

export function bodyFrame(s: Pt[], vis: (i: number) => number): Body | null {
  if (vis(L.lShoulder) < 0.4 || vis(L.rShoulder) < 0.4) return null;
  const shoulderMid = mid(s[L.lShoulder], s[L.rShoulder]);
  const hipsVisible = vis(L.lHip) > 0.3 && vis(L.rHip) > 0.3;
  const shoulderVec = sub(s[L.rShoulder], s[L.lShoulder]);
  const shoulderW = len(shoulderVec);
  // If hips are out of frame, guess them from shoulder width.
  const hipMid = hipsVisible ? mid(s[L.lHip], s[L.rHip]) : add(shoulderMid, { x: 0, y: shoulderW * 1.3 });
  const torsoVec = sub(hipMid, shoulderMid);
  const torso = len(torsoVec);
  if (torso < 10) return null;
  const down = norm(torsoVec);
  // When side-on, shoulders overlap; keep "across" perpendicular to the spine.
  // "Right" relative to the spine, so clothes are never drawn back to front.
  const right = { x: down.y, y: -down.x };
  let across = shoulderW > torso * 0.15 ? norm(shoulderVec) : right;
  if (across.x * right.x + across.y * right.y < 0) across = { x: -across.x, y: -across.y };

  // Yaw: how much the shoulders have narrowed, signed by which way the nose points.
  const frontal = torso * 0.78;
  const ratio = Math.min(1, shoulderW / frontal);
  const mag = Math.acos(ratio);
  const noseOffset = vis(L.nose) > 0.3 ? s[L.nose].x - shoulderMid.x : 0;
  const yaw = noseOffset < 0 ? mag : -mag;
  return { shoulderMid, hipMid, down, across, torso, shoulderW, yaw };
}
