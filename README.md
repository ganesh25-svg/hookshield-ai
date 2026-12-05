# HookShield AI — Spot the Hook. Stop the Scam.

Built for **PromptWars x Quad Bengaluru — Fraud Shield: Fighting AI-Powered Scams** (Hack2Skill | Google for Developers | Quad AI).

**Selected Stage:** **02 — The Hook** (*official-sounding impersonation, AI-generated voices and faces, threats, deadlines, and pressure to stay on the line and keep it secret*).

---

## Why HookShield AI?
Scams in India increasingly use **AI deepfake video calls** (fake Police/CBI "Digital Arrest"), **AI voice cloning** (fake emergency calls sounding like a son or daughter), and **urgent WhatsApp/SMS banking threats** targeting elderly parents, first-time smartphone users, and rushed citizens.

HookShield AI works on **any device** (phone, tablet, or desktop browser) and translates complex AI forensics into **calm, plain, non-technical English**—plus **Read Aloud** voice assistance and an **Extra-Large Text** mode for seniors.

---

## Core Architecture & Features

### 1. Elder-First, Panic-Safe Interface
- **Calm Panic-Breaker Banner:** Immediate reassurance (*"Real Police, CBI, and Banks NEVER arrest people on video calls or ask for money"*) with **1-Tap Call 1930 Cyber Helpline** and **Alert Family** WhatsApp button.
- **Any-Device Input Flexibility:** Upload recorded video calls (`.mp4`, `.webm`), video-call screenshots (`.jpg`, `.png`), voice notes/calls (`.wav`, `.mp3`), record live speakerphone audio via microphone, snap another screen via camera, or paste WhatsApp/SMS messages.
- **Accessibility:** One-tap **Read Result Aloud** (`SpeechSynthesis`) and **Extra Large Text** toggle.
- **Dual Clarity:** Plain-English guidance upfront, with expandable **Technical Forensic Telemetry** drawers for investigators and hackathon evaluators.

### 2. Frame-by-Frame Trace-Mark CNN Video Detector
- **Pipeline (`src/lib/ml/videoCnn.ts`, `scripts/train-video-cnn.mjs`, `ml/train_ffpp_dfdc_cnn.py`):**
  - Extracts frames evenly across the video and localizes the face ROI via `YCbCr` chrominance + portrait prior.
  - Builds a **5-channel spatial-temporal tensor** (`24x24x5`) per frame: `[R, G, B, SRM High-Pass Residual, Temporal Frame Difference |F_t - F_(t-1)|]`.
  - Runs a trained 2-layer Conv2D CNN (`Conv2D 5->8 -> ReLU -> MaxPool -> Conv2D 8->12 -> ReLU -> MaxPool -> GlobalAvg+GlobalMax -> Dense 24->1 -> Sigmoid`) modeled on **FaceForensics++** and **DFDC** manipulation signatures.
  - Highlights the exact **Trace-Mark Clues** visually with bounding boxes on a clickable **Frame-by-Frame Filmstrip**:
    1. **Face-Border Blending Halo** (jawline/cheek mask seam)
    2. **Mouth & Lip Temporal Flicker** (frame-to-frame jitter relative to background)
    3. **AI Skin Over-Smoothing & Checkerboard Grid** (Laplacian texture vs. outer background)
    4. **Eye & Lighting Symmetry Mismatch**

### 3. Deepfake Voice Forensics (4 Acoustic Dimensions)
- **Pipeline (`src/lib/ml/audioForensics.ts`):** Uses Web Audio API PCM decoding, iterative Radix-2 Cooley-Tukey FFT, autocorrelation `F0` tracking, and spectral flux to inspect:
  1. **Pitch (`F0` Contour & Micro-Jitter):** Detects unnaturally flat synthetic pitch or abrupt vocoder pitch snaps.
  2. **Rhythm & Breathing:** Detects mechanical cadence uniformity and zero-noise digital silence gaps lacking natural human breath intakes.
  3. **Frequency Pattern:** Detects vocoder high-frequency brick-wall roll-off (`>7.5 kHz`) and metallic mid-band spectral flatness.
  4. **Pronunciation & Articulation:** Measures consonant plosive burst crispness vs. smeared coarticulation transitions.

### 4. Stage 02 "The Hook" Text & Entity Analyzer
- **Pipeline (`src/lib/ml/hookAnalyzer.ts`):** Detects authority impersonation, "Digital Arrest" / legal threats, artificial countdown deadlines, secrecy/isolation pressure, and OTP/UPI/screen-share asks—automatically extracting sender phone numbers, phishing URLs, UPI IDs, and demanded amounts.

### 5. Two-Level Automated Cybercrime Complaint Assistant
- **Evidence Preparation (`src/lib/complaint/complaintAssistant.ts`):** Automatically packages annotated deepfake frame snapshots, caller phone, timestamp, plain-English & forensic AI explanation, suspicious URLs/UPI IDs, transaction status, and an official legal complaint narrative.
- **Level 1 (Immediately Implementable):** One click copies the complaint narrative, downloads a print-ready HTML/PDF Evidence Packet + JSON audit bundle, and opens **cybercrime.gov.in** and **Sanchar Saathi Chakshu**.
- **Level 2 (Interactive Guided Submission):** Pre-fills an interactive portal mirror form with 1-click per-field **Copy** buttons, a 4-step Read-Aloud checklist, and an optional desktop Bookmarklet auto-fill helper (keeping citizen OTP, CAPTCHA, and consent safely in the user's hands).

---

## Local Development

```bash
npm install
npm run train:cnn   # Trains and exports CNN weights to src/lib/ml/cnnWeights.json
npm run dev         # Starts http://localhost:3000
```

## Built-In Realistic Demo Suite (`public/demo/`)
Click any of the 4 one-click demo buttons on the home screen:
1. **Fake Police "Digital Arrest" Video Call** (Deepfake Video + AI Voice Clone + Panic Script)
2. **AI-Cloned Relative Emergency Call** (Cloned Voice + Mouth Flicker + Secrecy Hook)
3. **Fake Bank KYC WhatsApp Threat** (Phishing URL + Urgency Hook)
4. **Real Daughter Checking In** (Authentic control video & human voice verifying zero false positives)
