import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const BCRYPT_COST = 10;

export async function hashPasscode(passcode) {
  return bcrypt.hash(passcode, BCRYPT_COST);
}

export async function verifyPasscode(passcode, hash) {
  return bcrypt.compare(passcode, hash);
}

export function signSessionToken(payload, secret, expiresIn) {
  return jwt.sign(payload, secret, { expiresIn });
}

export function verifySessionToken(token, secret) {
  return jwt.verify(token, secret);
}

export function hashApiToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateApiToken() {
  const randomPart = crypto.randomBytes(24).toString('base64url');
  const rawToken = `ec_${randomPart}`;
  const prefix = rawToken.slice(0, 12);
  const hash = hashApiToken(rawToken);
  return { rawToken, prefix, hash };
}
