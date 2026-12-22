"use client";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";

// The pose model is fetched from Google's CDN the first time, or from /public/models if you ran `npm run fetch-model`.
const LOCAL = "/models/pose_landmarker_lite.task";
const CDN = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task";

// MediaPipe's WebAssembly prints routine start-up notes ("INFO: Created TensorFlow Lite XNNPACK delegate…")
// through console.error, which the Next.js dev overlay counts as an issue. Drop just those lines.
if (typeof window !== "undefined") {
  const w = window as Window & { __ydQuiet?: boolean };
  if (!w.__ydQuiet) {
    w.__ydQuiet = true;
    const original = console.error.bind(console);
    console.error = (...args: unknown[]) => {
      if (typeof args[0] === "string" && /^(INFO|W\d{4}|I\d{4}):|TensorFlow Lite|XNNPACK|gl_context/.test(args[0])) return;
      original(...args);
    };
  }
}

let loading: Promise<PoseLandmarker> | null = null;
let loadingImage: Promise<PoseLandmarker> | null = null;

/** Still-photo pose, used to check uploaded photos before a try-on. */
export function loadPoseImage(): Promise<PoseLandmarker> {
  if (loadingImage) return loadingImage;
  loadingImage = (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const local = await fetch(LOCAL, { method: "HEAD" }).then((r) => r.ok).catch(() => false);
    return PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: local ? LOCAL : CDN, delegate: "CPU" },
      runningMode: "IMAGE",
      numPoses: 2,
      minPoseDetectionConfidence: 0.5,
    });
  })();
  loadingImage.catch(() => (loadingImage = null));
  return loadingImage;
}

/** Live body tracking, used to guide the user into a good try-on pose. */
export function loadPose(): Promise<PoseLandmarker> {
  if (loading) return loading;
  loading = (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const local = await fetch(LOCAL, { method: "HEAD" }).then((r) => r.ok).catch(() => false);
    const make = (delegate: "GPU" | "CPU") =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: local ? LOCAL : CDN, delegate },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    try {
      return await make("GPU");
    } catch {
      return await make("CPU");
    }
  })();
  loading.catch(() => (loading = null));
  return loading;
}
