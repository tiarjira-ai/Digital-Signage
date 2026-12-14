import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { generateAdvertisingDraft } from './server/aiGateway.ts';
import {
  cancelRenderJob,
  createUsbExportPackage,
  enqueueRenderJob,
  getExportPackage,
  getRenderJob,
  sanitizeIdSegment,
} from './server/renderWorker.ts';

dotenv.config();

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

interface AuthenticatedRequest extends express.Request {
  authUser?: {
    uid: string;
    email?: string;
  };
  requestId?: string;
}

function sendSuccess(res: express.Response, status: number, data: unknown, requestId: string) {
  return res.status(status).json({
    success: true,
    data,
    error: null,
    meta: {
      requestId,
      timestamp: new Date().toISOString(),
    },
  });
}

function sendError(
  res: express.Response,
  status: number,
  code: string,
  message: string,
  requestId: string
) {
  return res.status(status).json({
    success: false,
    data: null,
    error: { code, message },
    meta: {
      requestId,
      timestamp: new Date().toISOString(),
    },
  });
}

const DOWNLOAD_TICKET_SECRET =
  process.env.DOWNLOAD_TICKET_SECRET || crypto.randomBytes(32).toString('hex');

type TicketKind = 'render' | 'render-thumb' | 'export';

function issueDownloadTicket(
  kind: TicketKind,
  resourceId: string,
  tenantId: string,
  uid: string,
  ttlMs = 30 * 60 * 1000
): string {
  const payload = Buffer.from(
    JSON.stringify({ k: kind, r: resourceId, t: tenantId, u: uid, exp: Date.now() + ttlMs }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', DOWNLOAD_TICKET_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyDownloadTicket(
  ticket: string,
  kind: TicketKind,
  resourceId: string,
  tenantId: string
): boolean {
  const parts = ticket.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', DOWNLOAD_TICKET_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      k?: string;
      r?: string;
      t?: string;
      exp?: number;
    };
    return (
      parsed.k === kind &&
      parsed.r === resourceId &&
      parsed.t === tenantId &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const requestId = req.requestId || `req_${crypto.randomBytes(6).toString('hex')}`;
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'Token otentikasi Firebase diperlukan.', requestId);
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = { uid: decoded.uid, email: decoded.email };
    return next();
  } catch {
    return sendError(res, 401, 'INVALID_TOKEN', 'Token otentikasi tidak valid atau kedaluwarsa.', requestId);
  }
}

function requireAuthOrTicket(kind: TicketKind) {
  return async (
    req: AuthenticatedRequest,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const requestId = req.requestId || `req_${crypto.randomBytes(6).toString('hex')}`;
    const tenantIdRaw = typeof req.query.tenantId === 'string' ? req.query.tenantId : '';
    const resourceId = String(req.params.id || '');
    const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';

    if (ticket && tenantIdRaw && resourceId) {
      try {
        const cleanTenant = sanitizeIdSegment(tenantIdRaw);
        if (verifyDownloadTicket(ticket, kind, resourceId, cleanTenant)) {
          return next();
        }
      } catch {
        // fall through to bearer check
      }
    }

    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      try {
        const decoded = await adminAuth.verifyIdToken(header.slice('Bearer '.length).trim());
        req.authUser = { uid: decoded.uid, email: decoded.email };
        return next();
      } catch {
        return sendError(res, 401, 'INVALID_TOKEN', 'Token atau tiket unduhan tidak valid.', requestId);
      }
    }

    return sendError(
      res,
      401,
      'UNAUTHENTICATED',
      'Tiket unduhan kedaluwarsa atau otentikasi diperlukan.',
      requestId
    );
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));

  app.use((req: AuthenticatedRequest, _res, next) => {
    const incomingId = req.headers['x-request-id'];
    req.requestId =
      typeof incomingId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(incomingId)
        ? incomingId
        : `req_${crypto.randomBytes(6).toString('hex')}`;
    next();
  });

  app.get('/api/v1/health', (req: AuthenticatedRequest, res) => {
    return sendSuccess(
      res,
      200,
      { status: 'ok', service: 'warung-daeng-signage-api' },
      req.requestId || 'req_health'
    );
  });

  // AI Advertising Gateway (WDS_DS_07)
  app.post('/api/v1/ai/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    try {
      const body = req.body as Record<string, unknown>;
      const tenantId = typeof body.tenantId === 'string' ? sanitizeIdSegment(body.tenantId) : '';
      const task = body.task;
      const validTasks = ['copywriting', 'headlines', 'storyboard', 'video_script', 'voiceover_draft'];
      if (!tenantId || typeof task !== 'string' || !validTasks.includes(task)) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'Parameter tenantId atau task AI tidak valid.', requestId);
      }

      const productName = typeof body.productName === 'string' ? body.productName.trim().slice(0, 120) : '';
      const productPriceIdr = Number(body.productPriceIdr);
      const productPromoPriceIdr =
        body.productPromoPriceIdr !== null && body.productPromoPriceIdr !== undefined
          ? Number(body.productPromoPriceIdr)
          : null;

      if (!productName || !Number.isInteger(productPriceIdr) || productPriceIdr < 0) {
        return sendError(res, 422, 'BUSINESS_VALIDATION', 'Data produk dan harga integer IDR wajib valid.', requestId);
      }

      const result = await generateAdvertisingDraft({
        userId: req.authUser!.uid,
        tenantId,
        brandName: typeof body.brandName === 'string' ? body.brandName.slice(0, 120) : 'Warung Daeng',
        task: task as 'copywriting' | 'headlines' | 'storyboard' | 'video_script' | 'voiceover_draft',
        productName,
        productPriceIdr,
        productPromoPriceIdr,
        productUnit: typeof body.productUnit === 'string' ? body.productUnit.slice(0, 32) : 'porsi',
        productDescription: typeof body.productDescription === 'string' ? body.productDescription.slice(0, 400) : '',
        campaignGoal: typeof body.campaignGoal === 'string' ? body.campaignGoal.slice(0, 80) : 'Tingkatkan Penjualan',
        tone: typeof body.tone === 'string' ? body.tone.slice(0, 64) : 'Hangat & Ramah',
        language: typeof body.language === 'string' ? body.language.slice(0, 24) : 'id-ID',
      });

      return sendSuccess(res, 200, result, requestId);
    } catch (err) {
      const e = err as Error & { statusCode?: number; code?: string };
      return sendError(
        res,
        e.statusCode || 500,
        e.code || 'AI_GENERATION_FAILED',
        e.message || 'Gagal memproses permintaan AI.',
        requestId
      );
    }
  });

  // Render Jobs API (WDS_DS_08)
  app.post('/api/v1/renders', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    try {
      const body = req.body as Record<string, unknown>;
      const tenantId = typeof body.tenantId === 'string' ? sanitizeIdSegment(body.tenantId) : '';
      const designId = typeof body.designId === 'string' ? sanitizeIdSegment(body.designId) : '';
      const designTitle = typeof body.designTitle === 'string' ? body.designTitle.slice(0, 140) : 'Desain Tanpa Judul';
      const designVersion = Number(body.designVersion) || 1;
      const profileId = typeof body.profileId === 'string' ? body.profileId : 'SHARP_LC_24LE175I_1366x768';
      const includeAudio = Boolean(body.includeAudio);
      const idempotencyKeyHeader = req.headers['idempotency-key'];
      const idempotencyKey =
        typeof idempotencyKeyHeader === 'string' && idempotencyKeyHeader.length > 0
          ? idempotencyKeyHeader.slice(0, 128)
          : typeof body.idempotencyKey === 'string' && body.idempotencyKey.length > 0
          ? body.idempotencyKey.slice(0, 128)
          : requestId;

      if (!tenantId || !designId || !Array.isArray(body.scenes) || body.scenes.length === 0) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'Payload render memerlukan tenantId, designId, dan daftar scenes.', requestId);
      }

      const job = enqueueRenderJob({
        tenantId,
        designId,
        designTitle,
        designVersion,
        profileId,
        includeAudio,
        idempotencyKey,
        scenes: body.scenes.slice(0, 10),
      });

      return sendSuccess(res, 202, job, requestId);
    } catch (err) {
      return sendError(
        res,
        400,
        'RENDER_REQUEST_INVALID',
        err instanceof Error ? err.message : 'Permintaan render tidak valid.',
        requestId
      );
    }
  });

  app.get('/api/v1/renders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : '';
    const jobId = String(req.params.id || '');
    if (!tenantId) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Query tenantId wajib diisi.', requestId);
    }
    const cleanTenant = sanitizeIdSegment(tenantId);
    const job = getRenderJob(jobId, cleanTenant);
    if (!job) {
      return sendError(res, 404, 'NOT_FOUND', 'Job render tidak ditemukan.', requestId);
    }
    if (job.status === 'completed') {
      const dlTicket = issueDownloadTicket('render', job.id, cleanTenant, req.authUser!.uid);
      const thumbTicket = issueDownloadTicket(
        'render-thumb',
        job.id,
        cleanTenant,
        req.authUser!.uid,
        24 * 60 * 60 * 1000
      );
      return sendSuccess(
        res,
        200,
        {
          ...job,
          downloadUrl: `/api/v1/renders/${job.id}/download?tenantId=${encodeURIComponent(
            cleanTenant
          )}&ticket=${encodeURIComponent(dlTicket)}`,
          thumbnailUrl: `/api/v1/renders/${job.id}/thumbnail?tenantId=${encodeURIComponent(
            cleanTenant
          )}&ticket=${encodeURIComponent(thumbTicket)}`,
        },
        requestId
      );
    }
    return sendSuccess(res, 200, job, requestId);
  });

  app.post('/api/v1/renders/:id/download-ticket', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : '';
    const jobId = String(req.params.id || '');
    if (!tenantId) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'tenantId wajib diisi.', requestId);
    }
    const cleanTenant = sanitizeIdSegment(tenantId);
    const job = getRenderJob(jobId, cleanTenant);
    if (!job || job.status !== 'completed') {
      return sendError(res, 404, 'NOT_FOUND', 'File render belum tersedia.', requestId);
    }
    const ticket = issueDownloadTicket('render', job.id, cleanTenant, req.authUser!.uid);
    return sendSuccess(
      res,
      200,
      {
        ticket,
        downloadUrl: `/api/v1/renders/${job.id}/download?tenantId=${encodeURIComponent(
          cleanTenant
        )}&ticket=${encodeURIComponent(ticket)}`,
      },
      requestId
    );
  });

  app.post('/api/v1/renders/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : '';
    const jobId = String(req.params.id || '');
    if (!tenantId) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'tenantId wajib diisi.', requestId);
    }
    const job = cancelRenderJob(jobId, sanitizeIdSegment(tenantId));
    if (!job) {
      return sendError(res, 404, 'NOT_FOUND', 'Job render tidak ditemukan.', requestId);
    }
    return sendSuccess(res, 200, job, requestId);
  });

  app.get('/api/v1/renders/:id/download', requireAuthOrTicket('render'), (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : '';
    const jobId = String(req.params.id || '');
    if (!tenantId) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Query tenantId wajib diisi.', requestId);
    }
    try {
      const job = getRenderJob(jobId, sanitizeIdSegment(tenantId));
      if (!job || job.status !== 'completed' || !job.outputFilePath) {
        return sendError(res, 404, 'NOT_FOUND', 'File hasil render belum tersedia.', requestId);
      }
      return res.download(job.outputFilePath, `${job.designTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}.mp4`);
    } catch {
      return sendError(res, 404, 'NOT_FOUND', 'File hasil render tidak tersedia.', requestId);
    }
  });

  app.get('/api/v1/renders/:id/thumbnail', requireAuthOrTicket('render-thumb'), (req: AuthenticatedRequest, res) => {
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : '';
    const jobId = String(req.params.id || '');
    if (!tenantId) return res.status(400).end();
    try {
      const job = getRenderJob(jobId, sanitizeIdSegment(tenantId));
      if (!job || !job.thumbnailFilePath) return res.status(404).end();
      return res.sendFile(job.thumbnailFilePath);
    } catch {
      return res.status(404).end();
    }
  });

  // USB Export Center API (WDS_DS_08 §10)
  app.post('/api/v1/exports', requireAuth, async (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    try {
      const body = req.body as Record<string, unknown>;
      const tenantId = typeof body.tenantId === 'string' ? sanitizeIdSegment(body.tenantId) : '';
      const playlistId = typeof body.playlistId === 'string' ? sanitizeIdSegment(body.playlistId) : '';
      const playlistName = typeof body.playlistName === 'string' ? body.playlistName.slice(0, 120) : 'Playlist Warung Daeng';
      const displayName = typeof body.displayName === 'string' ? body.displayName.slice(0, 120) : 'TV Kasir Utama';
      const displayModel = typeof body.displayModel === 'string' ? body.displayModel.slice(0, 80) : 'Sharp LC-24LE175I';
      const profileId = typeof body.profileId === 'string' ? body.profileId : 'SHARP_LC_24LE175I_1366x768';
      const repeat = body.repeat !== false;
      const includeCombinedVideo = Boolean(body.includeCombinedVideo);
      const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];

      if (!tenantId || !playlistId || items.length === 0) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'Playlist harus memiliki minimal 1 item video.', requestId);
      }

      const pkg = await createUsbExportPackage({
        tenantId,
        playlistId,
        playlistName,
        displayName,
        displayModel,
        profileId,
        repeat,
        includeCombinedVideo,
        items,
      });

      const ticket = issueDownloadTicket('export', pkg.id, tenantId, req.authUser!.uid);
      return sendSuccess(
        res,
        201,
        {
          ...pkg,
          downloadUrl: `/api/v1/exports/${pkg.id}/download?tenantId=${encodeURIComponent(
            tenantId
          )}&ticket=${encodeURIComponent(ticket)}`,
        },
        requestId
      );
    } catch (err) {
      return sendError(
        res,
        500,
        'EXPORT_PACKAGING_FAILED',
        err instanceof Error ? err.message : 'Gagal membuat paket ekspor USB.',
        requestId
      );
    }
  });

  app.post('/api/v1/exports/:id/download-ticket', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : '';
    const exportId = String(req.params.id || '');
    if (!tenantId) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'tenantId wajib diisi.', requestId);
    }
    const cleanTenant = sanitizeIdSegment(tenantId);
    const pkg = getExportPackage(exportId, cleanTenant);
    if (!pkg) {
      return sendError(res, 404, 'NOT_FOUND', 'Paket ekspor tidak ditemukan.', requestId);
    }
    const ticket = issueDownloadTicket('export', pkg.id, cleanTenant, req.authUser!.uid);
    return sendSuccess(
      res,
      200,
      {
        ticket,
        downloadUrl: `/api/v1/exports/${pkg.id}/download?tenantId=${encodeURIComponent(
          cleanTenant
        )}&ticket=${encodeURIComponent(ticket)}`,
      },
      requestId
    );
  });

  app.get('/api/v1/exports/:id/download', requireAuthOrTicket('export'), (req: AuthenticatedRequest, res) => {
    const requestId = req.requestId!;
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : '';
    const exportId = String(req.params.id || '');
    if (!tenantId) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Query tenantId wajib diisi.', requestId);
    }
    try {
      const pkg = getExportPackage(exportId, sanitizeIdSegment(tenantId));
      if (!pkg) {
        return sendError(res, 404, 'NOT_FOUND', 'Paket ekspor tidak ditemukan.', requestId);
      }
      return res.download(pkg.zipFilePath, `WARUNG_DAENG_USB_${pkg.id}.zip`);
    } catch {
      return sendError(res, 404, 'NOT_FOUND', 'Paket ekspor tidak ditemukan.', requestId);
    }
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Warung Daeng Digital Signage Studio listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
