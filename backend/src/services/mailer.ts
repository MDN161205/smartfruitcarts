import nodemailer from 'nodemailer';
import {env} from '../config/env.js';

export interface OtpEmailResult {
  sent: true;
  messageId: string;
}

export function isSmtpConfigured(): boolean {
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS?.replace(/\s+/g, '');
  return Boolean(user && pass && user.includes('@'));
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export async function sendOtpEmail(options: {
  to: string;
  otp: string;
  role: 'BUYER' | 'VENDOR';
  expiresInMinutes: number;
}): Promise<OtpEmailResult> {
  if (!isSmtpConfigured()) {
    throw new Error(
      'SMTP_USER (your Gmail address) and SMTP_PASS (16-char Google App Password) must be set in backend/.env.',
    );
  }

  const user = env.SMTP_USER!.trim();
  const pass = env.SMTP_PASS!.replace(/\s+/g, '');
  const port = env.SMTP_PORT;

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {user, pass},
  });

  const roleLabel = options.role === 'VENDOR' ? 'Vendor (Pushcart Owner)' : 'Buyer (Shopper)';
  const fromAddress = env.SMTP_FROM?.trim() || `SmartCart <${user}>`;

  const info = await transporter.sendMail({
    from: fromAddress,
    to: options.to,
    subject: `${options.otp} is your SmartCart login OTP`,
    text: [
      `Your SmartCart verification code is: ${options.otp}`,
      ``,
      `Role: ${roleLabel}`,
      `This code expires in ${options.expiresInMinutes} minutes.`,
      ``,
      `If you did not request this code, you can safely ignore this email.`,
    ].join('\n'),
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 460px; margin: 0 auto; background: #F8FAFC; padding: 24px; border-radius: 16px; border: 1px solid #E2E8F0;">
        <div style="background: #006E2D; color: #FFFFFF; padding: 14px 18px; border-radius: 12px; font-size: 20px; font-weight: 800;">
          SmartCart
        </div>
        <div style="background: #FFFFFF; padding: 24px; border-radius: 12px; margin-top: 16px; border: 1px solid #E2E8F0;">
          <p style="margin: 0 0 8px; color: #0F172A; font-size: 16px; font-weight: 700;">
            Your Login Verification Code
          </p>
          <p style="margin: 0 0 18px; color: #475569; font-size: 14px;">
            Use this 4-digit OTP to continue as <strong>${roleLabel}</strong>:
          </p>
          <div style="background: #F0FDF4; border: 2px dashed #006E2D; border-radius: 12px; padding: 16px; text-align: center; font-size: 36px; font-weight: 800; letter-spacing: 12px; color: #006E2D;">
            ${options.otp}
          </div>
          <p style="margin: 18px 0 0; color: #475569; font-size: 12px;">
            Valid for <strong>${options.expiresInMinutes} minutes</strong>. Never share this OTP with anyone.
          </p>
        </div>
      </div>
    `,
  });

  return {sent: true, messageId: info.messageId};
}
