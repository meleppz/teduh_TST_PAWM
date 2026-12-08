const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const PASSWORD_MIN_LENGTH = 8;
export const NAME_MAX_LENGTH = 40;

/** Each validator returns an error message, or null when the value is fine. */

export function validateEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return 'Isi emailmu dulu.';
  if (!EMAIL.test(email)) return 'Format email belum benar, misalnya nama@email.com.';
  return null;
}

/** What a new password needs. The registration form ticks these off while typing. */
export const PASSWORD_RULES = [
  { label: `Minimal ${PASSWORD_MIN_LENGTH} karakter`, test: (value: string) => value.length >= PASSWORD_MIN_LENGTH },
  { label: 'Ada huruf', test: (value: string) => /[A-Za-z]/.test(value) },
  { label: 'Ada angka', test: (value: string) => /\d/.test(value) },
];

/** For registration: the same rules the server enforces. */
export function validateNewPassword(value: string): string | null {
  if (!value) return 'Buat kata sandi dulu.';
  if (value.length > 72) return 'Kata sandi maksimal 72 karakter.';
  if (!PASSWORD_RULES.every((rule) => rule.test(value))) return 'Kata sandi belum memenuhi syarat di bawah.';
  return null;
}

/** For login: only check that something was typed, the server decides if it is right. */
export function validateLoginPassword(value: string): string | null {
  return value ? null : 'Isi kata sandimu dulu.';
}

export function validateDisplayName(value: string): string | null {
  return value.trim().length > NAME_MAX_LENGTH ? `Nama maksimal ${NAME_MAX_LENGTH} karakter.` : null;
}
