import crypto from 'node:crypto';
import {Router} from 'express';
import {z} from 'zod';
import {env} from '../config/env.js';
import {prisma} from '../db/prisma.js';
import {
  normalizePhone,
  requireAuth,
  signAuthToken,
  type AppLanguageCode,
  type AppUserRole,
} from '../middleware/auth.js';
import {isSmtpConfigured, maskEmail, sendOtpEmail} from '../services/mailer.js';

const RoleSchema = z.enum(['BUYER', 'VENDOR']);
const LanguageSchema = z.enum(['en', 'te', 'hi']);

const RequestOtpSchema = z.object({
  phone: z.string().min(8).max(20),
  email: z.string().trim().email('Enter a valid email address.').max(160).optional(),
  role: RoleSchema.default('BUYER'),
  language: LanguageSchema.default('en'),
});

const VerifyOtpSchema = z.object({
  phone: z.string().min(8).max(20),
  email: z.string().trim().email().max(160).optional(),
  otp: z.string().regex(/^\d{4}$/, 'OTP must be 4 digits'),
  role: RoleSchema.default('BUYER'),
  language: LanguageSchema.default('en'),
  displayName: z.string().trim().max(120).optional(),
});

const UpdateRoleSchema = z.object({
  role: RoleSchema,
  language: LanguageSchema.optional(),
});

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 20 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

interface PendingOtpRecord {
  code: string;
  email?: string;
  role: AppUserRole;
  language: AppLanguageCode;
  expiresAt: number;
  createdAt: number;
  attempts: number;
  channel: 'email' | 'demo';
}

// In-memory OTP store (keyed by normalized E.164 phone); replace with Redis for multi-instance prod.
const otpStore = new Map<string, PendingOtpRecord>();

async function withDbRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /Can't reach database server|P1001|ECONNRESET|ETIMEDOUT/i.test(msg);
      if (!isTransient || i === retries) throw err;
      await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  }
  throw lastErr;
}

function generateRealOtp(): string {
  return String(crypto.randomInt(1000, 10000));
}

export const authRouter = Router();

authRouter.post('/request-otp', async (req, res, next) => {
  try {
    const body = RequestOtpSchema.parse(req.body);
    const normalized = normalizePhone(body.phone);
    if (!normalized) {
      res.status(400).json({
        error: 'INVALID_PHONE',
        message: 'Enter a valid 10-digit Indian mobile number or E.164 phone number.',
      });
      return;
    }

    // Prevent mixing Buyer and Vendor accounts on the same phone number
    try {
      const existingUser = await prisma.user.findUnique({
        where: {phone: normalized},
        select: {role: true},
      });
      if (existingUser && existingUser.role !== body.role) {
        const currentLabel = existingUser.role === 'VENDOR' ? 'Vendor' : 'Buyer';
        res.status(409).json({
          error: 'ROLE_MISMATCH',
          message: `This mobile number is already registered as a ${currentLabel} account. Select ${currentLabel} or use a different mobile number.`,
        });
        return;
      }
    } catch {
      // Allow OTP check to proceed gracefully if DB check is momentarily unavailable
    }

    const existing = otpStore.get(normalized);
    if (existing && Date.now() - existing.createdAt < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - existing.createdAt)) / 1000);
      res.status(429).json({
        error: 'OTP_COOLDOWN',
        message: `Please wait ${waitSec}s before requesting another OTP.`,
      });
      return;
    }

    // Real Gmail SMTP OTP flow when email is provided
    if (body.email) {
      if (!isSmtpConfigured()) {
        res.status(503).json({
          error: 'SMTP_NOT_CONFIGURED',
          message:
            'Gmail SMTP is not configured yet. Add SMTP_USER=yourname@gmail.com and SMTP_PASS=<16-char app password> to backend/.env.',
        });
        return;
      }

      const code = generateRealOtp();
      try {
        await sendOtpEmail({
          to: body.email,
          otp: code,
          role: body.role,
          expiresInMinutes: 5,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'SMTP delivery failed';
        res.status(502).json({
          error: 'EMAIL_SEND_FAILED',
          message: `Could not send OTP email via Gmail SMTP: ${msg}`,
        });
        return;
      }

      otpStore.set(normalized, {
        code,
        email: body.email,
        role: body.role,
        language: body.language,
        expiresAt: Date.now() + OTP_TTL_MS,
        createdAt: Date.now(),
        attempts: 0,
        channel: 'email',
      });

      res.json({
        ok: true,
        phone: normalized,
        channel: 'email',
        maskedEmail: maskEmail(body.email),
        expiresInSeconds: 300,
      });
      return;
    }

    // Dev fallback (no email entered)
    if (env.NODE_ENV === 'production') {
      res.status(400).json({
        error: 'EMAIL_REQUIRED',
        message: 'Enter your email address to receive a real 4-digit OTP.',
      });
      return;
    }

    const code = env.DEMO_OTP_CODE;
    otpStore.set(normalized, {
      code,
      role: body.role,
      language: body.language,
      expiresAt: Date.now() + OTP_TTL_MS,
      createdAt: Date.now(),
      attempts: 0,
      channel: 'demo',
    });

    res.json({
      ok: true,
      phone: normalized,
      channel: 'demo',
      expiresInSeconds: 300,
      demoOtpHint: code,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-otp', async (req, res, next) => {
  try {
    const body = VerifyOtpSchema.parse(req.body);
    const normalized = normalizePhone(body.phone);
    if (!normalized) {
      res.status(400).json({
        error: 'INVALID_PHONE',
        message: 'Invalid mobile number format.',
      });
      return;
    }

    const pending = otpStore.get(normalized);
    if (pending) {
      if (pending.expiresAt <= Date.now()) {
        otpStore.delete(normalized);
        res.status(401).json({
          error: 'OTP_EXPIRED',
          message: 'OTP has expired. Please request a new code.',
        });
        return;
      }

      if (pending.attempts >= MAX_VERIFY_ATTEMPTS) {
        otpStore.delete(normalized);
        res.status(429).json({
          error: 'OTP_LOCKED',
          message: 'Too many wrong attempts. Please request a new OTP.',
        });
        return;
      }

      if (pending.code !== body.otp) {
        pending.attempts += 1;
        res.status(401).json({
          error: 'INVALID_OTP',
          message: `Incorrect OTP. ${MAX_VERIFY_ATTEMPTS - pending.attempts} attempts left.`,
        });
        return;
      }
    } else {
      const isDevFallbackMatch =
        env.NODE_ENV !== 'production' && !body.email && body.otp === env.DEMO_OTP_CODE;
      if (!isDevFallbackMatch) {
        res.status(401).json({
          error: 'INVALID_OTP',
          message: 'No active OTP found. Please request a new code.',
        });
        return;
      }
    }

    const role: AppUserRole = pending?.role ?? body.role;
    const language: AppLanguageCode = pending?.language ?? body.language;

    try {
      const existingUser = await withDbRetry(() =>
        prisma.user.findUnique({
          where: {phone: normalized},
          select: {id: true, role: true},
        }),
      );

      if (existingUser && existingUser.role !== role) {
        otpStore.delete(normalized);
        const currentLabel = existingUser.role === 'VENDOR' ? 'Vendor' : 'Buyer';
        res.status(409).json({
          error: 'ROLE_MISMATCH',
          message: `This mobile number is already registered as a ${currentLabel} account. Select ${currentLabel} or use a different mobile number.`,
        });
        return;
      }

      const user = await withDbRetry(() =>
        existingUser
          ? prisma.user.update({
              where: {id: existingUser.id},
              data: {
                language,
                isVerified: true,
                lastLoginAt: new Date(),
                ...(body.displayName ? {displayName: body.displayName} : {}),
              },
            })
          : prisma.user.create({
              data: {
                phone: normalized,
                role,
                language,
                displayName: body.displayName ?? null,
                isVerified: true,
                lastLoginAt: new Date(),
              },
            }),
      );

      // Only consume the OTP AFTER the database write succeeds so transient drops don't burn a valid code
      otpStore.delete(normalized);

      const token = signAuthToken({
        sub: user.id,
        phone: user.phone,
        role: user.role,
        language: user.language,
      });

      res.json({
        token,
        user: {
          id: user.id,
          phone: user.phone,
          role: user.role,
          language: user.language,
          displayName: user.displayName,
          isVerified: user.isVerified,
        },
      });
    } catch {
      res.status(503).json({
        error: 'DATABASE_UNAVAILABLE',
        message:
          'Could not reach Supabase database (IPv6 dropped temporarily). Your OTP is still valid — tap Verify again in a moment.',
      });
    }
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: {id: req.auth!.userId},
      select: {
        id: true,
        phone: true,
        role: true,
        language: true,
        displayName: true,
        isVerified: true,
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'Authenticated user record was not found.',
      });
      return;
    }

    res.json({user});
  } catch {
    res.status(503).json({
      error: 'DATABASE_UNAVAILABLE',
      message: 'PostgreSQL + PostGIS database is unreachable.',
    });
  }
});

authRouter.patch('/role', requireAuth, async (req, res, next) => {
  try {
    const body = UpdateRoleSchema.parse(req.body);

    const updated = await prisma.user.update({
      where: {id: req.auth!.userId},
      data: {
        role: body.role,
        ...(body.language ? {language: body.language} : {}),
      },
      select: {
        id: true,
        phone: true,
        role: true,
        language: true,
        displayName: true,
        isVerified: true,
      },
    });

    const token = signAuthToken({
      sub: updated.id,
      phone: updated.phone,
      role: updated.role,
      language: updated.language,
    });

    res.json({token, user: updated});
  } catch (err) {
    next(err);
  }
});
