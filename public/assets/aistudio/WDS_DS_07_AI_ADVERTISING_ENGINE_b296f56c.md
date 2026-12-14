# WDS_DS_07 --- AI ADVERTISING ENGINE

**Versi 1.0.0**

## 1. Tujuan dan kemampuan

AI membantu ide, copywriting, headline, konsep kampanye, storyboard,
video script, voice-over draft, background/decoration, image
generation/editing, dan rekomendasi desain. AI video penuh dapat menjadi
capability provider tambahan, bukan prasyarat rendering scene-based MP4.

## 2. Provider gateway

``` ts
interface AIProvider {
  id: string;
  capabilities: string[];
  generateText(input: TextGenerationInput): Promise<TextResult>;
  generateImage?(input: ImageGenerationInput): Promise<ImageResult>;
  editImage?(input: ImageEditInput): Promise<ImageResult>;
}
```

Provider dipanggil dari backend. Catat providerId, modelId,
promptVersion, latency, usage, cost, status, dan error code.

## 3. Workflow

User memilih produk/aset → backend resolve data dan akses → pilih
campaign goal/tone/style/format → estimasi quota/biaya → user konfirmasi
bila perlu → AI job dibuat → provider memproses → output
divalidasi/disimpan sebagai draft → user review/edit/approve → hasil
masuk Design Studio → renderer menambahkan teks resmi dari snapshot
database.

## 4. Prompt policy

Prompt terdiri dari system policy, brand context, campaign brief,
verified product facts, asset reference, output schema, dan constraints.
Contoh:

``` text
Create a premium Indonesian food advertising visual concept.
Brand: Warung Daeng.
Product: Bakso Bakar.
Verified price context: Rp5.000/tusuk.
Style: appetizing, warm, premium, authentic.
Use supplied original product photo as primary reference.
Do not invent ingredients, discounts, awards, or claims.
Do not render final logo, product name, or price as authoritative text.
Leave clear space for application-composited typography.
Output: landscape 16:9 background concept.
```

Harga di prompt hanya konteks. Harga final harus diambil dari snapshot
produk dan dirender aplikasi.

## 5. Structured output

``` json
{
  "headline": "Bakso Bakar Favorit!",
  "supportingCopy": "Nikmati jajanan hangat pilihan.",
  "cta": "Yuk, mampir ke Warung Daeng!",
  "visualDirection": "Close-up food hero with warm lighting",
  "sceneSuggestions": [
    {"purpose": "brand_intro", "durationMs": 5000},
    {"purpose": "product_hero", "durationMs": 8000}
  ]
}
```

Validasi JSON dengan schema. Output adalah draft yang perlu persetujuan.

## 6. Asset integrity

Original asset tidak ditimpa. AI output disimpan sebagai asset baru.
Simpan sourceAssetIds dan jobId. Pengguna dapat membandingkan
original/edited. Logo resmi diambil dari brand library. Hindari
perubahan visual yang menyesatkan terhadap produk nyata.

## 7. Safety dan quality

Jangan membuat klaim bahan, kesehatan, sertifikasi, halal, diskon, atau
penghargaan yang tidak diberikan pemilik. Terapkan moderation dan policy
provider. Pengguna harus memeriksa hak penggunaan aset, font, musik, dan
output.

## 8. Quota dan cost

Catat tenantId, userId, provider, model, usage, credits, estimatedCost,
actualCost, status, timestamps. Terapkan per-user/per-tenant rate limit,
concurrency, daily/monthly quota, spend threshold, dan confirmation
untuk job mahal. Definisikan unit credit per task/provider; jangan
samakan otomatis dengan token atau gambar.

## 9. Error handling

Status queued, processing, completed, failed, cancelled. Error class:
invalid_input, policy_rejected, quota_exceeded, provider_timeout,
provider_unavailable, malformed_output, storage_failure. Retry hanya
transient. Detail teknis masuk log terproteksi; pesan UI harus aman.

## 10. Evaluation

Evaluasi factual consistency, brand consistency, readability,
suitability for display, visual fidelity, dan user approval. AI tidak
boleh menerbitkan iklan otomatis tanpa approval.
