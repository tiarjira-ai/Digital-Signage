# WDS_DS_02 --- SYSTEM ARCHITECTURE

**Versi 1.0.0**

## 1. Keputusan teknologi

-   Frontend: React + TypeScript + Vite, Tailwind CSS.
-   PWA: Web App Manifest, Service Worker, IndexedDB.
-   Auth: Firebase Authentication.
-   Database: Cloud Firestore.
-   File: Firebase Storage atau Cloud Storage dengan akses backend.
-   API: Cloud Run atau Cloud Functions untuk endpoint/event ringan.
-   Rendering: Cloud Run container worker + FFmpeg.
-   Queue: Cloud Tasks atau antrean setara.
-   Hosting frontend: Cloudflare Pages.
-   AI: provider gateway di backend.
-   CI/CD: GitHub Actions.

Gunakan modular monolith untuk API domain utama. Pisahkan render worker
karena kebutuhan CPU, memori, dan dependensi FFmpeg.

## 2. Diagram logical

``` mermaid
flowchart TB
 U[Owner / Admin / Designer / Operator] --> PWA[React PWA]
 PWA --> AUTH[Firebase Auth]
 PWA --> API[Backend API]
 API --> FS[(Firestore)]
 API --> OBJ[(Object Storage)]
 API --> AI[AI Provider Gateway]
 API --> Q[Render Queue]
 Q --> W[Cloud Run FFmpeg Worker]
 W --> OBJ
 OBJ --> PWA
 PWA --> USB[Download and USB]
 USB --> TV[Sharp LC-24LE175I]
```

## 3. Tanggung jawab komponen

**Frontend:** routing, UI, form validation awal, preview, local draft,
upload progress, job status, download. Frontend bukan security boundary.

**Authentication:** Firebase Auth untuk identitas. Backend memverifikasi
ID token, membership, status, role, dan permission. Custom claims boleh
menjadi cache otorisasi, tetapi perubahan role harus memiliki mekanisme
refresh/revocation.

**API:** validasi schema, tenant, role, ownership, quota, idempotency.
Request panjang membuat job; bukan menjalankan render dalam HTTP
request.

**Firestore:** metadata, status, konfigurasi, versi desain, playlist,
audit. Jangan simpan binary besar atau array tak terbatas.

**Object storage:** original asset, optimized asset, preview, audio,
render, export. Simpan metadata di Firestore; gunakan akses privat dan
URL berumur pendek bila diperlukan.

**AI Gateway:** provider abstraction, prompt version, policy, quota,
timeout, retries, cost recording, output validation.

**Render Worker:** resolve asset terotorisasi, membuat frame/scene,
menjalankan FFmpeg, memvalidasi hasil, menyimpan output, memperbarui
status.

## 4. Data flow

### Upload

Client meminta upload session → API memeriksa tenant/role/MIME/ukuran →
client upload → API memverifikasi object/checksum → metadata asset
dicatat → thumbnail/transcode asynchronous.

### AI

Client mengirim task dan assetId → API memvalidasi akses dan quota →
aiJob dibuat → provider dipanggil → output disimpan sebagai draft →
client melihat status → user review/approve.

### Render

Client meminta render design version tertentu → API membuat immutable
snapshot dan render job → queue mengirim job → worker render/validasi →
output disimpan → client menerima download ticket.

## 5. Multi-tenant

Semua record bisnis memiliki tenantId. API menentukan tenant dari
membership tervalidasi, bukan mempercayai tenantId bebas dari body.
Semua query dibatasi tenant. Background job membawa tenantId/jobId
tervalidasi. Storage path tenant-scoped bukan pengganti authorization.

## 6. Sharp profile

Profile awal `SHARP_LC_24LE175I_1366x768`: 1366×768, 16:9, MP4, H.264,
yuv420p, 25 fps, AAC opsional. Ini target pengujian, bukan jaminan
kompatibilitas. Uji file, USB filesystem, audio, auto-next, repeat, dan
power-cycle.

## 7. Reliability dan observability

Setiap request/job memiliki correlationId. Job states: queued,
processing, validating, completed, failed, cancelled. Retry hanya untuk
error transient dengan batas. Pantau queue age, render duration, failure
rate, AI cost, storage usage, API latency. Log terstruktur tanpa secret.

## 8. Scaling

Skalakan API dan worker independen. Terapkan concurrency cap untuk
render/AI, batas durasi, ukuran, scene, resolusi, dan audio. Gunakan
pagination serta index Firestore eksplisit.

## 9. ADR

-   ADR-001: modular monolith API + dedicated render worker.
-   ADR-002: Firestore metadata, object storage binary.
-   ADR-003: USB sebagai distribusi awal.
-   ADR-004: AI provider abstraction.
-   ADR-005: tenant isolation sejak awal.
-   ADR-006: immutable render snapshot.
-   ADR-007: Cloudflare Pages frontend, container runtime untuk worker.
