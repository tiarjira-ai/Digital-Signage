import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import JSZip from 'jszip';

const execFileAsync = promisify(execFile);

export const ARTIFACTS_BASE_DIR = path.resolve('/tmp/wds_studio_artifacts');

export interface RenderSceneInput {
  id: string;
  name: string;
  durationMs: number;
  transition: 'cut' | 'crossfade' | 'fade_black';
  framePngBase64?: string;
  fallbackText?: string;
  fallbackPriceText?: string;
  fallbackBgHex?: string;
  fallbackImageAssetPath?: string;
}

export interface ServerRenderJobState {
  id: string;
  tenantId: string;
  designId: string;
  designTitle: string;
  designVersion: number;
  profileId: string;
  width: number;
  height: number;
  fps: number;
  includeAudio: boolean;
  status: 'queued' | 'processing' | 'validating' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  outputFilePath?: string;
  thumbnailFilePath?: string;
  outputSizeBytes?: number;
  outputDurationMs?: number;
  codecSummary?: string;
  checksumSha256?: string;
  probeInfo?: Record<string, unknown>;
  errorMessage?: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServerExportPackageState {
  id: string;
  tenantId: string;
  playlistName: string;
  displayName: string;
  profileId: string;
  zipFilePath: string;
  fileCount: number;
  totalSizeBytes: number;
  checksumSha256: string;
  manifestJson: string;
  createdAt: string;
}

const renderJobs = new Map<string, ServerRenderJobState>();
const idempotencyLookup = new Map<string, string>();
const exportPackages = new Map<string, ServerExportPackageState>();

let activeRenderWorkers = 0;
const MAX_CONCURRENT_RENDERS = 2;
const pendingQueue: Array<() => Promise<void>> = [];

function assertSafePath(targetPath: string, baseDir = ARTIFACTS_BASE_DIR): string {
  const resolved = path.resolve(targetPath);
  const resolvedBase = path.resolve(baseDir);
  if (resolved !== resolvedBase && !resolved.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path traversal attempt blocked');
  }
  return resolved;
}

export function sanitizeIdSegment(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean || clean.length > 128) {
    throw new Error('Invalid identifier');
  }
  return clean;
}

async function ensureDirs(): Promise<void> {
  await fs.mkdir(ARTIFACTS_BASE_DIR, { recursive: true });
}

function getProfileDimensions(profileId: string): { width: number; height: number; fps: number } {
  if (profileId === 'SHARP_FALLBACK_1280x720') {
    return { width: 1280, height: 720, fps: 25 };
  }
  if (profileId === 'FULL_HD_1920x1080') {
    return { width: 1920, height: 1080, fps: 25 };
  }
  return { width: 1366, height: 768, fps: 25 };
}

function resolveBundledImagePath(assetUrl: string | undefined): string | null {
  if (!assetUrl) return null;
  if (!assetUrl.startsWith('/src/assets/images/')) return null;
  const assetsRoot = path.resolve(process.cwd(), 'src/assets/images');
  const candidate = path.resolve(process.cwd(), assetUrl.slice(1));
  if (!candidate.startsWith(assetsRoot + path.sep)) {
    return null;
  }
  return candidate;
}

function drainQueue(): void {
  while (activeRenderWorkers < MAX_CONCURRENT_RENDERS && pendingQueue.length > 0) {
    const task = pendingQueue.shift();
    if (!task) break;
    activeRenderWorkers += 1;
    task()
      .catch(() => {})
      .finally(() => {
        activeRenderWorkers = Math.max(0, activeRenderWorkers - 1);
        drainQueue();
      });
  }
}

export function enqueueRenderJob(params: {
  tenantId: string;
  designId: string;
  designTitle: string;
  designVersion: number;
  profileId: string;
  includeAudio: boolean;
  idempotencyKey: string;
  scenes: RenderSceneInput[];
}): ServerRenderJobState {
  const safeTenant = sanitizeIdSegment(params.tenantId);
  const safeDesign = sanitizeIdSegment(params.designId);
  const idemKey = `${safeTenant}:${params.idempotencyKey}`;

  const existingId = idempotencyLookup.get(idemKey);
  if (existingId && renderJobs.has(existingId)) {
    return renderJobs.get(existingId)!;
  }

  const jobId = `rnd_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const dims = getProfileDimensions(params.profileId);

  const job: ServerRenderJobState = {
    id: jobId,
    tenantId: safeTenant,
    designId: safeDesign,
    designTitle: params.designTitle.slice(0, 140),
    designVersion: params.designVersion,
    profileId: params.profileId,
    width: dims.width,
    height: dims.height,
    fps: dims.fps,
    includeAudio: params.includeAudio,
    status: 'queued',
    progress: 5,
    idempotencyKey: params.idempotencyKey,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  renderJobs.set(jobId, job);
  idempotencyLookup.set(idemKey, jobId);

  pendingQueue.push(() => executeFfmpegRender(job, params.scenes));
  drainQueue();

  return job;
}

export function getRenderJob(jobId: string, tenantId: string): ServerRenderJobState | null {
  const job = renderJobs.get(jobId);
  if (!job || job.tenantId !== tenantId) return null;
  return job;
}

export function cancelRenderJob(jobId: string, tenantId: string): ServerRenderJobState | null {
  const job = getRenderJob(jobId, tenantId);
  if (!job) return null;
  if (job.status === 'queued') {
    job.status = 'cancelled';
    job.updatedAt = new Date().toISOString();
  }
  return job;
}

async function executeFfmpegRender(
  job: ServerRenderJobState,
  scenes: RenderSceneInput[]
): Promise<void> {
  await ensureDirs();
  if (job.status === 'cancelled') return;

  const jobDir = assertSafePath(path.join(ARTIFACTS_BASE_DIR, job.tenantId, job.id));
  await fs.mkdir(jobDir, { recursive: true });

  try {
    job.status = 'processing';
    job.progress = 15;
    job.updatedAt = new Date().toISOString();

    const safeScenes = scenes.slice(0, 10);
    if (safeScenes.length === 0) {
      throw new Error('Desain tidak memiliki scene untuk dirender.');
    }

    const segmentPaths: string[] = [];

    for (let i = 0; i < safeScenes.length; i++) {
      if ((job.status as string) === 'cancelled') return;

      const scene = safeScenes[i];
      const durSec = Math.max(1.5, Math.min(30, (scene.durationMs || 5000) / 1000));
      const segmentOut = assertSafePath(path.join(jobDir, `seg_${i}.mp4`), jobDir);

      // Even width/height required for H.264 yuv420p
      const w = job.width % 2 === 0 ? job.width : job.width - 1;
      const h = job.height % 2 === 0 ? job.height : job.height - 1;

      let inputFilePath: string | null = null;
      let useColorSource = false;

      if (scene.framePngBase64 && scene.framePngBase64.startsWith('data:image/png;base64,')) {
        const b64 = scene.framePngBase64.slice('data:image/png;base64,'.length);
        const buf = Buffer.from(b64, 'base64');
        if (buf.byteLength > 0 && buf.byteLength <= 8 * 1024 * 1024) {
          const framePath = assertSafePath(path.join(jobDir, `frame_${i}.png`), jobDir);
          await fs.writeFile(framePath, buf);
          inputFilePath = framePath;
        }
      }

      if (!inputFilePath) {
        const bundled = resolveBundledImagePath(scene.fallbackImageAssetPath);
        if (bundled) {
          try {
            await fs.access(bundled);
            inputFilePath = bundled;
          } catch {
            useColorSource = true;
          }
        } else {
          useColorSource = true;
        }
      }

      const fadeOutStart = Math.max(0.2, durSec - 0.45);
      const vfParts: string[] = [
        `scale=${w}:${h}:force_original_aspect_ratio=decrease`,
        `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#143B2B`,
        'setsar=1',
      ];

      if (scene.transition === 'fade_black' || scene.transition === 'crossfade') {
        vfParts.push('fade=t=in:st=0:d=0.4');
        vfParts.push(`fade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.4`);
      }

      const args: string[] = ['-y'];
      if (useColorSource || !inputFilePath) {
        const hex = /^#[0-9a-fA-F]{6}$/.test(scene.fallbackBgHex || '')
          ? scene.fallbackBgHex!
          : '#143B2B';
        args.push('-f', 'lavfi', '-i', `color=c=${hex}:s=${w}x${h}:r=${job.fps}:d=${durSec}`);
      } else {
        args.push('-loop', '1', '-t', durSec.toFixed(2), '-i', inputFilePath);
      }

      args.push(
        '-vf',
        vfParts.join(','),
        '-c:v',
        'libx264',
        '-profile:v',
        'main',
        '-level',
        '4.0',
        '-pix_fmt',
        'yuv420p',
        '-r',
        String(job.fps),
        '-b:v',
        '4500k',
        '-an',
        segmentOut
      );

      await execFileAsync('ffmpeg', args, { timeout: 60000 });
      segmentPaths.push(segmentOut);

      job.progress = Math.min(70, 15 + Math.round(((i + 1) / safeScenes.length) * 55));
      job.updatedAt = new Date().toISOString();
    }

    const concatListPath = assertSafePath(path.join(jobDir, 'concat.txt'), jobDir);
    const concatContent = segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
    await fs.writeFile(concatListPath, concatContent, 'utf8');

    const finalMp4Path = assertSafePath(path.join(jobDir, `${job.id}.mp4`), jobDir);
    const concatArgs: string[] = [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
    ];

    if (job.includeAudio) {
      concatArgs.push(
        '-f',
        'lavfi',
        '-i',
        'anullsrc=channel_layout=stereo:sample_rate=44100',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-shortest'
      );
    } else {
      concatArgs.push('-c:v', 'copy', '-an');
    }

    concatArgs.push('-movflags', '+faststart', finalMp4Path);

    await execFileAsync('ffmpeg', concatArgs, { timeout: 60000 });

    job.status = 'validating';
    job.progress = 85;
    job.updatedAt = new Date().toISOString();

    // Probe output MP4 with ffprobe
    const { stdout: probeStdout } = await execFileAsync(
      'ffprobe',
      ['-v', 'error', '-show_format', '-show_streams', '-print_format', 'json', finalMp4Path],
      { timeout: 15000 }
    );
    const probeData = JSON.parse(probeStdout) as {
      format?: { duration?: string; size?: string; format_name?: string };
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        pix_fmt?: string;
        r_frame_rate?: string;
        sample_rate?: string;
        channels?: number;
      }>;
    };

    const videoStream = probeData.streams?.find((s) => s.codec_type === 'video');
    const audioStream = probeData.streams?.find((s) => s.codec_type === 'audio');
    if (!videoStream || videoStream.codec_name !== 'h264' || videoStream.pix_fmt !== 'yuv420p') {
      throw new Error('Validasi ffprobe gagal: stream H.264 yuv420p tidak terdeteksi.');
    }

    // Generate thumbnail frame
    const thumbPath = assertSafePath(path.join(jobDir, `${job.id}_thumb.jpg`), jobDir);
    await execFileAsync(
      'ffmpeg',
      ['-y', '-ss', '0.5', '-i', finalMp4Path, '-vframes', '1', '-q:v', '3', thumbPath],
      { timeout: 15000 }
    );

    const fileBytes = await fs.readFile(finalMp4Path);
    const sha256 = crypto.createHash('sha256').update(fileBytes).digest('hex');
    const stat = await fs.stat(finalMp4Path);
    const durationMs = Math.round(Number(probeData.format?.duration ?? 5) * 1000);

    job.outputFilePath = finalMp4Path;
    job.thumbnailFilePath = thumbPath;
    job.outputSizeBytes = stat.size;
    job.outputDurationMs = durationMs;
    job.checksumSha256 = sha256;
    job.codecSummary = `${videoStream.codec_name?.toUpperCase()} · ${videoStream.width}x${videoStream.height} · ${videoStream.pix_fmt} · 25fps${audioStream ? ' · AAC 44.1kHz' : ' · Tanpa Audio'}`;
    job.probeInfo = probeData as Record<string, unknown>;
    job.status = 'completed';
    job.progress = 100;
    job.updatedAt = new Date().toISOString();
  } catch (err) {
    job.status = 'failed';
    job.errorMessage = err instanceof Error ? err.message.slice(0, 300) : 'Gagal melakukan render FFmpeg.';
    job.updatedAt = new Date().toISOString();
  }
}

export async function createUsbExportPackage(params: {
  tenantId: string;
  playlistId: string;
  playlistName: string;
  displayName: string;
  displayModel: string;
  profileId: string;
  repeat: boolean;
  includeCombinedVideo: boolean;
  items: Array<{
    order: number;
    title: string;
    renderId?: string;
    durationMs: number;
  }>;
}): Promise<ServerExportPackageState> {
  await ensureDirs();
  const safeTenant = sanitizeIdSegment(params.tenantId);
  const exportId = `exp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const expDir = assertSafePath(path.join(ARTIFACTS_BASE_DIR, safeTenant, exportId));
  await fs.mkdir(expDir, { recursive: true });

  const zip = new JSZip();
  const rootFolder = zip.folder('WARUNG_DAENG_USB')!;
  const checksumLines: string[] = [];
  const manifestItems: Array<Record<string, unknown>> = [];
  const includedMp4Paths: string[] = [];

  for (let i = 0; i < params.items.length; i++) {
    const item = params.items[i];
    const indexStr = String(i + 1).padStart(2, '0');
    const slugTitle = item.title
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || 'IKLAN';
    const fileName = `${indexStr}_${slugTitle}.mp4`;

    let mp4Buffer: Buffer | null = null;
    let sourcePath: string | null = null;

    if (item.renderId) {
      const renderJob = getRenderJob(item.renderId, safeTenant);
      if (renderJob?.status === 'completed' && renderJob.outputFilePath) {
        try {
          mp4Buffer = await fs.readFile(renderJob.outputFilePath);
          sourcePath = renderJob.outputFilePath;
        } catch {
          mp4Buffer = null;
        }
      }
    }

    // If item didn't have an active server render file in /tmp (e.g. after server restart), synthesize a clean MP4 card via FFmpeg
    if (!mp4Buffer) {
      const fallbackPath = assertSafePath(path.join(expDir, fileName), expDir);
      const dims = getProfileDimensions(params.profileId);
      const w = dims.width % 2 === 0 ? dims.width : dims.width - 1;
      const h = dims.height % 2 === 0 ? dims.height : dims.height - 1;
      const durSec = Math.max(2, Math.min(20, (item.durationMs || 5000) / 1000));
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-f',
          'lavfi',
          '-i',
          `color=c=#143B2B:s=${w}x${h}:r=${dims.fps}:d=${durSec}`,
          '-f',
          'lavfi',
          '-i',
          'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-c:v',
          'libx264',
          '-profile:v',
          'main',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-shortest',
          '-movflags',
          '+faststart',
          fallbackPath,
        ],
        { timeout: 30000 }
      );
      mp4Buffer = await fs.readFile(fallbackPath);
      sourcePath = fallbackPath;
    }

    const sha = crypto.createHash('sha256').update(mp4Buffer).digest('hex');
    checksumLines.push(`${sha}  ${fileName}`);
    rootFolder.file(fileName, mp4Buffer);
    if (sourcePath) includedMp4Paths.push(sourcePath);

    manifestItems.push({
      order: i + 1,
      fileName,
      title: item.title,
      durationMs: item.durationMs,
      sha256: sha,
      sizeBytes: mp4Buffer.byteLength,
    });
  }

  if (params.includeCombinedVideo && includedMp4Paths.length > 1) {
    const concatList = assertSafePath(path.join(expDir, 'combined.txt'), expDir);
    await fs.writeFile(
      concatList,
      includedMp4Paths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8'
    );
    const combinedPath = assertSafePath(path.join(expDir, '00_ALL_COMBINED_FALLBACK.mp4'), expDir);
    try {
      await execFileAsync(
        'ffmpeg',
        ['-y', '-f', 'concat', '-safe', '0', '-i', concatList, '-c', 'copy', '-movflags', '+faststart', combinedPath],
        { timeout: 45000 }
      );
    } catch {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          concatList,
          '-c:v',
          'libx264',
          '-profile:v',
          'main',
          '-level',
          '4.0',
          '-pix_fmt',
          'yuv420p',
          '-r',
          '25',
          '-an',
          '-movflags',
          '+faststart',
          combinedPath,
        ],
        { timeout: 90000 }
      );
    }
    const combinedBuf = await fs.readFile(combinedPath);
    const combinedSha = crypto.createHash('sha256').update(combinedBuf).digest('hex');
    checksumLines.push(`${combinedSha}  00_ALL_COMBINED_FALLBACK.mp4`);
    rootFolder.file('00_ALL_COMBINED_FALLBACK.mp4', combinedBuf);
  }

  const manifestObj = {
    exportId,
    generatedAt: new Date().toISOString(),
    playlistId: params.playlistId,
    playlistName: params.playlistName,
    display: {
      name: params.displayName,
      model: params.displayModel,
      profileId: params.profileId,
      distributionMode: 'usb',
    },
    repeat: params.repeat,
    items: manifestItems,
  };
  const manifestJson = JSON.stringify(manifestObj, null, 2);
  rootFolder.file('playlist.json', manifestJson);
  rootFolder.file('checksums.sha256', checksumLines.join('\n') + '\n');

  const readmeText = [
    'WARUNG DAENG DIGITAL SIGNAGE STUDIO — PANDUAN EKSPOR USB',
    '==========================================================',
    `Playlist      : ${params.playlistName}`,
    `Target Layar  : ${params.displayName} (${params.displayModel})`,
    `Profil Video  : ${params.profileId}`,
    `Tanggal Ekspor: ${new Date().toLocaleString('id-ID')}`,
    '',
    'CATATAN PENTING:',
    'Aplikasi web tidak menyalin file langsung ke Flashdisk. Ikuti langkah berikut secara manual:',
    '1. Siapkan Flashdisk dengan format filesystem FAT32.',
    '2. Ekstrak seluruh file .mp4 dari folder WARUNG_DAENG_USB ke direktori utama (root) Flashdisk.',
    '3. Pastikan urutan nama file tetap 01_..., 02_..., dst.',
    '4. Colokkan Flashdisk ke port USB TV Sharp LC-24LE175I.',
    '5. Gunakan remote TV -> masuk menu USB / Media Player -> pilih Video -> aktifkan Repeat All.',
    '6. Bila TV tidak konsisten berpindah antar file, putar file 00_ALL_COMBINED_FALLBACK.mp4.',
    '7. Verifikasi tampilan harga, kelancaran pemutaran, dan uji power-cycle TV.',
  ].join('\n');
  rootFolder.file('README.txt', readmeText);

  const zipBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const zipFilePath = assertSafePath(path.join(expDir, `WARUNG_DAENG_USB_${exportId}.zip`), expDir);
  await fs.writeFile(zipFilePath, zipBuf);

  const zipSha = crypto.createHash('sha256').update(zipBuf).digest('hex');

  const record: ServerExportPackageState = {
    id: exportId,
    tenantId: safeTenant,
    playlistName: params.playlistName,
    displayName: params.displayName,
    profileId: params.profileId,
    zipFilePath,
    fileCount: manifestItems.length,
    totalSizeBytes: zipBuf.byteLength,
    checksumSha256: zipSha,
    manifestJson,
    createdAt: new Date().toISOString(),
  };

  exportPackages.set(exportId, record);
  return record;
}

export function getExportPackage(exportId: string, tenantId: string): ServerExportPackageState | null {
  const pkg = exportPackages.get(exportId);
  if (!pkg || pkg.tenantId !== tenantId) return null;
  return pkg;
}
