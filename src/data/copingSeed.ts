/** Emotions offered on the Coping tab (a subset of the check-in emotions). */
export const COPING_EMOTIONS = ['Cemas', 'Sedih', 'Marah', 'Lelah', 'Kesepian', 'Stres'] as const;
export type CopingEmotion = (typeof COPING_EMOTIONS)[number];

export type BreathingPhase = { key: 'inhale' | 'hold' | 'exhale'; seconds: number };

export type CopingStep = { title: string; text: string };

export type CopingTechnique = {
  id: string;
  name: string;
  minutes: number;
  description: string;
  /** "guided" opens the step-by-step session; "journal" opens the private journal. */
  kind: 'guided' | 'journal';
  /** Label of the button that starts the session. */
  startLabel?: string;
  /** Timed breathing guide (the Figma designs cover this one). */
  breathing?: { rounds: number; phases: BreathingPhase[] };
  /** Untimed steps, shown one at a time. Not designed in Figma yet. */
  steps?: CopingStep[];
};

/**
 * Default order of the catalog (FR-25, FR-28). The server keeps the same list (backend/src/db.js).
 * Sources and their limits: docs/kurasi-teknik-coping.md.
 */
export const COPING_TECHNIQUES: CopingTechnique[] = [
  {
    id: 'napas-478',
    name: 'Napas 4–7–8',
    minutes: 2,
    description: 'Memberi ruang untuk melambat. Ikuti senyamannya.',
    kind: 'guided',
    startLabel: 'Mulai napas 4–7–8',
    breathing: {
      rounds: 4,
      phases: [
        { key: 'inhale', seconds: 4 },
        { key: 'hold', seconds: 7 },
        { key: 'exhale', seconds: 8 },
      ],
    },
  },
  {
    id: 'kembali-ke-sekitar',
    name: 'Kembali ke sekitar',
    minutes: 3,
    description: 'Perhatikan hal-hal yang bisa kamu lihat dan rasakan.',
    kind: 'guided',
    startLabel: 'Mulai latihan',
    steps: [
      { title: 'Lihat', text: 'Sebutkan 5 hal yang bisa kamu lihat di sekitarmu.' },
      { title: 'Sentuh', text: 'Rasakan 4 hal yang bisa kamu sentuh. Tekstur kain, meja, atau udara.' },
      { title: 'Dengar', text: 'Dengarkan 3 suara yang ada di sekitarmu.' },
      { title: 'Cium', text: 'Cari 2 aroma yang bisa kamu cium.' },
      { title: 'Rasakan', text: 'Perhatikan 1 rasa di mulutmu. Lalu tarik napas pelan.' },
    ],
  },
  {
    id: 'tulis-lalu-lepaskan',
    name: 'Tulis, lalu lepaskan',
    minutes: 5,
    description: 'Tuang isi kepala ke catatan pribadi.',
    kind: 'journal',
  },
  {
    id: 'relaksasi-otot',
    name: 'Relaksasi otot',
    minutes: 5,
    description: 'Tegangkan lalu lemaskan tubuh, bagian demi bagian.',
    kind: 'guided',
    startLabel: 'Mulai latihan',
    steps: [
      { title: 'Siap-siap', text: 'Duduk atau rebahan senyamannya. Lewati bagian tubuh yang sakit atau cedera.' },
      { title: 'Cara mainnya', text: 'Di tiap bagian: tegangkan sambil hitung sampai 5, lalu lepaskan. Ulangi tiga kali.' },
      { title: 'Kaki', text: 'Tekuk jari-jari kaki, lalu tegangkan betis dan paha.' },
      { title: 'Perut', text: 'Kencangkan perutmu, lalu biarkan lemas.' },
      { title: 'Tangan dan bahu', text: 'Kepalkan tangan dan tegangkan lengan. Setelah itu angkat bahu ke arah telinga.' },
      { title: 'Wajah', text: 'Rapatkan rahang, lalu pejamkan mata kuat-kuat. Lepaskan pelan-pelan.' },
      { title: 'Rasakan', text: 'Ambil tiga napas pelan. Perhatikan bagian tubuh yang sekarang terasa lebih ringan.' },
    ],
  },
  {
    id: 'napas-pelan',
    name: 'Napas pelan',
    minutes: 5,
    description: 'Tarik 5 hitungan, embuskan 5 hitungan. Tanpa menahan napas.',
    kind: 'guided',
    startLabel: 'Mulai latihan',
    // 30 rounds of 5 + 5 seconds = 5 minutes.
    breathing: {
      rounds: 30,
      phases: [
        { key: 'inhale', seconds: 5 },
        { key: 'exhale', seconds: 5 },
      ],
    },
  },
  {
    id: 'satu-langkah-kecil',
    name: 'Satu langkah kecil',
    minutes: 3,
    description: 'Pilih satu hal ringan yang tertunda, lalu mulai.',
    kind: 'guided',
    startLabel: 'Mulai latihan',
    steps: [
      { title: 'Ingat', text: 'Apa yang akhir-akhir ini kamu tunda? Bisa urusan harian, hal penting, atau hal yang kamu suka.' },
      { title: 'Pilih', text: 'Ambil yang paling ringan menurutmu sekarang. Nggak ada yang terlalu kecil.' },
      { title: 'Pecah', text: 'Kalau masih terasa berat, kecilkan lagi. Misalnya “rapikan kamar” jadi “rapikan meja”.' },
      { title: 'Mulai', text: 'Kerjakan sekarang beberapa menit, atau tentukan jam berapa hari ini.' },
    ],
  },
  {
    id: 'jeda-untuk-diri',
    name: 'Jeda untuk diri sendiri',
    minutes: 5,
    description: 'Bersikap lebih lembut ke diri sendiri saat lagi berat.',
    kind: 'guided',
    startLabel: 'Mulai latihan',
    steps: [
      { title: 'Pilih situasinya', text: 'Ingat satu hal yang lagi mengganggu. Pilih yang cukup berat, bukan yang paling berat.' },
      { title: 'Akui', text: 'Bilang pelan ke dirimu: “Ini lagi berat buatku.”' },
      { title: 'Kamu nggak sendiri', text: 'Ingatkan dirimu: “Orang lain juga pernah merasa begini.”' },
      { title: 'Baik ke diri', text: 'Letakkan tangan di dada, lalu bilang: “Semoga aku bisa baik pada diriku sendiri.”' },
    ],
  },
  {
    id: 'periksa-pikiran',
    name: 'Periksa pikiran',
    minutes: 5,
    description: 'Lihat lagi pikiran yang bikin cemas atau berat.',
    kind: 'guided',
    startLabel: 'Mulai latihan',
    steps: [
      { title: 'Tangkap', text: 'Pikiran apa yang lagi mengganggu? Coba ucapkan dalam satu kalimat.' },
      { title: 'Periksa', text: 'Seberapa mungkin itu terjadi? Apa buktinya? Ada penjelasan lain?' },
      { title: 'Sudut teman', text: 'Kalau temanmu punya pikiran yang sama, kamu bakal bilang apa ke dia?' },
      { title: 'Susun ulang', text: 'Coba buat kalimat yang lebih seimbang. Kalau belum bisa, nggak apa-apa.' },
    ],
  },
  {
    id: 'sapa-satu-orang',
    name: 'Sapa satu orang',
    minutes: 3,
    description: 'Terhubung lagi lewat satu pesan pendek.',
    kind: 'guided',
    startLabel: 'Mulai latihan',
    steps: [
      { title: 'Pilih orangnya', text: 'Siapa satu orang yang rasanya aman buat disapa? Teman, keluarga, atau kenalan.' },
      { title: 'Tulis pesan', text: 'Pendek saja. Misalnya: “Hai, lagi apa? Tiba-tiba keinget kamu.”' },
      { title: 'Kirim', text: 'Kirim lewat aplikasi chat-mu, lalu kembali ke sini.' },
      { title: 'Apa pun hasilnya', text: 'Kalau belum dibalas, itu bukan salahmu. Kamu sudah mencoba terhubung.' },
    ],
  },
  {
    id: 'redakan-amarah',
    name: 'Redakan amarah',
    minutes: 3,
    description: 'Beri jarak sebentar sebelum bereaksi.',
    kind: 'guided',
    startLabel: 'Mulai latihan',
    steps: [
      { title: 'Hitung', text: 'Hitung pelan sampai 10 sebelum melakukan atau membalas apa pun.' },
      { title: 'Napas', text: 'Tarik napas pelan, embuskan lebih pelan. Ulangi beberapa kali.' },
      { title: 'Salurkan', text: 'Kalau bisa, jalan kaki sebentar, atau cerita ke orang yang nggak terlibat.' },
      { title: 'Cek diri', text: 'Kalau marahnya membuatmu ingin menyakiti diri atau orang lain, tekan “Butuh bantuan?”.' },
    ],
  },
];

/**
 * Techniques suggested first for each emotion, best fit first, while the user has no results of
 * their own yet. The server keeps the same table (backend/src/routes/coping.js).
 */
export const EMOTION_TECHNIQUES: Record<CopingEmotion, string[]> = {
  Cemas: ['napas-478', 'kembali-ke-sekitar', 'napas-pelan', 'periksa-pikiran', 'relaksasi-otot'],
  Sedih: ['jeda-untuk-diri', 'satu-langkah-kecil', 'sapa-satu-orang', 'tulis-lalu-lepaskan', 'periksa-pikiran'],
  Marah: ['redakan-amarah', 'napas-pelan'],
  Lelah: ['relaksasi-otot', 'satu-langkah-kecil'],
  Kesepian: ['sapa-satu-orang', 'jeda-untuk-diri'],
  Stres: ['relaksasi-otot', 'napas-pelan', 'periksa-pikiran', 'jeda-untuk-diri'],
};

export function findTechnique(id: string | undefined): CopingTechnique | undefined {
  return COPING_TECHNIQUES.find((t) => t.id === id);
}
