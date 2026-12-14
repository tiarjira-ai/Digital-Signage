export type Role = 'owner' | 'admin' | 'marketing' | 'designer' | 'operator';

export type Permission =
  | 'dashboard.read'
  | 'products.read'
  | 'products.write'
  | 'products.price.write'
  | 'media.read'
  | 'media.write'
  | 'ai.generate'
  | 'designs.write'
  | 'designs.approve'
  | 'renders.create'
  | 'playlists.write'
  | 'exports.create'
  | 'users.manage'
  | 'settings.manage'
  | 'audit.read';

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: [
    'dashboard.read',
    'products.read',
    'products.write',
    'products.price.write',
    'media.read',
    'media.write',
    'ai.generate',
    'designs.write',
    'designs.approve',
    'renders.create',
    'playlists.write',
    'exports.create',
    'users.manage',
    'settings.manage',
    'audit.read',
  ],
  admin: [
    'dashboard.read',
    'products.read',
    'products.write',
    'products.price.write',
    'media.read',
    'media.write',
    'ai.generate',
    'designs.write',
    'designs.approve',
    'renders.create',
    'playlists.write',
    'exports.create',
    'users.manage',
    'settings.manage',
    'audit.read',
  ],
  marketing: [
    'dashboard.read',
    'products.read',
    'media.read',
    'media.write',
    'ai.generate',
    'designs.write',
    'renders.create',
    'exports.create',
  ],
  designer: [
    'dashboard.read',
    'products.read',
    'media.read',
    'media.write',
    'ai.generate',
    'designs.write',
    'renders.create',
    'exports.create',
  ],
  operator: [
    'dashboard.read',
    'products.read',
    'media.read',
    'exports.create',
  ],
};

export function hasPermission(role: Role | null | undefined, perm: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(perm) ?? false;
}

export interface DisplayProfileSpec {
  id: string;
  label: string;
  brand: string;
  model: string;
  width: number;
  height: number;
  fps: number;
  codec: string;
  pixelFormat: string;
  bitrateLabel: string;
  notes: string;
}

export const SHARP_PROFILES: Record<string, DisplayProfileSpec> = {
  SHARP_LC_24LE175I_1366x768: {
    id: 'SHARP_LC_24LE175I_1366x768',
    label: 'Sharp LC-24LE175I (1366x768 · 25fps)',
    brand: 'Sharp',
    model: 'LC-24LE175I',
    width: 1366,
    height: 768,
    fps: 25,
    codec: 'H.264 / MP4',
    pixelFormat: 'yuv420p',
    bitrateLabel: '4.5 Mbps',
    notes: 'Preset utama TV LED 24 inci via USB Media Player (FAT32).',
  },
  SHARP_FALLBACK_1280x720: {
    id: 'SHARP_FALLBACK_1280x720',
    label: 'HD Fallback (1280x720 · 25fps)',
    brand: 'Sharp',
    model: 'HD 720p Fallback',
    width: 1280,
    height: 720,
    fps: 25,
    codec: 'H.264 / MP4',
    pixelFormat: 'yuv420p',
    bitrateLabel: '4.0 Mbps',
    notes: 'Fallback kompatibilitas standar 720p bila TV menolak 1366x768.',
  },
  FULL_HD_1920x1080: {
    id: 'FULL_HD_1920x1080',
    label: 'Full HD Signage (1920x1080 · 25fps)',
    brand: 'Generic TV',
    model: 'FHD 1080p',
    width: 1920,
    height: 1080,
    fps: 25,
    codec: 'H.264 / MP4',
    pixelFormat: 'yuv420p',
    bitrateLabel: '6.0 Mbps',
    notes: 'Untuk TV Full HD 1080p.',
  },
};

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  tagline?: string;
  primaryColor?: string;
  accentColor?: string;
  logoAssetId?: string;
  status: 'active' | 'suspended' | 'pending';
  defaultCurrency: 'IDR';
  timezone: string;
  ownerUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Membership {
  id: string;
  userId: string;
  displayName?: string;
  email?: string;
  role: Role;
  status: 'invited' | 'active' | 'disabled';
  invitedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  status: 'active' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  description?: string;
  sku?: string;
  price: number;
  promoPrice?: number | null;
  unit: string;
  imageAssetIds: string[];
  featured: boolean;
  status: 'active' | 'inactive' | 'archived';
  sortOrder?: number;
  version: number;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PriceHistory {
  id: string;
  productId: string;
  oldPrice: number;
  newPrice: number;
  oldPromoPrice?: number | null;
  newPromoPrice?: number | null;
  reason?: string;
  changedBy: string;
  changedAt?: unknown;
}

export interface MediaAsset {
  id: string;
  fileName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256?: string;
  mediaType: 'image' | 'video' | 'audio';
  width?: number;
  height?: number;
  durationMs?: number;
  tags: string[];
  sourceAssetId?: string;
  processingStatus: 'pending' | 'ready' | 'failed';
  status: 'active' | 'archived';
  createdBy: string;
  createdAt?: unknown;
}

export type LayerType = 'text' | 'image' | 'shape' | 'price_badge';
export type SceneTransition = 'cut' | 'crossfade' | 'fade_black';
export type ElementAnimation = 'none' | 'fade' | 'zoom' | 'slide';

export interface DesignElement {
  id: string;
  type: LayerType;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  zIndex: number;
  text?: string;
  fontSize?: number;
  fontWeight?: '500' | '600' | '700' | '800';
  color?: string;
  backgroundColor?: string;
  borderRadius?: number;
  align?: 'left' | 'center' | 'right';
  imageUrl?: string;
  productId?: string;
  animation?: ElementAnimation;
}

export interface DesignScene {
  id: string;
  name: string;
  durationMs: number;
  transition: SceneTransition;
  backgroundColor: string;
  backgroundImageUrl?: string;
  elements: DesignElement[];
}

export interface ProductSnapshot {
  productId: string;
  name: string;
  price: number;
  promoPrice?: number | null;
  unit: string;
}

export interface Design {
  id: string;
  title: string;
  type: 'poster' | 'video' | 'social';
  status: 'draft' | 'review' | 'approved' | 'archived';
  currentVersion: number;
  canvasWidth: number;
  canvasHeight: number;
  fps?: number;
  scenesJson: string;
  productSnapshots: ProductSnapshot[];
  latestRenderId?: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DesignVersion {
  id: string;
  version: number;
  canvasWidth: number;
  canvasHeight: number;
  fps?: number;
  durationMs?: number;
  schemaVersion: number;
  scenesJson: string;
  productSnapshots: ProductSnapshot[];
  status: 'draft' | 'approved' | 'rendered';
  createdBy: string;
  createdAt?: unknown;
}

export interface PlaylistItem {
  id: string;
  order: number;
  designId: string;
  designTitle: string;
  designVersion: number;
  renderId?: string;
  durationMs: number;
  enabled: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  repeat: boolean;
  status: 'active' | 'inactive';
  version: number;
  scheduleSummary?: string;
  items: PlaylistItem[];
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DisplayDevice {
  id: string;
  name: string;
  brand: string;
  model: string;
  width: number;
  height: number;
  orientation: 'landscape' | 'portrait';
  profileId: string;
  assignedPlaylistId?: string | null;
  distributionMode: 'usb';
  status: 'active' | 'inactive';
  lastVerifiedNote?: string;
  updatedAt?: unknown;
}

export interface AiStructuredOutput {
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
}

export interface AiJob {
  id: string;
  task: string;
  productId?: string;
  campaignGoal?: string;
  tone?: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  providerId?: string;
  modelId?: string;
  promptVersion?: string;
  resultJson?: string;
  creditsUsed?: number;
  approvedToDesignId?: string;
  requestedBy: string;
  createdAt?: unknown;
}

export interface RenderJob {
  id: string;
  designId: string;
  designTitle?: string;
  designVersion: number;
  profileId: string;
  status: 'queued' | 'processing' | 'validating' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  serverJobId?: string;
  outputUrl?: string;
  thumbnailUrl?: string;
  outputSizeBytes?: number;
  outputDurationMs?: number;
  codecSummary?: string;
  checksumSha256?: string;
  errorMessage?: string;
  idempotencyKey: string;
  requestedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExportRecord {
  id: string;
  playlistId: string;
  playlistName: string;
  displayId: string;
  profileId: string;
  serverExportId?: string;
  downloadUrl?: string;
  fileCount: number;
  totalSizeBytes?: number;
  includeCombinedVideo?: boolean;
  usbChecklistDone: boolean;
  tvTestPassed: boolean;
  tvTestNotes?: string;
  exportedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  outcome: 'success' | 'denied' | 'error';
  createdAt?: unknown;
}

export interface SyncOperation {
  id: string;
  tenantId: string;
  entityType: 'productDraft' | 'designDraft';
  entityId: string;
  operation: 'create' | 'update';
  baseVersion?: number;
  title: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'syncing' | 'failed' | 'conflict';
  errorMessage?: string;
  attempts: number;
  createdAt: number;
}
