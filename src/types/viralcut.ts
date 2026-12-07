export type DashboardTab =
  | 'upload'
  | 'autoclipper'
  | 'recommendations'
  | 'viralscore'
  | 'subtitle'
  | 'editor'
  | 'templates'
  | 'history'
  | 'settings';

export type AspectRatio = '9:16' | '16:9' | '1:1';
export type ExportResolution = '720p' | '1080p' | '4k';
export type ExportFps = 30 | 60;

export interface SubtitleSegment {
  startSec: number;
  endSec: number;
  text: string;
  highlightWord?: string;
}

export interface SubtitleStyle {
  preset: 'tiktok_bold' | 'reels_clean' | 'karaoke_neon' | 'minimal_box';
  fontFamily: 'DejaVu Sans' | 'DejaVu Serif' | 'JetBrains Mono';
  fontSize: number;
  primaryColor: string;
  highlightColor: string;
  position: 'bottom' | 'middle' | 'top';
  animated: boolean;
}

export interface EditorConfig {
  brightness: number;
  contrast: number;
  saturation: number;
  filterPreset: 'normal' | 'cinematic' | 'vibrant' | 'bw' | 'warm' | 'neon';
  zoom: number;
  cropX: number;
  cropY: number;
  autoReframe: boolean;
  volume: number;
  denoiseAudio: boolean;
  bgMusicPreset: 'none' | 'lofi_chill' | 'upbeat_viral' | 'cinematic_rise' | 'podcast_warm';
  bgMusicVolume: number;
  transition: 'none' | 'fade' | 'zoom_in';
  overlayText: string;
  watermarkText: string;
  watermarkLogoId?: string;
  watermarkLogoUrl?: string;
  burnSubtitles: boolean;
  subtitleStyle: SubtitleStyle;
}

export interface ScoreBreakdown {
  hook3s: number;
  contentAppeal: number;
  retention: number;
  clarity: number;
  emotionCuriosity: number;
  engagement: number;
  durationFit: number;
  audioVisualQuality: number;
}

export interface VideoClip {
  id: string;
  projectId: string;
  ownerId: string;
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
  selectedHook: string;
  aspectRatio: AspectRatio;
  templateId: string;
  editorConfig: EditorConfig;
  subtitles: SubtitleSegment[];
}

export interface VideoProject {
  id: string;
  ownerId: string;
  title: string;
  sourceVideoId: string;
  fileName: string;
  durationSec: number;
  width: number;
  height: number;
  fileSizeBytes: number;
  language: 'id' | 'en';
  status: 'uploaded' | 'analyzed' | 'exported';
  clipsCount: number;
  topViralScore: number;
  templateId: string;
  sourceYoutubeUrl?: string;
  youtubeChannel?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExportRecord {
  id: string;
  projectId: string;
  clipId: string;
  ownerId: string;
  resolution: ExportResolution;
  fps: ExportFps;
  fileName: string;
  fileSizeBytes: number;
  downloadPath: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: 'id' | 'en';
  defaultResolution: ExportResolution;
  defaultFps: ExportFps;
  defaultClipDuration: number;
  premiumEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface YouTubeVideoMeta {
  youtubeVideoId: string;
  canonicalUrl: string;
  shortUrl: string;
  embedUrl: string;
  title: string;
  authorName: string;
  authorUrl?: string;
  thumbnailUrl: string;
}

export interface UploadedVideoInfo {
  videoId: string;
  originalName: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  codecName: string;
  fileSizeBytes: number;
  streamUrl: string;
  thumbnailUrl: string | null;
  sourceYoutubeUrl?: string;
  youtubeChannel?: string;
}
