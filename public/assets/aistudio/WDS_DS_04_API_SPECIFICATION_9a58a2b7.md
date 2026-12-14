# WDS_DS_04 --- API SPECIFICATION

**Versi 1.0.0 \| Base path `/api/v1`**

## 1. Standar

HTTPS, JSON, Firebase ID token: `Authorization: Bearer <token>`. Backend
memverifikasi token dan membership tenant. Tenant context ditentukan
dari membership tervalidasi. Jangan mempercayai tenantId dari request
body sebagai kontrol akses.

Headers opsional: `Idempotency-Key`, `X-Request-Id`, `If-Match` atau
version untuk optimistic concurrency.

## 2. Response envelope

``` json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {"requestId": "req_x", "timestamp": "2026-12-14T12:00:00Z"}
}
```

Error:

``` json
{
  "success": false,
  "data": null,
  "error": {"code": "VALIDATION_ERROR", "message": "Input tidak valid"},
  "meta": {"requestId": "req_x"}
}
```

## 3. HTTP status

200 sukses; 201 created; 202 asynchronous job accepted; 204 no content;
400 invalid request; 401 unauthenticated; 403 forbidden; 404 not
found/not accessible; 409 version conflict; 413 too large; 415
unsupported MIME; 422 business validation; 429 quota/rate limit; 500
internal; 503 temporarily unavailable.

## 4. Endpoint katalog

  Method     Endpoint                         Keterangan
  ---------- -------------------------------- -----------------------------
  GET        `/me`                            Profil dan membership
  GET        `/products`                      List cursor, limit, filters
  POST       `/products`                      Create
  GET        `/products/{id}`                 Detail
  PATCH      `/products/{id}`                 Update dengan version
  POST       `/products/{id}/archive`         Archive
  GET        `/products/{id}/price-history`   Riwayat harga
  GET/POST   `/categories`                    List/create
  PATCH      `/categories/{id}`               Update
  POST       `/categories/{id}/archive`       Archive

Create product:

``` json
{
  "name": "Bakso Bakar",
  "categoryId": "cat_grill",
  "price": 5000,
  "promoPrice": null,
  "unit": "tusuk",
  "description": "",
  "imageAssetIds": [],
  "featured": true
}
```

Perubahan harga menghasilkan PriceHistory secara atomik. PATCH
memerlukan version/If-Match.

## 5. Media

-   `POST /media/upload-sessions`: minta upload session.
-   `POST /media/upload-sessions/{id}/complete`: konfirmasi upload.
-   `GET /media`: list/filter.
-   `GET /media/{id}`: detail.
-   `POST /media/{id}/archive`: archive.

Upload session memvalidasi MIME, ukuran, tenant path, dan masa berlaku.
Server memverifikasi object setelah upload. Jangan menerima URL bebas
sebagai referensi asset.

## 6. AI Jobs

-   `POST /ai/copywriting`
-   `POST /ai/headlines`
-   `POST /ai/storyboards`
-   `POST /ai/image-generations`
-   `POST /ai/image-edits`
-   `POST /ai/video-scripts`
-   `GET /ai/jobs/{jobId}`

Contoh request:

``` json
{
  "task": "promotional_copy",
  "productId": "prod_bakso",
  "campaignGoal": "increase_sales",
  "tone": "friendly",
  "language": "id-ID"
}
```

Job asynchronous mengembalikan 202 + jobId. Hasil adalah draft yang
harus ditinjau. Catat provider, model, promptVersion, usage, cost,
status, error.

## 7. Design

-   `GET/POST /designs`
-   `GET/PATCH /designs/{id}`
-   `POST /designs/{id}/duplicate`
-   `POST /designs/{id}/versions`
-   `POST /designs/{id}/submit-review`
-   `POST /designs/{id}/approve`

Approval mengunci versi; perubahan selanjutnya membuat versi baru.
Update memakai optimistic concurrency.

## 8. Rendering

-   `POST /renders`: designId, designVersion, profileId.
-   `GET /renders`: list.
-   `GET /renders/{id}`: status/detail.
-   `POST /renders/{id}/retry`: retry jika eligible.
-   `POST /renders/{id}/cancel`: best effort.
-   `POST /renders/{id}/download-ticket`: URL/token download berumur
    pendek.

Status: queued, processing, validating, completed, failed, cancelled.
Gunakan Idempotency-Key agar retry client tidak membuat job ganda.

## 9. Playlist, display, export

Playlist: `GET/POST /playlists`, `GET/PATCH /playlists/{id}`,
`POST /playlists/{id}/items`, `PATCH /playlists/{id}/items/reorder`,
`DELETE /playlists/{id}/items/{itemId}`.

Display: `GET/POST /displays`, `GET/PATCH /displays/{id}`,
`POST /displays/{id}/assign-playlist`. Assignment pada fase USB hanya
menentukan paket ekspor, bukan remote playback.

Export: `POST /exports`, `GET /exports`, `GET /exports/{id}`,
`POST /exports/{id}/download-ticket`. Paket mencakup file bernomor,
manifest, README, checksum, profile metadata.

## 10. Users dan audit

-   `POST /users/invitations`
-   `PATCH /users/{id}/role`
-   `POST /users/{id}/disable`
-   `GET /audit-logs`

Role change hanya owner/admin sesuai policy. Backend mencegah privilege
escalation dan mencatat audit.

## 11. Pagination, quota, error

Cursor pagination default 20, max 100. Filter harus allowlist. Rate
limit per user/tenant/endpoint. Quota AI/render dicek sebelum job
dibuat. Retry transient memakai exponential backoff + jitter; jangan
retry validation/permanent error.

## 12. Contract governance

OpenAPI 3.1 menjadi sumber kontrak. Perubahan endpoint memperbarui
schema, generated types, examples, tests, dan changelog. Breaking
changes menggunakan API version baru.
