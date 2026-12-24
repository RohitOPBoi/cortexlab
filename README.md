<div align="center">

<img src="docs/assets/hero.svg" alt="CortexLab: local-first YouTube thumbnail comparison studio with a simulated 3D cortical map" width="100%" />

<p>
  Compare two YouTube thumbnails at feed size, check how well each matches your video title, and explore visual differences on an interactive 3D cerebral cortex.<br />
  Everything runs locally on your device. Audience testing is still the only way to measure real engagement.
</p>

<p>
  <img src="https://img.shields.io/badge/YouTube_Thumbnail_Studio-283aff?style=flat-square" alt="YouTube Thumbnail Studio" />
  <img src="https://img.shields.io/badge/3D_Cortical_Explorer-65cabb?style=flat-square" alt="3D Cortical Explorer" />
  <img src="https://img.shields.io/badge/Local--First_%26_Private-d9ff4d?style=flat-square" alt="Local-First and Private" />
  <img src="https://img.shields.io/badge/DirectML_GPU_Ready-283aff?style=flat-square" alt="DirectML GPU Ready" />
  <img src="https://img.shields.io/badge/Offline_Capable-65cabb?style=flat-square" alt="Offline Capable" />
  <img src="https://img.shields.io/badge/Synthetic_Demo-f5876c?style=flat-square" alt="Synthetic Demo" />
</p>

<p>
  <a href="#the-studio">Studio</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#core-experiences">Capabilities</a> ·
  <a href="#interactive-views">Interactive views</a> ·
  <a href="#example-comparisons">Examples</a> ·
  <a href="#scientific-boundaries">Boundaries</a> ·
  <a href="#faq">FAQ</a>
</p>

</div>

## The studio

Thumbnails look legible at full editor zoom. In a real feed, they shrink to card size beside competing videos, where small text smears, low-contrast subjects blend into the background, and awkward crops cut off key words. CortexLab puts two candidate designs head to head at feed scale, pairs them with an optional video title, breaks down concrete readability signals, and suggests which variant to test first.

<p align="center">
  <img src="docs/screenshots/studio.png" alt="CortexLab dark-theme studio showing Pocket Console comparison, feed preview, 3D cortical difference map, quality verdict, image measurements, and simulated signals" width="100%" />
</p>

| Landing experience | Title-aware score breakdown |
| :---: | :---: |
| <img src="docs/screenshots/home.png" alt="CortexLab desktop landing page featuring an interactive blue point-cloud brain and motion toggle" width="100%" /> | <img src="docs/screenshots/thumbnail-review.png" alt="Score breakdown comparing visual appeal, small-screen clarity, focal hierarchy, contrast, and optional title fit across two uploaded thumbnails" width="100%" /> |
| Interactive 3D introduction leading directly into the studio with motion preferences honored from the start. | Transparent 0 to 100 breakdown comparing both images side by side, plus optional alignment with the video title. |

## How it works

```mermaid
flowchart LR
  A["Two Thumbnails (+ Optional Title)"] --> B["Feed-Scale Visual & Clarity Checks"]
  B --> C["Local Simulated Brain Mapping"]
  C --> D["3D Cortical Map & Grounded Verdict"]
  D --> E["Exportable Review Report"]

  classDef entry fill:#111332,stroke:#283aff,stroke-width:2px,color:#f4f6ff;
  classDef check fill:#141a3d,stroke:#d9ff4d,stroke-width:1.5px,color:#f4f6ff;
  classDef map fill:#10242c,stroke:#65cabb,stroke-width:1.5px,color:#f4f6ff;
  classDef out fill:#2a191c,stroke:#f5876c,stroke-width:1.5px,color:#f4f6ff;

  class A entry;
  class B check;
  class C,D map;
  class E out;
```

1. Stage a pair: select one of four built-in examples or load two single-frame PNG, JPEG, or WebP images (up to 8 MiB, 16 megapixels, and 8,192 pixels on the longest side per image) with an optional video title.
2. Check readability at feed size: inspect both thumbnails side by side, individually, or with a draggable split wipe while local models score visual appeal, small-screen clarity, focal hierarchy, contrast, and optional title alignment.
3. Explore differences spatially: orbit the separate 3D cortical simulation across 148 hemisphere parcels, isolate the left or right half, click any region to inspect paired shifts, and ask grounded questions about the active pair.
4. Capture and export: save the current 3D surface as a PNG image or export the full structured comparison report with scores, measurements, optional title, and provenance tags.

## Core experiences

| Experience | What it gives you |
| --- | --- |
| Feed preview & thumbnail quality review | Side-by-side, individual A/B, and split-wipe previews at feed scale. Clear 0 to 100 scoring with actionable revision notes and automatic abstention ("No clear pick") when the gap is under 4 points or both scores fall below 30. |
| Interactive 3D cortical surface & A−B heatmap | A 20,484-vertex, 40,960-triangle cerebral cortex split into 74 bilateral region groups (148 left and right parcels). Diverging coral (`−1.0`, Design B) to teal (`+1.0`, Design A) coloring highlights where the synthetic response shifts most. |
| Simulated signals & grounded explanations | Actual pixel measurements (brightness, contrast, edge density, visual similarity) remain visually and numerically separated from simulated cortical proxies (Visual Focus, Reward Valuation, Emotional Pull, Processing Demand). Local Q&A answers questions using only the active pair. |
| Local GPU acceleration | Image encoders accelerate on DirectML-capable GPUs with automatic CPU fallback when needed. The lightweight title encoder stays on CPU where short-text inference is faster. No account, API key, or external inference service is required. |
| Light/dark themes & motion controls | Switch the studio between dark obsidian-navy and daylight surfaces at any time. Both the landing page and the studio follow system reduced-motion settings and expose a manual toggle. |
| Exportable review reports | Download the full comparison report (scores, measured features, simulated arrays, optional title, and provenance) or save a crisp PNG snapshot of the current cortical angle. |

## Interactive views

<details>
<summary><b>Explore the four cortical views and hemisphere isolation</b></summary>

<br />

The 3D stage switches between anatomical relief, individual normalized maps for each thumbnail, and the signed A − B difference. Coral indicates Design B is higher on the paired normalized scale; teal indicates Design A is higher.

| Anatomy (pial surface relief) | Design A (normalized 0.0 to 1.0) |
| :---: | :---: |
| <img src="docs/screenshots/stage-anatomy.png" alt="Neutral pial surface anatomy relief of the 3D cortical mesh" width="100%" /> | <img src="docs/screenshots/stage-design-a.png" alt="Normalized synthetic surface response for Design A rendered on the 3D cortex" width="100%" /> |
| **Design B (normalized 0.0 to 1.0)** | **Diff A − B (diverging −1.0 to +1.0)** |
| <img src="docs/screenshots/stage-design-b.png" alt="Normalized synthetic surface response for Design B rendered on the 3D cortex" width="100%" /> | <img src="docs/screenshots/stage-diff.png" alt="Signed A minus B diverging cortical difference map with coral for Design B and teal for Design A" width="100%" /> |

Isolate either hemisphere to inspect 74 parcels independently, or return to both halves for 148 combined regions.

| Left hemisphere (74 regions) | Right hemisphere (74 regions) |
| :---: | :---: |
| <img src="docs/screenshots/stage-hemi-left.png" alt="Left hemisphere isolated showing 74 cortical parcels in diff A minus B mode" width="100%" /> | <img src="docs/screenshots/stage-hemi-right.png" alt="Right hemisphere isolated showing 74 cortical parcels in diff A minus B mode" width="100%" /> |

| Control | Action |
| --- | --- |
| Drag / Scroll | Orbit the cortex and zoom in on folds or sulci |
| Click a region | Select and inspect the same parcel on both the mesh and side list |
| `1` to `4` (global) | Switch between the four built-in comparison examples |
| `1` to `3` (stage focused) | Switch between Design A, Design B, and Diff A − B views |
| Arrow keys / `R` (stage focused) | Fine-rotate the camera or reset to the default oblique view |
| Camera button | Save the current 3D surface as a PNG image |

</details>

<details>
<summary><b>How each thumbnail quality score is built</b></summary>

<br />

The recommendation treats its score as a rounded 0 to 100 pre-test hypothesis, not a click probability. A difference below 4 points or two scores below 30 returns **No clear pick** so close variants are tested together rather than over-interpreted.

| Signal | Default weight | What it measures |
| --- | ---: | --- |
| Visual appeal | 31% | Pretrained linear aesthetic estimate computed from a normalized visual embedding (CLIP ViT-B/32 with LAION head) |
| Small-screen clarity | 31% | 65% learned technical clarity score blended with 35% retained edge detail at 160 × 90 feed scale |
| Focal hierarchy | 21% | Concentration of visual detail in the busiest fifth of a 10 × 6 grid, discounted for nearly blank frames |
| Contrast | 17% | Spread between the 5th and 95th percentile grayscale levels |
| Title fit (optional) | 35% when supplied | Visual-to-title alignment across the full frame; scales the four visual weights by 0.65 |

Format adjustments apply automatically: a center-fill crop to 16:9 subtracts 24 times the fraction of lost area (rounded, capped at 18 points), and images smaller than 320 × 180 pixels lose 12 more points.

Visual similarity (from SqueezeNet 1.1) and the simulated cortical readouts carry **zero weight** in the thumbnail recommendation. The brain surface is strictly an exploratory spatial companion.

</details>

<details>
<summary><b>Dark vs. light themes, mobile layouts, and loading states</b></summary>

<br />

| Dark theme | Light theme |
| :---: | :---: |
| <img src="docs/screenshots/studio.png" alt="CortexLab studio in dark obsidian-navy theme" width="100%" /> | <img src="docs/screenshots/studio-light.png" alt="CortexLab studio in light daylight theme" width="100%" /> |

On smaller screens, the landing page and 3D stage adapt without dropping view modes, hemisphere toggles, or the diverging legend.

| Mobile landing | Mobile 3D stage |
| :---: | :---: |
| <img src="docs/screenshots/home-mobile.png" alt="CortexLab landing page rendered on a mobile viewport" width="68%" /> | <img src="docs/screenshots/mobile-brainstage.png" alt="Interactive 3D cortical diff stage rendered cleanly on a mobile viewport" width="68%" /> |

Local sessions show dedicated progress states while encoders warm up and while the 3D surface refreshes after a new pair arrives.

| Local encoder warmup | Cortical surface refresh |
| :---: | :---: |
| <img src="docs/screenshots/model-loading.png" alt="Dialog showing local image and title encoders preparing on device" width="100%" /> | <img src="docs/screenshots/brain-refresh.png" alt="Refresh overlay displayed while the simulated 3D map updates across 148 regions" width="100%" /> |

</details>

<details>
<summary><b>Grounded Q&amp;A and measured vs. simulated separation</b></summary>

<br />

<p align="center">
  <img src="docs/screenshots/desktop-online-custom-compare.png" alt="Ask CortexLab panel showing a grounded local explanation summary alongside quick question buttons and the custom comparison 3D map" width="100%" />
</p>

The right inspector separates three jobs into distinct tabs:

- **Inspector** presents the test recommendation, measured image properties (brightness, contrast, edge density, visual similarity), simulated A − B cortical proxy bars, and the searchable 148-region list.
- **Analysis** opens the full 0 to 100 component breakdown, optional title fit, and concrete suggestions for what to revise next.
- **Ask CortexLab** answers follow-up questions using grounded local summaries anchored strictly to the active comparison pair, including its synthetic provenance and normalization limits.

</details>

## Example comparisons

Four built-in examples ship with CortexLab so you can explore every workflow immediately, even offline. Each example is computed deterministically from its own artwork using the default scoring weights.

| Example | Pairing | Score A | Score B | Outcome |
| --- | --- | ---: | ---: | --- |
| 01 Pocket Console | Price hook vs. close-up review | 70 | 75 | Test B first |
| 02 Solo in the Alps | One-word hook vs. timed challenge | 77 | 66 | Test A first |
| 03 Inside Saturn | Open question vs. direct title | 68 | 69 | No clear pick |
| 04 The Tape Test | Bold yellow cover vs. waveform detail | 73 | 70 | No clear pick |

<details>
<summary><b>Browse screenshots of all four example comparisons</b></summary>

<br />

| 01 Pocket Console (Test B first) | 02 Solo in the Alps (Test A first) |
| :---: | :---: |
| <img src="docs/screenshots/studio.png" alt="Pocket Console example comparing a price reveal thumbnail against a close-up review" width="100%" /> | <img src="docs/screenshots/desktop-portrait.png" alt="Solo in the Alps example comparing a one-word hook against a timed challenge" width="100%" /> |
| **03 Inside Saturn (No clear pick)** | **04 The Tape Test (No clear pick)** |
| <img src="docs/screenshots/desktop-infographic.png" alt="Inside Saturn example comparing a curiosity gap thumbnail against a direct title" width="100%" /> | <img src="docs/screenshots/desktop-interface.png" alt="The Tape Test example comparing a bold yellow cassette cover against waveform detail" width="100%" /> |

</details>

## Scientific boundaries

CortexLab labels every comparison with `synthetic_demo` provenance so design signals never masquerade as neuroscience.

| What CortexLab does | What CortexLab does not claim |
| --- | --- |
| Compares two thumbnails at feed size using repeatable visual, contrast, clarity, and optional title checks | Does not predict guaranteed click-through rates, retention, or audience behavior |
| Projects deterministic image statistics onto an `fsaverage5`-style 3D surface for illustrative spatial exploration | Does not measure human fMRI, EEG, subcortical activity, or clinical brain responses |
| Splits 74 bilateral anatomical label groups into 148 inspectable left and right parcels | Does not represent validated cognitive localization for emotions, reward, or trust |
| Normalizes each A/B pair jointly so signed A − B differences stay balanced inside that pair | Does not place unrelated comparison pairs on a shared absolute scale |
| Runs pretrained visual and text encoders locally with transparent weights and format penalties | Does not run OCR, verify factual claims in thumbnails, or eliminate training-data bias |

Uploaded thumbnails remain in browser tab memory and short-lived local session memory while a comparison runs. Clearing or closing the tab removes local comparison history. External inference and cloud explanation adapters stay disabled by default.

## FAQ

<details>
<summary><b>Does CortexLab predict which thumbnail will get more clicks?</b></summary>

No. Scores are structured pre-test hypotheses designed to spot legibility, crop, focal, and title-alignment trade-offs before you publish. Real performance depends on your audience, topic competition, traffic source, and whether the video delivers on the thumbnail's promise.

</details>

<details>
<summary><b>Why do two thumbnails sometimes return "No clear pick"?</b></summary>

When the two composite scores land fewer than 4 points apart, or when both fall below 30, CortexLab abstains rather than amplifying noise into a confident winner. Those pairs are best tested directly with the same video title.

</details>

<details>
<summary><b>Do my thumbnails leave my device?</b></summary>

No. Image validation, scoring, similarity measurement, and cortical simulation run locally on your machine. CortexLab needs no user account, no API key, and no external cloud inference service.

</details>

<details>
<summary><b>Does the 3D brain affect the thumbnail recommendation?</b></summary>

No. Both the simulated cortical map and the visual similarity descriptor carry zero weight in thumbnail scoring and ranking. They sit beside the quality review as separate exploratory views.

</details>

<details>
<summary><b>What image formats and aspect ratios are accepted?</b></summary>

Single-frame PNG, JPEG, and WebP pairs up to 8 MiB, 16 megapixels, and 8,192 pixels on the longest edge per image. Non-16:9 images are accepted and adjusted by the center-fill crop penalty so you can see the effect of feed framing immediately.

</details>

<details>
<summary><b>What happens without a dedicated GPU or WebGL 2?</b></summary>

Local image encoders run on DirectML-capable GPUs and fall back cleanly to CPU when no compatible GPU provider is present. In the browser, hardware-accelerated WebGL 2 renders the 3D cortical stage; if WebGL is unavailable, the landing page falls back to a static rendering and the studio preserves all numerical measurements and scores.

</details>

---

<p align="center">
  <sub>Built for local design exploration. Synthetic demonstration signals only; no measured-human, subcortical, or diagnostic claims. Third-party model and asset notices are bundled with the application.</sub>
</p>
