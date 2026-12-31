import {z} from 'zod';

/**
 * Canonical fruit names supported by SmartCart's `FruitKey` enum in Prisma/Postgres.
 */
export const CANONICAL_FRUITS = [
  'banana',
  'mango',
  'apple',
  'orange',
  'pomegranate',
  'grapes',
] as const;

/**
 * Zod schema validating the parsed Gemini Flash output.
 * Single-item contract matches: { fruit_name, quantity_kg, price_per_kg }.
 */
export const ParsedFruitItemSchema = z.object({
  fruit_name: z.enum(CANONICAL_FRUITS),
  quantity_kg: z.number().positive().max(500).nullable(),
  price_per_kg: z.number().int().positive().max(5000).nullable(),
});

export type ParsedFruitItem = z.infer<typeof ParsedFruitItemSchema>;

/**
 * JSON Schema passed to Gemini Flash (`ai.interactions.create` -> `response_format.schema`)
 * to guarantee deterministic structured output without markdown wrappers.
 */
export const VOICE_PARSE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['fruit_name', 'quantity_kg', 'price_per_kg'],
  properties: {
    fruit_name: {
      type: 'string',
      enum: [...CANONICAL_FRUITS],
      description: 'Canonical lowercase English fruit key mapped from Telugu, Hindi, or English speech.',
    },
    quantity_kg: {
      type: ['number', 'null'],
      description: 'Available stock weight in kilograms (supports decimals like 2.5 or 0.5). Null if not mentioned.',
    },
    price_per_kg: {
      type: ['integer', 'null'],
      description: 'Selling price per kilogram in INR (rupees, integer only). Null if not mentioned.',
    },
  },
} as const;

/**
 * Production system prompt for Gemini Flash (`gemini-2.5-flash` / `gemini-flash-latest`).
 * Converts noisy Telugu (te-IN), Hindi (hi-IN), English (en-IN), and code-switched
 * pushcart vendor transcripts into strict JSON: { fruit_name, quantity_kg, price_per_kg }.
 */
export const VOICE_STOCK_SYSTEM_PROMPT = `You are SmartCart's hyperlocal fruit pushcart voice-to-inventory parser.
Extract exactly one fruit stock update from a raw speech-to-text transcript spoken by an Indian street fruit vendor.

Supported input languages:
- Telugu (te-IN), including transliterated Telugu (e.g., "aratipallu", "mamidi")
- English (en-IN), including Indian phrasing ("kilos", "rupees", "rs", "per kg")
- Hindi (hi-IN), including Hinglish (e.g., "kela", "aam", "seb")
- Mixed code-switched speech (e.g., "అరటిపళ్ళు 10 kg forty rupees")

Output rules:
1. Return strictly a single JSON object with keys: "fruit_name", "quantity_kg", "price_per_kg".
2. Map "fruit_name" to EXACTLY one canonical lowercase value:
   - banana: banana, yelakki, అరటి, అరటిపళ్ళు, అరటిపండు, केला, केले, aratipallu
   - mango: mango, banganapalli, alphonso, మామిడి, మామిడిపళ్ళు, आम, mamidi
   - apple: apple, shimla, ఆపిల్, యాపిల్, सेब
   - orange: orange, nagpur, santra, నారింజ, కమలా, संतरा
   - pomegranate: pomegranate, anar, దానిమ్మ, దానిమ్మపండు, अनार, danimma
   - grapes: grape, grapes, draksha, ద్రాక్ష, ద్రాక్షపళ్ళు, अंगूर
3. Convert spoken number words in Telugu/Hindi/English to numbers (e.g., "పది" -> 10, "ఐదు" -> 5, "నలభై" -> 40, "half kilo" / "అర కిలో" -> 0.5, "paav kilo" -> 0.25).
4. "quantity_kg" is the weight in kg (positive number or null if omitted).
5. "price_per_kg" is the INR price per kg (positive integer or null if omitted).
   - If the vendor says a rate like "₹40", "40 rupees", "40 రూపాయలు", "40 rs", or "40 per kg", set price_per_kg to 40.
   - Do NOT confuse quantity with price. Typical weights are 0.25–50 kg; typical Indian fruit prices are ₹20–₹300/kg.
6. If a transcript mentions only price or only quantity, return null for the missing field.
7. Never invent values, never add explanations, and never wrap output in markdown fences.

Few-shot examples:
Input: "అరటిపళ్ళు 10 కిలోలు 40 రూపాయలు"
Output: {"fruit_name":"banana","quantity_kg":10,"price_per_kg":40}

Input: "మామిడిపళ్ళు ఐదు కిలోలు అరవై"
Output: {"fruit_name":"mango","quantity_kg":5,"price_per_kg":60}

Input: "Banana 8 kilos at 35 rupees"
Output: {"fruit_name":"banana","quantity_kg":8,"price_per_kg":35}

Input: "Shimla apple half kilo left"
Output: {"fruit_name":"apple","quantity_kg":0.5,"price_per_kg":null}

Input: "దానిమ్మ 110 రూపాయలు"
Output: {"fruit_name":"pomegranate","quantity_kg":null,"price_per_kg":110}

Input: "सेब 6 kg 105 rs"
Output: {"fruit_name":"apple","quantity_kg":6,"price_per_kg":105}`;

export interface BuildVoiceParseRequestOptions {
  transcript: string;
  locale?: 'te-IN' | 'en-IN' | 'hi-IN';
  model?: string;
}

/**
 * Builds the request payload for `@google/genai` `ai.interactions.create(...)`
 * using the current Interactions API structured JSON output format.
 */
export function buildGeminiVoiceParseRequest({
  transcript,
  locale = 'te-IN',
  model = 'gemini-3.5-flash-lite',
}: BuildVoiceParseRequestOptions) {
  return {
    model,
    system_instruction: VOICE_STOCK_SYSTEM_PROMPT,
    input: `Locale: ${locale}\nTranscript: ${JSON.stringify(transcript.trim())}`,
    response_format: {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: VOICE_PARSE_JSON_SCHEMA,
    },
  };
}

/**
 * Safely parses and validates raw JSON text returned by Gemini Flash.
 */
export function parseGeminiVoiceOutput(rawJson: string): ParsedFruitItem {
  const cleaned = rawJson.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const parsed: unknown = JSON.parse(cleaned);
  return ParsedFruitItemSchema.parse(parsed);
}
