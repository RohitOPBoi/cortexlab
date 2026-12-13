import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const fontsDir = path.join(frontendRoot, "src", "app", "fonts");
const presetsRoot = path.join(frontendRoot, "public", "presets");

function findBrowserExecutable() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    process.env.CHROME_PATH,
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error("Could not find Chrome or Edge executable to render stimulus PNGs.");
}

function fontFaceCss() {
  const serifUrl = pathToFileURL(
    path.join(fontsDir, "newsreader-latin-wght-normal.woff2"),
  ).href;
  const sansUrl = pathToFileURL(
    path.join(fontsDir, "plus-jakarta-sans-latin-wght-normal.woff2"),
  ).href;
  const monoUrl = pathToFileURL(
    path.join(fontsDir, "jetbrains-mono-latin-wght-normal.woff2"),
  ).href;

  return `
    @font-face {
      font-family: 'EditorialSerif';
      src: url('${serifUrl}') format('woff2');
      font-weight: 200 800;
      font-style: normal;
    }
    @font-face {
      font-family: 'StudioSans';
      src: url('${sansUrl}') format('woff2');
      font-weight: 200 800;
      font-style: normal;
    }
    @font-face {
      font-family: 'DataMono';
      src: url('${monoUrl}') format('woff2');
      font-weight: 200 800;
      font-style: normal;
    }
  `;
}

function wrapHtml(bodyCss, bodyMarkup) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${fontFaceCss()}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px;
    height: 800px;
    overflow: hidden;
    font-family: 'StudioSans', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  ${bodyCss}
</style>
</head>
<body>
${bodyMarkup}
</body>
</html>`;
}

const landingA = wrapHtml(
  `
  body {
    background: radial-gradient(circle at 75% 30%, #1c2229 0%, #0d0f13 62%);
    color: #f3efe7;
    padding: 52px 68px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .nav {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid rgba(243,239,231,0.1);
    padding-bottom: 20px;
  }
  .brand { font-family: 'DataMono', monospace; font-size: 13px; letter-spacing: 0.22em; color: #e2c275; }
  .links { display: flex; gap: 36px; font-size: 14px; color: #a7a39b; }
  .hero {
    display: grid;
    grid-template-columns: 1.05fr 0.95fr;
    gap: 56px;
    align-items: center;
    margin-top: 12px;
  }
  .eyebrow {
    font-family: 'DataMono', monospace;
    font-size: 12px;
    letter-spacing: 0.14em;
    color: #6fd3c8;
    margin-bottom: 18px;
  }
  h1 {
    font-family: 'EditorialSerif', Georgia, serif;
    font-size: 62px;
    line-height: 1.04;
    font-weight: 450;
    letter-spacing: -0.02em;
    margin-bottom: 22px;
  }
  .lead {
    font-size: 18px;
    line-height: 1.55;
    color: #b4b0a8;
    max-width: 470px;
    margin-bottom: 34px;
  }
  .cta {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    background: #e2c275;
    color: #111317;
    font-weight: 650;
    font-size: 15px;
    padding: 15px 28px;
    border-radius: 6px;
  }
  .plate {
    background: linear-gradient(160deg, #1a1e25 0%, #111419 100%);
    border: 1px solid rgba(243,239,231,0.14);
    border-radius: 16px;
    padding: 28px;
    box-shadow: 0 30px 80px rgba(0,0,0,0.55);
  }
  .footer-meta {
    display: flex;
    justify-content: space-between;
    font-family: 'DataMono', monospace;
    font-size: 12px;
    color: #77736c;
    border-top: 1px solid rgba(243,239,231,0.08);
    padding-top: 18px;
  }
  `,
  `
  <header class="nav">
    <div class="brand">VESPER INSTRUMENTS</div>
    <nav class="links">
      <span>Series II</span><span>Architecture</span><span>Sound Bank</span><span>Spec Sheet</span>
    </nav>
  </header>
  <main class="hero">
    <section>
      <div class="eyebrow">SERIES II ANALOG WAVETABLE</div>
      <h1>Tactile synthesis, tuned for studio silence.</h1>
      <p class="lead">Sixty-four hybrid voices inside a fanless milled aluminum chassis. Built for direct knob-per-function mastery without menu fatigue.</p>
      <div class="cta">Reserve Batch 04</div>
    </section>
    <section class="plate">
      <svg viewBox="0 0 460 350" width="100%" height="350">
        <rect x="10" y="10" width="440" height="330" rx="12" fill="#0d1014" stroke="#2c323d" stroke-width="1.5"/>
        <rect x="34" y="34" width="392" height="122" rx="8" fill="#07090c" stroke="#28313d"/>
        <path d="M46 95 C 90 35, 130 155, 175 95 C 220 35, 260 155, 305 95 C 345 45, 380 135, 414 95" fill="none" stroke="#4fd1c5" stroke-width="2.5"/>
        <path d="M46 95 C 100 135, 150 55, 225 95 C 295 135, 355 55, 414 95" fill="none" stroke="#e2c275" stroke-width="1.4" opacity="0.7"/>
        <line x1="46" y1="95" x2="414" y2="95" stroke="#1e252e" stroke-dasharray="4 4"/>
        <text x="48" y="56" fill="#7d8794" font-family="DataMono" font-size="11">OSC 1 + SUB · 440.0 Hz · HARMONIC FOLD 38%</text>
        ${[0, 1, 2, 3].map((i) => {
          const cx = 78 + i * 100;
          return `
            <circle cx="${cx}" cy="222" r="28" fill="#181c23" stroke="#363d4a" stroke-width="2"/>
            <circle cx="${cx}" cy="222" r="20" fill="#111419" stroke="#e2c275" stroke-width="1.5" stroke-dasharray="86 40"/>
            <line x1="${cx}" y1="222" x2="${cx + (i - 1.5) * 8}" y2="204" stroke="#f3efe7" stroke-width="2.5" stroke-linecap="round"/>
            <text x="${cx}" y="270" text-anchor="middle" fill="#8b8881" font-family="DataMono" font-size="10">${["CUTOFF", "RESONANCE", "FOLD", "DRIVE"][i]}</text>
          `;
        }).join("")}
        <rect x="34" y="294" width="392" height="24" rx="4" fill="#151920"/>
        <rect x="42" y="300" width="210" height="12" rx="2" fill="#4fd1c5" opacity="0.85"/>
      </svg>
    </section>
  </main>
  <footer class="footer-meta">
    <span>64-VOICE HYBRID ENGINE</span>
    <span>6061 MILLED ALUMINUM</span>
    <span>ZERO-FAN PASSIVE COOLING</span>
  </footer>
  `,
);

const landingB = wrapHtml(
  `
  body {
    background: #101218;
    color: #f3f4f6;
    display: flex;
    flex-direction: column;
  }
  .promo1 { background: #dc2626; color: #fff; text-align: center; font-size: 13px; font-weight: 700; padding: 8px; letter-spacing: 0.04em; }
  .promo2 { background: #d97706; color: #111; text-align: center; font-size: 12px; font-weight: 700; padding: 6px; }
  .nav { display: flex; justify-content: space-between; align-items: center; padding: 14px 36px; background: #181c24; border-bottom: 1px solid #2b313e; }
  .nav-pills { display: flex; gap: 10px; font-size: 12px; }
  .pill { background: #2563eb; color: #fff; padding: 4px 10px; border-radius: 99px; font-weight: 600; }
  .pill.alt { background: #059669; }
  .main { padding: 24px 36px; display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 24px; position: relative; }
  .tags { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
  .tag { font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: 4px; background: #facc15; color: #111; }
  .tag.red { background: #ef4444; color: #fff; }
  .tag.blue { background: #38bdf8; color: #0b1120; }
  h1 { font-size: 40px; line-height: 1.05; font-weight: 800; margin-bottom: 10px; }
  .sub { font-size: 14px; line-height: 1.4; color: #cbd5e1; margin-bottom: 16px; }
  .ctas { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 18px; }
  .btn { padding: 11px 16px; border-radius: 6px; font-size: 13px; font-weight: 700; }
  .btn.p1 { background: #f59e0b; color: #111; }
  .btn.p2 { background: #3b82f6; color: #fff; }
  .btn.p3 { background: #10b981; color: #052e16; }
  .btn.p4 { border: 1px solid #64748b; color: #e2e8f0; }
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; padding: 0 36px 24px; }
  .card { background: #1a202c; border: 1px solid #334155; border-radius: 8px; padding: 12px; }
  .card h3 { font-size: 13px; color: #fbbf24; margin-bottom: 4px; }
  .card p { font-size: 11px; color: #94a3b8; line-height: 1.35; }
  .toast {
    position: absolute; right: 48px; bottom: 26px; width: 280px;
    background: #fef08a; color: #111; border-radius: 8px; padding: 12px 14px;
    box-shadow: 0 18px 40px rgba(0,0,0,0.6); border: 2px solid #eab308;
    font-size: 12px; font-weight: 700;
  }
  `,
  `
  <div class="promo1">FLASH STUDIO EVENT: SAVE 18% TODAY — OFFER ENDS IN 02:14:09 — USE CODE SYNTH18</div>
  <div class="promo2">FREE HARD TRAVEL CASE + 400 EXPANSION PATCHES + 0% APR FINANCING AVAILABLE</div>
  <header class="nav">
    <div style="font-weight:800; letter-spacing:0.08em;">VESPER INSTRUMENTS</div>
    <div class="nav-pills">
      <span class="pill">NEW V2.4</span>
      <span class="pill alt">IN STOCK</span>
      <span style="padding:4px 8px; color:#cbd5e1;">Synthesizers</span>
      <span style="padding:4px 8px; color:#cbd5e1;">Bundles</span>
      <span style="padding:4px 8px; color:#cbd5e1;">Reviews (1,240)</span>
    </div>
  </header>
  <main class="main">
    <section>
      <div class="tags">
        <span class="tag">#1 STUDIO PICK 2026</span>
        <span class="tag red">ONLY 14 UNITS LEFT</span>
        <span class="tag blue">4.9 ★ VERIFIED</span>
      </div>
      <h1>Tactile 64-Voice Hybrid Wavetable Synthesizer For Modern Producers!</h1>
      <p class="sub">Unlock analog warmth, dual wavetable morphing, 128-step polyphonic sequencing, USB-C audio routing, MPE expression, and zero-latency studio DSP.</p>
      <div class="ctas">
        <span class="btn p1">Buy Now — $1,499</span>
        <span class="btn p2">Compare 4 Models</span>
        <span class="btn p3">Claim Free Patches</span>
        <span class="btn p4">Watch 9-Min Tour</span>
      </div>
      <div style="background:#1e293b; border:1px solid #334155; padding:10px 14px; border-radius:6px; font-size:12px; color:#93c5fd;">
        Limited Bundle: Add Studio Monitor Stands + Balanced TRS Cables for +$89 (Save $110)
      </div>
    </section>
    <section style="background:#161b24; border:1px solid #334155; border-radius:10px; padding:18px;">
      <svg viewBox="0 0 420 260" width="100%" height="260">
        <rect x="8" y="8" width="404" height="244" rx="8" fill="#0b0e14" stroke="#475569"/>
        <path d="M24 90 L70 40 L115 130 L165 35 L215 125 L270 50 L325 120 L395 65" fill="none" stroke="#f97316" stroke-width="2.5"/>
        <circle cx="80" cy="185" r="22" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
        <circle cx="165" cy="185" r="22" fill="#1e293b" stroke="#facc15" stroke-width="2"/>
        <circle cx="250" cy="185" r="22" fill="#1e293b" stroke="#34d399" stroke-width="2"/>
        <circle cx="335" cy="185" r="22" fill="#1e293b" stroke="#f43f5e" stroke-width="2"/>
      </svg>
    </section>
    <div class="toast">
      "Marco from Berlin just reserved Batch 04 · 37 people viewing this page now"
    </div>
  </main>
  <section class="cards">
    <div class="card"><h3>64 Voices + Sub</h3><p>Dual analog filters, fold matrix, 4 LFOs, 16-slot mod bus.</p></div>
    <div class="card"><h3>MPE Ready Keybed</h3><p>Polyphonic aftertouch, velocity curve presets, aluminum trim.</p></div>
    <div class="card"><h3>Free Cloud Librarian</h3><p>Instant preset sync, DAW VST3 bridge, MIDI 2.0 compatible.</p></div>
    <div class="card"><h3>3-Year Express Warranty</h3><p>30-day studio trial, free return label, priority swap unit.</p></div>
  </section>
  `,
);

const portraitA = wrapHtml(
  `
  body {
    background: radial-gradient(circle at 68% 42%, #241b17 0%, #0f0e0d 66%);
    color: #f4efe6;
    display: grid;
    grid-template-columns: 0.92fr 1.08fr;
    padding: 64px 72px;
    align-items: center;
  }
  .meta { font-family: 'DataMono', monospace; font-size: 12px; letter-spacing: 0.2em; color: #d6a468; margin-bottom: 24px; }
  h1 { font-family: 'EditorialSerif', Georgia, serif; font-size: 64px; line-height: 1.03; font-weight: 420; margin-bottom: 26px; }
  p { font-size: 17px; line-height: 1.65; color: #b5afa4; max-width: 390px; margin-bottom: 44px; }
  .credit { font-family: 'DataMono', monospace; font-size: 11px; color: #7a746b; border-top: 1px solid rgba(244,239,230,0.12); padding-top: 16px; max-width: 340px; line-height: 1.6; }
  .frame { display: flex; justify-content: center; align-items: center; }
  `,
  `
  <section>
    <div class="meta">SOLSTICE · MONOGRAPH 14</div>
    <h1>Listening in the darkroom.</h1>
    <p>An intimate visual essay on acoustic architecture, rim-lit portraiture, and the stillness between studio takes.</p>
    <div class="credit">
      PORTRAIT SERIES IV · ARCHIVAL EDITION<br/>
      PHOTOGRAPH &amp; DIRECTION · CLAIRE VANCE
    </div>
  </section>
  <section class="frame">
    <svg viewBox="0 0 540 650" width="520" height="640">
      <defs>
        <radialGradient id="haloA" cx="64%" cy="34%" r="54%">
          <stop offset="0%" stop-color="#f2b279" stop-opacity="0.38"/>
          <stop offset="50%" stop-color="#8b4d2b" stop-opacity="0.14"/>
          <stop offset="100%" stop-color="#0f0e0d" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="rimA" x1="20%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stop-color="#ffe1bc"/>
          <stop offset="45%" stop-color="#e39b5c"/>
          <stop offset="100%" stop-color="#4a2c1b"/>
        </linearGradient>
        <linearGradient id="faceTone" x1="15%" y1="15%" x2="90%" y2="85%">
          <stop offset="0%" stop-color="#221b18"/>
          <stop offset="72%" stop-color="#342620"/>
          <stop offset="100%" stop-color="#5c3d2d"/>
        </linearGradient>
        <linearGradient id="coatTone" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#191615"/>
          <stop offset="100%" stop-color="#0d0c0c"/>
        </linearGradient>
      </defs>
      <rect x="20" y="10" width="500" height="630" rx="14" fill="#141211" stroke="rgba(244,239,230,0.12)"/>
      <circle cx="325" cy="240" r="225" fill="url(#haloA)"/>
      <!-- Soft studio key-light arc -->
      <path d="M90 640 C 98 515, 162 464, 240 434 L 244 378 C 202 356, 178 308, 180 246 C 182 162, 242 114, 316 118 C 362 120, 392 146, 398 186 C 402 204, 398 214, 404 226 L 419 257 C 422 263, 417 268, 408 269 L 403 272 C 406 279, 406 285, 399 289 C 403 295, 401 302, 394 306 L 392 325 C 390 347, 372 362, 344 366 L 342 426 C 414 456, 456 516, 470 640 Z" fill="url(#faceTone)"/>
      <!-- Swept editorial hair silhouette -->
      <path d="M180 258 C 172 168, 224 102, 308 104 C 354 105, 386 128, 396 164 C 370 144, 336 144, 304 166 C 278 184, 266 218, 262 256 C 254 248, 240 246, 232 258 C 224 272, 230 296, 244 304 C 242 326, 244 344, 248 362 C 204 344, 184 308, 180 258 Z" fill="#171312"/>
      <!-- High-collar turtleneck silhouette -->
      <path d="M90 640 C 102 512, 166 462, 244 432 L 244 402 C 276 416, 314 416, 344 402 L 344 426 C 414 456, 456 516, 470 640 Z" fill="url(#coatTone)"/>
      <!-- Subtle facial planes & rim highlight -->
      <path d="M350 218 C 366 214, 378 218, 382 224" fill="none" stroke="#c98856" stroke-width="2.5" stroke-linecap="round" opacity="0.65"/>
      <ellipse cx="366" cy="233" rx="6" ry="3.2" fill="#e8be98" opacity="0.55"/>
      <path d="M316 118 C 362 120, 392 146, 398 186 C 402 204, 398 214, 404 226 L 419 257 C 422 263, 417 268, 408 269 L 403 272 C 406 279, 406 285, 399 289 C 403 295, 401 302, 394 306 L 392 325 C 390 347, 372 362, 344 366 L 342 426 C 414 456, 456 516, 470 640" fill="none" stroke="url(#rimA)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  </section>
  `,
);

const portraitB = wrapHtml(
  `
  body {
    background: repeating-linear-gradient(
      -45deg,
      #1b1b1f,
      #1b1b1f 14px,
      #27272e 14px,
      #27272e 28px
    );
    color: #fff;
    position: relative;
    padding: 28px 36px;
  }
  .masthead {
    font-size: 98px;
    font-weight: 900;
    letter-spacing: -0.04em;
    color: #facc15;
    line-height: 0.9;
    position: relative;
    z-index: 4;
    text-shadow: 0 4px 18px rgba(0,0,0,0.85);
  }
  .burst {
    position: absolute;
    top: 24px;
    right: 34px;
    background: #ef4444;
    color: #fff;
    font-weight: 800;
    font-size: 16px;
    padding: 16px 20px;
    border-radius: 99px;
    border: 3px solid #fef08a;
    z-index: 5;
  }
  .overlay-headline {
    position: absolute;
    left: 44px;
    top: 255px;
    width: 780px;
    font-size: 56px;
    font-weight: 900;
    line-height: 1.02;
    color: #ffffff;
    background: rgba(12, 12, 16, 0.72);
    padding: 14px 20px;
    border-left: 8px solid #ef4444;
    z-index: 4;
  }
  .stickers {
    position: absolute;
    left: 44px;
    bottom: 34px;
    display: flex;
    gap: 14px;
    z-index: 5;
  }
  .sticker {
    background: #38bdf8;
    color: #090d16;
    font-weight: 800;
    font-size: 18px;
    padding: 12px 18px;
    border-radius: 8px;
  }
  .sticker.pink { background: #f43f5e; color: #fff; }
  .sticker.gold { background: #facc15; color: #111; }
  `,
  `
  <div class="masthead">SOLSTICE</div>
  <div class="burst">DOUBLE ISSUE · $9.99</div>
  <svg viewBox="0 0 700 720" width="680" height="720" style="position:absolute; right:40px; top:70px; z-index:2; opacity:0.92;">
    <rect x="0" y="0" width="700" height="720" fill="rgba(255,255,255,0.05)"/>
    <path d="M90 720 C 102 560, 180 498, 276 462 L 280 392 C 228 364, 198 304, 200 226 C 202 122, 278 60, 370 66 C 428 68, 466 100, 474 150 C 478 172, 474 186, 482 200 L 500 240 C 504 248, 498 254, 486 255 L 480 258 C 484 268, 484 276, 476 280 C 480 288, 478 296, 470 302 L 466 326 C 464 354, 442 372, 406 378 L 404 452 C 494 490, 546 566, 564 720 Z" fill="#3b3c46" stroke="#71717a" stroke-width="2.5"/>
    <ellipse cx="434" cy="210" rx="8" ry="4" fill="#d4d4d8"/>
  </svg>
  <div class="overlay-headline">
    LISTENING IN THE DARKROOM: 24 SECRETS OF SOUND!
  </div>
  <div class="stickers">
    <div class="sticker gold">FREE FLEXI DISC INSIDE</div>
    <div class="sticker pink">NEW GEAR AWARDS 2026</div>
    <div class="sticker">EXCLUSIVE INTERVIEW</div>
  </div>
  `,
);

const infographicA = wrapHtml(
  `
  body {
    background: #f4f1ea;
    color: #16181c;
    padding: 54px 68px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .kicker { font-family: 'DataMono', monospace; font-size: 12px; letter-spacing: 0.16em; color: #147d73; margin-bottom: 10px; }
  h1 { font-family: 'EditorialSerif', Georgia, serif; font-size: 40px; line-height: 1.12; font-weight: 500; max-width: 880px; margin-bottom: 8px; }
  .sub { font-size: 16px; color: #5b5953; }
  .chart { margin: 22px 0; display: flex; flex-direction: column; gap: 22px; }
  .row { display: grid; grid-template-columns: 84px 1fr 120px; align-items: center; gap: 22px; }
  .year { font-family: 'DataMono', monospace; font-size: 18px; font-weight: 700; color: #16181c; }
  .track { height: 42px; background: #e3dfd5; border-radius: 6px; position: relative; overflow: hidden; display: flex; }
  .fill { height: 100%; background: #147d73; display: flex; align-items: center; padding-left: 14px; color: #f4f1ea; font-family: 'DataMono', monospace; font-size: 14px; font-weight: 700; }
  .rest { height: 100%; display: flex; align-items: center; padding-left: 12px; color: #6c6960; font-family: 'DataMono', monospace; font-size: 13px; }
  .delta { font-family: 'DataMono', monospace; font-size: 14px; color: #147d73; font-weight: 600; text-align: right; }
  .insight {
    border-left: 3px solid #147d73;
    padding: 12px 18px;
    background: rgba(20,125,115,0.08);
    font-size: 15px;
    line-height: 1.5;
    color: #1e2423;
  }
  .foot { display: flex; justify-content: space-between; font-family: 'DataMono', monospace; font-size: 11px; color: #757268; border-top: 1px solid #dbd6ca; padding-top: 14px; }
  `,
  `
  <header>
    <div class="kicker">2026 GRID DISPATCH BRIEFING · EVENING PEAK MIX (17:00–21:00)</div>
    <h1>Battery storage and firm renewables more than doubled evening peak coverage in four years.</h1>
    <p class="sub">Share of regional evening demand served by Clean Firm + Storage (teal) versus Legacy Thermal (stone).</p>
  </header>
  <section class="chart">
    ${[
      { year: "2022", pct: 19.4, diff: "Baseline" },
      { year: "2023", pct: 25.1, diff: "+5.7 pts" },
      { year: "2024", pct: 31.8, diff: "+6.7 pts" },
      { year: "2025", pct: 38.6, diff: "+6.8 pts" },
      { year: "2026", pct: 44.8, diff: "+6.2 pts" },
    ]
      .map(
        (r) => `
      <div class="row">
        <div class="year">${r.year}</div>
        <div class="track">
          <div class="fill" style="width:${r.pct}%;">${r.pct.toFixed(1)}%</div>
          <div class="rest">${(100 - r.pct).toFixed(1)}% thermal</div>
        </div>
        <div class="delta">${r.diff}</div>
      </div>`,
      )
      .join("")}
  </section>
  <div class="insight">
    <strong>Key inflection:</strong> Four-hour utility lithium-iron-phosphate dispatches reduced peak gas ramping by 25.4 percentage points between 2022 and 2026.
  </div>
  <footer class="foot">
    <span>UNIT: % OF REGIONAL MWh DELIVERED DURING 17:00–21:00</span>
    <span>DIRECT-LABELED SYNTHESIS VIEW</span>
  </footer>
  `,
);

const infographicB = wrapHtml(
  `
  body {
    background: #ffffff;
    color: #111827;
    padding: 20px 26px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #111827; padding-bottom: 8px; }
  .badges { display: flex; gap: 6px; }
  .b { font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 4px; color: #fff; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 14px; flex: 1; }
  .panel { border: 2px solid #cbd5e1; padding: 12px; background: #f8fafc; display: flex; flex-direction: column; justify-content: space-between; }
  .panel h2 { font-size: 14px; font-weight: 800; color: #0f172a; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border: 1px solid #94a3b8; padding: 5px 6px; text-align: left; }
  th { background: #e2e8f0; }
  `,
  `
  <header class="top">
    <div>
      <div style="font-size:20px; font-weight:900;">2026 GRID DISPATCH DASHBOARD — ALL SECTORS &amp; PEAK ZONES</div>
      <div style="font-size:12px; color:#475569;">Multi-panel telemetry: Hourly mix, regional reserve alerts, thermal split &amp; ramp variance</div>
    </div>
    <div class="badges">
      <span class="b" style="background:#dc2626;">PEAK ALERT</span>
      <span class="b" style="background:#d97706;">RAMP +14%</span>
      <span class="b" style="background:#2563eb;">7 REGIONS</span>
      <span class="b" style="background:#7c3aed;">LIVE SYNC</span>
    </div>
  </header>
  <section class="grid">
    <div class="panel">
      <h2>1. Stacked Rainbow Generation Mix (2022–2026)</h2>
      <svg viewBox="0 0 500 220" width="100%" height="220">
        ${[0, 1, 2, 3, 4].map((y) => `<line x1="40" y1="${30 + y * 36}" x2="480" y2="${30 + y * 36}" stroke="#64748b" stroke-width="1"/>`).join("")}
        ${[0, 1, 2, 3, 4]
          .map((i) => {
            const x = 68 + i * 82;
            return `
            <rect x="${x}" y="128" width="44" height="46" fill="#ef4444"/>
            <rect x="${x}" y="96" width="44" height="32" fill="#f59e0b"/>
            <rect x="${x}" y="70" width="44" height="26" fill="#10b981"/>
            <rect x="${x}" y="48" width="44" height="22" fill="#3b82f6"/>
            <rect x="${x}" y="34" width="44" height="14" fill="#a855f7"/>
            <text x="${x + 12}" y="196" font-size="11" transform="rotate(-35 ${x + 12} 196)">YR-${2022 + i}</text>
          `;
          })
          .join("")}
      </svg>
      <div style="font-size:10px; color:#334155;">Legend: Red=Gas · Orange=Coal · Green=Solar · Blue=Storage · Purple=Hydro</div>
    </div>
    <div class="panel">
      <h2>2. 2026 Capacity Share Breakdown (7 Categories)</h2>
      <svg viewBox="0 0 460 220" width="100%" height="220">
        <circle cx="135" cy="110" r="82" fill="#3b82f6"/>
        <path d="M135 110 L135 28 A82 82 0 0 1 210 75 Z" fill="#ef4444"/>
        <path d="M135 110 L210 75 A82 82 0 0 1 200 162 Z" fill="#f59e0b"/>
        <path d="M135 110 L200 162 A82 82 0 0 1 110 188 Z" fill="#10b981"/>
        <path d="M135 110 L110 188 A82 82 0 0 1 60 142 Z" fill="#a855f7"/>
        <circle cx="135" cy="110" r="34" fill="#f8fafc"/>
        <rect x="255" y="24" width="190" height="172" fill="#fff" stroke="#94a3b8"/>
        ${[
          ["Gas Combined", "#ef4444", "28.4%"],
          ["Peak Peaker", "#f59e0b", "14.1%"],
          ["Utility Solar", "#10b981", "18.2%"],
          ["LFP Storage", "#3b82f6", "26.6%"],
          ["Hydro Firm", "#a855f7", "12.7%"],
        ]
          .map(
            ([label, color, val], idx) => `
          <rect x="268" y="${38 + idx * 30}" width="12" height="12" fill="${color}"/>
          <text x="288" y="${48 + idx * 30}" font-size="11" fill="#0f172a">${label}: ${val}</text>
        `,
          )
          .join("")}
      </svg>
    </div>
    <div class="panel">
      <h2>3. Dual-Axis Ramp Volatility &amp; Thermal Index</h2>
      <svg viewBox="0 0 500 220" width="100%" height="220">
        ${[0, 1, 2, 3, 4].map((y) => `<line x1="35" y1="${25 + y * 40}" x2="475" y2="${25 + y * 40}" stroke="#94a3b8" stroke-dasharray="3 3"/>`).join("")}
        <polyline points="40,160 110,85 180,140 250,60 320,125 390,45 460,92" fill="none" stroke="#dc2626" stroke-width="3"/>
        <polyline points="40,65 110,120 180,75 250,150 320,88 390,142 460,55" fill="none" stroke="#2563eb" stroke-width="3"/>
        <rect x="170" y="32" width="135" height="24" fill="#fef08a" stroke="#ca8a04"/>
        <text x="178" y="48" font-size="11" font-weight="700">PEAK VARIANCE +19%</text>
      </svg>
    </div>
    <div class="panel">
      <h2>4. Zone-by-Zone Peak Telemetry Matrix</h2>
      <table>
        <thead><tr><th>Zone</th><th>2022</th><th>2024</th><th>2026</th><th>Status</th></tr></thead>
        <tbody>
          <tr><td>North-A</td><td>18.1%</td><td>30.2%</td><td>42.5%</td><td style="background:#fee2e2;color:#991b1b;font-weight:700;">CHECK</td></tr>
          <tr><td>Coastal-B</td><td>21.4%</td><td>34.8%</td><td>47.1%</td><td style="background:#fef3c7;color:#92400e;font-weight:700;">WATCH</td></tr>
          <tr><td>Central-C</td><td>17.9%</td><td>29.5%</td><td>43.0%</td><td style="background:#fee2e2;color:#991b1b;font-weight:700;">ALERT</td></tr>
          <tr><td>Basin-D</td><td>20.2%</td><td>32.7%</td><td>46.6%</td><td style="background:#dcfce7;color:#166534;font-weight:700;">NOMINAL</td></tr>
        </tbody>
      </table>
    </div>
  </section>
  `,
);

const interfaceA = wrapHtml(
  `
  body {
    background: #0d1015;
    color: #eef1f5;
    padding: 36px 48px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }
  .bar {
    display: flex; justify-content: space-between; align-items: center;
    background: #141922; border: 1px solid rgba(255,255,255,0.08);
    border-radius: 10px; padding: 14px 22px;
  }
  .meta { font-family: 'DataMono', monospace; font-size: 12px; color: #8c96a6; display: flex; gap: 22px; }
  .commit { background: #4fd1c5; color: #081214; font-weight: 700; font-size: 14px; padding: 10px 20px; border-radius: 7px; }
  .strips { display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px; flex: 1; }
  .strip {
    background: #131720; border: 1px solid rgba(255,255,255,0.09);
    border-radius: 12px; padding: 24px; display: flex; flex-direction: column; justify-content: space-between;
  }
  .strip-head { display: flex; justify-content: space-between; align-items: center; }
  .strip-title { font-size: 17px; font-weight: 600; }
  .state { font-family: 'DataMono', monospace; font-size: 11px; color: #4fd1c5; background: rgba(79,209,197,0.12); padding: 4px 10px; border-radius: 99px; }
  .fader-wrap { display: flex; align-items: center; gap: 28px; height: 290px; margin: 16px 0; }
  .track { width: 10px; height: 100%; background: #090b0f; border-radius: 99px; position: relative; margin-left: 16px; }
  .thumb { position: absolute; left: -12px; width: 34px; height: 18px; border-radius: 4px; background: #e2e8f0; border: 2px solid #4fd1c5; }
  .meter { width: 12px; height: 100%; background: #090b0f; border-radius: 4px; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; }
  .meter-fill { background: linear-gradient(to top, #2c9a90, #4fd1c5); width: 100%; }
  .params { display: flex; flex-direction: column; gap: 12px; flex: 1; }
  .param { background: #1a202c; border-radius: 8px; padding: 12px 14px; display: flex; justify-content: space-between; font-size: 13px; }
  .param span:last-child { font-family: 'DataMono', monospace; color: #cbd5e1; }
  .readout { font-family: 'DataMono', monospace; font-size: 13px; color: #9aa5b5; border-top: 1px solid rgba(255,255,255,0.07); padding-top: 14px; display: flex; justify-content: space-between; }
  `,
  `
  <header class="bar">
    <div style="display:flex; align-items:center; gap:16px;">
      <span style="font-weight:700; font-size:16px;">PulseDSP Console</span>
      <span style="font-family:'DataMono',monospace; font-size:12px; color:#6fd3c8;">Session: Mastering_04</span>
    </div>
    <div class="meta">
      <span>48 kHz / 32-bit Float</span>
      <span>Headroom −1.4 dBFS</span>
      <span>Latency 2.1 ms</span>
    </div>
    <div class="commit">Commit Mix</div>
  </header>
  <main class="strips">
    ${[
      { name: "01 Vocal Bus", top: "32%", meter: "74%", gain: "+1.8 dB", comp: "2.4 : 1", eq: "+1.2 dB @ 4k" },
      { name: "02 Drum Parallel", top: "48%", meter: "62%", gain: "−2.1 dB", comp: "4.0 : 1", eq: "+2.0 dB @ 80Hz" },
      { name: "03 Master Analog", top: "24%", meter: "81%", gain: "+0.5 dB", comp: "1.5 : 1", eq: "Linear Phase" },
    ]
      .map(
        (s) => `
      <section class="strip">
        <div class="strip-head">
          <div class="strip-title">${s.name}</div>
          <div class="state">ACTIVE</div>
        </div>
        <div class="fader-wrap">
          <div class="track"><div class="thumb" style="top:${s.top};"></div></div>
          <div class="meter"><div class="meter-fill" style="height:${s.meter};"></div></div>
          <div class="params">
            <div class="param"><span>Trim</span><span>${s.gain}</span></div>
            <div class="param"><span>Ratio</span><span>${s.comp}</span></div>
            <div class="param"><span>Contour</span><span>${s.eq}</span></div>
          </div>
        </div>
        <div class="readout">
          <span>PEAK −1.4 dBFS</span>
          <span>PHASE COHERENT</span>
        </div>
      </section>`,
      )
      .join("")}
  </main>
  `,
);

const interfaceB = wrapHtml(
  `
  body {
    background: #0f1118;
    color: #f8fafc;
    display: flex;
    flex-direction: column;
    position: relative;
  }
  .warn { padding: 7px 16px; font-size: 12px; font-weight: 700; display: flex; justify-content: space-between; }
  .w1 { background: #dc2626; color: #fff; }
  .w2 { background: #f59e0b; color: #111; }
  .w3 { background: #2563eb; color: #fff; }
  .toolbar { background: #1a1f2c; padding: 10px 18px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #334155; }
  .btns { display: flex; gap: 8px; }
  .btn { padding: 7px 12px; border-radius: 5px; font-size: 12px; font-weight: 700; }
  .strips { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 14px 18px; flex: 1; }
  .strip { background: #181c28; border: 1px solid #3b4459; border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; }
  .chip { font-size: 10px; font-weight: 700; padding: 3px 6px; border-radius: 4px; }
  .row { background: #111520; border: 1px solid #2b3448; padding: 7px 10px; border-radius: 5px; display: flex; justify-content: space-between; font-size: 11px; }
  .modal {
    position: absolute; left: 50%; top: 52%; transform: translate(-50%, -50%);
    width: 470px; background: #1e293b; border: 2px solid #f59e0b; border-radius: 12px;
    padding: 20px; box-shadow: 0 28px 80px rgba(0,0,0,0.85);
  }
  `,
  `
  <div class="warn w1"><span>CRITICAL: CLOCK SYNC DRIFT (+4.2ms) ON AUX 2</span><span>FIX NOW</span></div>
  <div class="warn w2"><span>CLOUD AUTOSAVE PAUSED — STORAGE AT 94% CAPACITY</span><span>UPGRADE PLAN</span></div>
  <div class="warn w3"><span>NEW MASTERING EXPANSION PACK V5 AVAILABLE — 30% OFF</span><span>INSTALL</span></div>
  <header class="toolbar">
    <div style="font-weight:800; font-size:15px;">PulseDSP Console PRO <span style="background:#ef4444; padding:2px 6px; border-radius:4px; font-size:10px; margin-left:6px;">3 ALERTS</span></div>
    <div class="btns">
      <span class="btn" style="background:#10b981; color:#052e16;">Commit Mix</span>
      <span class="btn" style="background:#f59e0b; color:#111;">Auto-Master</span>
      <span class="btn" style="background:#3b82f6; color:#fff;">Export All</span>
      <span class="btn" style="background:#dc2626; color:#fff;">Reset Bus</span>
    </div>
  </header>
  <main class="strips">
    ${[1, 2, 3]
      .map(
        (n) => `
      <section class="strip">
        <div style="display:flex; justify-content:space-between; font-weight:700; font-size:14px;">
          <span>Channel ${n} Strip</span><span style="color:#facc15;">CLIP WARN</span>
        </div>
        <div class="chips">
          <span class="chip" style="background:#dc2626;">PEAK!</span>
          <span class="chip" style="background:#2563eb;">MUTE OFF</span>
          <span class="chip" style="background:#059669;">SOLO</span>
          <span class="chip" style="background:#d97706;color:#111;">SYNC</span>
          <span class="chip" style="background:#7c3aed;">FX ON</span>
          <span class="chip" style="background:#475569;">BUS A+B</span>
        </div>
        <div class="row"><span>Input Gain</span><span>+3.4 dB</span></div>
        <div class="row"><span>Threshold</span><span>−14.0 dB</span></div>
        <div class="row"><span>Ratio</span><span>6.0 : 1</span></div>
        <div class="row"><span>Attack</span><span>0.8 ms</span></div>
        <div class="row"><span>Release</span><span>110 ms</span></div>
        <div class="row"><span>Saturation</span><span>42%</span></div>
        <div class="row"><span>Stereo Width</span><span>118%</span></div>
      </section>`,
      )
      .join("")}
  </main>
  <aside class="modal">
    <div style="font-size:11px; font-weight:800; color:#fbbf24; margin-bottom:6px;">LIMITED STUDIO OFFER</div>
    <div style="font-size:18px; font-weight:800; margin-bottom:8px;">Unlock AI Stem Mastering &amp; 200 Cloud Presets</div>
    <p style="font-size:13px; color:#cbd5e1; line-height:1.45; margin-bottom:14px;">Your trial expires in 4 hours. Upgrade now to avoid losing active rack presets across channel strips.</p>
    <div style="display:flex; gap:10px;">
      <span class="btn" style="background:#f59e0b; color:#111; flex:1; text-align:center;">Upgrade Pro — $19/mo</span>
      <span class="btn" style="background:#334155; color:#fff;">Remind Later</span>
    </div>
  </aside>
  `,
);

const items = [
  ["landing", "a", landingA],
  ["landing", "b", landingB],
  ["portrait", "a", portraitA],
  ["portrait", "b", portraitB],
  ["infographic", "a", infographicA],
  ["infographic", "b", infographicB],
  ["interface", "a", interfaceA],
  ["interface", "b", interfaceB],
];

const browser = findBrowserExecutable();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "cortex-stimuli-"));

try {
  for (const [preset, variant, html] of items) {
    const outDir = path.join(presetsRoot, preset);
    fs.mkdirSync(outDir, { recursive: true });
    const htmlPath = path.join(tempDir, `${preset}-${variant}.html`);
    const outPng = path.join(outDir, `${variant}.png`);
    fs.writeFileSync(htmlPath, html, "utf8");

    execFileSync(
      browser,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--window-size=1200,800",
        `--screenshot=${outPng}`,
        pathToFileURL(htmlPath).href,
      ],
      { stdio: "ignore" },
    );
    const stat = fs.statSync(outPng);
    console.log(`Generated ${preset}/${variant}.png (${stat.size} bytes)`);
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
