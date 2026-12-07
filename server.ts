import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import express from 'express';
import multer from 'multer';
import {
  isValidSafeId,
  requireAuth,
  resolveUserPath,
  signMediaToken,
  verifyMediaToken,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  extractAudioForAI,
  extractKeyframes,
  extractSingleThumbnail,
  ffprobeVideo,
  mergeClipsWithFFmpeg,
  renderClipWithFFmpeg,
  type EditorConfig,
  type SubtitleSegment,
} from './server/ffmpegEngine.ts';
import {
  analyzeVideoWithGemini,
  analyzeYouTubeLinkWithGemini,
  generateHooksWithGemini,
  transcribeAudioClipWithGemini,
} from './server/geminiAnalyzer.ts';
import { fetchYouTubeOEmbed } from './server/youtubeHelper.ts';

const execFileAsync = promisify(execFile);

interface StoredVideoMeta {
  videoId: string;
  uid: string;
  originalName: string;
  filePath: string;
  thumbnailPath: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  codecName: string;
  fileSizeBytes: number;
}

interface RenderJob {
  jobId: string;
  uid: string;
  status: 'processing' | 'done' | 'error';
  progress: number;
  exportId: string;
  outputPath: string;
  fileName: string;
  fileSizeBytes: number;
  error?: string;
}

const renderJobs = new Map<string, RenderJob>();

const ALLOWED_EXTENSIONS = new Set([
  '.mp4',
  '.mov',
  '.mkv',
  '.webm',
  '.avi',
  '.m4v',
  '.3gp',
  '.flv',
]);

function readVideoMeta(uid: string, videoId: string): StoredVideoMeta | null {
  if (!isValidSafeId(videoId)) return null;
  const metaPath = resolveUserPath(uid, 'videos', videoId, 'meta.json');
  if (!fs.existsSync(metaPath)) return null;
  return JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as StoredVideoMeta;
}

const uploadStorage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const authReq = req as AuthenticatedRequest;
    const uid = authReq.user?.uid;
    if (!uid) {
      cb(new Error('Pengguna tidak terautentikasi.'), '');
      return;
    }
    const videoId = `vid_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    (req as AuthenticatedRequest & { generatedVideoId?: string }).generatedVideoId = videoId;
    const dir = resolveUserPath(uid, 'videos', videoId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.mp4').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.mp4';
    cb(null, `source${safeExt}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: {
    fileSize: 1500 * 1024 * 1024, // 1.5 GB max
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype.startsWith('video/') || ALLOWED_EXTENSIONS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Format file tidak didukung. Gunakan MP4, MOV, MKV, WebM, atau AVI.'));
    }
  },
});

const logoStorage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const uid = (req as AuthenticatedRequest).user?.uid;
    if (!uid) {
      cb(new Error('Pengguna tidak terautentikasi.'), '');
      return;
    }
    const dir = resolveUserPath(uid, 'logos');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.png').toLowerCase();
    const safeExt = ext === '.jpg' || ext === '.jpeg' || ext === '.webp' ? ext : '.png';
    const logoId = `logo_${Date.now()}_${crypto.randomBytes(3).toString('hex')}${safeExt}`;
    (req as AuthenticatedRequest & { generatedLogoId?: string }).generatedLogoId = logoId;
    cb(null, logoId);
  },
});

const uploadLogo = multer({
  storage: logoStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Gunakan file gambar PNG, JPG, atau WebP untuk logo watermark.'));
    }
  },
});

function resolveLogoFilePath(uid: string, logoId: unknown): string | null {
  if (typeof logoId !== 'string' || !/^[a-zA-Z0-9_.-]{1,128}$/.test(logoId) || logoId.includes('..')) {
    return null;
  }
  const p = resolveUserPath(uid, 'logos', logoId);
  return fs.existsSync(p) ? p : null;
}

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'VIRALCUT AI Backend' });
  });

  app.post('/api/logos/upload', requireAuth, uploadLogo.single('logo'), (req, res) => {
    const authReq = req as AuthenticatedRequest & { generatedLogoId?: string };
    const uid = authReq.user!.uid;
    const logoId = authReq.generatedLogoId;
    if (!logoId || !authReq.file) {
      res.status(400).json({ error: 'File logo tidak ditemukan.' });
      return;
    }
    const token = signMediaToken(uid, 'video', logoId.replace(/\./g, '_'));
    res.json({
      logoId,
      logoUrl: `/api/logos/${encodeURIComponent(logoId)}?token=${encodeURIComponent(token)}`,
    });
  });

  app.get('/api/logos/:logoId', (req, res) => {
    const { logoId } = req.params;
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const verified = verifyMediaToken(token, 'video', logoId.replace(/\./g, '_'));
    if (!verified) {
      res.status(403).send('Forbidden');
      return;
    }
    const logoPath = resolveLogoFilePath(verified.uid, logoId);
    if (!logoPath) {
      res.status(404).send('Not found');
      return;
    }
    res.sendFile(logoPath);
  });

  app.post(
    '/api/videos/upload',
    requireAuth,
    upload.single('video'),
    async (req, res) => {
      const authReq = req as AuthenticatedRequest & { generatedVideoId?: string };
      const uid = authReq.user!.uid;
      const videoId = authReq.generatedVideoId;
      const file = authReq.file;

      if (!videoId || !file) {
        res.status(400).json({ error: 'File video tidak ditemukan pada permintaan upload.' });
        return;
      }

      try {
        const meta = await ffprobeVideo(file.path);
        const thumbnailPath = resolveUserPath(uid, 'videos', videoId, 'thumb.jpg');
        try {
          await extractSingleThumbnail(file.path, thumbnailPath, Math.min(1.5, meta.durationSec * 0.2));
        } catch {
          // Thumbnail extraction is optional if single-frame fails
        }

        const stored: StoredVideoMeta = {
          videoId,
          uid,
          originalName: file.originalname || 'video.mp4',
          filePath: file.path,
          thumbnailPath,
          ...meta,
        };

        const metaPath = resolveUserPath(uid, 'videos', videoId, 'meta.json');
        fs.writeFileSync(metaPath, JSON.stringify(stored, null, 2), 'utf-8');

        const token = signMediaToken(uid, 'video', videoId);
        res.json({
          videoId,
          originalName: stored.originalName,
          durationSec: stored.durationSec,
          width: stored.width,
          height: stored.height,
          fps: stored.fps,
          hasAudio: stored.hasAudio,
          codecName: stored.codecName,
          fileSizeBytes: stored.fileSizeBytes,
          streamUrl: `/api/videos/${videoId}/stream?token=${encodeURIComponent(token)}`,
          thumbnailUrl: fs.existsSync(thumbnailPath)
            ? `/api/videos/${videoId}/thumbnail?token=${encodeURIComponent(token)}`
            : null,
        });
      } catch (err) {
        res.status(500).json({
          error: 'Gagal membaca metadata video dengan FFprobe.',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    },
  );

  app.post('/api/youtube/resolve', requireAuth, async (req, res) => {
    try {
      const { url } = req.body as { url?: unknown };
      const meta = await fetchYouTubeOEmbed(url);
      res.json(meta);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal memvalidasi link YouTube.',
      });
    }
  });

  app.post('/api/youtube/analyze', requireAuth, async (req, res) => {
    const body = req.body as {
      url?: unknown;
      language?: 'id' | 'en';
      targetDurations?: number[];
      templateId?: string;
    };

    try {
      const ytMeta = await fetchYouTubeOEmbed(body.url);
      const language = body.language === 'en' ? 'en' : 'id';
      const targetDurations = Array.isArray(body.targetDurations) && body.targetDurations.length > 0
        ? body.targetDurations.map((d) => Math.max(5, Math.min(180, Number(d) || 30)))
        : [30, 45, 60];
      const templateId = String(body.templateId || 'podcast_viral').slice(0, 64);

      const analysis = await analyzeYouTubeLinkWithGemini({
        canonicalUrl: ytMeta.canonicalUrl,
        title: ytMeta.title,
        authorName: ytMeta.authorName,
        language,
        targetDurations,
        templateId,
      });

      res.json({
        ...analysis,
        youtubeMeta: ytMeta,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal menganalisis link YouTube dengan AI.',
      });
    }
  });

  app.post('/api/videos/:videoId/media-token', requireAuth, (req, res) => {
    const uid = (req as AuthenticatedRequest).user!.uid;
    const { videoId } = req.params;
    const meta = readVideoMeta(uid, videoId);
    if (!meta) {
      res.status(404).json({ error: 'File video sumber tidak lagi tersedia di penyimpanan sementara server.' });
      return;
    }
    const token = signMediaToken(uid, 'video', videoId);
    res.json({
      streamUrl: `/api/videos/${videoId}/stream?token=${encodeURIComponent(token)}`,
      thumbnailUrl: fs.existsSync(meta.thumbnailPath)
        ? `/api/videos/${videoId}/thumbnail?token=${encodeURIComponent(token)}`
        : null,
    });
  });

  app.get('/api/videos/:videoId/stream', (req, res) => {
    const { videoId } = req.params;
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const verified = verifyMediaToken(token, 'video', videoId);
    if (!verified) {
      res.status(403).json({ error: 'Akses stream video ditolak.' });
      return;
    }
    const meta = readVideoMeta(verified.uid, videoId);
    if (!meta || !fs.existsSync(meta.filePath)) {
      res.status(404).json({ error: 'Video tidak ditemukan.' });
      return;
    }

    const stat = fs.statSync(meta.filePath);
    const fileSize = stat.size;
    const range = req.headers.range;
    const ext = path.extname(meta.filePath).toLowerCase();
    const mimeType =
      ext === '.webm'
        ? 'video/webm'
        : ext === '.mov'
          ? 'video/quicktime'
          : ext === '.mkv'
            ? 'video/x-matroska'
            : 'video/mp4';

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : Math.min(fileSize - 1, start + 4 * 1024 * 1024);
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': mimeType,
      });
      fs.createReadStream(meta.filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': mimeType,
        'Accept-Ranges': 'bytes',
      });
      fs.createReadStream(meta.filePath).pipe(res);
    }
  });

  app.get('/api/videos/:videoId/thumbnail', (req, res) => {
    const { videoId } = req.params;
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const verified = verifyMediaToken(token, 'video', videoId);
    if (!verified) {
      res.status(403).send('Forbidden');
      return;
    }
    const meta = readVideoMeta(verified.uid, videoId);
    if (!meta || !fs.existsSync(meta.thumbnailPath)) {
      res.status(404).send('Not found');
      return;
    }
    res.sendFile(meta.thumbnailPath);
  });

  app.post('/api/videos/:videoId/analyze', requireAuth, async (req, res) => {
    const uid = (req as AuthenticatedRequest).user!.uid;
    const { videoId } = req.params;
    const meta = readVideoMeta(uid, videoId);
    if (!meta) {
      res.status(404).json({ error: 'Video sumber tidak ditemukan.' });
      return;
    }

    const body = req.body as {
      language?: 'id' | 'en';
      targetDurations?: number[];
      templateId?: string;
    };
    const language = body.language === 'en' ? 'en' : 'id';
    const targetDurations = Array.isArray(body.targetDurations) && body.targetDurations.length > 0
      ? body.targetDurations.map((d) => Math.max(5, Math.min(180, Number(d) || 30)))
      : [30, 45, 60];
    const templateId = String(body.templateId || 'podcast_viral').slice(0, 64);

    const workDir = resolveUserPath(uid, 'videos', videoId, 'analysis_tmp');
    fs.mkdirSync(workDir, { recursive: true });

    try {
      const audioPath = path.join(workDir, 'audio.mp3');
      const hasExtractedAudio = meta.hasAudio
        ? await extractAudioForAI(meta.filePath, audioPath)
        : false;

      const keyframesDir = path.join(workDir, 'frames');
      const keyframePaths = await extractKeyframes(meta.filePath, keyframesDir, meta.durationSec, 8);

      const analysis = await analyzeVideoWithGemini({
        durationSec: meta.durationSec,
        width: meta.width,
        height: meta.height,
        language,
        targetDurations,
        templateId,
        audioPath: hasExtractedAudio ? audioPath : null,
        keyframePaths,
      });

      res.json(analysis);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Analisis AI gagal dijalankan.',
      });
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });

  app.post('/api/videos/:videoId/transcribe', requireAuth, async (req, res) => {
    const uid = (req as AuthenticatedRequest).user!.uid;
    const { videoId } = req.params;
    const meta = readVideoMeta(uid, videoId);
    if (!meta) {
      res.status(404).json({ error: 'Video sumber tidak ditemukan.' });
      return;
    }
    if (!meta.hasAudio) {
      res.status(400).json({ error: 'Video ini tidak memiliki trek audio untuk ditranskripsi.' });
      return;
    }

    const body = req.body as {
      startSec?: number;
      endSec?: number;
      language?: 'id' | 'en';
    };
    const startSec = Math.max(0, Number(body.startSec ?? 0));
    const endSec = Math.min(meta.durationSec, Math.max(startSec + 1, Number(body.endSec ?? meta.durationSec)));
    const language = body.language === 'en' ? 'en' : 'id';

    const workDir = resolveUserPath(uid, 'videos', videoId, `stt_${Date.now()}`);
    fs.mkdirSync(workDir, { recursive: true });

    try {
      const segAudioPath = path.join(workDir, 'clip_audio.mp3');
      await execFileAsync('ffmpeg', [
        '-y',
        '-ss', startSec.toFixed(2),
        '-t', (endSec - startSec).toFixed(2),
        '-i', meta.filePath,
        '-vn',
        '-ac', '1',
        '-ar', '16000',
        '-b:a', '48k',
        segAudioPath,
      ]);

      const subtitles = await transcribeAudioClipWithGemini({
        audioPath: segAudioPath,
        startSec,
        endSec,
        language,
      });

      res.json({ subtitles });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Transkripsi subtitle gagal.',
      });
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });

  app.post('/api/hooks/generate', requireAuth, async (req, res) => {
    const body = req.body as {
      clipTitle?: string;
      transcriptText?: string;
      templateId?: string;
      language?: 'id' | 'en';
    };

    try {
      const hooks = await generateHooksWithGemini({
        clipTitle: String(body.clipTitle || 'Klip Video Pendek'),
        transcriptText: String(body.transcriptText || ''),
        templateId: String(body.templateId || 'podcast_viral'),
        language: body.language === 'en' ? 'en' : 'id',
      });
      res.json({ hooks });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat rekomendasi hook AI.',
      });
    }
  });

  app.post('/api/render', requireAuth, (req, res) => {
    const uid = (req as AuthenticatedRequest).user!.uid;
    const body = req.body as {
      videoId: string;
      clipTitle?: string;
      startSec: number;
      endSec: number;
      aspectRatio?: '9:16' | '16:9' | '1:1';
      resolution?: '720p' | '1080p' | '4k';
      fps?: 30 | 60;
      removeWatermark?: boolean;
      hookText?: string;
      subtitles?: SubtitleSegment[];
      editorConfig: EditorConfig;
    };

    const meta = readVideoMeta(uid, body.videoId);
    if (!meta) {
      res.status(404).json({ error: 'Video sumber tidak ditemukan.' });
      return;
    }

    const startSec = Math.max(0, Math.min(meta.durationSec - 1, Number(body.startSec || 0)));
    const endSec = Math.min(meta.durationSec, Math.max(startSec + 1, Number(body.endSec || meta.durationSec)));
    const aspectRatio = body.aspectRatio === '16:9' || body.aspectRatio === '1:1' ? body.aspectRatio : '9:16';
    const resolution = body.resolution === '720p' || body.resolution === '4k' ? body.resolution : '1080p';
    const fps = body.fps === 60 ? 60 : 30;

    const jobId = `job_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const exportId = `exp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const safeSlug = String(body.clipTitle || 'viralcut_clip')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'viralcut_clip';
    const fileName = `${safeSlug}_${resolution}_${fps}fps.mp4`;

    const exportsDir = resolveUserPath(uid, 'exports', exportId);
    fs.mkdirSync(exportsDir, { recursive: true });
    const outputPath = path.join(exportsDir, fileName);
    const workDir = resolveUserPath(uid, 'exports', exportId, 'work');

    const job: RenderJob = {
      jobId,
      uid,
      status: 'processing',
      progress: 1,
      exportId,
      outputPath,
      fileName,
      fileSizeBytes: 0,
    };
    renderJobs.set(jobId, job);

    const logoPath = resolveLogoFilePath(uid, body.editorConfig?.watermarkLogoId);
    void renderClipWithFFmpeg(
      {
        sourceVideoPath: meta.filePath,
        outputPath,
        workDir,
        startSec,
        endSec,
        aspectRatio,
        resolution,
        fps,
        removeWatermark: Boolean(body.removeWatermark),
        watermarkLogoPath: logoPath,
        hookText: String(body.hookText || ''),
        subtitles: Array.isArray(body.subtitles) ? body.subtitles : [],
        editorConfig: body.editorConfig,
        sourceHasAudio: meta.hasAudio,
      },
      (pct) => {
        job.progress = pct;
      },
    )
      .then(() => {
        const stats = fs.statSync(outputPath);
        job.fileSizeBytes = stats.size;
        job.progress = 100;
        job.status = 'done';
        fs.rmSync(workDir, { recursive: true, force: true });
      })
      .catch((err) => {
        job.status = 'error';
        job.error = err instanceof Error ? err.message : String(err);
        fs.rmSync(workDir, { recursive: true, force: true });
      });

    res.json({ jobId, exportId });
  });

  app.post('/api/render/merge', requireAuth, async (req, res) => {
    const uid = (req as AuthenticatedRequest).user!.uid;
    const body = req.body as {
      segments: Array<{
        videoId: string;
        startSec: number;
        endSec: number;
        aspectRatio?: '9:16' | '16:9' | '1:1';
        hookText?: string;
        subtitles?: SubtitleSegment[];
        editorConfig: EditorConfig;
      }>;
      resolution?: '720p' | '1080p';
      removeWatermark?: boolean;
    };

    if (!Array.isArray(body.segments) || body.segments.length < 2 || body.segments.length > 6) {
      res.status(400).json({ error: 'Pilih 2 sampai 6 klip untuk digabungkan.' });
      return;
    }

    const exportId = `exp_merge_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const exportsDir = resolveUserPath(uid, 'exports', exportId);
    const workDir = path.join(exportsDir, 'work');
    fs.mkdirSync(workDir, { recursive: true });

    try {
      const renderedParts: string[] = [];
      for (let i = 0; i < body.segments.length; i++) {
        const seg = body.segments[i];
        const meta = readVideoMeta(uid, seg.videoId);
        if (!meta) {
          throw new Error(`Video sumber untuk segmen ${i + 1} tidak ditemukan.`);
        }
        const segOut = path.join(workDir, `part_${i}.mp4`);
        await renderClipWithFFmpeg(
          {
            sourceVideoPath: meta.filePath,
            outputPath: segOut,
            workDir: path.join(workDir, `sub_${i}`),
            startSec: Math.max(0, seg.startSec),
            endSec: Math.min(meta.durationSec, seg.endSec),
            aspectRatio: seg.aspectRatio || '9:16',
            resolution: body.resolution || '1080p',
            fps: 30,
            removeWatermark: Boolean(body.removeWatermark),
            watermarkLogoPath: resolveLogoFilePath(uid, seg.editorConfig?.watermarkLogoId),
            hookText: String(seg.hookText || ''),
            subtitles: Array.isArray(seg.subtitles) ? seg.subtitles : [],
            editorConfig: seg.editorConfig,
            sourceHasAudio: meta.hasAudio,
          },
          () => undefined,
        );
        renderedParts.push(segOut);
      }

      const fileName = `viralcut_gabungan_${Date.now()}.mp4`;
      const outputPath = path.join(exportsDir, fileName);
      await mergeClipsWithFFmpeg(renderedParts, outputPath, path.join(workDir, 'concat'));
      const stats = fs.statSync(outputPath);

      const metaOut = { exportId, fileName, outputPath };
      fs.writeFileSync(path.join(exportsDir, 'export.json'), JSON.stringify(metaOut), 'utf-8');
      fs.rmSync(workDir, { recursive: true, force: true });

      const token = signMediaToken(uid, 'export', exportId);
      res.json({
        exportId,
        fileName,
        fileSizeBytes: stats.size,
        downloadUrl: `/api/exports/${exportId}/download?token=${encodeURIComponent(token)}`,
      });
    } catch (err) {
      fs.rmSync(workDir, { recursive: true, force: true });
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menggabungkan klip video.',
      });
    }
  });

  app.get('/api/render/:jobId/status', requireAuth, (req, res) => {
    const uid = (req as AuthenticatedRequest).user!.uid;
    const job = renderJobs.get(req.params.jobId);
    if (!job || job.uid !== uid) {
      res.status(404).json({ error: 'Pekerjaan render tidak ditemukan.' });
      return;
    }

    if (job.status === 'done') {
      const exportsDir = resolveUserPath(uid, 'exports', job.exportId);
      fs.writeFileSync(
        path.join(exportsDir, 'export.json'),
        JSON.stringify({
          exportId: job.exportId,
          fileName: job.fileName,
          outputPath: job.outputPath,
        }),
        'utf-8',
      );
      const token = signMediaToken(uid, 'export', job.exportId);
      res.json({
        status: 'done',
        progress: 100,
        exportId: job.exportId,
        fileName: job.fileName,
        fileSizeBytes: job.fileSizeBytes,
        downloadUrl: `/api/exports/${job.exportId}/download?token=${encodeURIComponent(token)}`,
      });
      return;
    }

    res.json({
      status: job.status,
      progress: job.progress,
      error: job.error,
    });
  });

  app.get('/api/exports/:exportId/download', (req, res) => {
    const { exportId } = req.params;
    if (!isValidSafeId(exportId)) {
      res.status(400).send('Invalid export ID');
      return;
    }
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const verified = verifyMediaToken(token, 'export', exportId);
    if (!verified) {
      res.status(403).send('Forbidden');
      return;
    }

    const exportMetaPath = resolveUserPath(verified.uid, 'exports', exportId, 'export.json');
    if (!fs.existsSync(exportMetaPath)) {
      res.status(404).send('Export not found');
      return;
    }
    const meta = JSON.parse(fs.readFileSync(exportMetaPath, 'utf-8')) as {
      fileName: string;
      outputPath: string;
    };

    if (!fs.existsSync(meta.outputPath)) {
      res.status(404).send('Rendered file not found');
      return;
    }

    res.download(meta.outputPath, meta.fileName);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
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

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`VIRALCUT AI server berjalan di http://0.0.0.0:${port}`);
  });
}

void startServer();
