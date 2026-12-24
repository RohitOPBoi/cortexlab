"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) {
    return () => {};
  }
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) {
    return false;
  }
  return window.matchMedia(QUERY).matches;
}

function getServerSnapshot(): boolean {
  return false;
}

const MOTION_KEY = "cortexlab.reduced";
let tabPreference: boolean | null = null;
function preference() {
  try {
    const saved = sessionStorage.getItem(MOTION_KEY);
    if (saved !== null) return saved === "true";
  } catch { /* Storage can be disabled by the browser. */ }
  return tabPreference;
}

function subscribePreference(callback: () => void) {
  window.addEventListener(MOTION_KEY, callback);
  return () => window.removeEventListener(MOTION_KEY, callback);
}

function setOverride(value: boolean | null) {
  tabPreference = value;
  try {
    if (value == null) sessionStorage.removeItem(MOTION_KEY);
    else sessionStorage.setItem(MOTION_KEY, String(value));
  } catch { /* The in-memory setting still works. */ }
  window.dispatchEvent(new Event(MOTION_KEY));
}

export function usePrefersReducedMotion(): {
  systemReduced: boolean;
  reducedMotion: boolean;
  override: boolean | null;
  setOverride: (val: boolean | null) => void;
} {
  const systemReduced = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const override = useSyncExternalStore(subscribePreference, preference, () => null);

  return {
    systemReduced,
    reducedMotion: override !== null ? override : systemReduced,
    override,
    setOverride,
  };
}
