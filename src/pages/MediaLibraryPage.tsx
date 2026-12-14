import React, { useMemo, useRef, useState } from 'react';
import { Archive, Eye, Image as ImageIcon, Music, Search, Upload, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { hasPermission, type MediaAsset } from '../types/wds';

const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/wav'];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

async function computeFileSha256(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.width, height: img.height });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = dataUrl;
  });
}

export const MediaLibraryPage: React.FC = () => {
  const { role, mediaAssets, addMediaAsset, archiveMediaAsset, showToast } = useStudio();
  const canWrite = hasPermission(role, 'media.write');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [filterType, setFilterType] = useState<'all' | 'image' | 'audio'>('all');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);

  const visibleAssets = useMemo(() => {
    return mediaAssets.filter((m) => {
      if (m.status === 'archived') return false;
      if (filterType !== 'all' && m.mediaType !== filterType) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.fileName.toLowerCase().includes(q) ||
          m.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [mediaAssets, filterType, search]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];

    if (!ALLOWED_MIMES.includes(file.type)) {
      showToast('error', 'Format tidak didukung. Gunakan JPG, PNG, WebP, MP3, atau WAV.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('error', 'Ukuran file melebihi batas 10 MB.');
      return;
    }

    setUploading(true);
    try {
      const checksumSha256 = await computeFileSha256(file);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Gagal membaca file.'));
        reader.readAsDataURL(file);
      });

      const isAudio = file.type.startsWith('audio/');
      let dims = { width: 0, height: 0 };
      if (!isAudio) {
        dims = await readImageDimensions(dataUrl);
      }

      // Guard Firestore 1MB doc cap for inline preview storagePath: compress/scale large image if > 500KB
      let finalStoragePath = dataUrl;
      if (!isAudio && finalStoragePath.length > 480000) {
        finalStoragePath = await new Promise<string>((resolve) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 1366 / img.width);
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext('2d');
            ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          img.src = dataUrl;
        });
      }

      if (finalStoragePath.length > 700000) {
        showToast('error', 'Aset terlalu besar untuk disimpan langsung. Kompres file terlebih dahulu.');
        return;
      }

      await addMediaAsset({
        fileName: file.name,
        storagePath: finalStoragePath,
        mimeType: file.type,
        sizeBytes: file.size,
        checksumSha256,
        mediaType: isAudio ? 'audio' : 'image',
        width: dims.width || undefined,
        height: dims.height || undefined,
        tags: ['upload', isAudio ? 'audio' : 'produk'],
        processingStatus: 'ready',
        status: 'active',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#222822]">Media Library</h2>
          <p className="text-sm text-[#737B75]">
            Foto asli produk dan audio latar tersimpan terisolasi per tenant dengan checksum SHA-256.
          </p>
        </div>

        {canWrite && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,audio/mpeg,audio/wav"
              onChange={(e) => void handleFilesSelected(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Memvalidasi...' : 'Unggah Aset Media'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#737B75] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama file atau tag..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E5DEC9] bg-[#FCF9F2] text-sm"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#FCF9F2] border border-[#E5DEC9] rounded-lg self-start">
          {(['all', 'image', 'audio'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                filterType === t
                  ? 'bg-[#143B2B] text-white'
                  : 'text-[#737B75] hover:text-[#222822]'
              }`}
            >
              {t === 'all' ? 'Semua' : t === 'image' ? 'Gambar' : 'Audio'}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {visibleAssets.length === 0 ? (
        <div className="bg-white border border-[#E5DEC9] rounded-xl p-12 text-center">
          <ImageIcon className="w-10 h-10 text-[#737B75] mx-auto" />
          <p className="mt-2 text-sm text-[#737B75]">Belum ada aset media yang cocok.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {visibleAssets.map((asset) => (
            <div
              key={asset.id}
              className="bg-white border border-[#E5DEC9] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-[#F5EBD8] relative flex items-center justify-center overflow-hidden">
                {asset.mediaType === 'image' ? (
                  <img
                    src={asset.storagePath}
                    alt={asset.fileName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-[#143B2B]">
                    <Music className="w-10 h-10" />
                    <span className="text-xs font-mono">Audio Track</span>
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="font-semibold text-sm text-[#222822] truncate">
                    {asset.fileName}
                  </div>
                  <div className="mt-1 text-xs text-[#737B75] font-mono tabular-nums">
                    {asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ''}
                    {(asset.sizeBytes / 1024).toFixed(0)} KB
                  </div>
                  {asset.tags.length > 0 && (
                    <div className="mt-1 text-xs text-[#737B75] truncate">
                      {asset.tags.join(' · ')}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-[#E5DEC9] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setPreviewAsset(asset)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143B2B] hover:underline cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Pratinjau</span>
                  </button>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => void archiveMediaAsset(asset.id)}
                      className="inline-flex items-center gap-1 text-xs text-[#737B75] hover:text-[#C7473A] cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Arsip</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {previewAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white border border-[#E5DEC9] rounded-xl max-w-2xl w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5DEC9]">
              <h3 className="font-display font-bold text-base text-[#222822] truncate">
                {previewAsset.fileName}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="p-1.5 rounded-lg text-[#737B75] hover:bg-[#F5EBD8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4">
              {previewAsset.mediaType === 'image' ? (
                <img
                  src={previewAsset.storagePath}
                  alt={previewAsset.fileName}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[60vh] object-contain rounded-lg bg-[#FCF9F2]"
                />
              ) : (
                <audio controls src={previewAsset.storagePath} className="w-full" />
              )}
            </div>
            <div className="mt-4 text-xs text-[#737B75] font-mono space-y-1">
              <div>MIME: {previewAsset.mimeType} · Status: {previewAsset.processingStatus}</div>
              {previewAsset.checksumSha256 && (
                <div className="truncate">SHA-256: {previewAsset.checksumSha256}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
