import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Film,
  Layers,
  Lock,
  Play,
  Plus,
  Redo2,
  Save,
  Square,
  Trash2,
  Type as TypeIcon,
  Undo2,
  Image as ImageIcon,
  BadgeDollarSign,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { renderSceneToPngDataUrl } from '../lib/canvasRenderer';
import { DESIGN_TEMPLATES, formatRupiah } from '../lib/seedData';
import {
  hasPermission,
  SHARP_PROFILES,
  type Design,
  type DesignElement,
  type DesignScene,
  type ProductSnapshot,
  type SceneTransition,
} from '../types/wds';

type StudioSubTab = 'library' | 'editor' | 'renders';

export const DesignStudioPage: React.FC<{ initialDesignId?: string | null }> = ({
  initialDesignId,
}) => {
  const {
    tenant,
    role,
    isOnline,
    designs,
    products,
    mediaAssets,
    renderJobs,
    saveDesign,
    approveDesign,
    duplicateDesign,
    saveRenderJobRecord,
    updateRenderJobRecord,
    getAuthToken,
    showToast,
  } = useStudio();

  const canEdit = hasPermission(role, 'designs.write');
  const canApprove = hasPermission(role, 'designs.approve');
  const canRender = hasPermission(role, 'renders.create');

  const [subTab, setSubTab] = useState<StudioSubTab>(initialDesignId ? 'editor' : 'library');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'review' | 'approved'>('all');

  // Editor state
  const [activeDesignId, setActiveDesignId] = useState<string>(
    initialDesignId || designs[0]?.id || ''
  );
  const [title, setTitle] = useState('');
  const [scenes, setScenes] = useState<DesignScene[]>([]);
  const [snapshots, setSnapshots] = useState<ProductSnapshot[]>([]);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<DesignScene[][]>([]);
  const [redoStack, setRedoStack] = useState<DesignScene[][]>([]);
  const [savingDesign, setSavingDesign] = useState(false);

  // Playback preview state
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const previewTimerRef = useRef<number | null>(null);

  // Render modal / controls state
  const [renderProfileId, setRenderProfileId] = useState('SHARP_LC_24LE175I_1366x768');
  const [includeAudio, setIncludeAudio] = useState(true);
  const [startingRender, setStartingRender] = useState(false);

  const activeDesign = useMemo(
    () => designs.find((d) => d.id === activeDesignId) || null,
    [designs, activeDesignId]
  );

  // Load selected design into editor state
  const loadDesignIntoEditor = (d: Design) => {
    setActiveDesignId(d.id);
    setTitle(d.title);
    try {
      const parsed = JSON.parse(d.scenesJson) as DesignScene[];
      setScenes(parsed);
      setActiveSceneIdx(0);
      setSelectedElId(parsed[0]?.elements[0]?.id || null);
    } catch {
      setScenes([]);
    }
    setSnapshots(d.productSnapshots || []);
    setUndoStack([]);
    setRedoStack([]);
    setSubTab('editor');
  };

  const loadedInitialIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialDesignId && loadedInitialIdRef.current !== initialDesignId) {
      const found = designs.find((d) => d.id === initialDesignId);
      if (found) {
        loadedInitialIdRef.current = initialDesignId;
        loadDesignIntoEditor(found);
      }
    } else if (!initialDesignId && !activeDesignId && designs.length > 0) {
      const first = designs[0];
      setActiveDesignId(first.id);
      setTitle(first.title);
      try {
        setScenes(JSON.parse(first.scenesJson) as DesignScene[]);
      } catch {
        setScenes([]);
      }
      setSnapshots(first.productSnapshots || []);
    }
  }, [initialDesignId, designs, activeDesignId]);

  const currentScene = scenes[activeSceneIdx] || scenes[0];
  const selectedElement =
    currentScene?.elements.find((el) => el.id === selectedElId) || null;
  const isLockedApproved = activeDesign?.status === 'approved' && !canApprove;

  const commitScenesChange = (nextScenes: DesignScene[]) => {
    setUndoStack((prev) => [...prev.slice(-15), scenes]);
    setRedoStack([]);
    setScenes(nextScenes);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, scenes]);
    setUndoStack((u) => u.slice(0, -1));
    setScenes(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, scenes]);
    setRedoStack((r) => r.slice(0, -1));
    setScenes(next);
  };

  const updateCurrentScene = (patch: Partial<DesignScene>) => {
    if (!currentScene) return;
    const next = scenes.map((s, idx) => (idx === activeSceneIdx ? { ...s, ...patch } : s));
    commitScenesChange(next);
  };

  const updateSelectedElement = (patch: Partial<DesignElement>) => {
    if (!currentScene || !selectedElId) return;
    const next = scenes.map((s, idx) => {
      if (idx !== activeSceneIdx) return s;
      return {
        ...s,
        elements: s.elements.map((el) => (el.id === selectedElId ? { ...el, ...patch } : el)),
      };
    });
    commitScenesChange(next);
  };

  const addElement = (type: DesignElement['type']) => {
    if (!currentScene) return;
    const id = `el_${Date.now()}`;
    const maxZ = currentScene.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const defaultProduct = products.find((p) => p.status === 'active');

    let newEl: DesignElement;
    if (type === 'text') {
      newEl = {
        id,
        type: 'text',
        label: 'Teks Promosi',
        x: 100,
        y: 120,
        width: 520,
        height: 90,
        rotation: 0,
        opacity: 1,
        zIndex: maxZ + 1,
        text: 'Teks Promo Baru',
        fontSize: 44,
        fontWeight: '700',
        color: '#FCF9F2',
        align: 'left',
      };
    } else if (type === 'shape') {
      newEl = {
        id,
        type: 'shape',
        label: 'Panel Aksen',
        x: 90,
        y: 520,
        width: 440,
        height: 120,
        rotation: 0,
        opacity: 0.95,
        zIndex: maxZ + 1,
        backgroundColor: '#C9A45C',
        borderRadius: 16,
      };
    } else if (type === 'image') {
      const imgUrl =
        mediaAssets.find((m) => m.mediaType === 'image')?.storagePath ||
        '/src/assets/images/bakso_bakar_hero_1797257789454.jpg';
      newEl = {
        id,
        type: 'image',
        label: 'Foto Produk',
        x: 700,
        y: 90,
        width: 560,
        height: 560,
        rotation: 0,
        opacity: 1,
        zIndex: maxZ + 1,
        imageUrl: imgUrl,
        borderRadius: 20,
      };
    } else {
      newEl = {
        id,
        type: 'price_badge',
        label: `Harga ${defaultProduct?.name || 'Produk'}`,
        x: 90,
        y: 510,
        width: 430,
        height: 120,
        rotation: 0,
        opacity: 1,
        zIndex: maxZ + 1,
        productId: defaultProduct?.id,
        text: defaultProduct
          ? `${formatRupiah(defaultProduct.promoPrice ?? defaultProduct.price)} / ${defaultProduct.unit}`
          : 'Rp5.000',
        backgroundColor: '#C9A45C',
        color: '#143B2B',
        fontSize: 38,
        fontWeight: '800',
        borderRadius: 16,
      };
      if (defaultProduct && !snapshots.some((s) => s.productId === defaultProduct.id)) {
        setSnapshots((prev) => [
          ...prev,
          {
            productId: defaultProduct.id,
            name: defaultProduct.name,
            price: defaultProduct.price,
            promoPrice: defaultProduct.promoPrice ?? null,
            unit: defaultProduct.unit,
          },
        ]);
      }
    }

    updateCurrentScene({ elements: [...currentScene.elements, newEl] });
    setSelectedElId(id);
  };

  const deleteSelectedElement = () => {
    if (!currentScene || !selectedElId) return;
    updateCurrentScene({
      elements: currentScene.elements.filter((el) => el.id !== selectedElId),
    });
    setSelectedElId(null);
  };

  const addNewScene = () => {
    const newScene: DesignScene = {
      id: `scene_${Date.now()}`,
      name: `Scene ${scenes.length + 1}`,
      durationMs: 5000,
      transition: 'crossfade',
      backgroundColor: '#143B2B',
      elements: [
        {
          id: `el_${Date.now()}`,
          type: 'text',
          label: 'Judul Scene',
          x: 120,
          y: 300,
          width: 1120,
          height: 120,
          rotation: 0,
          opacity: 1,
          zIndex: 1,
          text: 'Warung Daeng · Nikmat & Terjangkau',
          fontSize: 56,
          fontWeight: '800',
          color: '#FCF9F2',
          align: 'center',
        },
      ],
    };
    const next = [...scenes, newScene];
    commitScenesChange(next);
    setActiveSceneIdx(next.length - 1);
    setSelectedElId(newScene.elements[0].id);
  };

  const moveScene = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= scenes.length) return;
    const copy = [...scenes];
    const [removed] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, removed);
    commitScenesChange(copy);
    setActiveSceneIdx(targetIdx);
  };

  const handleSaveDraft = async (nextStatus?: 'draft' | 'review') => {
    if (!title.trim()) {
      showToast('error', 'Judul desain wajib diisi.');
      return;
    }
    setSavingDesign(true);
    try {
      // Refresh authoritative product snapshots from DB
      const usedProductIds = new Set<string>();
      scenes.forEach((s) =>
        s.elements.forEach((el) => {
          if (el.productId) usedProductIds.add(el.productId);
        })
      );
      const freshSnapshots: ProductSnapshot[] = Array.from(usedProductIds)
        .map((pid) => products.find((p) => p.id === pid))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => ({
          productId: p.id,
          name: p.name,
          price: p.price,
          promoPrice: p.promoPrice ?? null,
          unit: p.unit,
        }));

      const savedId = await saveDesign({
        id: activeDesign?.id,
        title,
        type: 'video',
        canvasWidth: 1366,
        canvasHeight: 768,
        scenes,
        productSnapshots: freshSnapshots.length > 0 ? freshSnapshots : snapshots,
        status: nextStatus,
      });
      setActiveDesignId(savedId);
    } finally {
      setSavingDesign(false);
    }
  };

  const handleInstantiateTemplate = async (tplId: string) => {
    const tpl = DESIGN_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const id = await saveDesign({
      title: `${tpl.name} · ${new Date().toLocaleDateString('id-ID')}`,
      type: 'video',
      canvasWidth: 1366,
      canvasHeight: 768,
      scenes: tpl.scenes,
      productSnapshots: [
        {
          productId: 'prod_bakso_bakar',
          name: 'Bakso Bakar',
          price: 5000,
          promoPrice: null,
          unit: 'tusuk',
        },
      ],
    });
    setActiveDesignId(id);
    setTitle(`${tpl.name}`);
    setScenes(tpl.scenes);
    setActiveSceneIdx(0);
    setSubTab('editor');
  };

  // Multi-scene interactive playback preview
  useEffect(() => {
    if (!isPlayingPreview || scenes.length === 0) {
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
      return;
    }
    const dur = scenes[activeSceneIdx]?.durationMs || 5000;
    previewTimerRef.current = window.setTimeout(() => {
      setActiveSceneIdx((prev) => (prev + 1) % scenes.length);
    }, dur);

    return () => {
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    };
  }, [isPlayingPreview, activeSceneIdx, scenes]);

  // Render MP4 via backend FFmpeg Worker
  const handleStartRender = async () => {
    if (!tenant || !activeDesign) {
      showToast('error', 'Simpan desain terlebih dahulu sebelum merender.');
      return;
    }
    if (!isOnline) {
      showToast('error', 'Render MP4 di server memerlukan koneksi internet.');
      return;
    }

    setStartingRender(true);
    try {
      const token = await getAuthToken();
      const spec = SHARP_PROFILES[renderProfileId] || SHARP_PROFILES.SHARP_LC_24LE175I_1366x768;

      // Capture WYSIWYG PNG keyframes for every scene
      const scenePayloads = await Promise.all(
        scenes.map(async (sc) => {
          const framePngBase64 = await renderSceneToPngDataUrl(
            sc,
            spec.width,
            spec.height,
            snapshots
          );
          return {
            id: sc.id,
            name: sc.name,
            durationMs: sc.durationMs,
            transition: sc.transition,
            framePngBase64,
            fallbackBgHex: sc.backgroundColor,
          };
        })
      );

      const idempotencyKey = `idem_${activeDesign.id}_v${activeDesign.currentVersion}_${Date.now()}`;
      const res = await fetch('/api/v1/renders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          tenantId: tenant.id,
          designId: activeDesign.id,
          designTitle: title || activeDesign.title,
          designVersion: activeDesign.currentVersion,
          profileId: renderProfileId,
          includeAudio,
          idempotencyKey,
          scenes: scenePayloads,
        }),
      });

      const payload = (await res.json()) as {
        success: boolean;
        data?: { id: string; status: string; progress: number };
        error?: { message?: string };
      };

      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message || 'Gagal memulai render FFmpeg.');
      }

      const serverJobId = payload.data.id;
      const fsJobId = await saveRenderJobRecord({
        designId: activeDesign.id,
        designTitle: title || activeDesign.title,
        designVersion: activeDesign.currentVersion,
        profileId: renderProfileId,
        status: 'queued',
        progress: 10,
        serverJobId,
        idempotencyKey,
      });

      setSubTab('renders');
      showToast('info', 'Job render MP4 dikirim ke worker FFmpeg...');

      // Poll until completed/failed
      const pollInterval = window.setInterval(async () => {
        try {
          const pollRes = await fetch(
            `/api/v1/renders/${serverJobId}?tenantId=${encodeURIComponent(tenant.id)}`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const pollJson = (await pollRes.json()) as {
            success: boolean;
            data?: {
              status: 'queued' | 'processing' | 'validating' | 'completed' | 'failed';
              progress: number;
              outputSizeBytes?: number;
              outputDurationMs?: number;
              codecSummary?: string;
              checksumSha256?: string;
              downloadUrl?: string;
              thumbnailUrl?: string;
              errorMessage?: string;
            };
          };
          if (!pollJson.success || !pollJson.data) return;
          const st = pollJson.data;

          if (st.status === 'completed') {
            window.clearInterval(pollInterval);
            await updateRenderJobRecord(fsJobId, {
              status: 'completed',
              progress: 100,
              outputUrl:
                st.downloadUrl ||
                `/api/v1/renders/${serverJobId}/download?tenantId=${encodeURIComponent(tenant.id)}`,
              thumbnailUrl:
                st.thumbnailUrl ||
                `/api/v1/renders/${serverJobId}/thumbnail?tenantId=${encodeURIComponent(tenant.id)}`,
              outputSizeBytes: st.outputSizeBytes,
              outputDurationMs: st.outputDurationMs,
              codecSummary: st.codecSummary,
              checksumSha256: st.checksumSha256,
            });
            showToast('success', 'Render MP4 selesai dan lolos validasi ffprobe!');
          } else if (st.status === 'failed') {
            window.clearInterval(pollInterval);
            await updateRenderJobRecord(fsJobId, {
              status: 'failed',
              progress: 0,
              errorMessage: st.errorMessage || 'Render gagal.',
            });
            showToast('error', st.errorMessage || 'Render MP4 gagal.');
          }
        } catch {
          // transient poll skip
        }
      }, 1500);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal memulai render.');
    } finally {
      setStartingRender(false);
    }
  };

  const handleDownloadRenderMp4 = async (serverJobId: string, designTitle?: string) => {
    if (!tenant) return;
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/v1/renders/${encodeURIComponent(serverJobId)}/download-ticket`, {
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
        throw new Error(json.error?.message || 'File render tidak lagi tersedia di server.');
      }
      const a = document.createElement('a');
      a.href = json.data.downloadUrl;
      a.download = `${(designTitle || 'video_iklan').replace(/[^a-zA-Z0-9_-]+/g, '_')}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal mengunduh file MP4.');
    }
  };

  const filteredDesigns = useMemo(
    () =>
      designs.filter((d) => (statusFilter === 'all' ? true : d.status === statusFilter)),
    [designs, statusFilter]
  );

  const totalDurationSec = scenes.reduce((s, sc) => s + (sc.durationMs || 5000), 0) / 1000;

  return (
    <div className="space-y-6">
      {/* Sub-navigation tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5DEC9] pb-4">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E5DEC9] rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab('library')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
              subTab === 'library' ? 'bg-[#143B2B] text-white' : 'text-[#737B75] hover:text-[#222822]'
            }`}
          >
            Desain & Template
          </button>
          <button
            type="button"
            onClick={() => setSubTab('editor')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
              subTab === 'editor' ? 'bg-[#143B2B] text-white' : 'text-[#737B75] hover:text-[#222822]'
            }`}
          >
            Editor Canvas & Video
          </button>
          <button
            type="button"
            onClick={() => setSubTab('renders')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
              subTab === 'renders' ? 'bg-[#143B2B] text-white' : 'text-[#737B75] hover:text-[#222822]'
            }`}
          >
            Antrean Render MP4 ({renderJobs.length})
          </button>
        </div>

        {subTab === 'editor' && (
          <div className="text-xs text-[#737B75] font-mono tabular-nums">
            1366×768 · {scenes.length} scene · {totalDurationSec.toFixed(1)} detik
          </div>
        )}
      </div>

      {/* TAB 1: DESIGNS & TEMPLATES */}
      {subTab === 'library' && (
        <div className="space-y-8">
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-[#222822]">
                Desain Saya
              </h2>
              <div className="flex items-center gap-1 p-1 bg-white border border-[#E5DEC9] rounded-lg">
                {(['all', 'draft', 'review', 'approved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      statusFilter === st ? 'bg-[#143B2B] text-white' : 'text-[#737B75]'
                    }`}
                  >
                    {st === 'all' ? 'Semua' : st}
                  </button>
                ))}
              </div>
            </div>

            {filteredDesigns.length === 0 ? (
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-10 text-center text-sm text-[#737B75]">
                Belum ada desain pada filter ini. Pilih template di bawah untuk membuat desain baru.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredDesigns.map((d) => (
                  <div
                    key={d.id}
                    className="bg-white border border-[#E5DEC9] rounded-xl p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#737B75]">
                        <span className="capitalize font-medium text-[#143B2B]">
                          {d.status === 'approved' ? 'Disetujui (Terkunci)' : d.status}
                        </span>
                        <span className="font-mono tabular-nums">
                          v{d.currentVersion} · {d.canvasWidth}×{d.canvasHeight}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display font-bold text-base text-[#222822]">
                        {d.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#737B75]">
                        {d.productSnapshots?.length || 0} snapshot harga terpasang
                      </p>
                    </div>

                    <div className="mt-5 pt-3 border-t border-[#E5DEC9] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => loadDesignIntoEditor(d)}
                        className="px-3 py-1.5 rounded-lg bg-[#143B2B] text-white text-xs font-semibold hover:bg-[#1D4A36] cursor-pointer"
                      >
                        Buka di Studio
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => void duplicateDesign(d.id).then((newId) => {
                            const found = designs.find((x) => x.id === newId);
                            if (found) loadDesignIntoEditor(found);
                          })}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#737B75] hover:text-[#222822] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Duplikat</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#222822]">
              Template Siap Pakai (Sharp 1366×768)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {DESIGN_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-white border border-[#E5DEC9] rounded-xl p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="text-xs text-[#C9A45C] font-semibold">{tpl.category}</div>
                    <h3 className="mt-1 font-display font-bold text-base text-[#222822]">
                      {tpl.name}
                    </h3>
                    <p className="mt-1.5 text-xs text-[#737B75]">{tpl.description}</p>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void handleInstantiateTemplate(tpl.id)}
                      className="mt-4 w-full py-2 px-3 rounded-lg border border-[#E5DEC9] bg-[#FCF9F2] text-xs font-semibold text-[#143B2B] hover:bg-[#F5EBD8] cursor-pointer"
                    >
                      Gunakan Template Ini
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: INTERACTIVE CANVAS & VIDEO EDITOR */}
      {subTab === 'editor' && (
        <div className="space-y-4">
          {/* Studio Top Action Toolbar */}
          <div className="bg-white border border-[#E5DEC9] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <input
                type="text"
                value={title}
                disabled={isLockedApproved || !canEdit}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul desain iklan..."
                className="flex-1 max-w-sm px-3 py-1.5 rounded-lg border border-[#E5DEC9] text-sm font-semibold disabled:bg-[#FCF9F2]"
              />
              {activeDesign?.status === 'approved' && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#23865A]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Disetujui v{activeDesign.currentVersion}</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0 || isLockedApproved}
                title="Undo"
                className="p-2 rounded-lg border border-[#E5DEC9] text-[#222822] disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0 || isLockedApproved}
                title="Redo"
                className="p-2 rounded-lg border border-[#E5DEC9] text-[#222822] disabled:opacity-40 cursor-pointer"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlayingPreview((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5DEC9] bg-[#FCF9F2] text-xs font-semibold text-[#143B2B] cursor-pointer"
              >
                {isPlayingPreview ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlayingPreview ? 'Hentikan Preview' : 'Putar Scene'}</span>
              </button>

              {canEdit && !isLockedApproved && (
                <button
                  type="button"
                  disabled={savingDesign}
                  onClick={() => void handleSaveDraft('draft')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5DEC9] bg-white text-xs font-semibold text-[#222822] hover:bg-[#F5EBD8] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingDesign ? 'Menyimpan...' : 'Simpan Draft'}</span>
                </button>
              )}

              {canApprove && activeDesign && activeDesign.status !== 'approved' && (
                <button
                  type="button"
                  onClick={() => void approveDesign(activeDesign.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#23865A] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Setujui & Kunci</span>
                </button>
              )}

              {canRender && (
                <button
                  type="button"
                  disabled={startingRender || !isOnline}
                  onClick={() => void handleStartRender()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#143B2B] text-white text-xs font-semibold hover:bg-[#1D4A36] disabled:opacity-50 cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5 text-[#C9A45C]" />
                  <span>{startingRender ? 'Menyiapkan Frame...' : 'Render MP4'}</span>
                </button>
              )}
            </div>
          </div>

          {/* 3-Column Studio Workspace */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Left Panel: Scenes & Layers */}
            <div className="xl:col-span-3 bg-white border border-[#E5DEC9] rounded-xl p-4 space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#222822]">Timeline Scene</span>
                  {canEdit && !isLockedApproved && (
                    <button
                      type="button"
                      onClick={addNewScene}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#143B2B] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Scene</span>
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {scenes.map((sc, idx) => (
                    <div
                      key={sc.id}
                      onClick={() => {
                        setActiveSceneIdx(idx);
                        setSelectedElId(sc.elements[0]?.id || null);
                      }}
                      className={`p-2.5 rounded-lg border cursor-pointer flex items-center justify-between gap-2 ${
                        idx === activeSceneIdx
                          ? 'border-[#143B2B] bg-[#F5EBD8]/70'
                          : 'border-[#E5DEC9] bg-white hover:bg-[#FCF9F2]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#222822] truncate">
                          {idx + 1}. {sc.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#737B75] tabular-nums">
                          {(sc.durationMs / 1000).toFixed(1)}d · {sc.transition}
                        </div>
                      </div>
                      {canEdit && !isLockedApproved && (
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => moveScene(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-[#737B75] disabled:opacity-30"
                            aria-label="Naikkan scene"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveScene(idx, 1)}
                            disabled={idx === scenes.length - 1}
                            className="p-1 text-[#737B75] disabled:opacity-30"
                            aria-label="Turunkan scene"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Add Element Buttons */}
              {canEdit && !isLockedApproved && (
                <div className="pt-3 border-t border-[#E5DEC9]">
                  <div className="text-xs font-bold text-[#222822] mb-2">Tambah Elemen</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => addElement('text')}
                      className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#E5DEC9] text-xs font-medium hover:bg-[#FCF9F2] cursor-pointer"
                    >
                      <TypeIcon className="w-3.5 h-3.5 text-[#143B2B]" />
                      <span>Teks</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addElement('image')}
                      className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#E5DEC9] text-xs font-medium hover:bg-[#FCF9F2] cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#143B2B]" />
                      <span>Foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addElement('price_badge')}
                      className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#E5DEC9] text-xs font-medium hover:bg-[#FCF9F2] cursor-pointer"
                    >
                      <BadgeDollarSign className="w-3.5 h-3.5 text-[#C9A45C]" />
                      <span>Harga DB</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addElement('shape')}
                      className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#E5DEC9] text-xs font-medium hover:bg-[#FCF9F2] cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#143B2B]" />
                      <span>Bentuk</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Layer List */}
              {currentScene && (
                <div className="pt-3 border-t border-[#E5DEC9]">
                  <div className="text-xs font-bold text-[#222822] mb-2">
                    Layer ({currentScene.elements.length})
                  </div>
                  <div className="space-y-1 max-h-52 overflow-y-auto">
                    {[...currentScene.elements]
                      .sort((a, b) => b.zIndex - a.zIndex)
                      .map((el) => (
                        <button
                          key={el.id}
                          type="button"
                          onClick={() => setSelectedElId(el.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs truncate cursor-pointer ${
                            el.id === selectedElId
                              ? 'bg-[#143B2B] text-white font-semibold'
                              : 'text-[#222822] hover:bg-[#FCF9F2]'
                          }`}
                        >
                          {el.label} ({el.type})
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Center Stage: Scaled 1366x768 WYSIWYG Canvas */}
            <div className="xl:col-span-6 space-y-3">
              {currentScene ? (
                <div className="bg-white border border-[#E5DEC9] rounded-xl p-3">
                  <div
                    className="relative w-full aspect-video rounded-lg overflow-hidden select-none"
                    style={{ backgroundColor: currentScene.backgroundColor || '#143B2B' }}
                  >
                    {currentScene.backgroundImageUrl && (
                      <>
                        <img
                          src={currentScene.backgroundImageUrl}
                          alt="Latar Scene"
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-black/25" />
                      </>
                    )}

                    {currentScene.elements
                      .slice()
                      .sort((a, b) => a.zIndex - b.zIndex)
                      .map((el) => {
                        const isSelected = el.id === selectedElId;
                        const leftPct = (el.x / 1366) * 100;
                        const topPct = (el.y / 768) * 100;
                        const widthPct = (el.width / 1366) * 100;
                        const heightPct = (el.height / 768) * 100;
                        const snap = el.productId
                          ? products.find((p) => p.id === el.productId) ||
                            snapshots.find((s) => s.productId === el.productId)
                          : undefined;

                        return (
                          <div
                            key={el.id}
                            onClick={() => setSelectedElId(el.id)}
                            style={{
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              width: `${widthPct}%`,
                              height: `${heightPct}%`,
                              opacity: el.opacity,
                              zIndex: el.zIndex,
                              transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                            }}
                            className={`absolute cursor-pointer transition-shadow ${
                              isSelected ? 'ring-2 ring-[#C9A45C] ring-offset-1' : ''
                            }`}
                          >
                            {el.type === 'shape' && (
                              <div
                                className="w-full h-full"
                                style={{
                                  backgroundColor: el.backgroundColor || '#C9A45C',
                                  borderRadius: `${el.borderRadius || 0}px`,
                                }}
                              />
                            )}
                            {el.type === 'image' && el.imageUrl && (
                              <img
                                src={el.imageUrl}
                                alt={el.label}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                                style={{ borderRadius: `${el.borderRadius || 16}px` }}
                              />
                            )}
                            {el.type === 'text' && (
                              <div
                                className="w-full h-full overflow-hidden leading-tight font-display"
                                style={{
                                  color: el.color || '#FCF9F2',
                                  fontSize: `${Math.max(10, Math.round((el.fontSize || 36) * 0.42))}px`,
                                  fontWeight: el.fontWeight || '700',
                                  textAlign: el.align || 'left',
                                }}
                              >
                                {el.text}
                              </div>
                            )}
                            {el.type === 'price_badge' && (
                              <div
                                className="w-full h-full flex flex-col items-center justify-center px-2 text-center font-display font-extrabold"
                                style={{
                                  backgroundColor: el.backgroundColor || '#C9A45C',
                                  color: el.color || '#143B2B',
                                  borderRadius: `${el.borderRadius || 12}px`,
                                }}
                              >
                                {snap && snap.promoPrice != null && (
                                  <span className="text-[10px] line-through opacity-75 tabular-nums">
                                    {formatRupiah(snap.price)}
                                  </span>
                                )}
                                <span
                                  className="tabular-nums leading-tight"
                                  style={{
                                    fontSize: `${Math.max(11, Math.round((el.fontSize || 38) * 0.42))}px`,
                                  }}
                                >
                                  {snap
                                    ? `${formatRupiah(snap.promoPrice ?? snap.price)} / ${snap.unit}`
                                    : el.text}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>

                  {/* Render Config Bar below stage */}
                  <div className="mt-3 pt-3 border-t border-[#E5DEC9] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <label className="text-[#737B75]">Profil TV:</label>
                      <select
                        value={renderProfileId}
                        onChange={(e) => setRenderProfileId(e.target.value)}
                        className="px-2.5 py-1 rounded-md border border-[#E5DEC9] bg-white font-mono text-xs"
                      >
                        {Object.values(SHARP_PROFILES).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-1.5 text-[#222822] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeAudio}
                        onChange={(e) => setIncludeAudio(e.target.checked)}
                      />
                      <span>Sertakan Track Audio AAC (kompatibel TV)</span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-[#E5DEC9] rounded-xl p-12 text-center text-sm text-[#737B75]">
                  Pilih desain atau template untuk mulai menyunting.
                </div>
              )}
            </div>

            {/* Right Panel: Scene & Element Numeric Inspector */}
            <div className="xl:col-span-3 bg-white border border-[#E5DEC9] rounded-xl p-4 space-y-5">
              {currentScene && (
                <div className="space-y-3">
                  <div className="text-xs font-bold text-[#222822]">Properti Scene</div>
                  <div>
                    <label className="block text-[11px] text-[#737B75] mb-1">Nama Scene</label>
                    <input
                      type="text"
                      disabled={isLockedApproved}
                      value={currentScene.name}
                      onChange={(e) => updateCurrentScene({ name: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5DEC9] text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-[#737B75] mb-1">Durasi (ms)</label>
                      <input
                        type="number"
                        step={500}
                        min={1500}
                        max={30000}
                        disabled={isLockedApproved}
                        value={currentScene.durationMs}
                        onChange={(e) =>
                          updateCurrentScene({ durationMs: Number(e.target.value) || 5000 })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5DEC9] text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#737B75] mb-1">Transisi</label>
                      <select
                        disabled={isLockedApproved}
                        value={currentScene.transition}
                        onChange={(e) =>
                          updateCurrentScene({ transition: e.target.value as SceneTransition })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-[#E5DEC9] text-xs bg-white"
                      >
                        <option value="cut">Cut</option>
                        <option value="crossfade">Crossfade</option>
                        <option value="fade_black">Fade Hitam</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#737B75] mb-1">Warna Latar</label>
                    <input
                      type="color"
                      disabled={isLockedApproved}
                      value={currentScene.backgroundColor}
                      onChange={(e) => updateCurrentScene({ backgroundColor: e.target.value })}
                      className="w-full h-8 rounded border border-[#E5DEC9] cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {selectedElement && (
                <div className="pt-4 border-t border-[#E5DEC9] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#222822]">
                      Elemen: {selectedElement.label}
                    </span>
                    {canEdit && !isLockedApproved && (
                      <button
                        type="button"
                        onClick={deleteSelectedElement}
                        className="p-1 text-[#C7473A] hover:bg-[#C7473A]/10 rounded"
                        title="Hapus Elemen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Numeric Coordinates */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-[#737B75]">X (px)</label>
                      <input
                        type="number"
                        disabled={isLockedApproved}
                        value={selectedElement.x}
                        onChange={(e) => updateSelectedElement({ x: Number(e.target.value) })}
                        className="w-full px-2 py-1 rounded border border-[#E5DEC9] text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#737B75]">Y (px)</label>
                      <input
                        type="number"
                        disabled={isLockedApproved}
                        value={selectedElement.y}
                        onChange={(e) => updateSelectedElement({ y: Number(e.target.value) })}
                        className="w-full px-2 py-1 rounded border border-[#E5DEC9] text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#737B75]">Lebar</label>
                      <input
                        type="number"
                        disabled={isLockedApproved}
                        value={selectedElement.width}
                        onChange={(e) => updateSelectedElement({ width: Number(e.target.value) })}
                        className="w-full px-2 py-1 rounded border border-[#E5DEC9] text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#737B75]">Tinggi</label>
                      <input
                        type="number"
                        disabled={isLockedApproved}
                        value={selectedElement.height}
                        onChange={(e) => updateSelectedElement({ height: Number(e.target.value) })}
                        className="w-full px-2 py-1 rounded border border-[#E5DEC9] text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  {selectedElement.type === 'text' && (
                    <>
                      <div>
                        <label className="block text-[11px] text-[#737B75] mb-1">Isi Teks</label>
                        <textarea
                          rows={2}
                          disabled={isLockedApproved}
                          value={selectedElement.text || ''}
                          onChange={(e) => updateSelectedElement({ text: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded border border-[#E5DEC9] text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-[#737B75]">Ukuran Font</label>
                          <input
                            type="number"
                            disabled={isLockedApproved}
                            value={selectedElement.fontSize || 36}
                            onChange={(e) =>
                              updateSelectedElement({ fontSize: Number(e.target.value) || 32 })
                            }
                            className="w-full px-2 py-1 rounded border border-[#E5DEC9] text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#737B75]">Warna Teks</label>
                          <input
                            type="color"
                            disabled={isLockedApproved}
                            value={selectedElement.color || '#FCF9F2'}
                            onChange={(e) => updateSelectedElement({ color: e.target.value })}
                            className="w-full h-7 rounded border border-[#E5DEC9]"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {selectedElement.type === 'image' && (
                    <div>
                      <label className="block text-[11px] text-[#737B75] mb-1">
                        Pilih Foto Media Library
                      </label>
                      <select
                        disabled={isLockedApproved}
                        value={selectedElement.imageUrl || ''}
                        onChange={(e) => updateSelectedElement({ imageUrl: e.target.value })}
                        className="w-full px-2 py-1.5 rounded border border-[#E5DEC9] text-xs bg-white"
                      >
                        {mediaAssets
                          .filter((m) => m.mediaType === 'image' && m.status === 'active')
                          .map((m) => (
                            <option key={m.id} value={m.storagePath}>
                              {m.fileName}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {selectedElement.type === 'price_badge' && (
                    <div>
                      <label className="block text-[11px] text-[#737B75] mb-1">
                        Tautkan Produk Database (Harga Otomatis)
                      </label>
                      <select
                        disabled={isLockedApproved}
                        value={selectedElement.productId || ''}
                        onChange={(e) => updateSelectedElement({ productId: e.target.value })}
                        className="w-full px-2 py-1.5 rounded border border-[#E5DEC9] text-xs bg-white"
                      >
                        {products
                          .filter((p) => p.status === 'active')
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({formatRupiah(p.promoPrice ?? p.price)})
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FFMPEG RENDER JOBS & VALIDATION */}
      {subTab === 'renders' && (
        <div className="space-y-4">
          {renderJobs.length === 0 ? (
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-12 text-center">
              <Film className="w-10 h-10 text-[#737B75] mx-auto" />
              <h3 className="mt-3 font-display font-bold text-base text-[#222822]">
                Belum Ada Job Render MP4
              </h3>
              <p className="mt-1 text-sm text-[#737B75]">
                Buka tab Editor Canvas & Video lalu klik Render MP4 untuk menghasilkan video H.264 siap putar TV.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {renderJobs.map((job) => (
                <div
                  key={job.id}
                  className="bg-white border border-[#E5DEC9] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    {job.thumbnailUrl ? (
                      <img
                        src={job.thumbnailUrl}
                        alt={job.designTitle || job.designId}
                        referrerPolicy="no-referrer"
                        className="w-32 aspect-video rounded-lg object-cover border border-[#E5DEC9] shrink-0 bg-[#143B2B]"
                      />
                    ) : (
                      <div className="w-32 aspect-video rounded-lg bg-[#143B2B] flex items-center justify-center shrink-0 text-[#C9A45C]">
                        <Film className="w-6 h-6" />
                      </div>
                    )}
                    <div>
                      <div className="font-display font-bold text-base text-[#222822]">
                        {job.designTitle || job.designId} · v{job.designVersion}
                      </div>
                      <div className="mt-1 text-xs font-mono text-[#737B75] tabular-nums">
                        Profil: {job.profileId} · Status: <span className="uppercase font-semibold text-[#143B2B]">{job.status}</span> ({job.progress}%)
                      </div>
                      {job.codecSummary && (
                        <div className="mt-1 text-xs font-mono text-[#23865A]">
                          Validasi ffprobe: {job.codecSummary}
                        </div>
                      )}
                      {job.outputSizeBytes != null && (
                        <div className="mt-0.5 text-xs font-mono text-[#737B75] tabular-nums">
                          Ukuran: {(job.outputSizeBytes / (1024 * 1024)).toFixed(2)} MB · Durasi: {((job.outputDurationMs || 0) / 1000).toFixed(1)}d
                        </div>
                      )}
                      {job.checksumSha256 && (
                        <div className="mt-0.5 text-[11px] font-mono text-[#737B75] truncate max-w-md">
                          SHA-256: {job.checksumSha256}
                        </div>
                      )}
                      {job.errorMessage && (
                        <div className="mt-1 text-xs text-[#C7473A]">{job.errorMessage}</div>
                      )}
                    </div>
                  </div>

                  {job.status === 'completed' && (job.serverJobId || job.outputUrl) && (
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleDownloadRenderMp4(
                            job.serverJobId || job.id,
                            job.designTitle || job.designId
                          )
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#143B2B] text-white text-xs font-semibold hover:bg-[#1D4A36] cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Unduh MP4</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
