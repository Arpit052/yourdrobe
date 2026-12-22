// Optional: self-host the pose model so the fitting room doesn't depend on Google's CDN.
import { mkdirSync, writeFileSync } from "node:fs";
const url = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task";
const res = await fetch(url);
if (!res.ok) throw new Error(`Download failed: ${res.status}`);
mkdirSync("public/models", { recursive: true });
writeFileSync("public/models/pose_landmarker_lite.task", Buffer.from(await res.arrayBuffer()));
console.log("Saved public/models/pose_landmarker_lite.task");
