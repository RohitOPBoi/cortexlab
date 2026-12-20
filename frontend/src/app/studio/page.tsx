"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CortexStudio } from "@/components/studio/CortexStudio";
import { isPresetId } from "@/lib/presets";

function Workspace() {
  const params = useSearchParams();
  const preset = params.get("preset");
  return <CortexStudio initialPreset={preset && isPresetId(preset) ? preset : "landing"}
    openUpload={params.get("upload") === "1"} />;
}

export default function StudioPage() {
  return <Suspense fallback={<main className="p-8">Opening studio…</main>}><Workspace /></Suspense>;
}
