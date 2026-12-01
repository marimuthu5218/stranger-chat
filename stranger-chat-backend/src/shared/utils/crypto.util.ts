import crypto from 'crypto';
import { env } from '../../config/env.config';

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function buildFingerprintHash(ip: string | undefined, userAgent: string | undefined): string {
  const normalizedIp = (ip || 'unknown').trim().toLowerCase();
  const normalizedUa = (userAgent || 'unknown').trim().toLowerCase();
  return crypto
    .createHmac('sha256', env.FINGERPRINT_SALT)
    .update(`${normalizedIp}|${normalizedUa}`)
    .digest('hex');
}

export function generateRandomToken(bytes: number = 48): string {
  return crypto.randomBytes(bytes).toString('hex');
}