// Copies the MediaPipe WASM runtime into /public so the Live Mirror works without a CDN.
import { cpSync, mkdirSync } from "node:fs";
const src = "node_modules/@mediapipe/tasks-vision/wasm";
const dest = "public/mediapipe/wasm";
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log("MediaPipe wasm copied to", dest);
