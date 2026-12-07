import { auth } from '../firebase';
import type {
  AspectRatio,
  EditorConfig,
  ExportFps,
  ExportResolution,
  ScoreBreakdown,
  SubtitleSegment,
  UploadedVideoInfo,
  YouTubeVideoMeta,
} from '../types/viralcut';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan masuk akun Google terlebih dahulu.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function uploadVideoWithProgress(
  file: File,
  onProgress: (percent: number) => void,
): Promise<UploadedVideoInfo> {
  const headers = await getAuthHeaders();
  const formData = new FormData();
  formData.append('video', file);

  return new Promise<UploadedVideoInfo>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos/upload', true);
    xhr.setRequestHeader('Authorization', headers.Authorization);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data as UploadedVideoInfo);
        } else {
          reject(new Error(data.error || 'Upload video gagal.'));
        }
      } catch {
        reject(new Error(`Server mengembalikan respons tidak valid (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => reject(new Error('Koneksi jaringan terputus saat mengupload video.'));
    xhr.send(formData);
  });
}

export async function refreshVideoStreamToken(videoId: string): Promise<{
  streamUrl: string;
  thumbnailUrl: string | null;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/media-token`, {
    method: 'POST',
    headers,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat stream video.');
  }
  return data;
}

export interface AnalyzeVideoResponse {
  summary: string;
  detectedLanguage: 'id' | 'en';
  clips: Array<{
    title: string;
    startSec: number;
    endSec: number;
    durationSec: number;
    viralScore: number;
    viralTier: string;
    scoreReason: string;
    improvementTips: string;
    scoreBreakdown: ScoreBreakdown;
    hooks: string[];
    subtitles: SubtitleSegment[];
  }>;
}

export async function analyzeVideoOnServer(
  videoId: string,
  payload: {
    language: 'id' | 'en';
    targetDurations: number[];
    templateId: string;
  },
): Promise<AnalyzeVideoResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/analyze`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Analisis video AI gagal.');
  }
  return data as AnalyzeVideoResponse;
}

export async function transcribeClipOnServer(
  videoId: string,
  payload: {
    startSec: number;
    endSec: number;
    language: 'id' | 'en';
  },
): Promise<SubtitleSegment[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/transcribe`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membuat subtitle otomatis.');
  }
  return data.subtitles as SubtitleSegment[];
}

export async function generateHooksOnServer(payload: {
  clipTitle: string;
  transcriptText: string;
  templateId: string;
  language: 'id' | 'en';
}): Promise<string[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/hooks/generate', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membuat rekomendasi hook AI.');
  }
  return data.hooks as string[];
}

export async function startRenderJob(payload: {
  videoId: string;
  clipTitle: string;
  startSec: number;
  endSec: number;
  aspectRatio: AspectRatio;
  resolution: ExportResolution;
  fps: ExportFps;
  removeWatermark: boolean;
  hookText: string;
  subtitles: SubtitleSegment[];
  editorConfig: EditorConfig;
}): Promise<{ jobId: string; exportId: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/render', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memulai proses rendering MP4.');
  }
  return data;
}

export async function checkRenderJobStatus(jobId: string): Promise<{
  status: 'processing' | 'done' | 'error';
  progress: number;
  exportId?: string;
  fileName?: string;
  fileSizeBytes?: number;
  downloadUrl?: string;
  error?: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/render/${encodeURIComponent(jobId)}/status`, {
    headers,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memeriksa status render.');
  }
  return data;
}

export async function mergeClipsOnServer(payload: {
  segments: Array<{
    videoId: string;
    startSec: number;
    endSec: number;
    aspectRatio: AspectRatio;
    hookText: string;
    subtitles: SubtitleSegment[];
    editorConfig: EditorConfig;
  }>;
  resolution: '720p' | '1080p';
  removeWatermark: boolean;
}): Promise<{
  exportId: string;
  fileName: string;
  fileSizeBytes: number;
  downloadUrl: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/render/merge', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menggabungkan klip.');
  }
  return data;
}

export async function uploadWatermarkLogo(file: File): Promise<{
  logoId: string;
  logoUrl: string;
}> {
  const headers = await getAuthHeaders();
  const formData = new FormData();
  formData.append('logo', file);
  const res = await fetch('/api/logos/upload', {
    method: 'POST',
    headers,
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengupload logo watermark.');
  }
  return data;
}

export async function resolveYouTubeUrl(url: string): Promise<YouTubeVideoMeta> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/youtube/resolve', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memvalidasi link YouTube.');
  }
  return data as YouTubeVideoMeta;
}

export async function analyzeYouTubeLinkOnServer(payload: {
  url: string;
  language: 'id' | 'en';
  targetDurations: number[];
  templateId: string;
}): Promise<AnalyzeVideoResponse & { estimatedDurationSec: number; youtubeMeta: YouTubeVideoMeta }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/youtube/analyze', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menganalisis link YouTube dengan AI.');
  }
  return data as AnalyzeVideoResponse & { estimatedDurationSec: number; youtubeMeta: YouTubeVideoMeta };
}
