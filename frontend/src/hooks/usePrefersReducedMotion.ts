"use client";

import { useState, useSyncExternalStore } from "react";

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
  const [override, setOverride] = useState<boolean | null>(null);

  return {
    systemReduced,
    reducedMotion: override !== null ? override : systemReduced,
    override,
    setOverride,
  };
}
