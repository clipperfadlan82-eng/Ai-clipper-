import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Music,
  Scissors,
  Sliders,
  Sparkles,
  Type as TypeIcon,
  Upload,
  Wand2,
  X,
  Youtube,
} from 'lucide-react';
import { uploadWatermarkLogo } from '../services/apiClient';
import type {
  AspectRatio,
  EditorConfig,
  ExportFps,
  ExportResolution,
  VideoClip,
} from '../types/viralcut';
import { formatBytes, formatDuration } from '../utils/srtExport';
import { buildYouTubeCreditText, isSafeYouTubeUrl } from '../utils/youtube';
import { VideoPreviewCanvas } from './VideoPreviewCanvas';

interface VideoEditorViewProps {
  activeClip: VideoClip | null;
  maxDurationSec: number;
  streamUrl: string | null;
  sourceYoutubeUrl?: string;
  youtubeChannel?: string;
  premiumEnabled: boolean;
  defaultResolution: ExportResolution;
  defaultFps: ExportFps;
  onUpdateClip: (patch: Partial<VideoClip>) => void;
  onUpdateYouTubeLink?: (url: string) => Promise<void>;
  onGoUpload?: () => void;
  onGenerateHooks: () => Promise<void>;
  onExportMp4: (params: {
    resolution: ExportResolution;
    fps: ExportFps;
    removeWatermark: boolean;
  }) => Promise<{ downloadUrl: string; fileName: string; fileSizeBytes: number }>;
  renderProgress: number;
  isRendering: boolean;
}

type EditorSubTab = 'frame' | 'color' | 'audio' | 'hook' | 'export';

export const VideoEditorView: React.FC<VideoEditorViewProps> = ({
  activeClip,
  maxDurationSec,
  streamUrl,
  sourceYoutubeUrl,
  youtubeChannel,
  premiumEnabled,
  defaultResolution,
  defaultFps,
  onUpdateClip,
  onUpdateYouTubeLink,
  onGoUpload,
  onGenerateHooks,
  onExportMp4,
  renderProgress,
  isRendering,
}) => {
  const [subTab, setSubTab] = useState<EditorSubTab>('frame');
  const [isGeneratingHooks, setIsGeneratingHooks] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isEditingYtLink, setIsEditingYtLink] = useState(false);
  const [ytDraftInput, setYtDraftInput] = useState(sourceYoutubeUrl || '');
  const [isSavingYtLink, setIsSavingYtLink] = useState(false);
  const [ytLinkError, setYtLinkError] = useState<string | null>(null);
  const [copiedCredit, setCopiedCredit] = useState(false);
  const [resolution, setResolution] = useState<ExportResolution>(defaultResolution);
  const [fps, setFps] = useState<ExportFps>(defaultFps);
  const [removeWatermark, setRemoveWatermark] = useState<boolean>(premiumEnabled);
  const [exportResult, setExportResult] = useState<{
    downloadUrl: string;
    fileName: string;
    fileSizeBytes: number;
  } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setYtDraftInput(sourceYoutubeUrl || '');
  }, [sourceYoutubeUrl]);

  if (!activeClip) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-8 text-center">
        <Sliders className="mx-auto h-10 w-10 text-violet-400" />
        <h2 className="mt-4 font-display text-xl font-semibold text-white">
          Belum Ada Klip di Editor
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Upload video dan pilih salah satu klip rekomendasi untuk mulai mengedit dan mengekspor MP4.
        </p>
      </div>
    );
  }

  const cfg = activeClip.editorConfig;
  const updateCfg = (patch: Partial<EditorConfig>) => {
    onUpdateClip({
      editorConfig: { ...cfg, ...patch },
    });
  };

  const handleGenHooks = async () => {
    setIsGeneratingHooks(true);
    try {
      await onGenerateHooks();
    } finally {
      setIsGeneratingHooks(false);
    }
  };

  const handleExport = async () => {
    setExportError(null);
    setExportResult(null);
    try {
      const res = await onExportMp4({
        resolution,
        fps,
        removeWatermark: premiumEnabled && removeWatermark,
      });
      setExportResult(res);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Ekspor gagal.');
    }
  };

  const tabItems: Array<{ id: EditorSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'frame', label: 'Potong & Rasio', icon: <Scissors className="h-3.5 w-3.5" /> },
    { id: 'color', label: 'Warna & Filter', icon: <Wand2 className="h-3.5 w-3.5" /> },
    { id: 'audio', label: 'Audio & Musik', icon: <Music className="h-3.5 w-3.5" /> },
    { id: 'hook', label: 'Hook & Teks', icon: <TypeIcon className="h-3.5 w-3.5" /> },
    { id: 'export', label: 'Ekspor MP4', icon: <Download className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            AI Video Editor
          </h1>
          <p className="mt-1 text-sm text-slate-400 truncate max-w-xl">
            {activeClip.title} · {formatDuration(activeClip.startSec)} – {formatDuration(activeClip.endSec)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSubTab('export')}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-5 text-xs font-semibold text-white"
        >
          <Download className="h-4 w-4" />
          Ekspor MP4
        </button>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Youtube className="h-4 w-4 shrink-0 text-rose-400" />
            {isSafeYouTubeUrl(sourceYoutubeUrl) ? (
              <div className="min-w-0">
                <a
                  href={sourceYoutubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:underline"
                >
                  <span className="truncate">{sourceYoutubeUrl}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
                {youtubeChannel && (
                  <p className="text-[11px] text-slate-400">Channel Asli: {youtubeChannel}</p>
                )}
              </div>
            ) : (
              <span className="text-xs text-slate-400">
                Belum ada link asli video YouTube pada proyek ini.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSafeYouTubeUrl(sourceYoutubeUrl) && (
              <button
                type="button"
                onClick={() => {
                  const credit = buildYouTubeCreditText({
                    sourceYoutubeUrl,
                    youtubeChannel,
                    title: activeClip.title,
                  });
                  void navigator.clipboard?.writeText(credit);
                  setCopiedCredit(true);
                  setTimeout(() => setCopiedCredit(false), 2200);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedCredit ? 'Kredit Disalin' : 'Salin Kredit YouTube'}
              </button>
            )}
            {onUpdateYouTubeLink && (
              <button
                type="button"
                onClick={() => {
                  setYtLinkError(null);
                  setIsEditingYtLink((v) => !v);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-600/15 px-3 text-xs font-semibold text-violet-200 hover:bg-violet-600/25"
              >
                <Link2 className="h-3.5 w-3.5" />
                {isEditingYtLink ? 'Tutup' : isSafeYouTubeUrl(sourceYoutubeUrl) ? 'Ubah Link YouTube' : 'Tambah Link YouTube'}
              </button>
            )}
          </div>
        </div>

        {isEditingYtLink && onUpdateYouTubeLink && (
          <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={ytDraftInput}
                onChange={(e) => setYtDraftInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                className="min-h-[40px] flex-1 rounded-xl border border-white/10 bg-[#07070B] px-3 text-xs text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={isSavingYtLink}
                onClick={async () => {
                  setYtLinkError(null);
                  setIsSavingYtLink(true);
                  try {
                    await onUpdateYouTubeLink(ytDraftInput.trim());
                    setIsEditingYtLink(false);
                  } catch (err) {
                    setYtLinkError(err instanceof Error ? err.message : 'Link YouTube tidak valid.');
                  } finally {
                    setIsSavingYtLink(false);
                  }
                }}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
              >
                {isSavingYtLink ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Simpan Link
              </button>
            </div>
            {ytLinkError && <p className="text-xs text-rose-300">{ytLinkError}</p>}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-5 lg:col-span-5">
          <VideoPreviewCanvas
            streamUrl={streamUrl}
            sourceYoutubeUrl={sourceYoutubeUrl}
            startSec={activeClip.startSec}
            endSec={activeClip.endSec}
            aspectRatio={activeClip.aspectRatio}
            editorConfig={cfg}
            hookText={activeClip.selectedHook}
            subtitles={activeClip.subtitles}
            removeWatermark={premiumEnabled && removeWatermark}
          />
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-5 lg:col-span-7 space-y-5">
          <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
            {tabItems.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  subTab === t.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          {subTab === 'frame' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Judul Klip
                </label>
                <input
                  type="text"
                  value={activeClip.title}
                  onChange={(e) => onUpdateClip({ title: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Mulai Klip ({activeClip.startSec.toFixed(1)}s)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, activeClip.endSec - 1)}
                    step={0.5}
                    value={activeClip.startSec}
                    onChange={(e) => {
                      const nextStart = Number(e.target.value);
                      onUpdateClip({
                        startSec: nextStart,
                        durationSec: Number((activeClip.endSec - nextStart).toFixed(2)),
                      });
                    }}
                    className="w-full accent-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Akhir Klip ({activeClip.endSec.toFixed(1)}s)
                  </label>
                  <input
                    type="range"
                    min={activeClip.startSec + 1}
                    max={Math.max(activeClip.endSec, maxDurationSec || 120)}
                    step={0.5}
                    value={activeClip.endSec}
                    onChange={(e) => {
                      const nextEnd = Number(e.target.value);
                      onUpdateClip({
                        endSec: nextEnd,
                        durationSec: Number((nextEnd - activeClip.startSec).toFixed(2)),
                      });
                    }}
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Rasio Video
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['9:16', '16:9', '1:1'] as AspectRatio[]).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => onUpdateClip({ aspectRatio: ratio })}
                      className={`min-h-[42px] rounded-xl border font-mono-tabular text-xs font-semibold ${
                        activeClip.aspectRatio === ratio
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300'
                      }`}
                    >
                      {ratio === '9:16'
                        ? '9:16 TikTok/Reels'
                        : ratio === '16:9'
                          ? '16:9 YouTube'
                          : '1:1 Feed'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Zoom ({cfg.zoom.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    min={1.0}
                    max={1.8}
                    step={0.02}
                    value={cfg.zoom}
                    onChange={(e) => updateCfg({ zoom: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Posisi Crop X ({Math.round(cfg.cropX * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={cfg.cropX}
                    onChange={(e) => updateCfg({ cropX: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Posisi Crop Y ({Math.round(cfg.cropY * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={cfg.cropY}
                    onChange={(e) => updateCfg({ cropY: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-[#07070B] p-3.5 text-xs">
                <div>
                  <span className="font-semibold text-white">Auto Reframing Pembicara</span>
                  <p className="mt-0.5 text-slate-400">
                    Mengikuti posisi wajah pembicara secara halus saat dipotong ke format vertikal.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.autoReframe}
                  onChange={(e) => updateCfg({ autoReframe: e.target.checked })}
                  className="h-4 w-4 accent-violet-500"
                />
              </label>
            </div>
          )}

          {subTab === 'color' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Filter Video
                </label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {(['normal', 'cinematic', 'vibrant', 'warm', 'neon', 'bw'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateCfg({ filterPreset: preset })}
                      className={`min-h-[40px] rounded-xl border px-2 text-xs font-semibold capitalize ${
                        cfg.filterPreset === preset
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300'
                      }`}
                    >
                      {preset === 'bw' ? 'B&W' : preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Brightness ({cfg.brightness >= 0 ? '+' : ''}
                    {cfg.brightness.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={-0.35}
                    max={0.35}
                    step={0.02}
                    value={cfg.brightness}
                    onChange={(e) => updateCfg({ brightness: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Contrast ({cfg.contrast.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.02}
                    value={cfg.contrast}
                    onChange={(e) => updateCfg({ contrast: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Saturation ({cfg.saturation.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    min={0.0}
                    max={2.0}
                    step={0.05}
                    value={cfg.saturation}
                    onChange={(e) => updateCfg({ saturation: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Efek Transisi Awal & Akhir
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => updateCfg({ transition: 'none' })}
                    className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                      cfg.transition === 'none'
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    Tanpa Transisi
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCfg({ transition: 'fade' })}
                    className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                      cfg.transition === 'fade'
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    Fade In & Out
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCfg({ transition: 'zoom_in' })}
                    className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                      cfg.transition === 'zoom_in'
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    Zoom In Dinamis
                  </button>
                </div>
              </div>
            </div>
          )}

          {subTab === 'audio' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Volume Suara Utama ({Math.round(cfg.volume * 100)}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={cfg.volume}
                  onChange={(e) => updateCfg({ volume: Number(e.target.value) })}
                  className="w-full accent-violet-500"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-[#07070B] p-3.5 text-xs">
                <div>
                  <span className="font-semibold text-white">Hilangkan Noise Audio</span>
                  <p className="mt-0.5 text-slate-400">
                    Menyaring desis latar dan frekuensi rendah dengan filter FFmpeg.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.denoiseAudio}
                  onChange={(e) => updateCfg({ denoiseAudio: e.target.checked })}
                  className="h-4 w-4 accent-sky-400"
                />
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Musik Latar (Bebas Hak Cipta)
                </label>
                <select
                  value={cfg.bgMusicPreset}
                  onChange={(e) =>
                    updateCfg({ bgMusicPreset: e.target.value as EditorConfig['bgMusicPreset'] })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white"
                >
                  <option value="none">Tanpa Musik Latar</option>
                  <option value="lofi_chill">Lo-Fi Chill</option>
                  <option value="upbeat_viral">Upbeat Viral</option>
                  <option value="cinematic_rise">Cinematic Rise</option>
                  <option value="podcast_warm">Podcast Warm</option>
                </select>
              </div>

              {cfg.bgMusicPreset !== 'none' && (
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Volume Musik Latar ({Math.round(cfg.bgMusicVolume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.05}
                    max={0.8}
                    step={0.02}
                    value={cfg.bgMusicVolume}
                    onChange={(e) => updateCfg({ bgMusicVolume: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </div>
              )}
            </div>
          )}

          {subTab === 'hook' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">
                    AI Hook Generator (3 Detik Pertama)
                  </label>
                  <button
                    type="button"
                    disabled={isGeneratingHooks}
                    onClick={() => void handleGenHooks()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                  >
                    {isGeneratingHooks ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Buat Hook Baru AI
                  </button>
                </div>

                <input
                  type="text"
                  value={activeClip.selectedHook}
                  onChange={(e) => onUpdateClip({ selectedHook: e.target.value })}
                  placeholder="Ketik atau pilih hook pembuka (kosongkan jika tidak ingin ditampilkan)"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white"
                />

                <div className="flex flex-wrap gap-2 pt-1">
                  {activeClip.hooks.map((h, i) => (
                    <button
                      key={`${i}-${h}`}
                      type="button"
                      onClick={() => onUpdateClip({ selectedHook: h })}
                      className={`rounded-lg border px-3 py-1.5 text-left text-xs transition-colors ${
                        activeClip.selectedHook === h
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Teks & Emoji Overlay
                </label>
                <input
                  type="text"
                  value={cfg.overlayText}
                  onChange={(e) => updateCfg({ overlayText: e.target.value })}
                  placeholder="Contoh: Wajib nonton sampai habis! 🔥"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Watermark Teks Kustom
                </label>
                <input
                  type="text"
                  value={cfg.watermarkText}
                  onChange={(e) => updateCfg({ watermarkText: e.target.value })}
                  placeholder="Contoh: @username_anda"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">
                  Logo Gambar / Brand Watermark (PNG/JPG)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10">
                    {isUploadingLogo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    {cfg.watermarkLogoUrl ? 'Ganti Gambar Logo' : 'Upload Logo PNG/JPG'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setIsUploadingLogo(true);
                        void uploadWatermarkLogo(file)
                          .then((res) => {
                            updateCfg({
                              watermarkLogoId: res.logoId,
                              watermarkLogoUrl: res.logoUrl,
                            });
                          })
                          .finally(() => setIsUploadingLogo(false));
                      }}
                    />
                  </label>

                  {cfg.watermarkLogoUrl && (
                    <button
                      type="button"
                      onClick={() => updateCfg({ watermarkLogoId: undefined, watermarkLogoUrl: undefined })}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                    >
                      <X className="h-3.5 w-3.5" />
                      Hapus Logo
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {subTab === 'export' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2">
                    Resolusi Ekspor MP4
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['720p', '1080p', '4k'] as ExportResolution[]).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setResolution(res)}
                        className={`min-h-[42px] rounded-xl border font-mono-tabular text-xs font-semibold uppercase ${
                          resolution === res
                            ? 'border-sky-400 bg-sky-500/20 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300'
                        }`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2">
                    Frame Rate
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {([30, 60] as ExportFps[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFps(f)}
                        className={`min-h-[42px] rounded-xl border font-mono-tabular text-xs font-semibold ${
                          fps === f
                            ? 'border-violet-500 bg-violet-600/25 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300'
                        }`}
                      >
                        {f} FPS
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-[#07070B] p-3.5 text-xs">
                <div>
                  <span className="font-semibold text-white">
                    Tanpa Watermark VIRALCUT AI (Paket Premium)
                  </span>
                  <p className="mt-0.5 text-slate-400">
                    {premiumEnabled
                      ? 'Paket Premium aktif — ekspor MP4 bersih tanpa watermark.'
                      : 'Aktifkan Mode Paket Premium di Pengaturan untuk menghapus watermark.'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!premiumEnabled}
                  checked={premiumEnabled && removeWatermark}
                  onChange={(e) => setRemoveWatermark(e.target.checked)}
                  className="h-4 w-4 accent-sky-400 disabled:opacity-40"
                />
              </label>

              {exportError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
                  {exportError}
                </div>
              )}

              {isRendering && (
                <div className="space-y-2 rounded-xl border border-violet-500/30 bg-[#121020] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>Merender Video MP4 dengan FFmpeg...</span>
                    <span className="font-mono-tabular text-sky-300">{renderProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-150"
                      style={{ width: `${renderProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {!streamUrl && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
                  <p className="flex-1">
                    Proyek ini belum memiliki file MP4/MOV di server (dianalisis langsung dari link YouTube atau sesi server baru dimulai). Upload file video sumber di menu <strong>Upload Video</strong> untuk mengaktifkan rendering MP4 dengan FFmpeg.
                  </p>
                  {onGoUpload && (
                    <button
                      type="button"
                      onClick={onGoUpload}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      Ke Menu Upload Video
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={isRendering || !streamUrl}
                onClick={() => void handleExport()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-5 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 hover:opacity-95 disabled:opacity-40"
              >
                {isRendering ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sedang Memproses Video...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Render & Simpan MP4 ({resolution.toUpperCase()} · {fps} FPS)
                  </>
                )}
              </button>

              {exportResult && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4">
                  <div className="flex items-center gap-2.5 text-xs text-emerald-200">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                    <div>
                      <p className="font-semibold text-white">{exportResult.fileName}</p>
                      <p className="font-mono-tabular text-emerald-300">
                        Siap diunduh ke perangkat · {formatBytes(exportResult.fileSizeBytes)}
                      </p>
                    </div>
                  </div>
                  <a
                    href={exportResult.downloadUrl}
                    download={exportResult.fileName}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <Download className="h-4 w-4" />
                    Unduh Video MP4
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
