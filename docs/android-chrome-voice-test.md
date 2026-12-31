# Android Chrome Web Speech API Test Plan (`te-IN` & `en-IN`)

> **Environment Status:** This workspace ran on Windows desktop without an attached physical Android device or microphone. Code-side capture, live diagnostics, error handling, and multilingual parsing are built into the `/voice-test` route in `frontend`. Follow the steps below to execute the physical Chrome-on-Android verification and record real results.

## 1. Prerequisites

Web Speech API microphone capture requires a **secure context** (`https://` or `localhost` via ADB port forwarding).

### Option A — USB Debugging with ADB Reverse (Recommended for Local Testing)
1. Enable **Developer Options → USB debugging** on the Android phone and connect via USB.
2. Start the Next.js app:
   ```bash
   cd frontend
   npm run dev
   ```
3. Forward port `3000` to the device:
   ```bash
   adb reverse tcp:3000 tcp:3000
   ```
4. Open Chrome on Android and navigate to:
   `http://localhost:3000/voice-test`

### Option B — HTTPS Tunnel (Over Cellular / Wi-Fi)
1. Expose port `3000` using a temporary HTTPS tunnel (e.g., `cloudflared tunnel --url http://localhost:3000` or `ngrok http 3000`).
2. Open the generated `https://.../voice-test` URL in Chrome on Android.

## 2. Test Cases Matrix

Run each phrase **3 times** in both quiet indoor and noisy street/market environments, with Telugu (`te-IN`) and English (`en-IN`) selected on `/voice-test`.

| ID | Locale | Spoken Phrase | Expected Parsed Fruit | Expected Stock | Expected Price | Status | Actual Transcript | Confidence | Notes / Error Code |
|----|--------|---------------|-----------------------|----------------|----------------|--------|-------------------|------------|--------------------|
| TE-01 | `te-IN` | "అరటిపళ్ళు 10 కిలోలు 40 రూపాయలు" | `banana` | `10 kg` | `₹40` | ☐ Pass / ☐ Fail | | | |
| TE-02 | `te-IN` | "మామిడిపళ్ళు 5 కిలో 60 రూపాయలు" | `mango` | `5 kg` | `₹60` | ☐ Pass / ☐ Fail | | | |
| TE-03 | `te-IN` | "దానిమ్మ 3 కిలోలు 110" | `pomegranate` | `3 kg` | `₹110` | ☐ Pass / ☐ Fail | | | |
| TE-04 | `te-IN` | "ఆపిల్ 4 kg 120" (Code-switched) | `apple` | `4 kg` | `₹120` | ☐ Pass / ☐ Fail | | | |
| EN-01 | `en-IN` | "Banana 10 kg, 35 rupees" | `banana` | `10 kg` | `₹35` | ☐ Pass / ☐ Fail | | | |
| EN-02 | `en-IN` | "Mango 8 kilos, 52 rupees" | `mango` | `8 kg` | `₹52` | ☐ Pass / ☐ Fail | | | |
| EN-03 | `en-IN` | "Shimla apple 6 kg at 105" | `apple` | `6 kg` | `₹105` | ☐ Pass / ☐ Fail | | | |
| EN-04 | `en-IN` | "Grapes 4 kg 70" | `grapes` | `4 kg` | `₹70` | ☐ Pass / ☐ Fail | | | |
| EDGE-01 | `te-IN` | Silence (no speech for 6s) | — | — | — | ☐ Pass / ☐ Fail | | | Expect `no-speech` error & graceful retry |
| EDGE-02 | `en-IN` | Deny microphone permission | — | — | — | ☐ Pass / ☐ Fail | | | Expect `not-allowed` error & guidance |
| EDGE-03 | `te-IN` | Offline / Airplane mode | — | — | — | ☐ Pass / ☐ Fail | | | Chrome Android typically emits `network` error |

## 3. Known Android Chrome Quirks to Verify

- **Google Speech Services requirement:** `SpeechRecognition` (`webkitSpeechRecognition`) on Android Chrome relies on Google's cloud speech backend unless offline language packs are installed and supported. Verify `network` error fallback UX.
- **Telugu numerals vs. Arabic numerals:** Check whether Chrome returns `"10"` or Telugu words like `"పది"` / `"ఐదు"` in `te-IN` transcripts (`voiceParser.ts` handles common Telugu number words too).
- **Double `onend` / rapid re-tap:** Confirm rapid mic stop/start does not throw `InvalidStateError`.
- **Ambient street noise:** Evaluate recognition accuracy in noisy outdoor conditions and decide whether to add a push-to-talk hold gesture or Gemini fallback in a later sprint.

## 4. Exporting Results

After completing the test runs on Android Chrome, tap **Copy JSON Log** on `/voice-test` and paste the captured session log into your sprint verification notes.
