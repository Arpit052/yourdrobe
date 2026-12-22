"use client";
import { get, set } from "idb-keyval";

export type Settings = {
  /** Show the welcome screen each time the app opens. */
  showWelcome: boolean;
  /** Calmer motion: no idle floating, shorter transitions. */
  reduceMotion: boolean;
};

export const DEFAULT_SETTINGS: Settings = { showWelcome: true, reduceMotion: false };

export const loadSettings = async () => ({ ...DEFAULT_SETTINGS, ...(((await get("yd:settings")) as Partial<Settings> | undefined) ?? {}) });
export const saveSettings = (s: Settings) => set("yd:settings", s);
