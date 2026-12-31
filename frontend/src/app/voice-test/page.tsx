'use client';

import Link from 'next/link';
import {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCopy,
  Mic,
  MicOff,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import {parseVoiceCommand, type ParsedVoiceCommand} from '@/lib/voiceParser';

type SpeechLocale = 'te-IN' | 'en-IN';

interface SpeechAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechAlternativeLike;
}

interface SpeechEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechResultLike>;
}

interface SpeechErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: SpeechEventLike) => void) | null;
  onerror: ((e: SpeechErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface CaptureLogEntry {
  id: string;
  timestamp: string;
  locale: SpeechLocale;
  event: 'result' | 'error';
  transcript?: string;
  confidence?: number | null;
  errorCode?: string;
  parsed?: ParsedVoiceCommand | null;
}

const SAMPLE_PROMPTS: Record<SpeechLocale, string[]> = {
  'te-IN': [
    'అరటిపళ్ళు 10 కిలోలు 40 రూపాయలు',
    'మామిడిపళ్ళు 5 కిలో 60 రూపాయలు',
    'దానిమ్మ 3 కిలోలు 110',
  ],
  'en-IN': [
    'Banana 10 kg, 35 rupees',
    'Mango 8 kilos, 52 rupees',
    'Shimla apple 6 kg at 105',
  ],
};

export default function VoiceTestPage() {
  const [locale, setLocale] = useState<SpeechLocale>('te-IN');
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [statusMessage, setStatusMessage] = useState('Ready. Tap the mic and speak a fruit, kg, and price.');
  const [logs, setLogs] = useState<CaptureLogEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const [envInfo, setEnvInfo] = useState({
    apiAvailable: false,
    apiName: 'checking…',
    isSecureContext: false,
    userAgent: '',
  });
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const hasStandard = Boolean(win.SpeechRecognition);
    const hasWebkit = Boolean(win.webkitSpeechRecognition);
    setEnvInfo({
      apiAvailable: hasStandard || hasWebkit,
      apiName: hasStandard
        ? 'SpeechRecognition'
        : hasWebkit
          ? 'webkitSpeechRecognition'
          : 'Not available in this browser',
      isSecureContext: window.isSecureContext,
      userAgent: navigator.userAgent,
    });
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleMic = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setStatusMessage(
        'Web Speech API is unavailable here. Open this page in Chrome on Android over HTTPS or adb reverse localhost.',
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = locale;
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      rec.onstart = () => {
        setListening(true);
        setInterimText('');
        setStatusMessage(`Listening in ${locale}… speak clearly near the microphone.`);
      };

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const alt = result?.[0];
          if (!alt) continue;

          if (result.isFinal) {
            const transcript = alt.transcript.trim();
            const parsed = parseVoiceCommand(transcript);
            const entry: CaptureLogEntry = {
              id: `${Date.now()}-${i}`,
              timestamp: new Date().toISOString(),
              locale,
              event: 'result',
              transcript,
              confidence: typeof alt.confidence === 'number' ? Number(alt.confidence.toFixed(3)) : null,
              parsed,
            };
            setLogs((prev) => [entry, ...prev]);
            setInterimText('');
            setStatusMessage(`Captured (${locale}): "${transcript}"`);
          } else {
            interim += alt.transcript;
          }
        }
        if (interim) {
          setInterimText(interim);
        }
      };

      rec.onerror = (event) => {
        setListening(false);
        setInterimText('');
        const entry: CaptureLogEntry = {
          id: `${Date.now()}-err`,
          timestamp: new Date().toISOString(),
          locale,
          event: 'error',
          errorCode: event.error,
        };
        setLogs((prev) => [entry, ...prev]);
        setStatusMessage(`Speech error: "${event.error}". Check mic permission or network.`);
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (err) {
      setListening(false);
      setStatusMessage(
        err instanceof Error ? err.message : 'Unable to start speech recognition.',
      );
    }
  };

  const handleCopyJson = async () => {
    const payload = JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        environment: envInfo,
        results: logs,
      },
      null,
      2,
    );
    await navigator.clipboard.writeText(payload);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main className="min-h-screen bg-surface-ground px-4 py-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="min-h-10 px-3 rounded-xl bg-surface-card border border-outline-subtle text-sm font-semibold text-on-surface inline-flex items-center gap-1.5 hover:bg-surface-subtle"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </Link>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-fresh-leaf-green-container text-primary">
            Android Chrome Diagnostic
          </span>
        </header>

        <section className="bg-surface-card border border-outline-subtle rounded-2xl p-5 shadow-sm space-y-4">
          <div>
            <h1 className="font-headline text-2xl font-extrabold text-on-surface">
              Web Speech API Voice Test
            </h1>
            <p className="text-sm text-on-surface-muted mt-1">
              Verify live microphone capture and fruit/price parsing for Telugu (<code>te-IN</code>) and English (<code>en-IN</code>) inside Chrome on Android.
            </p>
          </div>

          {/* Environment Capability Banner */}
          <div className="grid sm:grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-outline-subtle bg-surface-ground p-3 flex items-center gap-2">
              {envInfo.apiAvailable ? (
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              ) : (
                <TriangleAlert className="w-4 h-4 text-flash-deal-coral shrink-0" />
              )}
              <span>
                API: <strong>{envInfo.apiName}</strong>
              </span>
            </div>
            <div className="rounded-xl border border-outline-subtle bg-surface-ground p-3 flex items-center gap-2">
              {envInfo.isSecureContext ? (
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              ) : (
                <TriangleAlert className="w-4 h-4 text-flash-deal-coral shrink-0" />
              )}
              <span>
                Secure Context: <strong>{envInfo.isSecureContext ? 'Yes' : 'No (use HTTPS / adb reverse)'}</strong>
              </span>
            </div>
          </div>

          {/* Locale Switch */}
          <div className="grid grid-cols-2 gap-2 bg-surface-subtle p-1 rounded-full">
            {(['te-IN', 'en-IN'] as SpeechLocale[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLocale(code)}
                className={`min-h-11 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                  locale === code
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {code === 'te-IN' ? 'తెలుగు (te-IN)' : 'English (en-IN)'}
              </button>
            ))}
          </div>

          {/* Mic Capture Control */}
          <div className="flex flex-col items-center gap-3 py-3">
            <button
              type="button"
              onClick={toggleMic}
              aria-pressed={listening}
              aria-label={listening ? 'Stop microphone capture' : 'Start microphone capture'}
              className={`w-24 h-24 rounded-full text-on-primary shadow-lg flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                listening
                  ? 'bg-flash-deal-coral ring-8 ring-flash-deal-coral-container'
                  : 'bg-primary ring-8 ring-fresh-leaf-green-container hover:bg-fresh-leaf-green'
              }`}
            >
              {listening ? <MicOff className="w-10 h-10" /> : <Mic className="w-10 h-10" />}
            </button>
            <p role="status" className="text-sm font-medium text-on-surface text-center">
              {statusMessage}
            </p>
            {interimText && (
              <p className="text-xs italic text-on-surface-muted bg-surface-subtle px-3 py-1.5 rounded-lg">
                Interim: {interimText}
              </p>
            )}
          </div>

          {/* Sample Phrases */}
          <div className="rounded-xl bg-fresh-leaf-green-tint border border-fresh-leaf-green-container p-3 space-y-1.5">
            <p className="text-xs font-bold text-primary">
              Try saying ({locale}):
            </p>
            <ul className="text-xs text-on-surface space-y-1">
              {SAMPLE_PROMPTS[locale].map((phrase) => (
                <li key={phrase}>• “{phrase}”</li>
              ))}
            </ul>
          </div>
        </section>

        {/* Capture Log */}
        <section className="bg-surface-card border border-outline-subtle rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-base font-bold text-on-surface">
              Capture Log ({logs.length})
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyJson}
                disabled={logs.length === 0}
                className="min-h-9 px-3 rounded-lg bg-surface-subtle text-xs font-semibold text-on-surface inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>{copied ? 'Copied' : 'Copy JSON Log'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLogs([])}
                disabled={logs.length === 0}
                className="min-h-9 px-2.5 rounded-lg bg-surface-subtle text-xs font-semibold text-on-surface-muted disabled:opacity-40 cursor-pointer"
                aria-label="Clear capture log"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {logs.length === 0 ? (
            <p className="text-xs text-on-surface-muted">
              No capture events yet. Run a microphone test above to inspect transcript, confidence, parsed stock/price, or error codes.
            </p>
          ) : (
            <div className="space-y-2">
              {logs.map((entry) => (
                <article
                  key={entry.id}
                  className={`rounded-xl border p-3 text-xs space-y-1 ${
                    entry.event === 'error'
                      ? 'bg-crisp-red-container/50 border-crisp-red/30'
                      : 'bg-surface-ground border-outline-subtle'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>
                      {entry.locale} · {entry.event.toUpperCase()}
                    </span>
                    <span className="text-on-surface-muted tabular-nums">
                      {entry.confidence != null ? `conf ${entry.confidence}` : entry.errorCode ?? ''}
                    </span>
                  </div>
                  {entry.transcript && (
                    <p className="text-sm font-semibold text-on-surface">
                      “{entry.transcript}”
                    </p>
                  )}
                  {entry.parsed ? (
                    <p className="text-primary font-medium">
                      Parsed → fruit: <strong>{entry.parsed.fruitKey}</strong>, stock:{' '}
                      <strong>{entry.parsed.stockKg ?? '—'} kg</strong>, price:{' '}
                      <strong>{entry.parsed.pricePerKg ? `₹${entry.parsed.pricePerKg}/kg` : '—'}</strong>
                    </p>
                  ) : entry.event === 'result' ? (
                    <p className="text-on-surface-muted">
                      Could not parse fruit/kg/price from transcript.
                    </p>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
