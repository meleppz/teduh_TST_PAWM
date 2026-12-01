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

/** For registration: the rule the server also enforces. */
export function validateNewPassword(value: string): string | null {
  if (!value) return 'Buat kata sandi dulu.';
  if (value.length < PASSWORD_MIN_LENGTH) return `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter.`;
  if (value.length > 72) return 'Kata sandi maksimal 72 karakter.';
  return null;
}

/** For login: only check that something was typed, the server decides if it is right. */
export function validateLoginPassword(value: string): string | null {
  return value ? null : 'Isi kata sandimu dulu.';
}

export function validateDisplayName(value: string): string | null {
  return value.trim().length > NAME_MAX_LENGTH ? `Nama maksimal ${NAME_MAX_LENGTH} karakter.` : null;
}
