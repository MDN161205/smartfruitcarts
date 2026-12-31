# Gemini Flash System Prompt — Voice Stock Parser

Converts raw Web Speech API transcripts (`te-IN`, `en-IN`, `hi-IN`, and code-switched Indian speech) into strict inventory JSON:

```json
{
  "fruit_name": "banana",
  "quantity_kg": 10,
  "price_per_kg": 40
}
```

## Canonical Output Schema

| Field | Type | Rules |
|-------|------|-------|
| `fruit_name` | enum | One of `banana`, `mango`, `apple`, `orange`, `pomegranate`, `grapes` |
| `quantity_kg` | `number \| null` | Positive weight in kg (supports `0.5`, `2.5`, etc.); `null` if omitted |
| `price_per_kg` | `integer \| null` | Positive INR integer per kg; `null` if omitted |

The exact prompt text, JSON Schema, and Zod validator live in [voiceStockParser.ts](file:///c:/Users/NAYEEM/Desktop/smartfruitcarts/backend/src/prompts/voiceStockParser.ts).

## Current `@google/genai` SDK Usage (Interactions API)

```ts
import {GoogleGenAI} from '@google/genai';
import {
  buildGeminiVoiceParseRequest,
  parseGeminiVoiceOutput,
} from '../src/prompts/voiceStockParser.js';

const ai = new GoogleGenAI({apiKey: process.env.GEMINI_API_KEY});

const request = buildGeminiVoiceParseRequest({
  transcript: 'అరటిపళ్ళు 10 కిలోలు 40 రూపాయలు',
  locale: 'te-IN',
  model: 'gemini-3.5-flash-lite',
});

const response = await ai.interactions.create(request);
// Extract the JSON text from the model output step and validate with Zod:
// const parsed = parseGeminiVoiceOutput(outputText);
```

## Edge Cases Handled
- **Telugu number words**: `"పది"` → `10`, `"ఐదు"` → `5`, `"నలభై"` → `40`, `"అరవై"` → `60`, `"అర కిలో"` → `0.5`.
- **Code-switched transcripts**: `"అరటిపళ్ళు 10 kg forty rupees"` → `{"fruit_name":"banana","quantity_kg":10,"price_per_kg":40}`.
- **Partial utterances**: `"దానిమ్మ 110 రూపాయలు"` → `{"fruit_name":"pomegranate","quantity_kg":null,"price_per_kg":110}`.
- **Quantity vs. price disambiguation**: Uses domain ranges (weights typically `0.25–50 kg`, INR prices `₹20–₹300/kg`).
- **Missing or invalid fields**: Validated strictly via `ParsedFruitItemSchema` (Zod) before mutating database stock.
