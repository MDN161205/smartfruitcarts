import type {FruitKey} from './types';

export interface ParsedVoiceCommand {
  rawTranscript: string;
  fruitKey: FruitKey;
  stockKg: number | null;
  pricePerKg: number | null;
}

const FRUIT_MATCHERS: Array<{key: FruitKey; words: string[]}> = [
  {
    key: 'banana',
    words: ['banana', 'bananas', 'yelakki', 'అరటి', 'అరటిపళ్ళు', 'అరటిపండు', 'केला', 'केले'],
  },
  {
    key: 'mango',
    words: ['mango', 'mangoes', 'banganapalli', 'మామిడి', 'మామిడిపళ్ళు', 'మామిడికాయ', 'आम'],
  },
  {
    key: 'apple',
    words: ['apple', 'apples', 'shimla', 'ఆపిల్', 'యాపిల్', 'सेब'],
  },
  {
    key: 'orange',
    words: ['orange', 'oranges', 'nagpur', 'నారింజ', 'కమలా', 'संतरा'],
  },
  {
    key: 'pomegranate',
    words: ['pomegranate', 'pomegranates', 'దానిమ్మ', 'దానిమ్మపండు', 'अनार'],
  },
  {
    key: 'grapes',
    words: ['grape', 'grapes', 'ద్రాక్ష', 'ద్రాక్షపళ్ళు', 'अंगूर'],
  },
];

// Common spoken Telugu and English number words for Android Chrome speech normalization
const WORD_TO_NUMBER: Record<string, string> = {
  ఒకటి: '1',
  ఒక: '1',
  రెండు: '2',
  మూడు: '3',
  నాలుగు: '4',
  ఐదు: '5',
  ఆరు: '6',
  ఏడు: '7',
  ఎనిమిది: '8',
  తొమ్మిది: '9',
  పది: '10',
  పన్నెండు: '12',
  పదిహేను: '15',
  ఇరవై: '20',
  ముప్పై: '30',
  నలభై: '40',
  యాభై: '50',
  అరవై: '60',
  డెబ్బై: '70',
  ఎనభై: '80',
  వంద: '100',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  twelve: '12',
  fifteen: '15',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  sixty: '60',
  seventy: '70',
  eighty: '80',
  hundred: '100',
};

function normalizeSpokenNumbers(input: string): string {
  let result = input.toLowerCase();
  for (const [word, digit] of Object.entries(WORD_TO_NUMBER)) {
    result = result.replaceAll(word, digit);
  }
  return result;
}

export function parseVoiceCommand(transcript: string): ParsedVoiceCommand | null {
  const normalized = normalizeSpokenNumbers(transcript);

  const matched = FRUIT_MATCHERS.find((matcher) =>
    matcher.words.some((word) => normalized.includes(word.toLowerCase())),
  );
  if (!matched) return null;

  const kgMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilos|కిలో|కిలోలు|किलो)/i);
  const priceMatch = normalized.match(
    /(?:₹|rs\.?|rupees?|రూపాయలు|రూ\.?|price|at|for)?\s*(\d{2,3})\s*(?:₹|rs\.?|rupees?|రూపాయలు|\/kg|per\s*kg)?/i,
  );

  let stockKg: number | null = kgMatch ? Number(kgMatch[1]) : null;
  let pricePerKg: number | null = null;

  const allNumbers = (normalized.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => Number(n));
  if (allNumbers.length >= 2) {
    stockKg = stockKg ?? allNumbers[0];
    pricePerKg = Math.round(allNumbers[allNumbers.length - 1]);
  } else if (!kgMatch && priceMatch) {
    pricePerKg = Math.round(Number(priceMatch[1]));
  }

  return {
    rawTranscript: transcript,
    fruitKey: matched.key,
    stockKg,
    pricePerKg,
  };
}
