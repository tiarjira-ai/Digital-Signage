import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface AiGenerateInput {
  userId: string;
  tenantId: string;
  brandName: string;
  task: 'copywriting' | 'headlines' | 'storyboard' | 'video_script' | 'voiceover_draft';
  productName: string;
  productPriceIdr: number;
  productPromoPriceIdr?: number | null;
  productUnit: string;
  productDescription?: string;
  campaignGoal: string;
  tone: string;
  language: string;
}

export interface AiGenerateResult {
  providerId: string;
  modelId: string;
  promptVersion: string;
  creditsUsed: number;
  latencyMs: number;
  output: {
    headline: string;
    supportingCopy: string;
    cta: string;
    visualDirection: string;
    voiceOverDraft: string;
    videoScript: string;
    sceneSuggestions: Array<{
      purpose: string;
      headline: string;
      body: string;
      durationMs: number;
    }>;
  };
}

const PROMPT_VERSION = 'wds-ai-v1.0';
const MODEL_ID = 'gemini-4-hydrogen';

// Simple per-user sliding window rate limiter (max 15 requests / 10 mins)
const userQuotaMap = new Map<string, number[]>();

function checkUserRateLimit(userId: string): void {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const timestamps = (userQuotaMap.get(userId) ?? []).filter((t) => now - t < windowMs);
  if (timestamps.length >= 15) {
    const err = new Error('Kuota sementara AI Studio tercapai (maksimal 15 generasi per 10 menit). Silakan tunggu sebentar.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 429;
    (err as Error & { statusCode?: number; code?: string }).code = 'QUOTA_EXCEEDED';
    throw err;
  }
  timestamps.push(now);
  userQuotaMap.set(userId, timestamps);
}

function formatRupiah(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

export async function generateAdvertisingDraft(input: AiGenerateInput): Promise<AiGenerateResult> {
  checkUserRateLimit(input.userId);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY belum tersedia di environment server.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { statusCode?: number; code?: string }).code = 'PROVIDER_UNAVAILABLE';
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const priceContext = input.productPromoPriceIdr != null
    ? `Harga reguler ${formatRupiah(input.productPriceIdr)}/${input.productUnit}, Harga promo terverifikasi ${formatRupiah(input.productPromoPriceIdr)}/${input.productUnit}`
    : `Harga terverifikasi ${formatRupiah(input.productPriceIdr)}/${input.productUnit}`;

  const prompt = [
    `Buat draf materi iklan digital signage TV (rasio 16:9, resolusi 1366x768) untuk UMKM Indonesia.`,
    `Brand: ${input.brandName}`,
    `Tugas utama: ${input.task}`,
    `Produk terverifikasi: ${input.productName}`,
    `Konteks harga database: ${priceContext}`,
    input.productDescription ? `Deskripsi resmi produk: ${input.productDescription}` : '',
    `Tujuan kampanye: ${input.campaignGoal}`,
    `Gaya bahasa (tone): ${input.tone}`,
    `Bahasa output: ${input.language || 'Bahasa Indonesia'}`,
    '',
    'ATURAN KEBIJAKAN WAJIB:',
    '1. DILARANG mengarang bahan makanan, sertifikasi halal/kesehatan, penghargaan, atau diskon tambahan yang tidak diberikan di atas.',
    '2. Jangan mengubah nominal harga produk; gunakan hanya sebagai konteks teks promosi.',
    '3. Buat kalimat ringkas dan sangat mudah dibaca dari jarak 2-4 meter di layar TV 24 inci.',
    '4. Sediakan tepat 3 saran scene video (pembuka brand, hero produk, penutup CTA) dengan total durasi sekitar 15-20 detik.',
  ]
    .filter(Boolean)
    .join('\n');

  const startedAt = Date.now();

  const response = await ai.models.generateContent({
    model: MODEL_ID,
    contents: prompt,
    config: {
      systemInstruction:
        'Anda adalah direktur kreatif periklanan kuliner UMKM Indonesia yang mengutamakan akurasi fakta produk, bahasa hangat, dan keterbacaan di layar TV toko.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: {
            type: Type.STRING,
            description: 'Judul utama singkat maksimal 7 kata untuk layar TV.',
          },
          supportingCopy: {
            type: Type.STRING,
            description: 'Kalimat pendukung menggugah selera maksimal 14 kata.',
          },
          cta: {
            type: Type.STRING,
            description: 'Ajakan beli singkat maksimal 8 kata.',
          },
          visualDirection: {
            type: Type.STRING,
            description: 'Arahan tata letak visual 16:9 yang menjaga foto asli produk sebagai fokus utama.',
          },
          voiceOverDraft: {
            type: Type.STRING,
            description: 'Naskah voice-over 15 detik dalam bahasa Indonesia natural.',
          },
          videoScript: {
            type: Type.STRING,
            description: 'Skrip video iklan berurutan untuk 3 scene.',
          },
          sceneSuggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                purpose: { type: Type.STRING },
                headline: { type: Type.STRING },
                body: { type: Type.STRING },
                durationMs: { type: Type.INTEGER },
              },
              required: ['purpose', 'headline', 'body', 'durationMs'],
            },
          },
        },
        required: [
          'headline',
          'supportingCopy',
          'cta',
          'visualDirection',
          'voiceOverDraft',
          'videoScript',
          'sceneSuggestions',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    const err = new Error('Model AI tidak mengembalikan output JSON yang valid.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 502;
    (err as Error & { statusCode?: number; code?: string }).code = 'MALFORMED_OUTPUT';
    throw err;
  }

  const parsed = JSON.parse(rawText) as AiGenerateResult['output'];

  return {
    providerId: 'google-genai',
    modelId: MODEL_ID,
    promptVersion: PROMPT_VERSION,
    creditsUsed: input.task === 'storyboard' || input.task === 'video_script' ? 2 : 1,
    latencyMs: Date.now() - startedAt,
    output: parsed,
  };
}
