import {GoogleGenAI} from '@google/genai';
import {Router} from 'express';
import {z} from 'zod';
import {env} from '../config/env.js';
import {
  buildGeminiVoiceParseRequest,
  parseGeminiVoiceOutput,
} from '../prompts/voiceStockParser.js';
import {
  fallbackParseVoiceTranscript,
  getFruitDisplayName,
} from '../services/voiceFallbackParser.js';

const ParseVoiceSchema = z.object({
  transcript: z.string().trim().min(1, 'Transcript cannot be empty.').max(500),
  locale: z.enum(['te-IN', 'en-IN', 'hi-IN']).default('te-IN'),
});

export const aiRouter = Router();

/**
 * POST /api/ai/parse-voice
 * Parses raw Web Speech API transcripts (Telugu, Hindi, English, Tanglish)
 * using Gemini Flash structured JSON output, with human-in-the-loop fallback.
 */
aiRouter.post('/parse-voice', async (req, res, next) => {
  try {
    const body = ParseVoiceSchema.parse(req.body);

    if (!env.GEMINI_API_KEY) {
      res.json(
        fallbackParseVoiceTranscript(
          body.transcript,
          'GEMINI_API_KEY is not configured — parsed using built-in Tanglish/Telugu/English rules.',
        ),
      );
      return;
    }

    try {
      const ai = new GoogleGenAI({apiKey: env.GEMINI_API_KEY});
      const request = buildGeminiVoiceParseRequest({
        transcript: body.transcript,
        locale: body.locale,
      });

      const interaction = await ai.interactions.create(request);
      const outputText = extractInteractionText(interaction);

      if (!outputText) {
        res.json(
          fallbackParseVoiceTranscript(
            body.transcript,
            'Gemini returned an empty response — parsed with fallback rules for quick review.',
          ),
        );
        return;
      }

      const parsed = parseGeminiVoiceOutput(outputText);
      const hasAll = parsed.quantity_kg !== null && parsed.price_per_kg !== null;

      res.json({
        fruit_name: parsed.fruit_name,
        fruit_display_name: getFruitDisplayName(parsed.fruit_name),
        quantity_kg: parsed.quantity_kg,
        price_per_kg: parsed.price_per_kg,
        needs_review: !hasAll,
        confidence: hasAll ? 'high' : 'partial',
        source: 'gemini',
        raw_transcript: body.transcript,
        warning: hasAll
          ? undefined
          : 'Missing quantity or price — adjust on the preview card before saving.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini API error';
      res.json(
        fallbackParseVoiceTranscript(
          body.transcript,
          `Gemini Flash unavailable (${message}) — used safe fallback parser.`,
        ),
      );
    }
  } catch (err) {
    next(err);
  }
});

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';

  const outputs = (interaction as {outputs?: Array<{type?: string; text?: string}>}).outputs;
  if (Array.isArray(outputs)) {
    const textPart = outputs.find((o) => typeof o?.text === 'string' && o.text.trim().length > 0);
    if (textPart?.text) return textPart.text;
  }

  const steps = (
    interaction as {
      steps?: Array<{type?: string; content?: Array<{type?: string; text?: string}>}>;
    }
  ).steps;
  if (Array.isArray(steps)) {
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i];
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        const textBlock = step.content.find((c) => typeof c?.text === 'string' && c.text.trim());
        if (textBlock?.text) return textBlock.text;
      }
    }
  }

  return '';
}
