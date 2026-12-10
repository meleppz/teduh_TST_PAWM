# Teduh

Aplikasi refleksi mood untuk mahasiswa: check-in harian, pola yang teramati dari catatan sendiri, WHO-5, latihan coping, dan jurnal pribadi. Dibuat untuk Tugas Besar TST × PAWM (II3160 dan II3140).

Teduh bukan alat diagnosis dan bukan pengganti bantuan profesional.

## Anggota kelompok

| NIM | Nama |
|---|---|
| 18224034 | Wa Ode Amerta Lambelu Jamaluddin |
| 18224048 | Melvin Irsyad Kuncoro |

## Fitur

- **Check-in mood:** skor, energi, emosi, dan konteks. Bisa diisi mundur sampai 14 hari.
- **Ritmemu:** riwayat per minggu atau bulan, rata-rata mood, dan hasil WHO-5.
- **Wawasan:** pola per konteks setelah 14 check-in.
- **Coping:** latihan terpandu, serta saran latihan berbantuan AI (usia 18+, dengan persetujuan).
- **Jurnal:** hanya tersimpan di ponsel.
- **Bantuan krisis, pengingat harian, dan tema warna.**
- **Akun (opsional):** daftar, masuk, lupa dan ganti kata sandi, cadangan ke server, hapus akun.
- **Bisa tanpa akun dan tanpa internet** untuk fitur dasarnya; data disimpan di ponsel (SQLite).

## Integrasi kelompok lain

| Layanan | Dipakai untuk |
|---|---|
| TidurKu (kelompok nomtan) | Data tidur pengguna yang menautkan akun, dan rata-rata skor tidur kota |
| Healthify | Daftar obat pengguna yang menautkan akun, dan prakiraan cuaca kota |

Kota ditentukan di ponsel sebagai kota terdekat dari lokasi (dengan izin). Yang dikirim ke server hanya nama kota, dari 15 kota yang didukung.

Teduh juga menyediakan API untuk kelompok lain (ringkasan wellbeing dengan izin pengguna dan indeks agregat anonim). Lihat [backend/README.md](backend/README.md).

## Struktur repositori

```text
src/
  app/          layar (Expo Router; tiap berkas satu layar)
  components/   komponen tampilan
  services/     logika, database lokal, dan pemanggilan API
  context/      sesi masuk
backend/        microservice (Express + SQLite), Docker, OpenAPI, tes
docs/           kurasi teknik coping
assets/         ikon, gambar, dan maskot
```

## Menjalankan aplikasi

Butuh Node.js 22.12 atau lebih baru.

```bash
npm install
cp .env.example .env     # isi alamat server; kosong = aplikasi tetap jalan tanpa fitur akun
npx expo start
```

| Variabel | Isi |
|---|---|
| `EXPO_PUBLIC_API_URL` | Alamat microservice Teduh, misalnya `https://teduh.stei.site/api` |
| `EXPO_PUBLIC_HEALTHIFY_URL` | Alamat API Healthify (ada nilai bawaan) |
| `EXPO_PUBLIC_TIDURKU_URL` | Alamat API TidurKu (ada nilai bawaan) |

Jangan menaruh rahasia di variabel `EXPO_PUBLIC_`: nilainya ikut masuk ke dalam aplikasi.

Teknologi: Expo SDK 58, React Native, Expo Router, TypeScript.

## Membuat APK

Build di cloud memakai EAS, dengan profil `release` di [eas.json](eas.json):

```bash
npx eas-cli@latest build -p android --profile release
```

## Backend

```bash
cd backend
npm install
cp .env.example .env     # isi JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run dev              # dokumentasi API: http://localhost:3000/api/docs
npm test
```

Server produksi: `https://teduh.stei.site/api`, berjalan di STB di belakang Cloudflare Tunnel. Cara deploy dan backup ada di [backend/README.md](backend/README.md).

## Pemeriksaan sebelum commit

```bash
npx tsc --noEmit
npx expo lint
npm test               # unit test Jest aplikasi (tambah -- --coverage untuk cakupan)
cd backend && npm test
```

## Privasi

- Jurnal tidak pernah dikirim ke server.
- Tanpa akun, tidak ada catatan yang dicadangkan.
- Cadangan ke server menyala saat daftar atau masuk, dan bisa dimatikan di Profil.
- Data dibagikan ke kelompok lain hanya dengan izin; statistik kota anonim dan baru tampil jika minimal 5 orang ikut.
