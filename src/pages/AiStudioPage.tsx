import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, CloudOff, Sparkles } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { formatRupiah } from '../lib/seedData';
import {
  hasPermission,
  type AiStructuredOutput,
  type DesignScene,
} from '../types/wds';
import type { NavTab } from '../components/AppShell';

export const AiStudioPage: React.FC<{
  onOpenDesign: (designId: string) => void;
  onNavigate: (tab: NavTab) => void;
}> = ({ onOpenDesign }) => {
  const {
    tenant,
    role,
    isOnline,
    products,
    mediaAssets,
    aiJobs,
    getAuthToken,
    saveAiJobRecord,
    saveDesign,
    markAiJobApproved,
    showToast,
  } = useStudio();

  const canGenerate = hasPermission(role, 'ai.generate');
  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'active'),
    [products]
  );

  const [selectedProductId, setSelectedProductId] = useState(activeProducts[0]?.id || '');
  const [task, setTask] = useState<
    'copywriting' | 'headlines' | 'storyboard' | 'video_script' | 'voiceover_draft'
  >('copywriting');
  const [campaignGoal, setCampaignGoal] = useState('Tingkatkan Penjualan Harian');
  const [tone, setTone] = useState('Hangat, Ramah, Menggugah Selera');
  const [generating, setGenerating] = useState(false);

  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AiStructuredOutput | null>(null);
  const [modelMeta, setModelMeta] = useState<{
    modelId: string;
    promptVersion: string;
    creditsUsed: number;
    latencyMs: number;
  } | null>(null);
  const [sendingToStudio, setSendingToStudio] = useState(false);

  const selectedProduct = activeProducts.find((p) => p.id === selectedProductId) || activeProducts[0];
  const estimatedCredits = task === 'storyboard' || task === 'video_script' ? 2 : 1;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !selectedProduct) return;
    if (!isOnline) {
      showToast('error', 'AI Studio memerlukan koneksi internet.');
      return;
    }

    setGenerating(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/v1/ai/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantId: tenant.id,
          brandName: tenant.name,
          task,
          productName: selectedProduct.name,
          productPriceIdr: selectedProduct.price,
          productPromoPriceIdr: selectedProduct.promoPrice ?? null,
          productUnit: selectedProduct.unit,
          productDescription: selectedProduct.description || '',
          campaignGoal,
          tone,
          language: 'id-ID',
        }),
      });

      const payload = (await res.json()) as {
        success: boolean;
        data?: {
          providerId: string;
          modelId: string;
          promptVersion: string;
          creditsUsed: number;
          latencyMs: number;
          output: AiStructuredOutput;
        };
        error?: { message?: string };
      };

      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message || 'Gagal menghasilkan draf AI.');
      }

      setDraft(payload.data.output);
      setModelMeta({
        modelId: payload.data.modelId,
        promptVersion: payload.data.promptVersion,
        creditsUsed: payload.data.creditsUsed,
        latencyMs: payload.data.latencyMs,
      });

      const jobId = await saveAiJobRecord({
        task,
        productId: selectedProduct.id,
        campaignGoal,
        tone,
        status: 'completed',
        providerId: payload.data.providerId,
        modelId: payload.data.modelId,
        promptVersion: payload.data.promptVersion,
        resultJson: JSON.stringify(payload.data.output),
        creditsUsed: payload.data.creditsUsed,
      });
      setCurrentJobId(jobId);
      showToast('success', 'Draf iklan AI siap ditinjau.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal memproses permintaan AI.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSendToDesignStudio = async () => {
    if (!draft || !selectedProduct) return;
    setSendingToStudio(true);
    try {
      const productImg =
        mediaAssets.find((m) => m.id === selectedProduct.imageAssetIds[0])?.storagePath ||
        '/src/assets/images/warung_daeng_backdrop_1797257791969.jpg';

      const sceneSuggestions = draft.sceneSuggestions?.length
        ? draft.sceneSuggestions
        : [
            {
              purpose: 'brand_intro',
              headline: tenant?.name || 'Warung Daeng',
              body: draft.supportingCopy,
              durationMs: 4000,
            },
            {
              purpose: 'product_hero',
              headline: draft.headline,
              body: draft.cta,
              durationMs: 7000,
            },
          ];

      const scenes: DesignScene[] = sceneSuggestions.slice(0, 3).map((s, idx) => {
        const isHero = idx === 1 || sceneSuggestions.length === 1;
        return {
          id: `scene_ai_${Date.now()}_${idx}`,
          name: s.purpose || `Scene ${idx + 1}`,
          durationMs: Math.max(3000, Math.min(12000, s.durationMs || 5000)),
          transition: 'crossfade',
          backgroundColor: idx % 2 === 0 ? '#143B2B' : '#1D4A36',
          backgroundImageUrl:
            idx === 0 ? '/src/assets/images/warung_daeng_backdrop_1797257791969.jpg' : undefined,
          elements: [
            ...(isHero
              ? [
                  {
                    id: `el_img_${idx}`,
                    type: 'image' as const,
                    label: `Foto ${selectedProduct.name}`,
                    x: 690,
                    y: 78,
                    width: 596,
                    height: 612,
                    rotation: 0,
                    opacity: 1,
                    zIndex: 1,
                    imageUrl: productImg,
                    borderRadius: 24,
                  },
                ]
              : []),
            {
              id: `el_head_${idx}`,
              type: 'text' as const,
              label: 'Headline AI',
              x: 84,
              y: 130,
              width: isHero ? 560 : 960,
              height: 150,
              rotation: 0,
              opacity: 1,
              zIndex: 2,
              text: s.headline || draft.headline,
              fontSize: isHero ? 52 : 64,
              fontWeight: '800',
              color: '#FCF9F2',
              align: 'left',
            },
            {
              id: `el_body_${idx}`,
              type: 'text' as const,
              label: 'Copy Pendukung',
              x: 84,
              y: 310,
              width: isHero ? 550 : 880,
              height: 120,
              rotation: 0,
              opacity: 0.92,
              zIndex: 3,
              text: s.body || draft.supportingCopy,
              fontSize: 26,
              fontWeight: '500',
              color: '#F5EBD8',
              align: 'left',
            },
            {
              id: `el_price_${idx}`,
              type: 'price_badge' as const,
              label: `Harga Resmi ${selectedProduct.name}`,
              x: 84,
              y: 490,
              width: 460,
              height: 120,
              rotation: 0,
              opacity: 1,
              zIndex: 4,
              productId: selectedProduct.id,
              text: `${formatRupiah(selectedProduct.promoPrice ?? selectedProduct.price)} / ${selectedProduct.unit}`,
              backgroundColor: '#C9A45C',
              color: '#143B2B',
              fontSize: 40,
              fontWeight: '800',
              borderRadius: 16,
            },
          ],
        };
      });

      const designId = await saveDesign({
        title: `${selectedProduct.name} · ${draft.headline.slice(0, 40)}`,
        type: 'video',
        canvasWidth: 1366,
        canvasHeight: 768,
        scenes,
        productSnapshots: [
          {
            productId: selectedProduct.id,
            name: selectedProduct.name,
            price: selectedProduct.price,
            promoPrice: selectedProduct.promoPrice ?? null,
            unit: selectedProduct.unit,
          },
        ],
      });

      if (currentJobId) {
        await markAiJobApproved(currentJobId, designId);
      }
      onOpenDesign(designId);
    } finally {
      setSendingToStudio(false);
    }
  };

  if (!canGenerate) {
    return (
      <div className="bg-white border border-[#E5DEC9] rounded-xl p-8 text-center">
        <h2 className="font-display font-bold text-lg text-[#222822]">Akses Terbatas</h2>
        <p className="mt-2 text-sm text-[#737B75]">
          Peran <strong>{role}</strong> tidak memiliki izin membuat konten AI. Hubungi Owner atau Admin untuk akses Marketing/Designer.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#222822]">
          AI Advertising Studio
        </h2>
        <p className="text-sm text-[#737B75]">
          AI menyusun draf headline, copywriting, dan storyboard berdasarkan harga resmi database. Hasil selalu berupa draf untuk ditinjau manusia.
        </p>
      </div>

      {!isOnline && (
        <div className="p-4 rounded-xl bg-[#C58A2B]/10 border border-[#C58A2B] flex items-center gap-3 text-sm text-[#222822]">
          <CloudOff className="w-5 h-5 text-[#C58A2B] shrink-0" />
          <span>
            Anda sedang offline. Pembuatan konten AI memerlukan koneksi internet aktif.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Brief Form */}
        <form
          onSubmit={(e) => void handleGenerate(e)}
          className="lg:col-span-5 bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-4 h-fit"
        >
          <h3 className="font-display font-bold text-base text-[#222822]">
            1. Brief Kampanye Produk
          </h3>

          <div>
            <label className="block text-xs font-medium text-[#222822] mb-1">
              Pilih Produk Resmi (Database)
            </label>
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm"
            >
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatRupiah(p.promoPrice ?? p.price)} / {p.unit}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#222822] mb-1">
              Jenis Output AI
            </label>
            <select
              value={task}
              onChange={(e) =>
                setTask(
                  e.target.value as
                    | 'copywriting'
                    | 'headlines'
                    | 'storyboard'
                    | 'video_script'
                    | 'voiceover_draft'
                )
              }
              className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm"
            >
              <option value="copywriting">Copywriting & Paket Iklan Lengkap</option>
              <option value="headlines">Variasi Headline Layar TV</option>
              <option value="storyboard">Storyboard 3 Scene Video (16:9)</option>
              <option value="video_script">Skrip Video Promosi</option>
              <option value="voiceover_draft">Draf Naskah Voice-Over</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#222822] mb-1">
              Tujuan Kampanye
            </label>
            <select
              value={campaignGoal}
              onChange={(e) => setCampaignGoal(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm"
            >
              <option value="Tingkatkan Penjualan Harian">Tingkatkan Penjualan Harian</option>
              <option value="Promo Jam Ramai Sore">Promo Jam Ramai Sore</option>
              <option value="Perkenalan Menu Baru">Perkenalan Menu Baru</option>
              <option value="Paket Hemat Keluarga">Paket Hemat Keluarga</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#222822] mb-1">
              Gaya Bahasa
            </label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm"
            >
              <option value="Hangat, Ramah, Menggugah Selera">Hangat & Ramah UMKM</option>
              <option value="Elegan Kuliner Nusantara">Elegan Nusantara</option>
              <option value="Ceria, Singkat, Enerjik">Ceria & Enerjik</option>
            </select>
          </div>

          <div className="p-3 rounded-lg bg-[#FCF9F2] border border-[#E5DEC9] text-xs text-[#737B75] space-y-1">
            <div className="flex justify-between">
              <span>Estimasi Kuota</span>
              <span className="font-mono font-semibold text-[#222822] tabular-nums">
                {estimatedCredits} kredit
              </span>
            </div>
            <div>
              Harga akhir pada video tetap diambil dari snapshot database produk, bukan teks AI bebas.
            </div>
          </div>

          <button
            type="submit"
            disabled={generating || !isOnline || !selectedProduct}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36] disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#C9A45C]" />
            <span>{generating ? 'Menghasilkan Draf...' : 'Buat Draf Iklan AI'}</span>
          </button>
        </form>

        {/* Right Review & Approval Panel */}
        <div className="lg:col-span-7 bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5DEC9]">
            <div>
              <h3 className="font-display font-bold text-base text-[#222822]">
                2. Tinjau & Sunting Draf Sebelum Masuk Studio
              </h3>
              {modelMeta && (
                <p className="text-xs text-[#737B75] font-mono">
                  {modelMeta.modelId} · {modelMeta.promptVersion} · {modelMeta.latencyMs}ms
                </p>
              )}
            </div>
          </div>

          {!draft ? (
            <div className="py-16 text-center">
              <Sparkles className="w-9 h-9 text-[#C9A45C] mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#222822]">
                Belum Ada Draf Dihasilkan
              </p>
              <p className="mt-1 text-xs text-[#737B75] max-w-md mx-auto">
                Pilih produk Warung Daeng di sebelah kiri dan klik Buat Draf Iklan AI untuk menghasilkan headline, storyboard, dan naskah video.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Headline Utama Layar TV
                </label>
                <input
                  type="text"
                  value={draft.headline}
                  onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Teks Pendukung
                </label>
                <textarea
                  rows={2}
                  value={draft.supportingCopy}
                  onChange={(e) => setDraft({ ...draft, supportingCopy: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Ajakan (CTA)
                  </label>
                  <input
                    type="text"
                    value={draft.cta}
                    onChange={(e) => setDraft({ ...draft, cta: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Arahan Visual 16:9
                  </label>
                  <input
                    type="text"
                    value={draft.visualDirection}
                    onChange={(e) => setDraft({ ...draft, visualDirection: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Draf Voice-Over & Skrip Video
                </label>
                <textarea
                  rows={3}
                  value={draft.voiceOverDraft}
                  onChange={(e) => setDraft({ ...draft, voiceOverDraft: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                />
              </div>

              <div>
                <div className="text-xs font-medium text-[#222822] mb-2">
                  Saran Urutan Scene ({draft.sceneSuggestions?.length || 0} scene)
                </div>
                <div className="space-y-2">
                  {draft.sceneSuggestions?.map((sc, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-[#FCF9F2] border border-[#E5DEC9] flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#143B2B]">
                          {idx + 1}. {sc.headline}
                        </div>
                        <div className="text-xs text-[#737B75] mt-0.5">{sc.body}</div>
                      </div>
                      <span className="font-mono text-xs text-[#737B75] tabular-nums shrink-0">
                        {(sc.durationMs / 1000).toFixed(1)}d
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5DEC9] flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1.5 text-xs text-[#23865A]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Harga resmi {selectedProduct ? formatRupiah(selectedProduct.promoPrice ?? selectedProduct.price) : ''} akan dikunci</span>
                </div>
                <button
                  type="button"
                  disabled={sendingToStudio}
                  onClick={() => void handleSendToDesignStudio()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36] disabled:opacity-50 cursor-pointer"
                >
                  <span>{sendingToStudio ? 'Membuat Desain...' : 'Kirim ke Design Studio'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent AI Jobs History */}
      {aiJobs.length > 0 && (
        <section className="bg-white border border-[#E5DEC9] rounded-xl p-6">
          <h3 className="font-display font-bold text-base text-[#222822] pb-3 border-b border-[#E5DEC9]">
            Riwayat Generasi AI Terbaru
          </h3>
          <div className="divide-y divide-[#E5DEC9]">
            {aiJobs.slice(0, 6).map((j) => (
              <div key={j.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-medium text-[#222822] capitalize">{j.task}</span>
                  <span className="text-xs text-[#737B75] ml-2">
                    · {j.campaignGoal} · {j.modelId || 'gemini-4-hydrogen'}
                  </span>
                </div>
                <div className="font-mono text-xs text-[#737B75] tabular-nums">
                  {j.approvedToDesignId ? 'Diteruskan ke Studio' : 'Draft Tersimpan'} · {j.creditsUsed ?? 1} kredit
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
