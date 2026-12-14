import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  Download,
  HardDriveDownload,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { SHARP_PROFILES, type ExportRecord } from '../types/wds';

export const ExportCenterPage: React.FC = () => {
  const {
    tenant,
    isOnline,
    displays,
    playlists,
    exportsHistory,
    getAuthToken,
    createExportRecord,
    updateExportChecklist,
    showToast,
  } = useStudio();

  const [selectedDisplayId, setSelectedDisplayId] = useState(displays[0]?.id || '');
  const activeDisplay = displays.find((d) => d.id === selectedDisplayId) || displays[0] || null;

  const assignedPlaylist = useMemo(
    () =>
      playlists.find((p) => p.id === activeDisplay?.assignedPlaylistId) ||
      playlists[0] ||
      null,
    [playlists, activeDisplay]
  );

  const [profileId, setProfileId] = useState(
    activeDisplay?.profileId || 'SHARP_LC_24LE175I_1366x768'
  );
  const [includeCombinedVideo, setIncludeCombinedVideo] = useState(true);
  const [packaging, setPackaging] = useState(false);

  const [activeChecklistExp, setActiveChecklistExp] = useState<ExportRecord | null>(null);
  const [checkUsbDone, setCheckUsbDone] = useState(false);
  const [checkTvPassed, setCheckTvPassed] = useState(false);
  const [checkNotes, setCheckNotes] = useState('');

  const handleGenerateExportZip = async () => {
    if (!tenant || !activeDisplay || !assignedPlaylist) return;
    if (!isOnline) {
      showToast('error', 'Pembuatan paket ekspor ZIP memerlukan koneksi internet.');
      return;
    }
    if (assignedPlaylist.items.length === 0) {
      showToast('error', 'Playlist belum memiliki item video.');
      return;
    }

    setPackaging(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/v1/exports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantId: tenant.id,
          playlistId: assignedPlaylist.id,
          playlistName: assignedPlaylist.name,
          displayName: activeDisplay.name,
          displayModel: `${activeDisplay.brand} ${activeDisplay.model}`,
          profileId,
          repeat: assignedPlaylist.repeat,
          includeCombinedVideo,
          items: assignedPlaylist.items.map((it) => ({
            order: it.order,
            title: it.designTitle,
            renderId: it.renderId,
            durationMs: it.durationMs,
          })),
        }),
      });

      const payload = (await res.json()) as {
        success: boolean;
        data?: {
          id: string;
          fileCount: number;
          totalSizeBytes: number;
          downloadUrl?: string;
        };
        error?: { message?: string };
      };

      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message || 'Gagal mengemas paket USB.');
      }

      const downloadUrl =
        payload.data.downloadUrl ||
        `/api/v1/exports/${payload.data.id}/download?tenantId=${encodeURIComponent(tenant.id)}`;

      await createExportRecord({
        playlistId: assignedPlaylist.id,
        playlistName: assignedPlaylist.name,
        displayId: activeDisplay.id,
        profileId,
        serverExportId: payload.data.id,
        downloadUrl,
        fileCount: payload.data.fileCount,
        totalSizeBytes: payload.data.totalSizeBytes,
        includeCombinedVideo,
        usbChecklistDone: false,
        tvTestPassed: false,
        tvTestNotes: '',
      });

      showToast('success', 'Paket ZIP ekspor USB siap diunduh.');
      // Trigger direct browser download
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `WARUNG_DAENG_USB_${payload.data.id}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal membuat paket ekspor.');
    } finally {
      setPackaging(false);
    }
  };

  const handleDownloadExportZip = async (exp: ExportRecord) => {
    if (!tenant) return;
    const serverId = exp.serverExportId || exp.id;
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/v1/exports/${encodeURIComponent(serverId)}/download-ticket`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tenantId: tenant.id }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { downloadUrl: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data?.downloadUrl) {
        throw new Error(json.error?.message || 'Paket ekspor tidak tersedia. Silakan kemas ulang.');
      }
      const a = document.createElement('a');
      a.href = json.data.downloadUrl;
      a.download = `WARUNG_DAENG_USB_${serverId}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal mengunduh paket ZIP.');
    }
  };

  const openChecklist = (exp: ExportRecord) => {
    setActiveChecklistExp(exp);
    setCheckUsbDone(exp.usbChecklistDone);
    setCheckTvPassed(exp.tvTestPassed);
    setCheckNotes(exp.tvTestNotes || '');
  };

  const handleSaveChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChecklistExp) return;
    await updateExportChecklist(activeChecklistExp.id, {
      usbChecklistDone: checkUsbDone,
      tvTestPassed: checkTvPassed,
      tvTestNotes: checkNotes,
    });
    setActiveChecklistExp(null);
  };

  const spec = SHARP_PROFILES[profileId] || SHARP_PROFILES.SHARP_LC_24LE175I_1366x768;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold text-[#222822]">
          Export Center & Checklist USB
        </h2>
        <p className="text-sm text-[#737B75]">
          Kemas file MP4 bernomor urut, manifest playlist.json, checksums.sha256, dan README.txt untuk disalin manual ke Flashdisk.
        </p>
      </div>

      {/* Explicit Manual USB Transparency Notice */}
      <div className="p-4 rounded-xl bg-[#F5EBD8] border border-[#C9A45C]/50 flex items-start gap-3 text-sm text-[#222822]">
        <AlertCircle className="w-5 h-5 text-[#143B2B] shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold">Penyalinan ke Flashdisk Dilakukan Manual oleh Operator</div>
          <p className="text-xs text-[#222822]/85 mt-0.5">
            Aplikasi web tidak mengklaim menyalin file langsung ke USB. Unduh paket ZIP, ekstrak ke root Flashdisk format FAT32, lalu uji pada TV Sharp LC-24LE175I dan catat hasilnya.
          </p>
        </div>
      </div>

      {!isOnline && (
        <div className="p-4 rounded-xl bg-[#C58A2B]/10 border border-[#C58A2B] flex items-center gap-3 text-sm">
          <CloudOff className="w-5 h-5 text-[#C58A2B]" />
          <span>Mode Offline: pembuatan paket ZIP baru memerlukan koneksi server.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Package Configurator */}
        <section className="lg:col-span-6 bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-5">
          <h3 className="font-display font-bold text-base text-[#222822]">
            1. Siapkan Paket Ekspor USB
          </h3>

          <div>
            <label className="block text-xs font-medium text-[#222822] mb-1">
              Target Display
            </label>
            <select
              value={activeDisplay?.id || ''}
              onChange={(e) => setSelectedDisplayId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm"
            >
              {displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.brand} {d.model})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#222822] mb-1">
              Profil Video Target
            </label>
            <select
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm font-mono"
            >
              {Object.values(SHARP_PROFILES).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-[#737B75]">{spec.notes}</p>
          </div>

          {assignedPlaylist ? (
            <div className="p-4 rounded-lg bg-[#FCF9F2] border border-[#E5DEC9] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#143B2B]">
                <span>Playlist: {assignedPlaylist.name}</span>
                <span className="font-mono tabular-nums">
                  {assignedPlaylist.items.length} file MP4
                </span>
              </div>
              <ul className="text-xs font-mono text-[#737B75] space-y-1">
                {assignedPlaylist.items.map((it, i) => (
                  <li key={it.id} className="truncate">
                    {String(i + 1).padStart(2, '0')}_
                    {it.designTitle
                      .toUpperCase()
                      .replace(/[^A-Z0-9]+/g, '_')
                      .slice(0, 24)}
                    .mp4 ({(it.durationMs / 1000).toFixed(0)}d)
                  </li>
                ))}
                <li>playlist.json · checksums.sha256 · README.txt</li>
              </ul>
            </div>
          ) : (
            <p className="text-sm text-[#C7473A]">Belum ada playlist yang ditugaskan ke display ini.</p>
          )}

          <label className="flex items-center gap-2 text-sm text-[#222822] cursor-pointer">
            <input
              type="checkbox"
              checked={includeCombinedVideo}
              onChange={(e) => setIncludeCombinedVideo(e.target.checked)}
            />
            <span>Sertakan 1 video gabungan fallback (00_ALL_COMBINED_FALLBACK.mp4)</span>
          </label>

          <button
            type="button"
            disabled={packaging || !isOnline || !assignedPlaylist}
            onClick={() => void handleGenerateExportZip()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36] disabled:opacity-50 cursor-pointer"
          >
            <HardDriveDownload className="w-4 h-4 text-[#C9A45C]" />
            <span>{packaging ? 'Mengemas ZIP & Checksum...' : 'Buat & Unduh Paket USB (.zip)'}</span>
          </button>
        </section>

        {/* Export History & TV Verification */}
        <section className="lg:col-span-6 bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-4">
          <h3 className="font-display font-bold text-base text-[#222822] pb-3 border-b border-[#E5DEC9]">
            2. Riwayat Ekspor & Verifikasi TV Aktual
          </h3>

          {exportsHistory.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#737B75]">
              Belum ada riwayat paket ekspor USB.
            </div>
          ) : (
            <div className="divide-y divide-[#E5DEC9]">
              {exportsHistory.map((exp) => (
                <div key={exp.id} className="py-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm text-[#222822]">
                        {exp.playlistName}
                      </div>
                      <div className="text-xs font-mono text-[#737B75] tabular-nums">
                        {exp.profileId} · {exp.fileCount} video ·{' '}
                        {exp.totalSizeBytes
                          ? `${(exp.totalSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                          : ''}
                      </div>
                    </div>
                    {(exp.serverExportId || exp.downloadUrl) && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadExportZip(exp)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5DEC9] text-xs font-semibold text-[#143B2B] hover:bg-[#F5EBD8] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>ZIP</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        exp.tvTestPassed ? 'text-[#23865A]' : 'text-[#C58A2B]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {exp.tvTestPassed
                          ? 'Terverifikasi Lulus di Sharp LC-24LE175I'
                          : exp.usbChecklistDone
                          ? 'Disalin ke USB · Menunggu uji TV'
                          : 'Belum diverifikasi di TV'}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => openChecklist(exp)}
                      className="text-xs font-semibold text-[#143B2B] hover:underline cursor-pointer"
                    >
                      Perbarui Checklist TV
                    </button>
                  </div>
                  {exp.tvTestNotes && (
                    <div className="text-xs text-[#737B75]">Catatan: {exp.tvTestNotes}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Checklist Modal */}
      {activeChecklistExp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveChecklist(e)}
            className="bg-white border border-[#E5DEC9] rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display font-bold text-base text-[#222822]">
              Checklist USB & Uji TV Sharp LC-24LE175I
            </h3>

            <label className="flex items-start gap-2.5 text-sm text-[#222822] cursor-pointer">
              <input
                type="checkbox"
                checked={checkUsbDone}
                onChange={(e) => setCheckUsbDone(e.target.checked)}
                className="mt-1"
              />
              <span>
                Paket ZIP sudah diekstrak ke Flashdisk (FAT32) dengan urutan file 01_..., 02_..., dst.
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-sm text-[#222822] cursor-pointer">
              <input
                type="checkbox"
                checked={checkTvPassed}
                onChange={(e) => setCheckTvPassed(e.target.checked)}
                className="mt-1"
              />
              <span>
                Sudah diuji pada TV aktual (pemutaran H.264, audio, auto-next, repeat, dan power-cycle berjalan baik).
              </span>
            </label>

            <div>
              <label className="block text-xs font-medium text-[#222822] mb-1">
                Catatan Pengujian Perangkat Aktual
              </label>
              <textarea
                rows={3}
                value={checkNotes}
                onChange={(e) => setCheckNotes(e.target.value)}
                placeholder="Contoh: Sharp LC-24LE175I memutar lancar 01-03 berulang, harga terbaca jelas."
                className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveChecklistExp(null)}
                className="px-4 py-2 rounded-lg border border-[#E5DEC9] text-sm"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-semibold"
              >
                Simpan Checklist
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
