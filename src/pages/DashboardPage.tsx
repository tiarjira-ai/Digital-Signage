import React from 'react';
import {
  ArrowRight,
  Film,
  HardDriveDownload,
  Monitor,
  Package,
  Sparkles,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { formatRupiah } from '../lib/seedData';
import { hasPermission } from '../types/wds';
import type { NavTab } from '../components/AppShell';

export const DashboardPage: React.FC<{ onNavigate: (tab: NavTab) => void }> = ({ onNavigate }) => {
  const {
    tenant,
    role,
    products,
    designs,
    renderJobs,
    playlists,
    displays,
    exportsHistory,
    mediaAssets,
    loadingData,
  } = useStudio();

  const activeProducts = products.filter((p) => p.status === 'active');
  const approvedDesigns = designs.filter((d) => d.status === 'approved');
  const completedRenders = renderJobs.filter((r) => r.status === 'completed');
  const activePlaylists = playlists.filter((p) => p.status === 'active');
  const primaryDisplay = displays[0];

  const kpis = [
    {
      label: 'Produk Aktif',
      value: activeProducts.length,
      detail: `${products.length} total katalog`,
      tab: 'products' as NavTab,
    },
    {
      label: 'Desain & Draft',
      value: designs.length,
      detail: `${approvedDesigns.length} disetujui`,
      tab: 'studio' as NavTab,
    },
    {
      label: 'Video MP4 Tervalidasi',
      value: completedRenders.length,
      detail: `${renderJobs.length} riwayat render`,
      tab: 'studio' as NavTab,
    },
    {
      label: 'Playlist & Display',
      value: activePlaylists.length,
      detail: `${displays.length} target TV USB`,
      tab: 'playlists' as NavTab,
    },
  ];

  const resolveThumb = (imageAssetIds: string[]) => {
    const id = imageAssetIds[0];
    return mediaAssets.find((m) => m.id === id)?.storagePath;
  };

  if (loadingData && products.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-[#E5DEC9] animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-white border border-[#E5DEC9] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Editorial Intro + Primary Actions */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E5DEC9]">
        <div>
          <p className="text-xs font-medium text-[#737B75]">
            {tenant?.name || 'Warung Daeng'} · {tenant?.businessType || 'Kuliner UMKM'} · {tenant?.timezone || 'Asia/Makassar'}
          </p>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#222822] text-balance">
            Studio Produksi Iklan Digital Signage
          </h2>
          <p className="mt-1.5 text-sm text-[#737B75] max-w-2xl">
            Kelola harga menu resmi, susun materi promosi 1366×768 dengan bantuan AI, render MP4 tervalidasi, dan siapkan paket USB untuk TV toko.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {hasPermission(role, 'ai.generate') && (
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5DEC9] bg-white text-[#143B2B] text-sm font-semibold hover:bg-[#F5EBD8] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#C9A45C]" />
              <span>Buat Iklan AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('exports')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#143B2B] text-[#FCF9F2] text-sm font-semibold hover:bg-[#1D4A36] transition-colors cursor-pointer whitespace-nowrap"
          >
            <HardDriveDownload className="w-4 h-4 text-[#C9A45C]" />
            <span>Ekspor Paket USB</span>
          </button>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Ringkasan Studio" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.tab)}
            className="text-left p-5 rounded-xl bg-white border border-[#E5DEC9] hover:border-[#C9A45C] transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-[#737B75]">{item.label}</div>
            <div className="mt-2 font-display text-3xl font-bold text-[#143B2B] tabular-nums">
              {item.value}
            </div>
            <div className="mt-1 text-xs text-[#737B75]">{item.detail}</div>
          </button>
        ))}
      </section>

      {/* Main Split Grid: Target Display Readiness & Featured Menu */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sharp TV USB Profile & Workflow */}
        <section className="lg:col-span-5 bg-white border border-[#E5DEC9] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-lg text-[#222822]">
                Target Perangkat Display
              </h3>
              <Monitor className="w-5 h-5 text-[#143B2B]" />
            </div>

            {primaryDisplay ? (
              <div className="mt-4 space-y-3 text-sm">
                <div className="font-semibold text-[#222822]">{primaryDisplay.name}</div>
                <div className="text-xs text-[#737B75] font-mono tabular-nums">
                  {primaryDisplay.brand} {primaryDisplay.model} · {primaryDisplay.width}×{primaryDisplay.height} · USB Media Player
                </div>
                <p className="text-xs text-[#737B75] leading-relaxed">
                  TV toko tidak terhubung internet. Alur distribusi: susun desain → render MP4 H.264 25fps → unduh paket ZIP → salin manual ke Flashdisk FAT32 → uji pemutaran TV.
                </p>
                {primaryDisplay.lastVerifiedNote && (
                  <div className="p-3 rounded-lg bg-[#FCF9F2] border border-[#E5DEC9] text-xs text-[#222822]">
                    Catatan verifikasi: {primaryDisplay.lastVerifiedNote}
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[#737B75]">Belum ada profil display terdaftar.</p>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-[#E5DEC9] flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143B2B] hover:underline cursor-pointer"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Buka Video Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('playlists')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143B2B] hover:underline cursor-pointer"
            >
              <span>Kelola Playlist</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Authoritative Product Snapshot List */}
        <section className="lg:col-span-7 bg-white border border-[#E5DEC9] rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E5DEC9]">
            <div>
              <h3 className="font-display font-bold text-lg text-[#222822]">
                Katalog Produk & Harga Resmi
              </h3>
              <p className="text-xs text-[#737B75]">
                Sumber kebenaran harga untuk seluruh desain dan video render
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#143B2B] hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Semua Produk</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeProducts.length === 0 ? (
            <div className="py-10 text-center">
              <Package className="w-8 h-8 text-[#737B75] mx-auto" />
              <p className="mt-2 text-sm text-[#737B75]">Belum ada produk aktif.</p>
              {hasPermission(role, 'products.write') && (
                <button
                  type="button"
                  onClick={() => onNavigate('products')}
                  className="mt-3 px-4 py-2 rounded-lg bg-[#143B2B] text-white text-xs font-semibold"
                >
                  Tambah Produk Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#E5DEC9]">
              {activeProducts.slice(0, 5).map((prod) => {
                const thumb = resolveThumb(prod.imageAssetIds);
                return (
                  <div key={prod.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={prod.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover border border-[#E5DEC9] shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-[#F5EBD8] flex items-center justify-center shrink-0">
                          <Package className="w-5 h-5 text-[#143B2B]" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-[#222822] truncate">
                          {prod.name}
                        </div>
                        <div className="text-xs text-[#737B75] truncate">
                          Satuan: {prod.unit} · v{prod.version}
                          {prod.featured ? ' · Unggulan' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {prod.promoPrice != null ? (
                        <>
                          <div className="font-mono font-semibold text-sm text-[#23865A] tabular-nums">
                            {formatRupiah(prod.promoPrice)}
                          </div>
                          <div className="font-mono text-xs text-[#737B75] line-through tabular-nums">
                            {formatRupiah(prod.price)}
                          </div>
                        </>
                      ) : (
                        <div className="font-mono font-semibold text-sm text-[#222822] tabular-nums">
                          {formatRupiah(prod.price)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Exports & Render Jobs */}
      <section className="bg-white border border-[#E5DEC9] rounded-xl p-6">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E5DEC9]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#222822]">
              Riwayat Ekspor USB & Render Terbaru
            </h3>
            <p className="text-xs text-[#737B75]">
              Status verifikasi aktual pada perangkat TV toko
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('exports')}
            className="text-xs font-semibold text-[#143B2B] hover:underline cursor-pointer"
          >
            Buka Export Center
          </button>
        </div>

        {exportsHistory.length === 0 && renderJobs.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#737B75]">
            Belum ada riwayat render MP4 atau ekspor USB. Buka menu Desain & Video untuk mulai merender iklan.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DEC9] text-xs text-[#737B75]">
                  <th className="py-2 pr-4 font-medium">Aktivitas</th>
                  <th className="py-2 pr-4 font-medium">Profil Target</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DEC9]">
                {exportsHistory.slice(0, 3).map((exp) => (
                  <tr key={exp.id}>
                    <td className="py-3 pr-4 font-medium text-[#222822]">
                      Ekspor USB: {exp.playlistName}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-[#737B75]">
                      {exp.profileId}
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-[#222822]">
                      {exp.tvTestPassed
                        ? 'Lulus Uji TV'
                        : exp.usbChecklistDone
                        ? 'USB Siap · Menunggu Uji TV'
                        : 'Diunduh · Checklist Belum Selesai'}
                    </td>
                    <td className="py-3 text-right font-mono text-xs text-[#737B75] tabular-nums">
                      {exp.fileCount} file
                    </td>
                  </tr>
                ))}
                {renderJobs.slice(0, 3).map((rj) => (
                  <tr key={rj.id}>
                    <td className="py-3 pr-4 font-medium text-[#222822]">
                      Render Video: {rj.designTitle || rj.designId} (v{rj.designVersion})
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-[#737B75]">
                      {rj.profileId}
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium capitalize text-[#222822]">
                      {rj.status}
                    </td>
                    <td className="py-3 text-right font-mono text-xs text-[#737B75] tabular-nums">
                      {rj.progress}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
