import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  clearTenantOfflineCache,
  enqueueSyncOperation,
  listSyncOperations,
  loadSnapshotCache,
  removeSyncOperation,
  saveSnapshotCache,
} from '../lib/offlineDb';
import { BUNDLED_ASSETS, DESIGN_TEMPLATES } from '../lib/seedData';
import type {
  AiJob,
  AuditLog,
  Category,
  Design,
  DesignScene,
  DisplayDevice,
  ExportRecord,
  MediaAsset,
  Membership,
  Playlist,
  PriceHistory,
  Product,
  ProductSnapshot,
  RenderJob,
  Role,
  SyncOperation,
  Tenant,
} from '../types/wds';

interface StudioContextValue {
  authReady: boolean;
  user: User | null;
  tenant: Tenant | null;
  membership: Membership | null;
  role: Role | null;
  needsOnboarding: boolean;
  loadingData: boolean;
  isOnline: boolean;
  syncStatus: 'synced' | 'offline' | 'syncing' | 'pending' | 'conflict';
  pendingOps: SyncOperation[];
  categories: Category[];
  products: Product[];
  mediaAssets: MediaAsset[];
  designs: Design[];
  playlists: Playlist[];
  displays: DisplayDevice[];
  aiJobs: AiJob[];
  renderJobs: RenderJob[];
  exportsHistory: ExportRecord[];
  auditLogs: AuditLog[];
  memberships: Membership[];
  toastMessage: { type: 'success' | 'error' | 'info'; text: string } | null;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  initializeWorkspace: (businessName: string, tenantSlugInput?: string) => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;
  syncNow: () => Promise<void>;
  resolveSyncConflict: (opId: string, strategy: 'reload_server' | 'duplicate_draft') => Promise<void>;
  saveCategory: (name: string, sortOrder: number, existingId?: string) => Promise<void>;
  archiveCategory: (categoryId: string) => Promise<void>;
  saveProduct: (
    input: {
      id?: string;
      categoryId: string;
      name: string;
      description: string;
      sku: string;
      price: number;
      promoPrice: number | null;
      unit: string;
      imageAssetIds: string[];
      featured: boolean;
      status: 'active' | 'inactive' | 'archived';
      priceReason?: string;
    }
  ) => Promise<void>;
  loadPriceHistory: (productId: string) => Promise<PriceHistory[]>;
  addMediaAsset: (asset: Omit<MediaAsset, 'id' | 'createdBy' | 'createdAt'>) => Promise<void>;
  archiveMediaAsset: (assetId: string) => Promise<void>;
  saveDesign: (
    design: Partial<Design> & {
      id?: string;
      title: string;
      type: 'poster' | 'video' | 'social';
      scenes: DesignScene[];
      productSnapshots: ProductSnapshot[];
      status?: 'draft' | 'review' | 'approved' | 'archived';
    }
  ) => Promise<string>;
  approveDesign: (designId: string) => Promise<void>;
  duplicateDesign: (designId: string) => Promise<string>;
  saveAiJobRecord: (job: Omit<AiJob, 'id' | 'requestedBy' | 'createdAt'>) => Promise<string>;
  markAiJobApproved: (jobId: string, designId: string) => Promise<void>;
  saveRenderJobRecord: (job: Omit<RenderJob, 'id' | 'requestedBy' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateRenderJobRecord: (jobId: string, patch: Partial<RenderJob>) => Promise<void>;
  savePlaylist: (playlist: Omit<Playlist, 'id' | 'updatedBy' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<string>;
  saveDisplay: (display: Omit<DisplayDevice, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>;
  createExportRecord: (record: Omit<ExportRecord, 'id' | 'exportedBy' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateExportChecklist: (exportId: string, patch: { usbChecklistDone: boolean; tvTestPassed: boolean; tvTestNotes: string }) => Promise<void>;
  updateTenantBrand: (patch: { name: string; tagline: string; primaryColor: string; accentColor: string; timezone: string }) => Promise<void>;
  inviteOrUpdateMember: (input: { targetUid: string; displayName: string; email: string; role: Role; status: 'invited' | 'active' | 'disabled'; isNew: boolean }) => Promise<void>;
  getAuthToken: () => Promise<string>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio harus dipakai di dalam StudioProvider');
  return ctx;
}

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [displays, setDisplays] = useState<DisplayDevice[]>([]);
  const [aiJobs, setAiJobs] = useState<AiJob[]>([]);
  const [renderJobs, setRenderJobs] = useState<RenderJob[]>([]);
  const [exportsHistory, setExportsHistory] = useState<ExportRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [pendingOps, setPendingOps] = useState<SyncOperation[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const [toastMessage, setToastMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const showToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setToastMessage({ type, text });
    window.setTimeout(() => {
      setToastMessage((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const writeAudit = useCallback(
    async (
      tenantId: string,
      action: string,
      resourceType: string,
      resourceId: string,
      summary: string,
      outcome: 'success' | 'denied' | 'error' = 'success'
    ) => {
      if (!auth.currentUser) return;
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const path = `tenants/${tenantId}/auditLogs/${logId}`;
      try {
        await setDoc(doc(db, `tenants/${tenantId}/auditLogs`, logId), {
          actorId: auth.currentUser.uid,
          actorEmail: auth.currentUser.email || '',
          action,
          resourceType,
          resourceId,
          summary: summary.slice(0, 300),
          outcome,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Audit log skipped:', path, err);
      }
    },
    []
  );

  const loadTenantWorkspace = useCallback(async (tenantId: string, uid: string, userRole: Role) => {
    setLoadingData(true);
    try {
      const queue = await listSyncOperations(tenantId);
      setPendingOps(queue);

      if (!navigator.onLine) {
        const [cachedCats, cachedProds, cachedDesigns, cachedMedia, cachedPlaylists, cachedDisplays] =
          await Promise.all([
            loadSnapshotCache<Category>(tenantId, 'categories'),
            loadSnapshotCache<Product>(tenantId, 'products'),
            loadSnapshotCache<Design>(tenantId, 'designs'),
            loadSnapshotCache<MediaAsset>(tenantId, 'mediaAssets'),
            loadSnapshotCache<Playlist>(tenantId, 'playlists'),
            loadSnapshotCache<DisplayDevice>(tenantId, 'displays'),
          ]);
        if (cachedCats) setCategories(cachedCats);
        if (cachedProds) setProducts(cachedProds);
        if (cachedDesigns) setDesigns(cachedDesigns);
        if (cachedMedia) setMediaAssets(cachedMedia);
        if (cachedPlaylists) setPlaylists(cachedPlaylists);
        if (cachedDisplays) setDisplays(cachedDisplays);
        setLoadingData(false);
        return;
      }

      const tSnap = await getDoc(doc(db, 'tenants', tenantId));
      if (!tSnap.exists()) {
        setNeedsOnboarding(true);
        setLoadingData(false);
        return;
      }
      setTenant({ id: tSnap.id, ...(tSnap.data() as Omit<Tenant, 'id'>) });

      const mSnap = await getDoc(doc(db, `tenants/${tenantId}/memberships`, uid));
      if (!mSnap.exists()) {
        setNeedsOnboarding(true);
        setLoadingData(false);
        return;
      }
      setMembership({ id: mSnap.id, ...(mSnap.data() as Omit<Membership, 'id'>) });
      setNeedsOnboarding(false);

      const [
        catSnap,
        prodSnap,
        mediaSnap,
        designSnap,
        playlistSnap,
        displaySnap,
        aiSnap,
        renderSnap,
        exportSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, `tenants/${tenantId}/categories`), orderBy('sortOrder', 'asc'), limit(50))),
        getDocs(query(collection(db, `tenants/${tenantId}/products`), limit(50))),
        getDocs(query(collection(db, `tenants/${tenantId}/mediaAssets`), limit(50))),
        getDocs(query(collection(db, `tenants/${tenantId}/designs`), limit(50))),
        getDocs(query(collection(db, `tenants/${tenantId}/playlists`), limit(50))),
        getDocs(query(collection(db, `tenants/${tenantId}/displays`), limit(20))),
        getDocs(query(collection(db, `tenants/${tenantId}/aiJobs`), limit(30))),
        getDocs(query(collection(db, `tenants/${tenantId}/renderJobs`), limit(30))),
        getDocs(query(collection(db, `tenants/${tenantId}/exports`), limit(30))),
      ]);

      const cats = catSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));
      const prods = prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
      const assets = mediaSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaAsset, 'id'>) }));
      const dList = designSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Design, 'id'>) }));
      const pList = playlistSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Playlist, 'id'>) }));
      const dispList = displaySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DisplayDevice, 'id'>) }));
      const aiList = aiSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiJob, 'id'>) }));
      const rList = renderSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RenderJob, 'id'>) }));
      const exList = exportSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExportRecord, 'id'>) }));

      setCategories(cats);
      setProducts(prods);
      setMediaAssets(assets);
      setDesigns(dList);
      setPlaylists(pList);
      setDisplays(dispList);
      setAiJobs(aiList);
      setRenderJobs(rList);
      setExportsHistory(exList);

      await Promise.all([
        saveSnapshotCache(tenantId, 'categories', cats),
        saveSnapshotCache(tenantId, 'products', prods),
        saveSnapshotCache(tenantId, 'mediaAssets', assets),
        saveSnapshotCache(tenantId, 'designs', dList),
        saveSnapshotCache(tenantId, 'playlists', pList),
        saveSnapshotCache(tenantId, 'displays', dispList),
      ]);

      if (userRole === 'owner' || userRole === 'admin') {
        const [memSnap, logSnap] = await Promise.all([
          getDocs(query(collection(db, `tenants/${tenantId}/memberships`), limit(50))),
          getDocs(query(collection(db, `tenants/${tenantId}/auditLogs`), orderBy('createdAt', 'desc'), limit(40))),
        ]);
        setMemberships(memSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Membership, 'id'>) })));
        setAuditLogs(logSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `tenants/${tenantId}`);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setTenant(null);
        setMembership(null);
        setNeedsOnboarding(false);
        setAuthReady(true);
        return;
      }

      try {
        const linkSnap = await getDoc(doc(db, 'userTenants', firebaseUser.uid));
        if (!linkSnap.exists()) {
          setNeedsOnboarding(true);
        } else {
          const linkData = linkSnap.data() as { defaultTenantId: string; role: Role };
          await loadTenantWorkspace(linkData.defaultTenantId, firebaseUser.uid, linkData.role);
        }
      } catch (err) {
        console.error('Gagal memuat link tenant pengguna:', err);
        setNeedsOnboarding(true);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [loadTenantWorkspace]);

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    const tId = tenant?.id;
    await signOut(auth);
    if (tId) {
      await clearTenantOfflineCache(tId);
    }
    setTenant(null);
    setMembership(null);
    setCategories([]);
    setProducts([]);
    setDesigns([]);
    setPlaylists([]);
    setDisplays([]);
    setPendingOps([]);
  }, [tenant]);

  const initializeWorkspace = useCallback(
    async (businessName: string, tenantSlugInput?: string) => {
      if (!user) return;
      setLoadingData(true);
      const isPrimaryOwner = user.email === 'tiarjira@gmail.com';
      const defaultId = isPrimaryOwner
        ? 'warung-daeng'
        : (tenantSlugInput || `studio-${user.uid.slice(0, 8).toLowerCase()}`)
            .replace(/[^a-z0-9-]/g, '-')
            .slice(0, 48);

      let currentPath = `tenants/${defaultId}`;
      try {
        const existingTenant = await getDoc(doc(db, 'tenants', defaultId)).catch(() => null);
        const reuseExistingOwned = Boolean(
          existingTenant && existingTenant.exists() && existingTenant.data()?.ownerUid === user.uid
        );
        const tenantId =
          existingTenant && existingTenant.exists() && !reuseExistingOwned
            ? `${defaultId}-${user.uid.slice(0, 5).toLowerCase()}`
            : defaultId;
        currentPath = `tenants/${tenantId}`;

        // Batch 1: Create tenant, owner membership, and userTenants link first so isMember() passes for subcollections
        if (!reuseExistingOwned) {
          const batch1 = writeBatch(db);

          batch1.set(doc(db, 'tenants', tenantId), {
            name: businessName.trim() || 'Warung Daeng',
            slug: tenantId.toLowerCase(),
            businessType: 'Kuliner UMKM',
            tagline: 'Hangat, Autentik, Harga Bersahabat',
            primaryColor: '#143B2B',
            accentColor: '#C9A45C',
            status: 'active',
            defaultCurrency: 'IDR',
            timezone: 'Asia/Makassar',
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          batch1.set(doc(db, `tenants/${tenantId}/memberships`, user.uid), {
            userId: user.uid,
            displayName: user.displayName || 'Pemilik Warung',
            email: user.email || '',
            role: 'owner',
            status: 'active',
            invitedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          batch1.set(doc(db, 'userTenants', user.uid), {
            userId: user.uid,
            defaultTenantId: tenantId,
            role: 'owner',
            updatedAt: serverTimestamp(),
          });

          await batch1.commit();
        } else {
          await setDoc(doc(db, 'userTenants', user.uid), {
            userId: user.uid,
            defaultTenantId: tenantId,
            role: 'owner',
            updatedAt: serverTimestamp(),
          });
        }

        // Batch 2: Seed initial categories, bundled media, products, designs, playlist, and Sharp display
        currentPath = `tenants/${tenantId}/seed`;
        const batch2 = writeBatch(db);

        // Categories
        const seedCats = [
          { id: 'cat_bakar', name: 'Makanan Bakar', sortOrder: 1 },
          { id: 'cat_jajanan', name: 'Jajanan Nusantara', sortOrder: 2 },
          { id: 'cat_minuman', name: 'Minuman Segar', sortOrder: 3 },
        ];
        for (const c of seedCats) {
          batch2.set(doc(db, `tenants/${tenantId}/categories`, c.id), {
            name: c.name,
            sortOrder: c.sortOrder,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Media Assets
        for (const asset of BUNDLED_ASSETS) {
          batch2.set(doc(db, `tenants/${tenantId}/mediaAssets`, asset.id), {
            fileName: asset.fileName,
            storagePath: asset.storagePath,
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            mediaType: asset.mediaType,
            width: asset.width,
            height: asset.height,
            tags: asset.tags,
            processingStatus: 'ready',
            status: 'active',
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }

        // Products (authoritative integer IDR pricing, omit id field from document body)
        const seedProds = [
          {
            id: 'prod_bakso_bakar',
            categoryId: 'cat_bakar',
            name: 'Bakso Bakar',
            description: 'Bakso sapi panggang bumbu kecap manis pedas gurih dengan bawang goreng.',
            sku: 'WD-BKR-01',
            price: 5000,
            promoPrice: null,
            unit: 'tusuk',
            imageAssetIds: ['asset_bakso_bakar'],
            featured: true,
            sortOrder: 1,
          },
          {
            id: 'prod_jajanan',
            categoryId: 'cat_jajanan',
            name: 'Paket Jajanan Nusantara',
            description: 'Kombinasi risoles, tahu krispi, dan gorengan hangat dengan sambal kacang.',
            sku: 'WD-JJN-02',
            price: 12000,
            promoPrice: 10000,
            unit: 'porsi',
            imageAssetIds: ['asset_jajanan_platter'],
            featured: true,
            sortOrder: 2,
          },
          {
            id: 'prod_pop_ice',
            categoryId: 'cat_minuman',
            name: 'Pop Ice Blender',
            description: 'Minuman es blender varian cokelat, taro, dan mangga dengan topping keju/meses.',
            sku: 'WD-MNM-03',
            price: 6000,
            promoPrice: null,
            unit: 'cup',
            imageAssetIds: ['asset_pop_ice'],
            featured: true,
            sortOrder: 3,
          },
          {
            id: 'prod_es_teh',
            categoryId: 'cat_minuman',
            name: 'Es Teh Manis Jumbo',
            description: 'Teh melati segar dingin ukuran gelas jumbo dengan irisan jeruk nipis.',
            sku: 'WD-MNM-04',
            price: 4000,
            promoPrice: null,
            unit: 'gelas',
            imageAssetIds: ['asset_es_teh'],
            featured: false,
            sortOrder: 4,
          },
        ];
        for (const p of seedProds) {
          const { id: prodId, ...prodFields } = p;
          batch2.set(doc(db, `tenants/${tenantId}/products`, prodId), {
            ...prodFields,
            status: 'active',
            version: 1,
            createdBy: user.uid,
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Initial Designs
        const tplBakso = DESIGN_TEMPLATES[0];
        const tplDrink = DESIGN_TEMPLATES[1];

        batch2.set(doc(db, `tenants/${tenantId}/designs`, 'design_bakso_promo'), {
          title: 'Promo Bakso Bakar & Branding',
          type: 'video',
          status: 'draft',
          currentVersion: 1,
          canvasWidth: 1366,
          canvasHeight: 768,
          fps: 25,
          scenesJson: JSON.stringify(tplBakso.scenes),
          productSnapshots: [
            { productId: 'prod_bakso_bakar', name: 'Bakso Bakar', price: 5000, promoPrice: null, unit: 'tusuk' },
          ],
          createdBy: user.uid,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch2.set(doc(db, `tenants/${tenantId}/designs`, 'design_minuman_segar'), {
          title: 'Showcase Minuman Dingin',
          type: 'video',
          status: 'draft',
          currentVersion: 1,
          canvasWidth: 1366,
          canvasHeight: 768,
          fps: 25,
          scenesJson: JSON.stringify(tplDrink.scenes),
          productSnapshots: [
            { productId: 'prod_pop_ice', name: 'Pop Ice Blender', price: 6000, promoPrice: null, unit: 'cup' },
          ],
          createdBy: user.uid,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Initial Playlist & Sharp LC-24LE175I Display
        batch2.set(doc(db, `tenants/${tenantId}/playlists`, 'pl_utama'), {
          name: 'Menu Utama Warung Daeng',
          description: 'Urutan pemutaran harian untuk TV kasir melalui USB Media Player.',
          repeat: true,
          status: 'active',
          version: 1,
          scheduleSummary: 'Setiap hari · 09:00 - 22:00 WITA',
          items: [
            {
              id: 'pli_1',
              order: 1,
              designId: 'design_bakso_promo',
              designTitle: 'Promo Bakso Bakar & Branding',
              designVersion: 1,
              durationMs: 11000,
              enabled: true,
            },
            {
              id: 'pli_2',
              order: 2,
              designId: 'design_minuman_segar',
              designTitle: 'Showcase Minuman Dingin',
              designVersion: 1,
              durationMs: 6000,
              enabled: true,
            },
          ],
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch2.set(doc(db, `tenants/${tenantId}/displays`, 'WD-SHARP-24-001'), {
          name: 'TV Kasir Utama Warung Daeng',
          brand: 'Sharp',
          model: 'LC-24LE175I',
          width: 1366,
          height: 768,
          orientation: 'landscape',
          profileId: 'SHARP_LC_24LE175I_1366x768',
          assignedPlaylistId: 'pl_utama',
          distributionMode: 'usb',
          status: 'active',
          lastVerifiedNote: 'Menunggu ekspor USB perdana & uji TV aktual.',
          updatedAt: serverTimestamp(),
        });

        await batch2.commit();
        await writeAudit(tenantId, 'workspace.initialize', 'tenant', tenantId, `Workspace ${businessName} disiapkan.`);
        await loadTenantWorkspace(tenantId, user.uid, 'owner');
        showToast('success', 'Studio Warung Daeng berhasil disiapkan.');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, currentPath);
      } finally {
        setLoadingData(false);
      }
    },
    [user, loadTenantWorkspace, showToast, writeAudit]
  );

  const refreshWorkspaceData = useCallback(async () => {
    if (!tenant || !user || !membership) return;
    await loadTenantWorkspace(tenant.id, user.uid, membership.role);
  }, [tenant, user, membership, loadTenantWorkspace]);

  const syncNow = useCallback(async () => {
    if (!tenant || !user || !navigator.onLine) return;
    const queue = await listSyncOperations(tenant.id);
    if (queue.length === 0) return;

    setIsSyncing(true);
    let syncedCount = 0;
    const updatedQueue: SyncOperation[] = [];

    for (const op of queue) {
      try {
        if (op.entityType === 'designDraft') {
          const ref = doc(db, `tenants/${tenant.id}/designs`, op.entityId);
          const serverSnap = await getDoc(ref);
          if (serverSnap.exists()) {
            const serverData = serverSnap.data() as Design;
            if (op.baseVersion && serverData.currentVersion > op.baseVersion) {
              updatedQueue.push({
                ...op,
                status: 'conflict',
                errorMessage: `Konflik versi: server di v${serverData.currentVersion}, draf lokal berbasis v${op.baseVersion}.`,
              });
              await enqueueSyncOperation(updatedQueue[updatedQueue.length - 1]);
              continue;
            }
            await updateDoc(ref, {
              ...op.payload,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...op.payload,
              createdBy: user.uid,
              updatedBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await removeSyncOperation(op.id);
          syncedCount++;
        } else if (op.entityType === 'productDraft') {
          const ref = doc(db, `tenants/${tenant.id}/products`, op.entityId);
          const serverSnap = await getDoc(ref);
          if (serverSnap.exists()) {
            const serverData = serverSnap.data() as Product;
            if (op.baseVersion && serverData.version > op.baseVersion) {
              updatedQueue.push({
                ...op,
                status: 'conflict',
                errorMessage: `Konflik versi produk: server v${serverData.version}, lokal v${op.baseVersion}.`,
              });
              await enqueueSyncOperation(updatedQueue[updatedQueue.length - 1]);
              continue;
            }
            await updateDoc(ref, {
              ...op.payload,
              version: serverData.version + 1,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          }
          await removeSyncOperation(op.id);
          syncedCount++;
        }
      } catch (err) {
        const failedOp: SyncOperation = {
          ...op,
          status: 'failed',
          attempts: op.attempts + 1,
          errorMessage: err instanceof Error ? err.message : 'Gagal sinkronisasi.',
        };
        await enqueueSyncOperation(failedOp);
        updatedQueue.push(failedOp);
      }
    }

    const remaining = await listSyncOperations(tenant.id);
    setPendingOps(remaining);
    setIsSyncing(false);

    if (syncedCount > 0) {
      await refreshWorkspaceData();
      showToast('success', `${syncedCount} perubahan lokal berhasil disinkronkan.`);
    }
  }, [tenant, user, refreshWorkspaceData, showToast]);

  useEffect(() => {
    if (isOnline && tenant && user && pendingOps.some((p) => p.status === 'pending')) {
      void syncNow();
    }
  }, [isOnline, tenant, user, pendingOps, syncNow]);

  const resolveSyncConflict = useCallback(
    async (opId: string, strategy: 'reload_server' | 'duplicate_draft') => {
      if (!tenant || !user) return;
      const op = pendingOps.find((o) => o.id === opId);
      if (!op) return;

      if (strategy === 'reload_server') {
        await removeSyncOperation(opId);
        await refreshWorkspaceData();
        showToast('info', 'Draf lokal dibatalkan dan data terbaru server dimuat.');
      } else if (op.entityType === 'designDraft') {
        const newId = `design_${Date.now()}`;
        await setDoc(doc(db, `tenants/${tenant.id}/designs`, newId), {
          ...op.payload,
          title: `${String(op.payload.title || 'Desain')} (Salinan Konflik)`,
          status: 'draft',
          currentVersion: 1,
          createdBy: user.uid,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await removeSyncOperation(opId);
        await refreshWorkspaceData();
        showToast('success', 'Perubahan lokal disimpan sebagai draf desain baru.');
      }
      setPendingOps(await listSyncOperations(tenant.id));
    },
    [tenant, user, pendingOps, refreshWorkspaceData, showToast]
  );

  const saveCategory = useCallback(
    async (name: string, sortOrder: number, existingId?: string) => {
      if (!tenant) return;
      const id = existingId || `cat_${Date.now()}`;
      const path = `tenants/${tenant.id}/categories/${id}`;
      try {
        if (existingId) {
          await updateDoc(doc(db, `tenants/${tenant.id}/categories`, id), {
            name: name.trim(),
            sortOrder,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, `tenants/${tenant.id}/categories`, id), {
            name: name.trim(),
            sortOrder,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await writeAudit(tenant.id, existingId ? 'category.update' : 'category.create', 'category', id, `Kategori ${name}`);
        await refreshWorkspaceData();
        showToast('success', `Kategori "${name}" disimpan.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [tenant, refreshWorkspaceData, showToast, writeAudit]
  );

  const archiveCategory = useCallback(
    async (categoryId: string) => {
      if (!tenant) return;
      const path = `tenants/${tenant.id}/categories/${categoryId}`;
      try {
        await updateDoc(doc(db, `tenants/${tenant.id}/categories`, categoryId), {
          status: 'archived',
          updatedAt: serverTimestamp(),
        });
        await refreshWorkspaceData();
        showToast('info', 'Kategori diarsipkan.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [tenant, refreshWorkspaceData, showToast]
  );

  const saveProduct = useCallback(
    async (input: {
      id?: string;
      categoryId: string;
      name: string;
      description: string;
      sku: string;
      price: number;
      promoPrice: number | null;
      unit: string;
      imageAssetIds: string[];
      featured: boolean;
      status: 'active' | 'inactive' | 'archived';
      priceReason?: string;
    }) => {
      if (!tenant || !user) return;
      const prodId = input.id || `prod_${Date.now()}`;
      const existing = products.find((p) => p.id === prodId);

      if (!navigator.onLine && existing) {
        const op: SyncOperation = {
          id: `op_${Date.now()}`,
          tenantId: tenant.id,
          entityType: 'productDraft',
          entityId: prodId,
          operation: 'update',
          baseVersion: existing.version,
          title: input.name,
          payload: {
            categoryId: input.categoryId,
            name: input.name.trim(),
            description: input.description.trim(),
            sku: input.sku.trim(),
            unit: input.unit.trim(),
            imageAssetIds: input.imageAssetIds,
            featured: input.featured,
            status: input.status,
          },
          status: 'pending',
          attempts: 0,
          createdAt: Date.now(),
        };
        await enqueueSyncOperation(op);
        setPendingOps(await listSyncOperations(tenant.id));
        showToast('info', 'Offline: perubahan non-harga disimpan ke antrean sinkronisasi lokal.');
        return;
      }

      const path = `tenants/${tenant.id}/products/${prodId}`;
      try {
        const batch = writeBatch(db);
        const prodRef = doc(db, `tenants/${tenant.id}/products`, prodId);

        if (existing) {
          const priceChanged =
            existing.price !== input.price || (existing.promoPrice ?? null) !== (input.promoPrice ?? null);

          batch.update(prodRef, {
            categoryId: input.categoryId,
            name: input.name.trim(),
            description: input.description.trim(),
            sku: input.sku.trim(),
            price: input.price,
            promoPrice: input.promoPrice,
            unit: input.unit.trim(),
            imageAssetIds: input.imageAssetIds,
            featured: input.featured,
            status: input.status,
            version: existing.version + 1,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });

          if (priceChanged) {
            const histId = `ph_${Date.now()}`;
            batch.set(doc(db, `tenants/${tenant.id}/products/${prodId}/priceHistory`, histId), {
              productId: prodId,
              oldPrice: existing.price,
              newPrice: input.price,
              oldPromoPrice: existing.promoPrice ?? null,
              newPromoPrice: input.promoPrice ?? null,
              reason: input.priceReason || 'Pembaruan harga dari studio',
              changedBy: user.uid,
              changedAt: serverTimestamp(),
            });
          }
        } else {
          batch.set(prodRef, {
            categoryId: input.categoryId,
            name: input.name.trim(),
            description: input.description.trim(),
            sku: input.sku.trim(),
            price: input.price,
            promoPrice: input.promoPrice,
            unit: input.unit.trim(),
            imageAssetIds: input.imageAssetIds,
            featured: input.featured,
            status: input.status,
            sortOrder: products.length + 1,
            version: 1,
            createdBy: user.uid,
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const histId = `ph_${Date.now()}`;
          batch.set(doc(db, `tenants/${tenant.id}/products/${prodId}/priceHistory`, histId), {
            productId: prodId,
            oldPrice: 0,
            newPrice: input.price,
            oldPromoPrice: null,
            newPromoPrice: input.promoPrice ?? null,
            reason: 'Harga awal produk',
            changedBy: user.uid,
            changedAt: serverTimestamp(),
          });
        }

        await batch.commit();
        await writeAudit(
          tenant.id,
          existing ? 'product.update' : 'product.create',
          'product',
          prodId,
          `Produk ${input.name} (Rp${input.price.toLocaleString('id-ID')})`
        );
        await refreshWorkspaceData();
        showToast('success', `Produk "${input.name}" berhasil disimpan.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [tenant, user, products, refreshWorkspaceData, showToast, writeAudit]
  );

  const loadPriceHistory = useCallback(
    async (productId: string): Promise<PriceHistory[]> => {
      if (!tenant) return [];
      const path = `tenants/${tenant.id}/products/${productId}/priceHistory`;
      try {
        const snap = await getDocs(query(collection(db, path), orderBy('changedAt', 'desc'), limit(20)));
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PriceHistory, 'id'>) }));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    },
    [tenant]
  );

  const addMediaAsset = useCallback(
    async (asset: Omit<MediaAsset, 'id' | 'createdBy' | 'createdAt'>) => {
      if (!tenant || !user) return;
      const assetId = `asset_${Date.now()}`;
      const path = `tenants/${tenant.id}/mediaAssets/${assetId}`;
      const cleanAsset = Object.fromEntries(
        Object.entries(asset).filter(([, v]) => v !== undefined)
      );
      try {
        await setDoc(doc(db, `tenants/${tenant.id}/mediaAssets`, assetId), {
          ...cleanAsset,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
        await writeAudit(tenant.id, 'media.upload', 'mediaAsset', assetId, `Upload ${asset.fileName}`);
        await refreshWorkspaceData();
        showToast('success', `Aset "${asset.fileName}" ditambahkan ke Media Library.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [tenant, user, refreshWorkspaceData, showToast, writeAudit]
  );

  const archiveMediaAsset = useCallback(
    async (assetId: string) => {
      if (!tenant) return;
      const path = `tenants/${tenant.id}/mediaAssets/${assetId}`;
      try {
        await updateDoc(doc(db, `tenants/${tenant.id}/mediaAssets`, assetId), {
          status: 'archived',
        });
        await refreshWorkspaceData();
        showToast('info', 'Aset media diarsipkan.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [tenant, refreshWorkspaceData, showToast]
  );

  const saveDesign = useCallback(
    async (
      designInput: Partial<Design> & {
        id?: string;
        title: string;
        type: 'poster' | 'video' | 'social';
        scenes: DesignScene[];
        productSnapshots: ProductSnapshot[];
        status?: 'draft' | 'review' | 'approved' | 'archived';
      }
    ): Promise<string> => {
      if (!tenant || !user) throw new Error('Workspace belum siap.');
      const designId = designInput.id || `design_${Date.now()}`;
      const existing = designs.find((d) => d.id === designId);
      const scenesJson = JSON.stringify(designInput.scenes);

      if (!navigator.onLine) {
        const op: SyncOperation = {
          id: `op_${Date.now()}`,
          tenantId: tenant.id,
          entityType: 'designDraft',
          entityId: designId,
          operation: existing ? 'update' : 'create',
          baseVersion: existing?.currentVersion ?? 1,
          title: designInput.title,
          payload: {
            title: designInput.title.trim(),
            type: designInput.type,
            status: 'draft',
            currentVersion: existing?.currentVersion ?? 1,
            canvasWidth: designInput.canvasWidth ?? 1366,
            canvasHeight: designInput.canvasHeight ?? 768,
            fps: 25,
            scenesJson,
            productSnapshots: designInput.productSnapshots,
          },
          status: 'pending',
          attempts: 0,
          createdAt: Date.now(),
        };
        await enqueueSyncOperation(op);
        setPendingOps(await listSyncOperations(tenant.id));

        // Update local state optimistically
        const localObj: Design = {
          id: designId,
          title: designInput.title.trim(),
          type: designInput.type,
          status: 'draft',
          currentVersion: existing?.currentVersion ?? 1,
          canvasWidth: designInput.canvasWidth ?? 1366,
          canvasHeight: designInput.canvasHeight ?? 768,
          fps: 25,
          scenesJson,
          productSnapshots: designInput.productSnapshots,
          createdBy: existing?.createdBy || user.uid,
          updatedBy: user.uid,
        };
        const updatedList = existing
          ? designs.map((d) => (d.id === designId ? localObj : d))
          : [localObj, ...designs];
        setDesigns(updatedList);
        await saveSnapshotCache(tenant.id, 'designs', updatedList);
        showToast('info', 'Offline: draf desain disimpan lokal dan menunggu sinkronisasi.');
        return designId;
      }

      const path = `tenants/${tenant.id}/designs/${designId}`;
      try {
        if (existing) {
          await updateDoc(doc(db, `tenants/${tenant.id}/designs`, designId), {
            title: designInput.title.trim(),
            type: designInput.type,
            status: designInput.status || (existing.status === 'approved' ? 'approved' : 'draft'),
            canvasWidth: designInput.canvasWidth ?? existing.canvasWidth,
            canvasHeight: designInput.canvasHeight ?? existing.canvasHeight,
            fps: 25,
            scenesJson,
            productSnapshots: designInput.productSnapshots,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, `tenants/${tenant.id}/designs`, designId), {
            title: designInput.title.trim(),
            type: designInput.type,
            status: 'draft',
            currentVersion: 1,
            canvasWidth: designInput.canvasWidth ?? 1366,
            canvasHeight: designInput.canvasHeight ?? 768,
            fps: 25,
            scenesJson,
            productSnapshots: designInput.productSnapshots,
            createdBy: user.uid,
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await refreshWorkspaceData();
        showToast('success', `Desain "${designInput.title}" tersimpan.`);
        return designId;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [tenant, user, designs, refreshWorkspaceData, showToast]
  );

  const approveDesign = useCallback(
    async (designId: string) => {
      if (!tenant || !user) return;
      const target = designs.find((d) => d.id === designId);
      if (!target) return;

      const nextVersion = target.currentVersion + 1;
      const versionId = `v${nextVersion}`;
      const path = `tenants/${tenant.id}/designs/${designId}`;
      try {
        const scenes = JSON.parse(target.scenesJson) as DesignScene[];
        const totalDurationMs = scenes.reduce((acc, s) => acc + (s.durationMs || 5000), 0);

        const batch = writeBatch(db);
        batch.update(doc(db, `tenants/${tenant.id}/designs`, designId), {
          status: 'approved',
          currentVersion: nextVersion,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, `tenants/${tenant.id}/designs/${designId}/versions`, versionId), {
          version: nextVersion,
          canvasWidth: target.canvasWidth,
          canvasHeight: target.canvasHeight,
          fps: target.fps ?? 25,
          durationMs: totalDurationMs,
          schemaVersion: 1,
          scenesJson: target.scenesJson,
          productSnapshots: target.productSnapshots,
          status: 'approved',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        await writeAudit(tenant.id, 'design.approve', 'design', designId, `Desain "${target.title}" disetujui (v${nextVersion}).`);
        await refreshWorkspaceData();
        showToast('success', `Desain disetujui dan snapshot versi v${nextVersion} dikunci.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [tenant, user, designs, refreshWorkspaceData, showToast, writeAudit]
  );

  const duplicateDesign = useCallback(
    async (designId: string): Promise<string> => {
      const target = designs.find((d) => d.id === designId);
      if (!target) throw new Error('Desain tidak ditemukan');
      const scenes = JSON.parse(target.scenesJson) as DesignScene[];
      return saveDesign({
        title: `${target.title} (Salinan)`,
        type: target.type,
        canvasWidth: target.canvasWidth,
        canvasHeight: target.canvasHeight,
        scenes,
        productSnapshots: target.productSnapshots,
      });
    },
    [designs, saveDesign]
  );

  const saveAiJobRecord = useCallback(
    async (job: Omit<AiJob, 'id' | 'requestedBy' | 'createdAt'>): Promise<string> => {
      if (!tenant || !user) throw new Error('Workspace belum siap');
      const jobId = `ai_${Date.now()}`;
      const path = `tenants/${tenant.id}/aiJobs/${jobId}`;
      const cleanJob = Object.fromEntries(Object.entries(job).filter(([, v]) => v !== undefined));
      try {
        await setDoc(doc(db, `tenants/${tenant.id}/aiJobs`, jobId), {
          ...cleanJob,
          requestedBy: user.uid,
          createdAt: serverTimestamp(),
        });
        await refreshWorkspaceData();
        return jobId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [tenant, user, refreshWorkspaceData]
  );

  const markAiJobApproved = useCallback(
    async (jobId: string, designId: string) => {
      if (!tenant) return;
      const path = `tenants/${tenant.id}/aiJobs/${jobId}`;
      try {
        await updateDoc(doc(db, `tenants/${tenant.id}/aiJobs`, jobId), {
          approvedToDesignId: designId,
          status: 'completed',
        });
        await refreshWorkspaceData();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [tenant, refreshWorkspaceData]
  );

  const saveRenderJobRecord = useCallback(
    async (job: Omit<RenderJob, 'id' | 'requestedBy' | 'createdAt' | 'updatedAt'>): Promise<string> => {
      if (!tenant || !user) throw new Error('Workspace belum siap');
      const jobId = job.serverJobId || `rnd_${Date.now()}`;
      const path = `tenants/${tenant.id}/renderJobs/${jobId}`;
      const cleanJob = Object.fromEntries(Object.entries(job).filter(([, v]) => v !== undefined));
      try {
        await setDoc(doc(db, `tenants/${tenant.id}/renderJobs`, jobId), {
          ...cleanJob,
          requestedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await refreshWorkspaceData();
        return jobId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [tenant, user, refreshWorkspaceData]
  );

  const updateRenderJobRecord = useCallback(
    async (jobId: string, patch: Partial<RenderJob>) => {
      if (!tenant) return;
      const path = `tenants/${tenant.id}/renderJobs/${jobId}`;
      const cleanPatch = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      try {
        await updateDoc(doc(db, `tenants/${tenant.id}/renderJobs`, jobId), {
          ...cleanPatch,
          updatedAt: serverTimestamp(),
        });
        await refreshWorkspaceData();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [tenant, refreshWorkspaceData]
  );

  const savePlaylist = useCallback(
    async (
      playlist: Omit<Playlist, 'id' | 'updatedBy' | 'createdAt' | 'updatedAt'> & { id?: string }
    ): Promise<string> => {
      if (!tenant || !user) throw new Error('Workspace belum siap');
      const plId = playlist.id || `pl_${Date.now()}`;
      const existing = playlists.find((p) => p.id === plId);
      const path = `tenants/${tenant.id}/playlists/${plId}`;
      try {
        if (existing) {
          await updateDoc(doc(db, `tenants/${tenant.id}/playlists`, plId), {
            name: playlist.name.trim(),
            description: playlist.description || '',
            repeat: playlist.repeat,
            status: playlist.status,
            scheduleSummary: playlist.scheduleSummary || '',
            items: playlist.items,
            version: existing.version + 1,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, `tenants/${tenant.id}/playlists`, plId), {
            name: playlist.name.trim(),
            description: playlist.description || '',
            repeat: playlist.repeat,
            status: playlist.status,
            scheduleSummary: playlist.scheduleSummary || '',
            items: playlist.items,
            version: 1,
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await writeAudit(tenant.id, existing ? 'playlist.update' : 'playlist.create', 'playlist', plId, `Playlist ${playlist.name}`);
        await refreshWorkspaceData();
        showToast('success', `Playlist "${playlist.name}" disimpan.`);
        return plId;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [tenant, user, playlists, refreshWorkspaceData, showToast, writeAudit]
  );

  const saveDisplay = useCallback(
    async (display: Omit<DisplayDevice, 'id' | 'updatedAt'> & { id?: string }) => {
      if (!tenant) return;
      const dispId = display.id || `DISP-${Date.now()}`;
      const existing = displays.find((d) => d.id === dispId);
      const path = `tenants/${tenant.id}/displays/${dispId}`;
      const { id: _ignoreId, ...displayFields } = display;
      const cleanDisplay = Object.fromEntries(
        Object.entries(displayFields).filter(([, v]) => v !== undefined)
      );
      try {
        if (existing) {
          await updateDoc(doc(db, `tenants/${tenant.id}/displays`, dispId), {
            ...cleanDisplay,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, `tenants/${tenant.id}/displays`, dispId), {
            ...cleanDisplay,
            updatedAt: serverTimestamp(),
          });
        }
        await refreshWorkspaceData();
        showToast('success', `Profil display "${display.name}" diperbarui.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [tenant, displays, refreshWorkspaceData, showToast]
  );

  const createExportRecord = useCallback(
    async (record: Omit<ExportRecord, 'id' | 'exportedBy' | 'createdAt' | 'updatedAt'>): Promise<string> => {
      if (!tenant || !user) throw new Error('Workspace belum siap');
      const expId = record.serverExportId || `exp_${Date.now()}`;
      const path = `tenants/${tenant.id}/exports/${expId}`;
      const cleanRecord = Object.fromEntries(
        Object.entries(record).filter(([, v]) => v !== undefined)
      );
      try {
        await setDoc(doc(db, `tenants/${tenant.id}/exports`, expId), {
          ...cleanRecord,
          exportedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await writeAudit(tenant.id, 'export.create', 'export', expId, `Ekspor paket USB playlist ${record.playlistName}`);
        await refreshWorkspaceData();
        return expId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [tenant, user, refreshWorkspaceData, writeAudit]
  );

  const updateExportChecklist = useCallback(
    async (
      exportId: string,
      patch: { usbChecklistDone: boolean; tvTestPassed: boolean; tvTestNotes: string }
    ) => {
      if (!tenant) return;
      const path = `tenants/${tenant.id}/exports/${exportId}`;
      try {
        await updateDoc(doc(db, `tenants/${tenant.id}/exports`, exportId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        await writeAudit(
          tenant.id,
          'export.verify_tv',
          'export',
          exportId,
          `Uji TV: ${patch.tvTestPassed ? 'Lulus' : 'Belum/Gagal'}`
        );
        await refreshWorkspaceData();
        showToast('success', 'Status checklist USB & hasil uji TV tersimpan.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [tenant, refreshWorkspaceData, showToast, writeAudit]
  );

  const updateTenantBrand = useCallback(
    async (patch: {
      name: string;
      tagline: string;
      primaryColor: string;
      accentColor: string;
      timezone: string;
    }) => {
      if (!tenant) return;
      const path = `tenants/${tenant.id}`;
      try {
        await updateDoc(doc(db, 'tenants', tenant.id), {
          name: patch.name.trim(),
          tagline: patch.tagline.trim(),
          primaryColor: patch.primaryColor,
          accentColor: patch.accentColor,
          timezone: patch.timezone,
          updatedAt: serverTimestamp(),
        });
        await writeAudit(tenant.id, 'settings.brand', 'tenant', tenant.id, `Pengaturan brand ${patch.name} diperbarui.`);
        await refreshWorkspaceData();
        showToast('success', 'Pengaturan brand & toko tersimpan.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [tenant, refreshWorkspaceData, showToast, writeAudit]
  );

  const inviteOrUpdateMember = useCallback(
    async (input: {
      targetUid: string;
      displayName: string;
      email: string;
      role: Role;
      status: 'invited' | 'active' | 'disabled';
      isNew: boolean;
    }) => {
      if (!tenant || !user) return;
      const cleanUid = input.targetUid.trim();
      const path = `tenants/${tenant.id}/memberships/${cleanUid}`;
      try {
        if (input.isNew) {
          await setDoc(doc(db, `tenants/${tenant.id}/memberships`, cleanUid), {
            userId: cleanUid,
            displayName: input.displayName.trim(),
            email: input.email.trim(),
            role: input.role,
            status: input.status,
            invitedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, `tenants/${tenant.id}/memberships`, cleanUid), {
            displayName: input.displayName.trim(),
            role: input.role,
            status: input.status,
            updatedAt: serverTimestamp(),
          });
        }
        await writeAudit(
          tenant.id,
          input.isNew ? 'member.invite' : 'member.role_update',
          'membership',
          cleanUid,
          `Akses ${input.email || cleanUid} diatur menjadi ${input.role} (${input.status}).`
        );
        await refreshWorkspaceData();
        showToast('success', 'Keanggotaan & role tim diperbarui.');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [tenant, user, refreshWorkspaceData, showToast, writeAudit]
  );

  const getAuthToken = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Belum masuk.');
    return auth.currentUser.getIdToken();
  }, []);

  const syncStatus: StudioContextValue['syncStatus'] = !isOnline
    ? 'offline'
    : isSyncing
    ? 'syncing'
    : pendingOps.some((o) => o.status === 'conflict')
    ? 'conflict'
    : pendingOps.length > 0
    ? 'pending'
    : 'synced';

  return (
    <StudioContext.Provider
      value={{
        authReady,
        user,
        tenant,
        membership,
        role: membership?.role ?? null,
        needsOnboarding,
        loadingData,
        isOnline,
        syncStatus,
        pendingOps,
        categories,
        products,
        mediaAssets,
        designs,
        playlists,
        displays,
        aiJobs,
        renderJobs,
        exportsHistory,
        auditLogs,
        memberships,
        toastMessage,
        showToast,
        loginWithGoogle,
        logout,
        initializeWorkspace,
        refreshWorkspaceData,
        syncNow,
        resolveSyncConflict,
        saveCategory,
        archiveCategory,
        saveProduct,
        loadPriceHistory,
        addMediaAsset,
        archiveMediaAsset,
        saveDesign,
        approveDesign,
        duplicateDesign,
        saveAiJobRecord,
        markAiJobApproved,
        saveRenderJobRecord,
        updateRenderJobRecord,
        savePlaylist,
        saveDisplay,
        createExportRecord,
        updateExportChecklist,
        updateTenantBrand,
        inviteOrUpdateMember,
        getAuthToken,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
};
