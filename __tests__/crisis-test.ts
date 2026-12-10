import { showsCrisisRisk } from '@/utils/crisis';

describe('deteksi kata krisis', () => {
  it.each([
    'aku pengen mati aja',
    'Aku MAU BUNUH DIRI!',
    'gak kuat hidup lagi',
    'capek hidup, sumpah',
    'i want to die',
  ])('menandai "%s"', (text) => {
    expect(showsCrisisRisk(text)).toBe(true);
  });

  it.each(['tugasku banyak banget', 'hidupku lagi sibuk', 'baterai hp mati', ''])('tidak menandai "%s"', (text) => {
    expect(showsCrisisRisk(text)).toBe(false);
  });
});
