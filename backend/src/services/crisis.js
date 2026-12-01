/**
 * First safety net for the "tell me what's going on" feature: words that suggest a risk of
 * self-harm. When it matches, the text is NOT sent to the AI and the app opens crisis help.
 *
 * A word list can never be complete and can match harmless sentences. That is accepted on
 * purpose (showing help once too often is the safer mistake), and the "Butuh bantuan?" button
 * stays visible everywhere. Keep this list the same as src/utils/crisis.ts in the app.
 */
const PHRASES = [
  'bunuh diri',
  'bundir',
  'gantung diri',
  'akhiri hidup',
  'mengakhiri hidup',
  'akhiri semuanya',
  'menyakiti diri',
  'nyakitin diri',
  'sakiti diri',
  'melukai diri',
  'lukai diri',
  'nyilet',
  'silet tangan',
  'sayat tangan',
  'overdosis',
  'lebih baik mati',
  'mending mati',
  'self harm',
  'selfharm',
  'suicide',
  'suicidal',
  'kill myself',
  'end my life',
  'want to die',
];

const NOT = '(?:tidak|tak|nggak|ngga|enggak|engga|gak|ga|gk)';
const WANT = '(?:mau|ingin|pengen|pengin|pingin|kuat)';

const PATTERNS = [
  // "ingin mati", "pengen mati aja", "mau mati"
  /\b(?:mau|ingin|pengen|pengin|pingin)\s+(?:cepat\s+|segera\s+)?mati\b/,
  // "nggak mau hidup lagi", "gak kuat hidup"
  new RegExp(`\\b${NOT}\\s+${WANT}\\s+(?:lagi\\s+)?hidup\\b`),
  // "capek hidup", "lelah hidup"
  /\b(?:capek|cape|lelah|muak|bosan)\s+(?:untuk\s+)?hidup\b/,
];

export function showsCrisisRisk(text) {
  const normal = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return PHRASES.some((phrase) => normal.includes(phrase)) || PATTERNS.some((pattern) => pattern.test(normal));
}
