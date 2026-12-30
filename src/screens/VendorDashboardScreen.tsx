import {useRef, useState} from 'react';
import {
  BellRing,
  Flame,
  Languages,
  Lock,
  Mic,
  MicOff,
  Minus,
  Plus,
} from 'lucide-react';
import {BargainOffer, FruitKey, Language, Pushcart} from '../types';
import {FRUIT_NAMES, FRUIT_SHORT_NAMES, LANGUAGE_LABELS, TRANSLATIONS} from '../i18n';
import {SAMPLE_VOICE_PHRASES} from '../data/seedData';
import {FruitThumb} from '../components/FruitThumb';

interface VendorDashboardScreenProps {
  language: Language;
  cart: Pushcart;
  pendingOfferCount: number;
  latestPendingOffer?: BargainOffer;
  onCycleLanguage: () => void;
  onToggleOpen: () => void;
  onToggleFlash: () => void;
  onUpdateStock: (fruitId: string, deltaKg: number) => void;
  onUpdatePrice: (fruitId: string, nextPrice: number) => void;
  onVoiceApply: (fruitKey: FruitKey, stockKg: number, pricePerKg: number) => void;
  onOpenOfferAlert: () => void;
}

interface SpeechRecognitionResultLike {
  [index: number]: {transcript: string};
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function parseVoiceCommand(
  transcript: string,
): {fruitKey: FruitKey; stockKg?: number; pricePerKg?: number} | null {
  const text = transcript.toLowerCase();
  const fruitMatchers: Array<{key: FruitKey; words: string[]}> = [
    {key: 'banana', words: ['banana', 'అరటి', 'केला', 'केले']},
    {key: 'mango', words: ['mango', 'మామిడి', 'आम']},
    {key: 'apple', words: ['apple', 'ఆపిల్', 'सेब']},
    {key: 'orange', words: ['orange', 'నారింజ', 'संतरा']},
    {key: 'pomegranate', words: ['pomegranate', 'దానిమ్మ', 'अनार']},
    {key: 'grapes', words: ['grape', 'ద్రాక్ష', 'अंगूर']},
  ];

  const matched = fruitMatchers.find((m) =>
    m.words.some((w) => text.includes(w)),
  );
  if (!matched) return null;

  const kgMatch = text.match(/(\d+)\s*(?:kg|kilo|kilos|కిలో|किलो)/i);
  const priceMatch = text.match(/(?:₹|rs\.?|rupees?|price)?\s*(\d{2,3})\s*(?:₹|rs\.?|rupees?|\/kg|per)?/i);

  let stockKg: number | undefined;
  let pricePerKg: number | undefined;

  if (kgMatch) {
    stockKg = parseInt(kgMatch[1], 10);
  }
  const allNums = text.match(/\d+/g)?.map((n) => parseInt(n, 10)) ?? [];
  if (allNums.length >= 2) {
    stockKg = stockKg ?? allNums[0];
    pricePerKg = allNums[allNums.length - 1];
  } else if (!kgMatch && priceMatch) {
    pricePerKg = parseInt(priceMatch[1], 10);
  }

  return {fruitKey: matched.key, stockKg, pricePerKg};
}

export function VendorDashboardScreen({
  language,
  cart,
  pendingOfferCount,
  latestPendingOffer,
  onCycleLanguage,
  onToggleOpen,
  onToggleFlash,
  onUpdateStock,
  onUpdatePrice,
  onVoiceApply,
  onOpenOfferAlert,
}: VendorDashboardScreenProps) {
  const t = TRANSLATIONS[language];
  const [listening, setListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [showSampleChips, setShowSampleChips] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const handleMicTap = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setShowSampleChips(true);
      setVoiceFeedback('Tap a sample phrase below to update stock by voice.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang =
        language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript ?? '';
        const parsed = parseVoiceCommand(transcript);
        if (parsed) {
          const item = cart.items.find((i) => i.key === parsed.fruitKey);
          if (item) {
            const nextStock = parsed.stockKg ?? item.stockKg;
            const nextPrice = Math.max(
              item.floorPricePerKg,
              Math.min(item.maxPricePerKg, parsed.pricePerKg ?? item.pricePerKg),
            );
            onVoiceApply(parsed.fruitKey, nextStock, nextPrice);
            setVoiceFeedback(
              `Heard "${transcript}" → ${FRUIT_SHORT_NAMES[parsed.fruitKey][language]} ${nextStock} kg, ₹${nextPrice}/kg`,
            );
            setListening(false);
            return;
          }
        }
        setVoiceFeedback(`Heard "${transcript}". Try saying "Banana 10 kg, ₹35".`);
        setShowSampleChips(true);
        setListening(false);
      };

      rec.onerror = () => {
        setListening(false);
        setShowSampleChips(true);
        setVoiceFeedback('Microphone unavailable — tap a quick phrase below.');
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      setListening(true);
      setShowSampleChips(true);
      setVoiceFeedback('Listening… speak fruit, kg, and price.');
      rec.start();
    } catch {
      setListening(false);
      setShowSampleChips(true);
      setVoiceFeedback('Tap a sample phrase below to update stock instantly.');
    }
  };

  return (
    <div className="min-h-screen bg-surface-ground pb-24">
      {/* Minimal Top Status Bar */}
      <header className="bg-surface-card border-b border-outline-subtle px-4 py-3 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            {/* Cart Open / Closed Large Toggle */}
            <button
              type="button"
              aria-pressed={cart.isOpen}
              onClick={onToggleOpen}
              className={`min-h-12 px-3 rounded-full border inline-flex items-center gap-2.5 transition-colors cursor-pointer ${
                cart.isOpen
                  ? 'bg-fresh-leaf-green-container border-primary text-on-fresh-leaf-green-container'
                  : 'bg-surface-subtle border-outline text-on-surface-muted'
              }`}
            >
              <span className="text-[15px] font-semibold whitespace-nowrap">
                {cart.isOpen ? t.cartOpen : t.cartClosed}
              </span>
              <span
                className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                  cart.isOpen ? 'bg-primary justify-end' : 'bg-outline justify-start'
                }`}
                aria-hidden="true"
              >
                <span className="w-5 h-5 rounded-full bg-on-primary shadow-sm" />
              </span>
            </button>

            {/* Language Chip */}
            <button
              type="button"
              onClick={onCycleLanguage}
              className="min-h-12 px-3.5 rounded-full bg-surface-card border border-outline-subtle text-on-surface text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
            >
              <Languages className="w-4 h-4 text-primary" />
              <span>{LANGUAGE_LABELS[language]}</span>
            </button>
          </div>

          {/* Evening Flash Mode Toggle */}
          <button
            type="button"
            aria-pressed={cart.isFlashDeal}
            onClick={onToggleFlash}
            className={`w-full min-h-12 px-4 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              cart.isFlashDeal
                ? 'bg-flash-deal-coral-container border-flash-deal-coral text-on-flash-deal-coral-container'
                : 'bg-surface-subtle border-outline-subtle text-on-surface-muted'
            }`}
          >
            <div className="flex items-center gap-2">
              <Flame
                className={`w-5 h-5 ${
                  cart.isFlashDeal ? 'text-flash-deal-coral fill-flash-deal-coral' : 'text-on-surface-muted'
                }`}
              />
              <span className="text-[15px] font-semibold">
                {t.eveningFlashMode}
              </span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                cart.isFlashDeal
                  ? 'bg-surface-card border-flash-deal-coral text-on-flash-deal-coral-container'
                  : 'bg-surface-card border-outline text-on-surface-muted'
              }`}
            >
              {cart.isFlashDeal ? t.on : t.off}
            </span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5 flex flex-col lg:grid lg:grid-cols-12 lg:gap-8 gap-5">
        {/* Left Column: Incoming Offer Alert + Giant Voice Mic */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {pendingOfferCount > 0 && latestPendingOffer && (
            <button
              type="button"
              onClick={onOpenOfferAlert}
              className="w-full text-left bg-mango-amber-container border-2 border-mango-amber rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3 hover:bg-mango-amber/20 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-11 h-11 rounded-full bg-mango-amber text-on-mango-amber-container flex items-center justify-center shrink-0">
                  <BellRing className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-headline text-[15px] font-bold text-on-mango-amber-container truncate">
                    {pendingOfferCount} {t.newOffer} · {latestPendingOffer.qtyKg} kg{' '}
                    {FRUIT_SHORT_NAMES[latestPendingOffer.fruitKey][language]}
                  </p>
                  <p className="text-[13px] font-semibold text-on-mango-amber-container/80 tabular-nums">
                    ₹{latestPendingOffer.offeredPricePerKg}/kg · Total ₹
                    {latestPendingOffer.qtyKg * latestPendingOffer.offeredPricePerKg}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-full bg-on-mango-amber-container text-mango-amber-container text-xs font-semibold shrink-0 whitespace-nowrap">
                View
              </span>
            </button>
          )}

          {/* Centerpiece Giant Voice Microphone Card */}
          <section
            aria-label="Voice stock update"
            className="bg-surface-card border border-outline-subtle rounded-2xl p-6 shadow-sm flex flex-col items-center text-center gap-4"
          >
            <button
              type="button"
              onClick={handleMicTap}
              aria-label="Tap and speak stock"
              aria-pressed={listening}
              className={`w-24 h-24 rounded-full text-on-primary shadow-xl flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                listening
                  ? 'bg-flash-deal-coral ring-8 ring-flash-deal-coral-container'
                  : 'bg-primary ring-8 ring-fresh-leaf-green-container hover:bg-fresh-leaf-green'
              }`}
            >
              {listening ? (
                <MicOff className="w-10 h-10" />
              ) : (
                <Mic className="w-10 h-10" />
              )}
            </button>

            <div>
              <h1 className="font-headline text-[18px] font-bold text-on-surface">
                {listening ? 'Listening… Tap to stop' : t.tapSpeakStock}
              </h1>
              <p className="text-[14px] text-on-surface-muted mt-0.5">
                {t.voiceExample}
              </p>
            </div>

            {voiceFeedback && (
              <p
                role="status"
                className="text-xs font-semibold text-primary bg-fresh-leaf-green-tint border border-fresh-leaf-green-container rounded-xl px-3 py-2 w-full"
              >
                {voiceFeedback}
              </p>
            )}

            {/* Quick Voice Try Pills */}
            <div className="w-full pt-1 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowSampleChips((prev) => !prev)}
                className="text-xs font-semibold text-on-surface-muted hover:text-primary underline cursor-pointer"
              >
                {showSampleChips ? 'Hide quick voice phrases' : 'Try a sample voice command'}
              </button>
              {showSampleChips && (
                <div className="flex flex-wrap justify-center gap-2">
                  {SAMPLE_VOICE_PHRASES.map((phrase) => (
                    <button
                      key={phrase.label}
                      type="button"
                      onClick={() => {
                        onVoiceApply(
                          phrase.fruitKey,
                          phrase.stockKg,
                          phrase.pricePerKg,
                        );
                        setVoiceFeedback(
                          `Updated ${FRUIT_SHORT_NAMES[phrase.fruitKey][language]} → ${phrase.stockKg} kg, ₹${phrase.pricePerKg}/kg`,
                        );
                      }}
                      className="min-h-10 px-3 py-1.5 rounded-full bg-surface-ground border border-outline-subtle hover:border-primary text-xs font-semibold text-on-surface transition-colors cursor-pointer"
                    >
                      “{language === 'en' ? phrase.label : phrase.native}”
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Grid of Large Fruit Stock Cards */}
        <section
          aria-label="Manage fruit stock and prices"
          className="lg:col-span-7 flex flex-col gap-3.5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[18px] font-bold text-on-surface">
              {t.todaysCartStock}
            </h2>
            <span className="text-xs font-semibold text-on-surface-muted tabular-nums">
              {cart.items.length} {t.items}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {cart.items.map((item) => {
              const sliderPct =
                ((item.pricePerKg - item.floorPricePerKg) /
                  Math.max(1, item.maxPricePerKg - item.floorPricePerKg)) *
                100;

              return (
                <article
                  key={item.id}
                  className="bg-surface-card border border-outline-subtle rounded-2xl p-3 shadow-sm flex flex-col gap-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <FruitThumb
                      fruitKey={item.key}
                      alt={FRUIT_NAMES[item.key][language]}
                      className="w-12 h-12 rounded-xl shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold text-on-surface truncate">
                        {FRUIT_SHORT_NAMES[item.key][language]}
                      </h3>
                      <span className="font-price text-[18px] font-extrabold text-primary tabular-nums block leading-tight">
                        ₹{item.pricePerKg}/kg
                      </span>
                    </div>
                  </div>

                  {/* Quantity + / - */}
                  <div className="flex items-center justify-between gap-1 bg-surface-subtle p-1 rounded-xl">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.shortName} kg`}
                      disabled={item.stockKg <= 0}
                      onClick={() => onUpdateStock(item.id, -1)}
                      className="w-11 h-11 rounded-lg bg-surface-card border border-outline-subtle text-on-surface flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-headline text-[15px] font-bold text-on-surface tabular-nums whitespace-nowrap">
                      {item.stockKg} kg
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${item.shortName} kg`}
                      onClick={() => onUpdateStock(item.id, 1)}
                      className="w-11 h-11 rounded-lg bg-fresh-leaf-green-container border border-primary text-on-fresh-leaf-green-container flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Price Drop Slider with Locked Floor Price */}
                  <div className="flex flex-col gap-1.5 pt-0.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-on-surface-muted inline-flex items-center gap-1 tabular-nums">
                        <Lock className="w-3 h-3" />
                        {t.floor} ₹{item.floorPricePerKg}
                      </span>
                      <span className="text-on-flash-deal-coral-container tabular-nums">
                        {t.drop}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={item.floorPricePerKg}
                      max={item.maxPricePerKg}
                      value={item.pricePerKg}
                      onChange={(e) =>
                        onUpdatePrice(item.id, parseInt(e.target.value, 10))
                      }
                      aria-label={`${item.shortName} price slider`}
                      className="price-slider"
                      style={{
                        background: `linear-gradient(to right, #006E2D 0%, #006E2D ${sliderPct}%, #E2E8F0 ${sliderPct}%, #E2E8F0 100%)`,
                      }}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
