# CortexLab
A static Next.js client loads a selected comparison and one shared pial surface. A separate FastAPI process handles bounded image uploads and optional remote inference. Preset loading, inspection and local explanations have no service dependency.

## Data path
Two decoded RGB designs → synthetic adapter or authorized TRIBE video adapter → paired raw arrays → joint min/max → hemisphere-specific regional means → composite proxies → structured interpretation. Keep original raw values. All displayed and signed differences use normalized A minus B. Constant pairs map to zero. The difference legend has fixed endpoints −1 and +1. Region IDs use L: or R: plus the original atlas key. Exclude unmapped vertices from regional summaries.

## Reference audit
NeuroDesign cc96a10 and NeuroDesignV2 ea41250 export pial fsaverage5 from Nilearn with 10,242 left vertices followed by 10,242 right vertices. The reference mesh has 40,960 triangles, 74 bilateral label lists and 18,715 mapped vertices. Split those lists at the hemisphere boundary. V2 computes equal-weight regional means and B minus A, so its signed values cannot be imported directly. Its interpretation knowledge sometimes associates cortical changes with trust or preference. We use anatomical descriptions and report design hypotheses only.

The reference inference adapter creates a short MP4, extracts events and takes the first predicted time step. Validate temporal support against the pinned upstream release before enabling remote predictions. Both inspected Modal entrypoints use T4, a 120-second idle timeout and no explicit warm minimum. Separate the CPU API and paid worker. Reference frontend pins Next 16.2.2 and React 19.2.4, with Three ^0.183.2 and Fiber ^9.5.0. Backend image installs unpinned scientific packages.

## Interfaces
See contracts/comparison.ts. Static preset URLs are /presets/{id}/comparison.json, /presets/{id}/a.png and /presets/{id}/b.png with IDs landing, portrait, infographic and interface. Public brain asset /brain/mesh.json uses vertices, faces and regionMap from the audited export. FastAPI GET /health, multipart POST /compare (design_a, design_b), POST /explain and /chat use comparison_id. Backend defaults to synthetic_demo. API errors must preserve the current comparison.

## Ownership and dependencies
C1 coordinates. C4 scientific core and C5 FastAPI share one backend worker. A separate live-adapter worker owns Modal and video code. Antigravity visual engine and original stimulus artwork can proceed against these contracts. Product UI consumes the typed responses and a named BrainStage component. Interpretation consumes validated summaries. C7 independently exercises integrated slices and C8 integrates verified commits. Review precedes release.
