import dotenv from 'dotenv';
import {z} from 'zod';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://smartcart:smartcart_dev_password@localhost:5432/smartcart?schema=public'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default('smartcart-dev-only-jwt-secret-change-me'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DEMO_OTP_CODE: z
    .string()
    .regex(/^\d{4}$/, 'DEMO_OTP_CODE must be exactly 4 digits')
    .default('4829'),
  GEMINI_API_KEY: z.string().optional(),
  FLASH_CRON_SCHEDULE: z.string().default('30 19 * * *'),
  FLASH_CRON_TIMEZONE: z.string().default('Asia/Kolkata'),
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (
  parsed.data.NODE_ENV === 'production' &&
  parsed.data.JWT_SECRET === 'smartcart-dev-only-jwt-secret-change-me'
) {
  throw new Error('Production requires an explicit JWT_SECRET environment variable.');
}

export const env = parsed.data;
