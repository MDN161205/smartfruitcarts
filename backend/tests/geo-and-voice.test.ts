import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildGeminiVoiceParseRequest,
  parseGeminiVoiceOutput,
  VOICE_PARSE_JSON_SCHEMA,
} from '../src/prompts/voiceStockParser.js';
import {
  DEFAULT_NEARBY_RADIUS_METERS,
  NearbyQuerySchema,
  PingCartSchema,
} from '../src/routes/carts.js';

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

test('mock-carts.json seeds 12 pushcarts with 10 inside 2000m and 2 outside', () => {
  const dataPath = path.resolve(import.meta.dirname, '..', 'prisma', 'mock-carts.json');
  const carts = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as Array<{
    name: string;
    latitude: number;
    longitude: number;
    listings: unknown[];
  }>;

  assert.equal(carts.length, 12);

  const centerLat = 17.385;
  const centerLng = 78.4867;
  const distances = carts.map((c) => haversineMeters(centerLat, centerLng, c.latitude, c.longitude));
  const inside = distances.filter((d) => d <= 2000);
  const outside = distances.filter((d) => d > 2000);

  assert.equal(inside.length, 10, `Expected 10 carts <= 2000m, got ${inside.length}`);
  assert.equal(outside.length, 2, `Expected 2 carts > 2000m, got ${outside.length}`);
  for (const cart of carts) {
    assert.ok(cart.listings.length > 0, `${cart.name} must have at least one listing`);
  }
});

test('NearbyQuerySchema defaults radiusMeters to 2000 and validates coords', () => {
  assert.equal(DEFAULT_NEARBY_RADIUS_METERS, 2000);

  const parsed = NearbyQuerySchema.parse({lat: '17.3850', lng: '78.4867'});
  assert.equal(parsed.lat, 17.385);
  assert.equal(parsed.lng, 78.4867);
  assert.equal(parsed.radiusMeters, 2000);
  assert.equal(parsed.flashOnly, false);

  const filtered = NearbyQuerySchema.parse({
    lat: 17.385,
    lng: 78.4867,
    flashOnly: 'true',
    fruit: 'mango',
  });
  assert.equal(filtered.flashOnly, true);
  assert.equal(filtered.fruit, 'mango');

  assert.throws(() => NearbyQuerySchema.parse({lat: 120, lng: 78.4867}));
});

test('PingCartSchema validates GPS coordinates and optional flags', () => {
  const valid = PingCartSchema.parse({
    lat: 17.3871,
    lng: 78.4869,
    isOpen: true,
    isFlashDeal: false,
  });
  assert.equal(valid.lat, 17.3871);
  assert.equal(valid.lng, 78.4869);
  assert.equal(valid.isOpen, true);

  assert.throws(() => PingCartSchema.parse({lat: 17.3871, lng: 200}));
  assert.throws(() => PingCartSchema.parse({cartId: 'not-a-uuid', lat: 17.3, lng: 78.4}));
});

test('Gemini Flash voice parse request & schema enforce {fruit_name, quantity_kg, price_per_kg}', () => {
  const req = buildGeminiVoiceParseRequest({
    transcript: 'అరటిపళ్ళు 10 కిలోలు 40 రూపాయలు',
    locale: 'te-IN',
  });

  assert.equal(req.model, 'gemini-3.5-flash-lite');
  assert.equal(req.response_format.mime_type, 'application/json');
  assert.deepEqual(req.response_format.schema, VOICE_PARSE_JSON_SCHEMA);
  assert.deepEqual(VOICE_PARSE_JSON_SCHEMA.required, [
    'fruit_name',
    'quantity_kg',
    'price_per_kg',
  ]);

  const parsed = parseGeminiVoiceOutput('```json\n{"fruit_name":"banana","quantity_kg":10,"price_per_kg":40}\n```');
  assert.deepEqual(parsed, {fruit_name: 'banana', quantity_kg: 10, price_per_kg: 40});

  const partial = parseGeminiVoiceOutput('{"fruit_name":"pomegranate","quantity_kg":null,"price_per_kg":110}');
  assert.equal(partial.quantity_kg, null);
  assert.equal(partial.price_per_kg, 110);

  assert.throws(() =>
    parseGeminiVoiceOutput('{"fruit_name":"dragonfruit","quantity_kg":5,"price_per_kg":80}'),
  );
});
