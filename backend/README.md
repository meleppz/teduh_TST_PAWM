# Teduh Core Service

Microservice inti **Teduh**, aplikasi refleksi mood untuk mahasiswa. Layanan ini menyimpan check-in mood, hasil WHO-5, riwayat coping, dan izin berbagi data, serta menyediakan **API untuk kelompok lain** (ringkasan wellbeing per pengguna dan indeks agregat anonim).

- Tugas Besar TST × PWAM, Tugas 2 (microservice di STB).
- URL publik: `https://teduh.stei.site/api` (kelas K02).
- Dokumentasi interaktif (Swagger UI): `/api/docs`. Kontrak OpenAPI: [`openapi.yaml`](openapi.yaml) atau `/api/openapi.yaml`.
- Semua data di layanan ini adalah **data uji**.

## Arsitektur

```text
Aplikasi mobile (Expo) ──JWT──┐
Kelompok lain ──X-API-Key─────┤
                              ▼
        Cloudflare Tunnel ──► gateway (Nginx, rate limit) ──► core-service (Express) ──► SQLite
        teduh.stei.site    :80                            :3000                    /app/data
```

| Kontainer | Fungsi | Batas |
|---|---|---|
| `core-service` | Logika domain, autentikasi JWT dan API key | 256 MB, 0,5 CPU |
| `gateway` | Nginx: rate limit per alamat klien, meneruskan `/api/` | 64 MB, 0,25 CPU |
| `tunnel` | `cloudflared`: membuka layanan ke internet tanpa membuka port | 128 MB, 0,25 CPU |

Database tidak punya port yang terbuka. Hanya `core-service` yang membacanya, lewat volume Docker `teduh-data`.

## API luar: Google Gemini

Endpoint `POST /coping/assist` meneruskan cerita pendek pengguna ke Gemini (Interactions API) untuk memilih **satu teknik dari katalog**. Urutan pengamannya:

1. Wajib ada persetujuan dan konfirmasi usia 18+.
2. Cek kata krisis. Jika cocok, teks tidak dikirim ke AI dan aplikasi membuka bantuan krisis.
3. Batas 5 permintaan per menit dan 30 per hari untuk tiap pengguna.
4. Gemini dibatasi skema JSON: hanya bisa memilih teknik dari katalog, plus tanda risiko.
5. Kalimat yang menyebut obat atau diagnosis diganti dengan kalimat aman.
6. Jika Gemini gagal, lambat (9 detik), atau kuota habis, dipakai rekomendasi biasa.

Teks cerita tidak disimpan di database dan tidak masuk log (`store: false` dikirim ke Gemini).

**Cara menyalakan:** buat API key di Google AI Studio, isi `GEMINI_API_KEY` di `.env`, lalu jalankan `npm run check:gemini`.

**Batas free tier (ketentuan Gemini API):** isi yang dikirim bisa dipakai Google dan dibaca peninjau, jadi **hanya cerita rekaan** yang dipakai saat menguji dan demo. Pengguna harus 18 tahun ke atas, dan layanan tidak boleh dipakai untuk saran medis.

---

**Stack:** Node.js 22, Express 5, SQLite bawaan Node (`node:sqlite`, tanpa modul native), `zod` untuk validasi, `jsonwebtoken` dan `bcryptjs` untuk autentikasi, `helmet`, `express-rate-limit`, Swagger UI.

## API kelompok lain: Healthify (cuaca)

`GET /weather?city=bandung` meneruskan jumlah hari hujan dan lembap dari `GET /public/risk` milik Healthify. Isi `HEALTHIFY_API_KEY` di `.env` (key diberikan oleh kelompok Healthify), lalu `docker compose up -d --build`. Tanpa key, endpoint menjawab 503 dan aplikasi menyembunyikan kartunya. Yang dikirim ke Healthify hanya koordinat kota; skor risiko kesehatan mereka tidak diteruskan.

## API kelompok lain: TidurKu (tidur kota)

`GET /sleep-city?city=bandung` meneruskan rata-rata skor tidur satu kota dari `GET /public/aggregate/score` milik TidurKu (kelompok nomtan). Isi `TIDURKU_API_KEY` dan `TIDURKU_URL` (`https://nomtan.stei.fun/api`) di `.env`, lalu `docker compose up -d --build core-service`. Tanpa key, endpoint menjawab 503. TidurKu menahan angka sampai datanya cukup anonim; selama itu jawabannya 404 dan aplikasi menyembunyikan kartunya. Yang dikirim ke TidurKu hanya nama kota.

### Bounded context di kode

| Konteks | Berkas | Isi |
|---|---|---|
| Identitas & Persetujuan | `routes/auth.js`, `routes/me.js`, `routes/consents.js`, `routes/admin.js`, `auth.js` | Registrasi, login, peran, izin per kelompok, API key, hapus akun |
| Check-in Mood | `routes/mood.js` | Simpan, ubah, hapus, rata-rata harian |
| Asesmen Wellbeing | `routes/who5.js` | Skor WHO-5, batas 14 hari |
| Coping | `routes/coping.js` | Katalog, sesi, rekomendasi menurut efektivitas |
| API untuk kelompok lain | `routes/partner.js` | Ringkasan wellbeing, indeks agregat |

Belum ada di layanan ini: pengingat (dikirim dari aplikasi dengan notifikasi lokal), dukungan krisis (diputuskan di aplikasi), dan wawasan pola (dihitung di aplikasi dari data lokal).

## Endpoint

Semua berawalan `/api`. Detail lengkap dan skema ada di Swagger UI.

| Metode dan path | Auth | Fungsi |
|---|---|---|
| `GET /health` | – | Cek layanan hidup |
| `POST /auth/register` | – | Daftar (email, password minimal 8 karakter, ada huruf dan angka) |
| `POST /auth/login` | – | Masuk, mendapat token JWT berisi peran |
| `GET /me`, `DELETE /me` | JWT | Profil; hapus akun dan seluruh datanya |
| `POST /mood-entries` | JWT | Simpan check-in (mood 1–5, energi 1–5, emosi, konteks) |
| `GET /mood-entries` | JWT | Daftar check-in (`from`, `to`, `limit`) |
| `GET /mood-entries/daily-averages?days=7\|30` | JWT | Rata-rata mood harian |
| `GET/PATCH/DELETE /mood-entries/{id}` | JWT | Baca; ubah dan hapus hanya di hari yang sama |
| `GET /who5/status`, `GET /who5`, `POST /who5` | JWT | Status, riwayat, kirim WHO-5 (skor = jumlah × 4) |
| `GET /coping/techniques` | JWT | Katalog teknik coping |
| `POST /coping/sessions` | JWT | Catat sesi (yang dibatalkan tidak dihitung) |
| `GET /coping/recommendations?emotion=` | JWT | Teknik diurutkan menurut efektivitas bagi pengguna |
| `POST /coping/assist` | JWT | Cerita singkat, dapat saran satu teknik (memakai Gemini) |
| `GET /weather?city=` | Publik | Prakiraan hari hujan dan lembap (dari Healthify) |
| `GET /sleep-city?city=` | Publik | Rata-rata skor tidur kota (dari TidurKu); 404 selama datanya belum cukup |
| `GET /consent-groups` | JWT | Kelompok yang bisa diberi izin (punya API key aktif) |
| `GET /consents`, `PUT/DELETE /consents/{group}` | JWT | Beri atau cabut izin kelompok membaca ringkasan |
| `GET/POST /admin/api-keys`, `DELETE /admin/api-keys/{id}` | JWT admin | Terbitkan dan cabut API key per kelompok |
| `GET /partner/users/{userId}/wellbeing-summary` | `X-API-Key` | Ringkasan wellbeing (hanya bila ada consent) |
| `GET /partner/wellbeing-index?days=30` | `X-API-Key` | Indeks agregat anonim (tiap rata-rata disembunyikan bila < 5 pengguna) |
| `GET /partner/wellbeing-index?city=bandung` | `X-API-Key` | Indeks satu kota (hanya pengguna yang memilih berbagi kota, batas 5 pengguna yang sama) |
| `GET /partner/wellbeing-index/cities` | `X-API-Key` | Semua kota yang sudah punya minimal 5 pengguna (kota yang lebih kecil tidak ditampilkan) |
| `GET/PUT /me/city` | JWT | Ikut (id kota) atau berhenti (`null`) dari statistik kota; bawaannya tidak berbagi |
| `GET /.well-known/jwks.json` | – | Kunci publik penerbit token jaminan (Ed25519) |
| `POST /auth/federation-token` | JWT | Token jaminan 120 detik untuk Healthify atau TidurKu (hanya bila sudah ditautkan) |
| `POST /auth/federated` | token jaminan | Tukar token dari Healthify atau TidurKu dengan login Teduh |
| `GET /me/federation`, `PUT/DELETE /me/federation/{app}` | JWT | Tautkan atau batalkan aplikasi yang boleh dimasuki otomatis |
| `DELETE /auth/federation/link` | JWT | Putuskan tautan identitas |
| `POST /me/password` | JWT | Kata sandi pertama untuk akun yang lahir lewat login bersama |
| `PUT /me/password` | JWT | Ganti kata sandi; login lama gugur |
| `POST /auth/password/forgot` | – | Kirim tautan lupa kata sandi (selalu 202) |
| `GET, POST /auth/password/reset` | token email | Halaman dan penyimpanan kata sandi baru (60 menit, sekali pakai) |
| `POST /auth/email/verify/request`, `POST /auth/email/verify` | JWT / token | Kirim ulang email verifikasi; verifikasi dengan token dari tautan |

### Kode status

| Status | Arti |
|---|---|
| 400 | Data tidak valid (misalnya skor di luar 1–5) |
| 401 | Belum login, token salah, atau API key salah/dicabut |
| 403 | Tidak punya izin (`CONSENT_REQUIRED`, `ADMIN_ONLY`) |
| 404 | Tidak ditemukan |
| 409 | Bentrok aturan (`ENTRY_LOCKED`, `WHO5_NOT_DUE`, `EMAIL_TAKEN`) |
| 429 | Terlalu sering memanggil (rate limit) |

Bentuk error selalu `{ "error": { "code", "message", "details" } }`.

## Cara mendapat akses (untuk kelompok lain)

1. **Minta API key** ke admin Teduh dengan menyebut nama kelompokmu (huruf kecil, angka, `-`, 3–20 karakter). Key hanya ditampilkan sekali. Satu kelompok satu key, dan key bisa dicabut kapan saja.
2. **Pakai akun uji** untuk mencoba: `uji@teduh.example` (kata sandi diberikan lewat kontak di bawah). Akun ini berisi data uji.
3. **Minta pengguna memberi izin.** Ringkasan seorang pengguna hanya bisa dibaca bila pengguna itu memanggil `PUT /consents/{kelompokmu}`. Tanpa izin responsnya 403.
4. Batas pemanggilan: **60 permintaan per menit per API key**. Lebihnya dijawab 429.

### Contoh request

```bash
BASE=https://teduh.stei.site/api

# 1. Cek layanan
curl $BASE/health

# 2. Login akun uji (dapatkan token JWT)
curl -X POST $BASE/auth/login -H 'content-type: application/json' \
  -d '{"email":"uji@teduh.example","password":"<kata-sandi-akun-uji>"}'

# 3. Pengguna memberi izin kepada kelompokmu (dengan token milik pengguna)
curl -X PUT $BASE/consents/sehatdekat -H "authorization: Bearer $TOKEN"

# 4. Kelompokmu membaca ringkasan wellbeing (dengan API key)
curl $BASE/partner/users/$USER_ID/wellbeing-summary -H "X-API-Key: $API_KEY"
# {"userId":"...","averageMood7Days":3.4,"latestWho5Score":56,"updatedAt":"2026-11-22T10:00:00.000Z"}

# 5. Indeks agregat anonim
curl "$BASE/partner/wellbeing-index?days=30" -H "X-API-Key: $API_KEY"
# {"periodDays":30,"available":true,"users":12,"averageMood":3.6,"averageWho5":58.2}

# 6. Indeks per kota (id kota sama dengan /weather, misalnya bandung)
curl "$BASE/partner/wellbeing-index?city=bandung&days=30" -H "X-API-Key: $API_KEY"
# {"city":"bandung","name":"Bandung","periodDays":30,"available":true,"users":8,"averageMood":3.6,"averageWho5":58.2}

# 7. Semua kota yang datanya cukup untuk ditampilkan
curl "$BASE/partner/wellbeing-index/cities?days=30" -H "X-API-Key: $API_KEY"
# {"periodDays":30,"cities":[{"city":"bandung","name":"Bandung","users":8,"averageMood":3.6,"averageWho5":58.2}]}
```

Kota tidak dibaca dari data pengguna lain: hanya pengguna yang memanggil `PUT /me/city` yang dihitung, dan keluar dari hitungan begitu memanggilnya lagi dengan `null`. Akun uji semuanya berkota `bandung`.

Contoh simpan check-in (pengguna aplikasi):

```bash
curl -X POST $BASE/mood-entries -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"mood":4,"energy":3,"emotions":["Tenang","Bersyukur"],"contexts":["Teman"]}'
```

## Menjalankan di komputer sendiri

Butuh Node.js 22.12 atau lebih baru.

```bash
cd backend
npm install
cp .env.example .env      # isi JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run seed              # admin dan 5 akun uji; jalankan lagi untuk menyegarkan datanya
npm run dev               # http://localhost:3000/api/docs
npm test                  # tes: auth, mood, WHO-5, coping, AI, API key, consent, rate limit
npm run check:gemini      # uji API key Gemini dengan satu cerita rekaan
```

## Deploy di STB

Hanya kontainer microservice yang berjalan di STB. Jangan jalankan frontend, build aplikasi, atau model AI di sana.

1. Di STB: `git clone` repositori ini, lalu `cd backend`.
2. `cp .env.example .env` dan isi nilainya. `JWT_SECRET` harus panjang dan acak. `.env` tidak boleh di-commit.
3. Anggota A membuat tunnel di dashboard Cloudflare: public hostname `teduh.stei.site`, type HTTP, URL `gateway:80`. Salin token tunnel ke `TUNNEL_TOKEN` di `.env`.
4. `docker compose up -d --build`
5. Periksa: `docker compose logs tunnel | tail -3` lalu `curl https://teduh.stei.site/api/health`.
6. Terbitkan API key untuk tiap kelompok lewat `POST /admin/api-keys` (token admin), lalu catat di API Registry. Admin dibuat saat server pertama menyala.
7. Buat akun uji: `docker compose exec core-service node --experimental-sqlite --disable-warning=ExperimentalWarning src/seed.js`

Seed membuat 5 akun uji (`uji@teduh.example`, `uji2@…` sampai `uji5@…`), cukup untuk indeks agregat. Akun uji pertama otomatis memberi izin ke semua kelompok yang sudah punya API key, dan `userId`-nya dicetak untuk dibagikan ke kelompok itu. Ringkasan hanya menghitung 7 hari terakhir, jadi jalankan seed lagi sebelum demo: data akun uji diganti dengan data baru, akun lain tidak disentuh.

Pantau beban dengan `docker stats` dan `free -h`.

### Backup

`sh scripts/backup.sh` membuat salinan konsisten database ke `backup/` dan menyimpan 14 salinan terbaru, beserta salinan `federation-key.pem` (rahasia, jangan dibagikan). Pasang di cron untuk backup harian.

### Aturan STB yang dipatuhi

- Setiap kontainer punya `mem_limit` dan `cpus`, serta `restart: unless-stopped`.
- Rahasia hanya di `.env`. Tidak ada port database yang terbuka.
- Hanya data uji. API punya batas pemanggilan di dua lapis: Nginx (per alamat klien) dan Express (per API key).
- Log akses kelompok lain hanya mencatat kelompok, endpoint, dan status, tanpa isi data kesehatan.

## Keamanan

- Kata sandi disimpan sebagai hash bcrypt. Pesan galat login sama untuk email salah dan kata sandi salah.
- API key acak, hanya tersimpan sebagai hash SHA-256, dan bisa dicabut.
- Pengguna tak dikenal dan pengguna tanpa izin mendapat respons 403 yang sama, sehingga id pengguna tidak bisa ditebak.
- Indeks agregat tidak tampil untuk kurang dari 5 pengguna, dan tiap pengguna dihitung sekali.
- Menghapus akun menghapus seluruh data pengguna itu di semua tabel.

## Akun bersama (login sekali untuk tiga aplikasi)

Teduh, Healthify, dan TidurKu saling menerbitkan dan saling memeriksa token jaminan, sesuai dokumen kesepakatan bersama.

- Token: JWT EdDSA (Ed25519), `iss`/`aud` salah satu dari `teduh`, `healthify`, `tidurku`, berlaku 120 detik, `jti` hanya sekali pakai. Isinya hanya `sub`, `email`, `email_verified`, dan `name`.
- Kunci privat dibuat otomatis di folder data (`federation-key.pem`) saat pertama jalan di produksi, atau diisi lewat `FEDERATION_PRIVATE_KEY`. Hanya kunci publik yang disajikan di `/.well-known/jwks.json`.
- Teduh mengambil JWKS Healthify dan TidurKu dari `HEALTHIFY_URL` dan `TIDURKU_URL` (disimpan 10 menit).
- Akun lama disambungkan otomatis hanya bila email terverifikasi di kedua sisi; selain itu diminta kata sandi akun Teduh sekali. Akun yang lahir lewat login bersama tidak punya kata sandi dan emailnya belum terverifikasi. Pendaftaran biasa dengan email yang sama menggantikannya, kecuali akun itu sudah menyimpan check-in, WHO-5, atau riwayat coping: pendaftaran ditolak (`EMAIL_TAKEN`) dan pemilik email bisa masuk lewat "lupa kata sandi".
- Verifikasi email: tautan 24 jam, sekali pakai, hanya hash token yang disimpan, maksimal 3 pengiriman per jam. Email dikirim lewat Gmail (`GMAIL_USER` + `GMAIL_APP_PASSWORD`, kata sandi aplikasi) atau Resend (`RESEND_API_KEY`); tanpa keduanya tautan hanya dicetak di log (tidak di produksi).
- Belum ada: memberi tahu aplikasi lain saat akun dihapus di Teduh.

## Kesepakatan integrasi dengan kelompok lain

Isi tabel ini bersama kelompok yang memakai API Teduh, dan salin ke README mereka.

| Kelompok | Endpoint yang dipakai | Format data | Batas panggilan | Kontak |
|---|---|---|---|---|
| (isi) | `GET /partner/users/{userId}/wellbeing-summary` | JSON, lihat contoh di atas | 60/menit | (isi) |

## Struktur

```text
backend/
  src/                 kode: app.js, db.js, auth.js, routes/, utils/
  test/                57 tes (api, assist, migration, testData, weather)
  openapi.yaml         kontrak API
  Dockerfile  docker-compose.yml  nginx/default.conf
  scripts/backup.sh    backup database
  .env.example         daftar pengaturan (tanpa nilai rahasia)
```

README ini ditulis dalam Markdown. Untuk pengumpulan, ekspor ke **README.pdf** (misalnya dari VS Code dengan ekstensi Markdown PDF, atau cetak halaman README di GitHub ke PDF).
