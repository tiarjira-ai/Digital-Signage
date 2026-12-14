# WDS_DS_09 --- PWA & OFFLINE SYNC

**Versi 1.0.0**

## 1. Tujuan

PWA dapat dipasang di HP/laptop, mempercepat akses, dan mempertahankan
draft/data terpilih saat internet putus. Offline bukan berarti semua
layanan tersedia.

## 2. Feature matrix

  Fitur                    Online   Offline
  ------------------------ -------- ------------------
  App shell cache          ✓        ✓
  Produk/template cached   ✓        ✓
  Edit local draft         ✓        ✓
  Upload media             ✓        antrean lokal
  AI generation            ✓        --
  Server rendering         ✓        --
  Download export lama     ✓        jika sudah lokal
  Sync                     ✓        pending

## 3. PWA requirements

Manifest berisi name, short_name, icons, start_url, scope, display,
theme_color, background_color. HTTPS wajib production. Service Worker
cache app shell dan static assets berversi. Jangan cache authenticated
API secara luas. Private media tidak boleh masuk public cache. Beri
prompt saat versi baru tersedia.

## 4. IndexedDB

Simpan draft, local edit operations, pending upload metadata, cached
product/category snapshots, template metadata/thumbnails, sync queue,
dan last server version. Jangan menyimpan token secara manual. Binary
besar disimpan terpisah dari metadata queue.

## 5. Sync queue

``` ts
type SyncOperation = {
  id: string; tenantId: string;
  entityType: "productDraft"|"designDraft"|"mediaUpload";
  entityId: string;
  operation: "create"|"update"|"upload";
  baseVersion?: number;
  payloadRef: string;
  status: "pending"|"syncing"|"failed"|"conflict";
  attempts: number; createdAt: number;
};
```

Gunakan operation ID/idempotency key. Queue harus tenant-bound dan
diperiksa ulang saat sync.

## 6. Sync workflow

Deteksi koneksi sebagai petunjuk, cek session/tenant → kirim operasi
sesuai dependency → server validasi permission/version → sukses
memperbarui base version → transient error retry → auth error berhenti →
conflict ditandai dan minta keputusan pengguna. Upload gunakan resumable
flow bila tersedia.

## 7. Conflict policy

Draft aman dapat memakai last-write-wins hanya jika dinyatakan. Harga,
approved design, playlist order, dan role tidak boleh silent overwrite.
Gunakan optimistic concurrency. Tampilkan versi lokal/server dan pilihan
reload, duplicate as new draft, atau manual merge.

## 8. Cache policy

Cache app shell, fonts, icons, public versioned assets. Untuk private
API gunakan strategi yang sesuai dan hindari cache umum. Hapus tenant
cache saat logout/pergantian tenant sesuai policy. Purge cache lama saat
aktivasi service worker.

## 9. Offline UX

Status global: Online, Offline, Syncing, Pending changes, Sync failed.
Draft menampilkan local/server status. AI/render disabled saat offline
dengan penjelasan. Edit lokal hanya jika asset yang dibutuhkan tersedia.

## 10. Background sync

Dukungan Background Sync berbeda antar-browser. Implementasikan
foreground sync saat app dibuka, koneksi pulih, dan tombol Sync now.
Jangan mengandalkan satu browser event.

## 11. Testing

Airplane mode, jaringan putus-sambung, browser restart, session expired,
dua device edit, upload interruption, storage quota, service worker
update, logout cache cleanup, conflict resolution. Uji iOS Safari dan
installed PWA terpisah.
