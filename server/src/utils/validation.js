const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSCODE_REGEX = /^\d{6}$/;
const ALLOWED_COLORS = new Set([
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'slate',
]);

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function isValidEmail(email) {
  const normalized = normalizeEmail(email);
  return normalized.length <= 255 && EMAIL_REGEX.test(normalized);
}

export function isValidPasscode(passcode) {
  return PASSCODE_REGEX.test(String(passcode ?? '').trim());
}

export function isValidListColor(color) {
  return ALLOWED_COLORS.has(String(color ?? ''));
}

export function slugify(text) {
  const base = String(text ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (base || 'list').slice(0, 120);
}

export function extractStandaloneHttpUrl(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeCsvCell(value) {
  const str = String(value ?? '');
  const escaped = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${escaped.replace(/"/g, '""')}"`;
}

export function safeJsonParse(raw, fallback = null) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
