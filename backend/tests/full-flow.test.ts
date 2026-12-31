import assert from 'node:assert/strict';
import test from 'node:test';
import {CreateOfferSchema} from '../src/routes/offers.js';
import {
  CreateReservationSchema,
  VerifyOtpSchema,
} from '../src/routes/reservations.js';
import {computeFlashPrice} from '../src/services/flashClearance.js';
import {fallbackParseVoiceTranscript} from '../src/services/voiceFallbackParser.js';

test('computeFlashPrice never drops below vendor floor_price_per_kg', () => {
  // Normal 15% drop above floor
  assert.equal(computeFlashPrice(60, 45, 15), 51);
  // 15% drop below floor must clamp strictly to floor
  assert.equal(computeFlashPrice(42, 40, 15), 40);
  // Already at floor stays at floor
  assert.equal(computeFlashPrice(30, 30, 15), 30);
});

test('fallbackParseVoiceTranscript handles Tanglish, Telugu, Hindi, and noisy inputs', () => {
  const tanglish = fallbackParseVoiceTranscript('arati pandlu 5 kilo, 40 rupees');
  assert.equal(tanglish.fruit_name, 'banana');
  assert.equal(tanglish.quantity_kg, 5);
  assert.equal(tanglish.price_per_kg, 40);
  assert.equal(tanglish.needs_review, false);
  assert.equal(tanglish.confidence, 'high');

  const telugu = fallbackParseVoiceTranscript('మామిడిపళ్ళు ఐదు కిలోలు అరవై రూపాయలు');
  assert.equal(telugu.fruit_name, 'mango');
  assert.equal(telugu.quantity_kg, 5);
  assert.equal(telugu.price_per_kg, 60);
  assert.equal(telugu.needs_review, false);

  const partial = fallbackParseVoiceTranscript('mamidi pandlu 55 rupailu');
  assert.equal(partial.fruit_name, 'mango');
  assert.equal(partial.quantity_kg, null);
  assert.equal(partial.price_per_kg, 55);
  assert.equal(partial.needs_review, true);
  assert.equal(partial.confidence, 'partial');

  const noisy = fallbackParseVoiceTranscript('zzz background traffic noise');
  assert.equal(noisy.needs_review, true);
  assert.equal(noisy.confidence, 'low');
  assert.ok(noisy.warning && noisy.warning.length > 0);
});

test('Offer & Reservation schemas validate positive qty and 4-digit OTP', () => {
  const validOffer = CreateOfferSchema.parse({
    listingId: '11111111-1111-4111-8111-111111111111',
    qtyKg: 3,
    offeredPricePerKg: 35,
  });
  assert.equal(validOffer.qtyKg, 3);
  assert.throws(() =>
    CreateOfferSchema.parse({
      listingId: '11111111-1111-4111-8111-111111111111',
      qtyKg: 0,
      offeredPricePerKg: 35,
    }),
  );

  const validRes = CreateReservationSchema.parse({
    listingId: '11111111-1111-4111-8111-111111111111',
    qtyKg: 2.5,
  });
  assert.equal(validRes.qtyKg, 2.5);

  assert.equal(VerifyOtpSchema.parse({pickupOtp: '4829'}).pickupOtp, '4829');
  assert.throws(() => VerifyOtpSchema.parse({pickupOtp: '48a9'}));
  assert.throws(() => VerifyOtpSchema.parse({pickupOtp: '123'}));
});
