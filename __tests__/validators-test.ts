import { validateDisplayName, validateEmail, validateLoginPassword, validateNewPassword } from '@/utils/validators';

describe('validasi form', () => {
  it('menolak email kosong dan format salah, menerima email benar', () => {
    expect(validateEmail('   ')).toBe('Isi emailmu dulu.');
    expect(validateEmail('nara@kampus')).toMatch('Format email');
    expect(validateEmail(' nara@kampus.ac.id ')).toBeNull();
  });

  it.each([
    ['', 'Buat kata sandi dulu.'],
    ['abc123', 'syarat'],
    ['hurufsaja', 'syarat'],
    ['123456789', 'syarat'],
    [`a1${'x'.repeat(71)}`, 'maksimal 72'],
  ])('menolak kata sandi baru "%s"', (value, message) => {
    expect(validateNewPassword(value)).toMatch(message);
  });

  it('menerima kata sandi yang memenuhi syarat', () => {
    expect(validateNewPassword('Rahasia123')).toBeNull();
  });

  it('untuk masuk cukup terisi; nama panggilan maksimal 40 karakter', () => {
    expect(validateLoginPassword('')).not.toBeNull();
    expect(validateLoginPassword('x')).toBeNull();
    expect(validateDisplayName('a'.repeat(40))).toBeNull();
    expect(validateDisplayName('a'.repeat(41))).not.toBeNull();
  });
});
