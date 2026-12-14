import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListVideo,
  Monitor,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import {
  hasPermission,
  SHARP_PROFILES,
  type Playlist,
  type PlaylistItem,
} from '../types/wds';

export const PlaylistDisplayPage: React.FC = () => {
  const {
    role,
    playlists,
    displays,
    designs,
    renderJobs,
    savePlaylist,
    saveDisplay,
  } = useStudio();

  const canWrite = hasPermission(role, 'playlists.write');

  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(playlists[0]?.id || '');
  const activePlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;

  const [plName, setPlName] = useState(activePlaylist?.name || 'Playlist Baru');
  const [plDesc, setPlDesc] = useState(activePlaylist?.description || '');
  const [plRepeat, setPlRepeat] = useState(activePlaylist?.repeat ?? true);
  const [plSchedule, setPlSchedule] = useState(
    activePlaylist?.scheduleSummary || 'Setiap hari · 09:00 - 22:00'
  );
  const [plItems, setPlItems] = useState<PlaylistItem[]>(activePlaylist?.items || []);
  const [savingPl, setSavingPl] = useState(false);
  const initializedPlRef = useRef(false);

  useEffect(() => {
    if (!initializedPlRef.current && playlists.length > 0) {
      const first = playlists[0];
      initializedPlRef.current = true;
      setSelectedPlaylistId(first.id);
      setPlName(first.name);
      setPlDesc(first.description || '');
      setPlRepeat(first.repeat);
      setPlSchedule(first.scheduleSummary || '');
      setPlItems(first.items || []);
    }
  }, [playlists]);

  // Sync form when switching selected playlist
  const handleSelectPlaylist = (pl: Playlist) => {
    setSelectedPlaylistId(pl.id);
    setPlName(pl.name);
    setPlDesc(pl.description || '');
    setPlRepeat(pl.repeat);
    setPlSchedule(pl.scheduleSummary || '');
    setPlItems(pl.items || []);
  };

  const handleCreateNewPlaylist = () => {
    setSelectedPlaylistId('');
    setPlName('Playlist Promo Akhir Pekan');
    setPlDesc('Putar berulang selama jam operasional warung.');
    setPlRepeat(true);
    setPlSchedule('Sabtu & Minggu · 10:00 - 22:00');
    setPlItems([]);
  };

  const handleAddDesignToPlaylist = (designId: string) => {
    const design = designs.find((d) => d.id === designId);
    if (!design) return;
    const latestRender = renderJobs.find(
      (r) => r.designId === design.id && r.status === 'completed'
    );
    const newItem: PlaylistItem = {
      id: `pli_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      order: plItems.length + 1,
      designId: design.id,
      designTitle: design.title,
      designVersion: design.currentVersion,
      renderId: latestRender?.serverJobId,
      durationMs: 8000,
      enabled: true,
    };
    setPlItems([...plItems, newItem]);
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= plItems.length) return;
    const copy = [...plItems];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    setPlItems(copy.map((item, i) => ({ ...item, order: i + 1 })));
  };

  const removeItem = (idx: number) => {
    setPlItems(
      plItems.filter((_, i) => i !== idx).map((item, i) => ({ ...item, order: i + 1 }))
    );
  };

  const handleSavePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPl(true);
    try {
      const savedId = await savePlaylist({
        id: selectedPlaylistId || undefined,
        name: plName,
        description: plDesc,
        repeat: plRepeat,
        status: 'active',
        version: activePlaylist?.version || 1,
        scheduleSummary: plSchedule,
        items: plItems,
      });
      setSelectedPlaylistId(savedId);
    } finally {
      setSavingPl(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold text-[#222822]">
          Playlist & Perangkat Display
        </h2>
        <p className="text-sm text-[#737B75]">
          Atur urutan video iklan dan tautkan playlist ke profil TV untuk paket ekspor USB.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Playlists List & Editor */}
        <section className="lg:col-span-7 bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5DEC9]">
            <div className="flex items-center gap-2">
              <ListVideo className="w-5 h-5 text-[#143B2B]" />
              <h3 className="font-display font-bold text-base text-[#222822]">
                Editor Urutan Playlist
              </h3>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={handleCreateNewPlaylist}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5DEC9] text-xs font-semibold text-[#143B2B] hover:bg-[#F5EBD8] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Playlist Baru</span>
              </button>
            )}
          </div>

          {playlists.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => handleSelectPlaylist(pl)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    selectedPlaylistId === pl.id
                      ? 'bg-[#143B2B] text-white border-[#143B2B]'
                      : 'bg-[#FCF9F2] text-[#222822] border-[#E5DEC9]'
                  }`}
                >
                  {pl.name} ({pl.items.length})
                </button>
              ))}
            </div>
          )}

          <form onSubmit={(e) => void handleSavePlaylist(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Nama Playlist
                </label>
                <input
                  type="text"
                  required
                  disabled={!canWrite}
                  value={plName}
                  onChange={(e) => setPlName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Jadwal Opsional
                </label>
                <input
                  type="text"
                  disabled={!canWrite}
                  value={plSchedule}
                  onChange={(e) => setPlSchedule(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-[#222822] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={plRepeat}
                onChange={(e) => setPlRepeat(e.target.checked)}
              />
              <span>Aktifkan Repeat Loop saat diekspor ke TV</span>
            </label>

            {canWrite && designs.length > 0 && (
              <div className="pt-2">
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Tambahkan Desain ke Urutan
                </label>
                <div className="flex gap-2">
                  <select
                    id="add-design-select"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleAddDesignToPlaylist(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="flex-1 px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm"
                  >
                    <option value="">-- Pilih desain iklan untuk ditambahkan --</option>
                    {designs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} (v{d.currentVersion} · {d.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold text-[#222822]">
                Urutan Pemutaran Deterministik ({plItems.length} item)
              </div>
              {plItems.length === 0 ? (
                <div className="p-6 rounded-lg bg-[#FCF9F2] border border-[#E5DEC9] text-center text-xs text-[#737B75]">
                  Belum ada item di playlist ini. Tambahkan desain di atas.
                </div>
              ) : (
                <div className="divide-y divide-[#E5DEC9] border border-[#E5DEC9] rounded-lg">
                  {plItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3 flex flex-wrap items-center justify-between gap-3 bg-white"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#222822] truncate">
                          <span className="font-mono text-xs text-[#C9A45C] mr-2">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          {item.designTitle}
                        </div>
                        <div className="text-xs font-mono text-[#737B75] tabular-nums">
                          v{item.designVersion} · {(item.durationMs / 1000).toFixed(1)}d ·{' '}
                          {item.renderId ? 'MP4 Terrender' : 'Akan disintesis saat ekspor'}
                        </div>
                      </div>

                      {canWrite && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveItem(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Naikkan urutan"
                            className="p-1.5 rounded border border-[#E5DEC9] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(idx, 1)}
                            disabled={idx === plItems.length - 1}
                            aria-label="Turunkan urutan"
                            className="p-1.5 rounded border border-[#E5DEC9] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            aria-label="Hapus item"
                            className="p-1.5 rounded border border-[#E5DEC9] text-[#C7473A] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canWrite && (
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingPl}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingPl ? 'Menyimpan...' : 'Simpan Playlist'}</span>
                </button>
              </div>
            )}
          </form>
        </section>

        {/* Right: Display Hardware Profiles */}
        <section className="lg:col-span-5 bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-4 h-fit">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5DEC9]">
            <div className="flex items-center gap-2">
              <Monitor className="w-5 h-5 text-[#143B2B]" />
              <h3 className="font-display font-bold text-base text-[#222822]">
                Profil Perangkat TV (USB)
              </h3>
            </div>
          </div>

          <div className="space-y-4">
            {displays.map((disp) => {
              const spec = SHARP_PROFILES[disp.profileId] || SHARP_PROFILES.SHARP_LC_24LE175I_1366x768;
              return (
                <div
                  key={disp.id}
                  className="p-4 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9] space-y-3"
                >
                  <div>
                    <div className="font-bold text-sm text-[#222822]">{disp.name}</div>
                    <div className="text-xs font-mono text-[#737B75] mt-0.5 tabular-nums">
                      {disp.brand} {disp.model} · {disp.width}×{disp.height} · Mode USB
                    </div>
                    <div className="text-xs text-[#737B75] mt-1">{spec.notes}</div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#222822] mb-1">
                      Playlist yang Ditugaskan (Paket Ekspor)
                    </label>
                    <select
                      disabled={!canWrite}
                      value={disp.assignedPlaylistId || ''}
                      onChange={(e) =>
                        void saveDisplay({
                          id: disp.id,
                          name: disp.name,
                          brand: disp.brand,
                          model: disp.model,
                          width: disp.width,
                          height: disp.height,
                          orientation: disp.orientation,
                          profileId: disp.profileId,
                          assignedPlaylistId: e.target.value || null,
                          distributionMode: 'usb',
                          status: disp.status,
                          lastVerifiedNote: disp.lastVerifiedNote,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm"
                    >
                      <option value="">-- Belum ditugaskan --</option>
                      {playlists.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
