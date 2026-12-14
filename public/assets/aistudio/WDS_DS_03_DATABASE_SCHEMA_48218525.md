# WDS_DS_03 --- DATABASE SCHEMA & ERD

**Versi 1.0.0 \| Cloud Firestore**

## 1. Prinsip

Semua data bisnis memiliki tenantId; branchId nullable untuk data
tenant-wide. Gunakan Timestamp, integer rupiah, createdAt/updatedAt,
soft delete untuk data terpakai, metadata file di Firestore dan binary
di Storage. Render harus mengacu pada snapshot immutable.

## 2. ERD

``` mermaid
erDiagram
 TENANTS ||--o{ MEMBERSHIPS : has
 TENANTS ||--o{ BRANCHES : owns
 TENANTS ||--o{ PRODUCTS : owns
 TENANTS ||--o{ CATEGORIES : defines
 TENANTS ||--o{ MEDIA_ASSETS : stores
 TENANTS ||--o{ TEMPLATES : owns
 TENANTS ||--o{ DESIGNS : creates
 DESIGNS ||--o{ DESIGN_VERSIONS : versions
 DESIGN_VERSIONS ||--o{ SCENES : contains
 TENANTS ||--o{ PLAYLISTS : owns
 PLAYLISTS ||--o{ PLAYLIST_ITEMS : contains
 TENANTS ||--o{ DISPLAYS : manages
 TENANTS ||--o{ AI_JOBS : requests
 TENANTS ||--o{ RENDER_JOBS : requests
 TENANTS ||--o{ AUDIT_LOGS : records
 PRODUCTS ||--o{ PRICE_HISTORY : tracks
```

## 3. Collection layout

``` text
tenants/{tenantId}
tenants/{tenantId}/memberships/{userId}
tenants/{tenantId}/branches/{branchId}
tenants/{tenantId}/categories/{categoryId}
tenants/{tenantId}/products/{productId}
tenants/{tenantId}/products/{productId}/priceHistory/{historyId}
tenants/{tenantId}/mediaAssets/{assetId}
tenants/{tenantId}/templates/{templateId}
tenants/{tenantId}/designs/{designId}
tenants/{tenantId}/designs/{designId}/versions/{versionId}
tenants/{tenantId}/designs/{designId}/versions/{versionId}/scenes/{sceneId}
tenants/{tenantId}/playlists/{playlistId}
tenants/{tenantId}/playlists/{playlistId}/items/{itemId}
tenants/{tenantId}/displays/{displayId}
tenants/{tenantId}/aiJobs/{jobId}
tenants/{tenantId}/renderJobs/{jobId}
tenants/{tenantId}/exports/{exportId}
tenants/{tenantId}/auditLogs/{logId}
tenants/{tenantId}/usageRecords/{recordId}

platformUsers/{uid}
platformTenants/{tenantId}
platformPlans/{planId}
platformSubscriptions/{subscriptionId}
platformWebhookEvents/{eventId}
```

Platform collections tidak boleh terbuka bagi client tenant biasa.

## 4. Schema inti (TypeScript)

``` ts
type Tenant = {
  name: string; slug: string; businessType: string;
  logoAssetId?: string; status: "active"|"suspended"|"pending";
  defaultCurrency: "IDR"; timezone: string;
  createdAt: Timestamp; updatedAt: Timestamp;
};

type Membership = {
  userId: string;
  role: "owner"|"admin"|"marketing"|"designer"|"operator";
  status: "invited"|"active"|"disabled";
  invitedBy: string; createdAt: Timestamp; updatedAt: Timestamp;
};

type Product = {
  branchId?: string|null; categoryId: string; name: string;
  description?: string; sku?: string; price: number;
  promoPrice?: number|null; unit: string; imageAssetIds: string[];
  featured: boolean; status: "active"|"inactive"|"archived";
  version: number; createdAt: Timestamp; updatedAt: Timestamp;
  createdBy: string; updatedBy: string;
};

type PriceHistory = {
  productId: string; oldPrice: number; newPrice: number;
  oldPromoPrice?: number|null; newPromoPrice?: number|null;
  changedBy: string; changedAt: Timestamp; reason?: string;
};

type MediaAsset = {
  fileName: string; storagePath: string; mimeType: string;
  sizeBytes: number; checksumSha256?: string;
  mediaType: "image"|"video"|"audio";
  width?: number; height?: number; durationMs?: number;
  thumbnailPath?: string;
  processingStatus: "pending"|"ready"|"failed";
  tags: string[]; status: "active"|"archived";
  createdAt: Timestamp; createdBy: string;
};

type Design = {
  title: string; type: "poster"|"video"|"social";
  status: "draft"|"review"|"approved"|"archived";
  currentVersion: number; branchId?: string|null;
  createdAt: Timestamp; updatedAt: Timestamp;
  createdBy: string; updatedBy: string;
};

type DesignVersion = {
  version: number; canvasWidth: number; canvasHeight: number;
  fps?: number; durationMs?: number; schemaVersion: number;
  productSnapshots: Array<{
    productId: string; name: string; price: number;
    promoPrice?: number|null;
  }>;
  status: "draft"|"approved"|"rendered";
  createdAt: Timestamp; createdBy: string;
};

type Playlist = {
  name: string; description?: string; repeat: boolean;
  status: "active"|"inactive"; version: number;
  schedule?: { startAt?: Timestamp; endAt?: Timestamp;
    daysOfWeek?: number[]; startTime?: string; endTime?: string;
    timezone: string };
  createdAt: Timestamp; updatedAt: Timestamp;
};

type PlaylistItem = {
  order: number; designId: string; designVersion: number;
  renderId?: string; durationMs: number; enabled: boolean;
};

type Display = {
  name: string; brand: string; model: string;
  width: number; height: number;
  orientation: "landscape"|"portrait"; profileId: string;
  branchId?: string|null; assignedPlaylistId?: string|null;
  distributionMode: "usb"; status: "active"|"inactive";
  lastVerifiedAt?: Timestamp;
};

type RenderJob = {
  designId: string; designVersion: number; profileId: string;
  status: "queued"|"processing"|"validating"|"completed"|"failed"|"cancelled";
  progress: number; outputStoragePath?: string;
  outputSizeBytes?: number; outputDurationMs?: number;
  errorCode?: string; errorMessage?: string;
  attempt: number; idempotencyKey: string;
  createdAt: Timestamp; startedAt?: Timestamp;
  completedAt?: Timestamp; requestedBy: string;
};
```

## 5. Validasi data

Harga wajib integer ≥0. Promo price harus integer dan mengikuti
kebijakan bisnis. Category dan image asset harus berasal dari tenant
yang sama. Design element harus tervalidasi berdasarkan tipe; jangan
menyimpan executable HTML/script. Semua update sensitif menggunakan
version check.

## 6. Storage path

``` text
tenants/{tenantId}/branding/
tenants/{tenantId}/products/originals/
tenants/{tenantId}/media/{assetId}/
tenants/{tenantId}/design-previews/
tenants/{tenantId}/renders/{renderId}/
tenants/{tenantId}/exports/{exportId}/
tenants/{tenantId}/ai-generated/{jobId}/
```

Path bukan authorization; rules/backend tetap memvalidasi akses.

## 7. Index strategy

Buat composite index dari query nyata, misalnya products(status,
categoryId, sortOrder), products(status, updatedAt desc),
mediaAssets(mediaType, createdAt desc), designs(status, updatedAt desc),
renderJobs(status, createdAt). Catat query yang memerlukan index.

## 8. Konsistensi dan retensi

Update harga + PriceHistory + version increment harus satu transaction.
Render snapshot dibuat dari versi yang disetujui. Media yang
direferensikan tidak dihapus permanen sebelum dependency check. Backup
dan retention mengikuti kebijakan tenant/platform.

## 9. Seed awal

Tenant Warung Daeng, branch Main Store, display WD-SHARP-24-001 (Sharp
LC-24LE175I, target 1366×768, landscape, USB). Kategori dan harga produk
harus dikonfirmasi pemilik sebelum seed production.
