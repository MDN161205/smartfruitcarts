import type {NextFunction, Request, Response} from 'express';
import jwt, {type SignOptions} from 'jsonwebtoken';
import {env} from '../config/env.js';

export type AppUserRole = 'BUYER' | 'VENDOR';
export type AppLanguageCode = 'en' | 'te' | 'hi';

export interface AuthTokenPayload {
  sub: string;
  phone: string;
  role: AppUserRole;
  language: AppLanguageCode;
}

export interface AuthContext {
  userId: string;
  phone: string;
  role: AppUserRole;
  language: AppLanguageCode;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Normalizes Indian 10-digit or +91-prefixed mobile numbers to E.164 (`+91XXXXXXXXXX`).
 * Returns null if the phone number is invalid.
 */
export function normalizePhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s()-]/g, '');

  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }

  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return `+${digits}`;
  }

  return null;
}

export function signAuthToken(
  payload: AuthTokenPayload,
  secret: string = env.JWT_SECRET,
  expiresIn: string = env.JWT_EXPIRES_IN,
): string {
  const options: SignOptions = {
    expiresIn: expiresIn as SignOptions['expiresIn'],
    issuer: 'smartcart-api',
    audience: 'smartcart-app',
  };
  return jwt.sign(payload, secret, options);
}

export function verifyAuthToken(token: string, secret: string = env.JWT_SECRET): AuthContext {
  const decoded = jwt.verify(token, secret, {
    issuer: 'smartcart-api',
    audience: 'smartcart-app',
  });

  if (typeof decoded !== 'object' || decoded === null) {
    throw new Error('Invalid token payload');
  }

  const sub = typeof decoded.sub === 'string' ? decoded.sub : '';
  const phone = typeof decoded.phone === 'string' ? decoded.phone : '';
  const role = decoded.role;
  const language = decoded.language;

  if (!sub || !phone || !normalizePhone(phone)) {
    throw new Error('Missing or invalid phone/subject claim');
  }
  if (role !== 'BUYER' && role !== 'VENDOR') {
    throw new Error('Missing or invalid role claim');
  }
  const normalizedLang: AppLanguageCode =
    language === 'te' || language === 'hi' || language === 'en' ? language : 'en';

  return {
    userId: sub,
    phone,
    role,
    language: normalizedLang,
  };
}

function extractBearerToken(headerValue?: string): string | null {
  if (!headerValue) return null;
  const [scheme, token] = headerValue.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
    return null;
  }
  return token;
}

/**
 * Requires a valid Bearer JWT with normalized phone and valid role (`BUYER` | `VENDOR`).
 */
export function createRequireAuth(secret: string = env.JWT_SECRET) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Missing or malformed Authorization Bearer token.',
      });
      return;
    }

    try {
      req.auth = verifyAuthToken(token, secret);
      next();
    } catch (err) {
      const isExpired = err instanceof jwt.TokenExpiredError;
      res.status(401).json({
        error: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
        message: isExpired ? 'Session token has expired.' : 'Invalid authentication token.',
      });
    }
  };
}

/**
 * Attaches `req.auth` when a valid Bearer token is provided; ignores missing tokens.
 */
export function createOptionalAuth(secret: string = env.JWT_SECRET) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      next();
      return;
    }
    try {
      req.auth = verifyAuthToken(token, secret);
    } catch {
      req.auth = undefined;
    }
    next();
  };
}

/**
 * Enforces that the authenticated user holds one of the allowed roles (`BUYER` / `VENDOR`).
 */
export function requireRole(...allowedRoles: AppUserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication required before role verification.',
      });
      return;
    }

    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }

    next();
  };
}

export const requireAuth = createRequireAuth();
export const optionalAuth = createOptionalAuth();
