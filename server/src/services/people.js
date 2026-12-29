// Shared checks and helpers for creating people accounts (students, parents).
import crypto from 'node:crypto';

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;

export const cleanEmail = (value) => String(value ?? '').trim().toLowerCase();
export const cleanText = (value) => String(value ?? '').trim();

// Accepts things like "+91 98765 43210", "98765-43210", "0123456789". Returns '' when empty, null when invalid.
export function cleanPhone(value) {
  const text = cleanText(value);
  if (!text) return '';
  const digits = text.replace(/\D/g, '');
  if (!/^\+?[\d\s().-]+$/.test(text) || digits.length < 7 || digits.length > 15) return null;
  return text.replace(/\s+/g, ' ');
}

const WORDS = ['maple', 'river', 'cedar', 'sunny', 'amber', 'coral', 'lotus', 'pearl', 'tiger', 'cloud', 'olive', 'mango', 'stone', 'brook', 'piano', 'comet', 'lemon', 'ocean', 'quill', 'robin', 'sable', 'tulip', 'velvet', 'willow'];
const pick = () => WORDS[crypto.randomInt(WORDS.length)];
// Readable starting password, e.g. "cedar-lotus-47"
export const generatePassword = () => `${pick()}-${pick()}-${crypto.randomInt(10, 100)}`;
