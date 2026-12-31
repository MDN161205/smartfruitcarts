import assert from 'node:assert/strict';
import test from 'node:test';
import type {Request, Response} from 'express';
import {
  createOptionalAuth,
  createRequireAuth,
  normalizePhone,
  requireRole,
  signAuthToken,
  verifyAuthToken,
} from '../src/middleware/auth.js';

const TEST_SECRET = 'unit-test-secret-key-at-least-16-chars';

function createMockRes() {
  let statusCode = 200;
  let body: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
  };
}

test('normalizePhone normalizes valid Indian and E.164 numbers', () => {
  assert.equal(normalizePhone('9876543210'), '+919876543210');
  assert.equal(normalizePhone('98765 43210'), '+919876543210');
  assert.equal(normalizePhone('+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhone('919876543210'), '+919876543210');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone('5123456789'), null);
});

test('signAuthToken and verifyAuthToken round-trip claims', () => {
  const token = signAuthToken(
    {
      sub: '11111111-1111-1111-1111-111111111111',
      phone: '+919876543210',
      role: 'VENDOR',
      language: 'te',
    },
    TEST_SECRET,
    '1h',
  );

  const auth = verifyAuthToken(token, TEST_SECRET);
  assert.deepEqual(auth, {
    userId: '11111111-1111-1111-1111-111111111111',
    phone: '+919876543210',
    role: 'VENDOR',
    language: 'te',
  });
});

test('requireAuth rejects missing or invalid Bearer tokens', () => {
  const middleware = createRequireAuth(TEST_SECRET);

  const missing = createMockRes();
  let nextCalled = false;
  middleware({headers: {}} as Request, missing.res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(missing.getStatus(), 401);
  assert.equal(missing.getBody().error, 'UNAUTHORIZED');

  const invalid = createMockRes();
  middleware(
    {headers: {authorization: 'Bearer not-a-jwt'}} as Request,
    invalid.res,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(nextCalled, false);
  assert.equal(invalid.getStatus(), 401);
  assert.equal(invalid.getBody().error, 'INVALID_TOKEN');
});

test('requireAuth populates req.auth and requireRole enforces RBAC', () => {
  const token = signAuthToken(
    {
      sub: '22222222-2222-2222-2222-222222222222',
      phone: '+919876543211',
      role: 'BUYER',
      language: 'en',
    },
    TEST_SECRET,
    '1h',
  );

  const req = {headers: {authorization: `Bearer ${token}`}} as Request;
  const authRes = createMockRes();
  let authedNext = false;

  createRequireAuth(TEST_SECRET)(req, authRes.res, () => {
    authedNext = true;
  });

  assert.equal(authedNext, true);
  assert.equal(req.auth?.role, 'BUYER');
  assert.equal(req.auth?.phone, '+919876543211');

  // Vendor-only guard rejects buyer with 403
  const forbiddenRes = createMockRes();
  let vendorNext = false;
  requireRole('VENDOR')(req, forbiddenRes.res, () => {
    vendorNext = true;
  });
  assert.equal(vendorNext, false);
  assert.equal(forbiddenRes.getStatus(), 403);
  assert.equal(forbiddenRes.getBody().error, 'FORBIDDEN');

  // Buyer guard allows buyer
  const allowedRes = createMockRes();
  let buyerNext = false;
  requireRole('BUYER')(req, allowedRes.res, () => {
    buyerNext = true;
  });
  assert.equal(buyerNext, true);
});

test('optionalAuth allows unauthenticated requests without error', () => {
  const req = {headers: {}} as Request;
  const mock = createMockRes();
  let nextCalled = false;

  createOptionalAuth(TEST_SECRET)(req, mock.res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.auth, undefined);
});
