# WDS_DS_01 --- MASTER PRODUCT REQUIREMENTS DOCUMENT

**Versi 1.0.0 \| Status: Baseline implementasi**

## 1. Ringkasan

Warung Daeng Digital Signage Studio adalah Web App + PWA untuk mengelola
data produk, aset media, desain promosi, konten berbantuan AI, video
iklan, playlist, profil display, dan ekspor USB. Penggunaan pertama
adalah Warung Daeng dengan TV Sharp LC-24LE175I. TV tidak diasumsikan
menjalankan aplikasi atau terhubung internet. Alur awal: buat konten →
render MP4 → unduh → salin ke Flashdisk → putar melalui USB Media Player
TV.

Sistem disiapkan untuk Multi-Tenant SaaS, tetapi fitur billing dan
onboarding pelanggan eksternal bukan syarat rilis pertama.

## 2. Visi dan prinsip

Membantu UMKM membuat materi iklan konsisten dan memutarnya di display
dengan proses sederhana. 1. Nama, harga, dan promo berasal dari
database; AI tidak menjadi sumber kebenaran komersial. 2. Foto produk
asli menjadi sumber utama; AI tidak boleh mengganti produk tanpa
persetujuan. 3. AI dan rendering berjalan asynchronous di backend. 4.
Hasil ekspor divalidasi sebelum digunakan. 5. Tenant isolation
diterapkan sejak awal. 6. Offline state harus jelas; perubahan lokal
bukan berarti sudah tersinkron. 7. Aplikasi tidak mengklaim menyalin
file ke USB jika operasi belum benar-benar dilakukan.

## 3. Sasaran dan KPI

  Sasaran              Indikator
  -------------------- ---------------------------------------------------
  Pengelolaan produk   CRUD, kategori, foto, harga, riwayat harga
  Produksi konten      Desain dapat dibuat dari produk tersimpan
  Video                MP4 tervalidasi dan diuji pada TV target
  Distribusi           Playlist dan paket ekspor dapat dibuat
  Mobile               PWA responsif dan draft terpilih tersedia offline
  Keamanan             Automated test membuktikan isolasi tenant

Target awal: LCP dashboard ≤2,5 detik pada jaringan memadai; API CRUD
p95 ≤800 ms untuk operasi sederhana. Waktu render ditetapkan dari
benchmark, bukan janji tetap.

## 4. Persona dan role

-   Owner: kontrol penuh tenant dan persetujuan.
-   Admin: operasional produk, media, desain, playlist, dan pengguna
    sesuai izin.
-   Marketing: produk/media, copywriting, kampanye.
-   Designer: aset, template, desain, scene, render.
-   Operator: melihat playlist, mengunduh paket, checklist USB.
-   Super Admin: administrasi platform lintas tenant pada fase SaaS
    dengan audit ketat.

## 5. Ruang lingkup

### Foundation

Login, logout, reset password, tenant profile, branch, membership, role,
audit log, brand settings.

### Product Management

CRUD kategori/produk; nama, deskripsi, SKU opsional, harga integer IDR,
harga promo, satuan, foto, status, featured, urutan, riwayat harga.
Produk yang direferensikan sebaiknya diarsipkan, bukan hard-delete.

### Media Library

Upload image/video/audio; MIME, ukuran, dimensi, durasi, checksum,
thumbnail, tags, processing status, preview, archive, dan penghapusan
aman.

### Creative Studio

Template, canvas, layer, text/image/shape, posisi, ukuran, rotasi,
opacity, z-index, scene, durasi, transisi, draft, versi, preview,
approval.

### AI Advertising

Copywriting, headline, konsep kampanye, storyboard, skrip video,
voice-over draft, image generation/editing melalui provider gateway.
Hasil AI selalu draft untuk ditinjau.

### Video Studio

Timeline scene, durasi, transisi, teks, gambar, audio, preview, render
job, progress, retry, output MP4 dan thumbnail.

### Playlist & Display

Playlist berisi urutan konten, repeat, jadwal opsional, tanggal aktif,
dan target display. Display menyimpan model, resolusi, orientasi, codec
profile, lokasi, dan playlist assignment. Status assignment bukan
telemetri TV.

### Export Center

Ekspor video/playlist, nama file berurutan, manifest, checksum, README,
riwayat, dan profil perangkat. Penyalinan ke USB dilakukan manual oleh
operator.

## 6. Non-goals fase pertama

Remote control TV, playback langsung melalui jaringan, audience
analytics kamera, marketplace template, billing pelanggan eksternal, dan
sinkronisasi otomatis ke TV. Siapkan extension point, jangan jadikan
blocker rilis pertama.

## 7. User journey

Owner login → lengkapi brand → admin memasukkan produk/harga/foto →
marketing memilih produk dan tujuan → AI membuat draft → designer
menyusun scene → owner/admin menyetujui → worker render → sistem
validasi → operator unduh paket → salin USB → uji TV → catat hasil.

## 8. Acceptance criteria

-   Pengguna hanya dapat mengakses tenant yang diotorisasi.
-   Perubahan harga mencatat PriceHistory.
-   Design version menyimpan snapshot data komersial saat
    disetujui/render.
-   AI dan render job memiliki status, error, retry policy, correlation
    ID.
-   MP4 diperiksa codec, resolusi, durasi, audio, dan integritas.
-   Playlist dapat diekspor dengan urutan deterministik.
-   PWA menunjukkan status offline dan pending sync.
-   Kompatibilitas TV dibuktikan melalui pengujian perangkat aktual.

## 9. Non-functional requirements

Security: Firebase Auth, backend authorization, tenant boundary, least
privilege, secret management. Reliability: retry terbatas, idempotency,
dead-letter. Performance: pagination, thumbnail, lazy load, resumable
upload. Accessibility: keyboard focus, label, kontras. Maintainability:
modular code, typed contracts. Observability: logs, metrics, error
tracking.

## 10. Risiko

  Risiko                     Mitigasi
  -------------------------- ---------------------------------------------
  Codec tidak cocok TV       Uji perangkat dan siapkan fallback
  AI salah harga             Harga final dirender dari snapshot database
  Biaya AI tinggi            Quota, estimasi, approval, usage ledger
  Render gagal               Queue, retry terbatas, worker terisolasi
  Data lintas tenant bocor   Backend authorization dan security tests
  Video berisi harga lama    Version snapshot dan warning desain usang

## 11. Definition of Done

Fitur selesai jika acceptance criteria, unit/integration/E2E test, rules
dan permission test, loading/empty/error/offline state, dokumentasi,
monitoring, dan review produk terpenuhi. Fitur ekspor wajib diuji pada
TV aktual.
