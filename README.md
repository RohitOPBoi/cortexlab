<p align="center">
  <img src="docs/assets/hero.svg" alt="CortexLab — A/B visual design comparison on an interactive 3D fsaverage5 cortex" width="100%" />
</p>

<p align="center">
  <img alt="Next.js 16.2.2" src="https://img.shields.io/badge/Next.js-16.2.2-0d1421?style=flat-square&logo=nextdotjs&logoColor=white" />
  <img alt="React 19.2.4" src="https://img.shields.io/badge/React-19.2.4-0d1421?style=flat-square&logo=react&logoColor=4bc2b8" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-0.183.2-0d1421?style=flat-square&logo=threedotjs&logoColor=white" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python%203.12-0d1421?style=flat-square&logo=fastapi&logoColor=4bc2b8" />
  <img alt="QA" src="https://img.shields.io/badge/QA-Vitest%20%2B%20Playwright-0d1421?style=flat-square&logo=playwright&logoColor=d87a6a" />
  <img alt="Synthetic Demo" src="https://img.shields.io/badge/Mode-synthetic__demo-1b1c17?style=flat-square&labelColor=1b1c17&color=e2b04a" />
</p>

<p align="center">
  <em>Compare two visual designs side by side, map normalized differences onto a shared pial surface, inspect hemisphere-specific parcels, and ask grounded questions — offline out of the box.</em>
</p>

<p align="center">
  <a href="#-quick-start">Quick Start</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-scientific-contract">Contract</a> ·
  <a href="#-repository-layout">Layout</a> ·
  <a href="#-verification">Checks</a>
</p>

---

> **⚠️ Synthetic Demonstration Notice**
> Default configuration runs with `MOCK_GPU=true`, `LIVE_GPU_ENABLED=false`, `GENAI_ENABLED=false`, and `CORTEX_DEFINE_MODAL_APP=false`.
> All four shipped presets carry `provenance: "synthetic_demo"` and use fixed synthetic arrays independent of the displayed artwork. Composite signals (*Focus*, *Reward*, *Emotional Pull*, *Processing Demand*) are illustrative cortical groupings — **no measured-human, subcortical, or diagnostic claims**.

---

## ⚡ Quick Start

### 1. Offline Preset Studio (no backend needed)
Requires **Node 24** and `npm`. Run from the repository root in PowerShell:

```powershell
cd frontend
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open **http://127.0.0.1:3000**. Preset Mode loads `/brain/mesh.json`, artwork, and comparison JSON directly from local static assets (`landing`, `portrait`, `infographic`, `interface`).

### 2. Optional Local Upload API
Open a second terminal at the repository root with **Python 3.12**. Accepts paired single-frame JPEG, PNG, or WebP images up to **8 MiB** each (returns deterministic synthetic outputs by default).

```powershell
py -3.12 -m venv .venv
.venv/Scripts/python -m pip install -r backend/requirements.txt
$env:MOCK_GPU='true'
$env:LIVE_GPU_ENABLED='false'
$env:GENAI_ENABLED='false'
$env:CORTEX_DEFINE_MODAL_APP='false'
.venv/Scripts/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Interactive OpenAPI docs: **http://127.0.0.1:8000/docs**

---

## ◈ Architecture

```mermaid
flowchart LR
  subgraph Input["Inputs"]
    P["Static Presets\n(landing · portrait · infographic · interface)"]
    U["Uploaded Pair\n(JPEG / PNG / WebP ≤ 8 MiB)"]
  end

  subgraph Backend["Optional FastAPI CPU Service"]
    A["Synthetic Adapter\n(default: synthetic_demo)"]
    L["Optional Live Adapter\n(disabled by default)"]
    S["Joint Min/Max → A − B\n148 L/R Atlas Means + Proxies"]
    I["Deterministic / SSE\nGrounded Interpreter"]
  end

  subgraph Client["Static Next.js Studio"]
    M["fsaverage5 Mesh\n20,484 verts · 40,960 tris"]
    V["Three.js BrainStage\nOrbit · Pick · L/R · Diff"]
    Q["Local Grounded Q&A\n& Regional Deltas"]
  end

  P --> V
  P --> Q
  U --> A
  U -. gated .-> L
  A --> S
  L -.-> S
  S --> I
  S --> V
  I --> Q
  M --> V
```

### API Endpoints (FastAPI)
Next.js rewrites `/api/cortex/*` → `CORTEX_BACKEND_URL` (default `http://127.0.0.1:8000`).

| Method | Endpoint | Purpose |
| :---: | :--- | :--- |
| `GET` | `/health` | Reports mock/live flags, AI status, image limit (`8 MiB`), and cache TTL (`3600s`). |
| `POST` | `/compare` | Multipart `design_a`, `design_b`, `mode` (`synthetic` \| `live`), `consent`, `image_consent`. |
| `POST` | `/explain` | Structured summary with verdict, top regions, and citations (JSON or SSE with `stream=true`). |
| `POST` | `/chat` | Grounded Q&A for a cached `comparison_id` (or preset ID). |
| `POST` | `/explain/stream` · `/chat/stream` | Server-Sent Events streaming variants. |

---

## ◇ Scientific Contract

Canonical types live in [`contracts/comparison.ts`](contracts/comparison.ts) and [`contracts/comparison.schema.json`](contracts/comparison.schema.json) (`schema_version: "1.0"`).

| Property | Value |
| :--- | :--- |
| **Mesh** | `fsaverage5` pial surface (`LH_RH` ordering) |
| **Vertices / Triangles** | `20,484` vertices (`10,242` L + `10,242` R) · `40,960` triangles |
| **Atlas Mapping** | `74` bilateral keys → `148` hemisphere-split `L:` / `R:` parcels · `18,715` mapped vertices |
| **Normalization** | `joint_minmax` across Design A & B (`[0, 1]`; constant pairs map to `0`) |
| **Difference Polarity** | Always normalized **`A − B`** on a fixed **`[−1, +1]`** coral → slate → teal scale |
| **Composite Proxies** | `focus`, `reward`, `emotional_pull`, `processing_demand` (illustrative region averages) |
| **Bounded Caches** | `ComparisonCache` & consented `ImagePairCache` — `32` entries, `3600s` TTL |

---

## ⌘ Repository Layout

```text
├── contracts/          # Shared TypeScript & JSON Schema definitions (CompareResponse v1.0)
├── backend/            # FastAPI server, scientific core, image decode, limits, interpreter, tests
│   ├── science.py      # Atlas split, joint min/max, regional means, composite proxies
│   ├── core.py         # Synthetic comparison & preset builders
│   ├── main.py         # API routes, bounded TTL caches, SSE streaming
│   ├── interpreter.py  # Deterministic explanations + optional GenAI hook
│   └── live.py         # Optional Modal video adapter (disabled by default)
├── frontend/
│   ├── public/         # Static fsaverage5 mesh, 4 preset pairs, third-party notice
│   └── src/
│       ├── components/brain/   # Three.js BrainStage, color ramp, camera presets, picking
│       ├── components/studio/  # CortexStudio workspace, deltas, readouts, Q&A, modals
│       └── lib/                # API client, preset loader, local Q&A, schema validation
├── scripts/            # build_presets.py for regenerating static preset JSONs
├── qa/browser/         # Playwright E2E suite (desktop + mobile, offline + online)
└── docs/assets/        # Animated README hero banner
```

---

## ✓ Verification

```powershell
# Backend (pytest — includes optional live transport mocks)
.venv/Scripts/python -m pip install -r backend/requirements.txt -r backend/requirements-live.txt
.venv/Scripts/python -m pytest backend/tests -q

# Regenerate static presets
.venv/Scripts/python scripts/build_presets.py

# Frontend (lint, typecheck, Vitest, production build)
cd frontend
npm ci
npm run lint
npm run typecheck
npm test
npm run build

# Browser E2E (Playwright Chromium)
cd ../qa/browser
npm ci
npm test
```

---

## 🔗 References

- [ARCHITECTURE.md](ARCHITECTURE.md) — System overview & data path
- [contracts/comparison.ts](contracts/comparison.ts) — Typed `CompareResponse` contract
- [Third-Party Notices](frontend/public/notices/THIRD_PARTY_NOTICES.md) — FreeSurfer & atlas attribution

---

<p align="center">
  <sub><b>CortexLab</b> · Local research &amp; design exploration tool · Local research use only.</sub>
</p>
