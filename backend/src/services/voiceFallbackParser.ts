import type {ParsedFruitItem} from '../prompts/voiceStockParser.js';

export interface VoiceParseResult extends ParsedFruitItem {
  fruit_display_name: string;
  needs_review: boolean;
  confidence: 'high' | 'partial' | 'low';
  source: 'gemini' | 'fallback';
  raw_transcript: string;
  warning?: string;
}

const DISPLAY_NAMES: Record<ParsedFruitItem['fruit_name'], string> = {
  banana: 'Banana',
  mango: 'Mango',
  apple: 'Apple',
  orange: 'Orange',
  pomegranate: 'Pomegranate',
  grapes: 'Grapes',
};

const MATCHERS: Array<{key: ParsedFruitItem['fruit_name']; tokens: string[]}> = [
  {
    key: 'banana',
    tokens: [
      'banana', 'bananas', 'yelakki',
      'arati', 'aratipallu', 'aratipandlu', 'aratikaya',
      'అరటి', 'అరటిపళ్ళు', 'అరటిపండు',
      'kela', 'kele', 'केला', 'केले',
    ],
  },
  {
    key: 'mango',
    tokens: [
      'mango', 'mangoes', 'banganapalli', 'alphonso',
      'mamidi', 'mamidipallu', 'mamidipandlu',
      'మామిడి', 'మామిడిపళ్ళు', 'మామిడికాయ',
      'aam', 'आम',
    ],
  },
  {
    key: 'apple',
    tokens: ['apple', 'apples', 'shimla', 'ఆపిల్', 'యాపిల్', 'seb', 'सेब'],
  },
  {
    key: 'orange',
    tokens: ['orange', 'oranges', 'nagpur', 'santra', 'narinja', 'నారింజ', 'కమలా', 'संतरा'],
  },
  {
    key: 'pomegranate',
    tokens: ['pomegranate', 'pomegranates', 'danimma', 'దానిమ్మ', 'దానిమ్మపండు', 'anar', 'अनार'],
  },
  {
    key: 'grapes',
    tokens: ['grape', 'grapes', 'draksha', 'ద్రాక్ష', 'ద్రాక్షపళ్ళు', 'angoor', 'अंगूर'],
  },
];

const SPOKEN_WORDS: Array<[string, string]> = [
  ['half kilo', '0.5 kg'],
  ['ara kilo', '0.5 kg'],
  ['అర కిలో', '0.5 kg'],
  ['quarter kilo', '0.25 kg'],
  ['paav kilo', '0.25 kg'],
  ['పన్నెండు', '12'],
  ['పదిహేను', '15'],
  ['ఇరవై', '20'],
  ['ముప్పై', '30'],
  ['నలభై', '40'],
  ['యాభై', '50'],
  ['అరవై', '60'],
  ['డెబ్బై', '70'],
  ['ఎనభై', '80'],
  ['ఎనిమిది', '8'],
  ['తొమ్మిది', '9'],
  ['నాలుగు', '4'],
  ['మూడు', '3'],
  ['రెండు', '2'],
  ['ఒకటి', '1'],
  ['ఒక', '1'],
  ['ఐదు', '5'],
  ['ఆరు', '6'],
  ['ఏడు', '7'],
  ['పది', '10'],
  ['వంద', '100'],
  ['hundred', '100'],
  ['eighty', '80'],
  ['seventy', '70'],
  ['sixty', '60'],
  ['fifty', '50'],
  ['forty', '40'],
  ['thirty', '30'],
  ['twenty', '20'],
  ['fifteen', '15'],
  ['twelve', '12'],
  ['ten', '10'],
  ['nine', '9'],
  ['eight', '8'],
  ['seven', '7'],
  ['six', '6'],
  ['five', '5'],
  ['four', '4'],
  ['three', '3'],
  ['two', '2'],
  ['one', '1'],
];

function normalizeText(raw: string): string {
  let out = raw.toLowerCase();
  for (const [phrase, replacement] of SPOKEN_WORDS) {
    out = out.replaceAll(phrase, replacement);
  }
  return out;
}

/**
 * Deterministic Tanglish / Telugu / Hindi / English fallback parser.
 * Ensures `/api/ai/parse-voice` never crashes on noisy audio, missing API key, or JSON failure.
 */
export function fallbackParseVoiceTranscript(
  rawTranscript: string,
  warning?: string,
): VoiceParseResult {
  const normalized = normalizeText(rawTranscript);

  const matched = MATCHERS.find((m) =>
    m.tokens.some((token) => normalized.includes(token)),
  );

  const kgMatch = normalized.match(
    /(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilos|kilogram|కిలో|కిలోలు|किलो)/i,
  );
  const priceMatch = normalized.match(
    /(?:₹|rs\.?|rupees?|rupailu|రూపాయలు|రూ\.?|price|at|for)\s*(\d{2,4})|(\d{2,4})\s*(?:₹|rs\.?|rupees?|rupailu|రూపాయలు|\/kg|per\s*kg)/i,
  );

  let quantityKg: number | null = kgMatch ? Number(kgMatch[1]) : null;
  let pricePerKg: number | null = priceMatch
    ? Math.round(Number(priceMatch[1] ?? priceMatch[2]))
    : null;

  const allNumbers = (normalized.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (quantityKg === null && pricePerKg === null && allNumbers.length >= 2) {
    quantityKg = allNumbers[0];
    pricePerKg = Math.round(allNumbers[allNumbers.length - 1]);
  } else if (quantityKg === null && allNumbers.length === 1 && allNumbers[0] <= 30) {
    quantityKg = allNumbers[0];
  } else if (pricePerKg === null && allNumbers.length === 1 && allNumbers[0] > 30) {
    pricePerKg = Math.round(allNumbers[0]);
  }

  const fruitName = matched?.key ?? 'banana';
  const hasAllFields = Boolean(matched && quantityKg !== null && pricePerKg !== null);
  const hasPartial = Boolean(matched && (quantityKg !== null || pricePerKg !== null));

  return {
    fruit_name: fruitName,
    fruit_display_name: DISPLAY_NAMES[fruitName],
    quantity_kg: quantityKg !== null && quantityKg > 0 && quantityKg <= 500 ? quantityKg : null,
    price_per_kg: pricePerKg !== null && pricePerKg > 0 && pricePerKg <= 5000 ? pricePerKg : null,
    needs_review: !hasAllFields,
    confidence: hasAllFields ? 'high' : hasPartial ? 'partial' : 'low',
    source: 'fallback',
    raw_transcript: rawTranscript,
    warning:
      warning ??
      (!matched
        ? 'Fruit name was unclear — defaulted to Banana. Please confirm on the preview card.'
        : !hasAllFields
          ? 'Some values were missing from the audio — adjust quickly before saving.'
          : undefined),
  };
}

export function getFruitDisplayName(key: ParsedFruitItem['fruit_name']): string {
  return DISPLAY_NAMES[key];
}
