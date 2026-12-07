import React, { useState } from 'react';
import { CheckSquare, ExternalLink, Layers, Loader2, Scissors, Sparkles, Square } from 'lucide-react';
import type { UploadedVideoInfo, VideoClip } from '../types/viralcut';
import { formatDuration } from '../utils/srtExport';
import { isSafeYouTubeUrl } from '../utils/youtube';

interface AutoClipperViewProps {
  uploadedVideo: UploadedVideoInfo | null;
  sourceYoutubeUrl?: string;
  clips: VideoClip[];
  isAnalyzing: boolean;
  analysisSummary: string;
  selectedDurations: number[];
  customDuration: string;
  onToggleDuration: (sec: number) => void;
  onChangeCustomDuration: (val: string) => void;
  onReanalyze: () => void;
  onSelectClip: (clipId: string) => void;
  onOpenEditor: (clipId: string) => void;
  onMergeSelected: (clipIds: string[]) => Promise<void>;
  onGoUpload: () => void;
}

const PRESET_DURATIONS = [15, 30, 45, 60, 90];

export const AutoClipperView: React.FC<AutoClipperViewProps> = ({
  uploadedVideo,
  sourceYoutubeUrl,
  clips,
  isAnalyzing,
  analysisSummary,
  selectedDurations,
  customDuration,
  onToggleDuration,
  onChangeCustomDuration,
  onReanalyze,
  onSelectClip,
  onOpenEditor,
  onMergeSelected,
  onGoUpload,
}) => {
  const [selectedForMerge, setSelectedForMerge] = useState<string[]>([]);
  const [isMerging, setIsMerging] = useState(false);

  const toggleMergeId = (id: string) => {
    setSelectedForMerge((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 6 ? [...prev, id] : prev,
    );
  };

  const handleMerge = async () => {
    if (selectedForMerge.length < 2) return;
    setIsMerging(true);
    try {
      await onMergeSelected(selectedForMerge);
    } finally {
      setIsMerging(false);
    }
  };

  if (!uploadedVideo && clips.length === 0 && !isAnalyzing) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-8 text-center">
        <Scissors className="mx-auto h-10 w-10 text-violet-400" />
        <h2 className="mt-4 font-display text-xl font-semibold text-white">
          Belum Ada Video yang Dianalisis
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Upload video panjang terlebih dahulu agar AI Auto Clipper dapat mendeteksi momen terbaik dan memotongnya secara otomatis.
        </p>
        <button
          type="button"
          onClick={onGoUpload}
          className="mt-5 min-h-[44px] rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
        >
          Ke Halaman Upload Video
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            AI Auto Clipper
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Deteksi otomatis momen paling menarik, perubahan topik, kalimat penting, dan ekspresi visual.
          </p>
          {isSafeYouTubeUrl(sourceYoutubeUrl) && (
            <a
              href={sourceYoutubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Sumber Video Asli YouTube
            </a>
          )}
        </div>

        {uploadedVideo && (
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onReanalyze}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menganalisis...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Analisis Ulang Klip
              </>
            )}
          </button>
        )}
      </div>

      {isAnalyzing && (
        <div className="rounded-2xl border border-violet-500/30 bg-[#121020] p-6">
          <div className="flex items-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                AI Sedang Memproses & Menganalisis Video...
              </h2>
              <p className="text-xs text-slate-400">
                Mengekstrak trek audio, memindai frame visual, menilai potensi viral, dan menyinkronkan subtitle.
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 text-xs text-slate-300 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              1. Ekstraksi Audio & Keyframes
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              2. Deteksi Topik & Kalimat Penting
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              3. Penilaian Viral Score & Hook
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              4. Sinkronisasi Subtitle Otomatis
            </div>
          </div>
        </div>
      )}

      {uploadedVideo && (
        <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-300">Durasi Target:</span>
              {PRESET_DURATIONS.map((sec) => {
                const active = selectedDurations.includes(sec);
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onToggleDuration(sec)}
                    className={`min-h-[36px] rounded-lg border px-3 font-mono-tabular text-xs font-semibold ${
                      active
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {sec}d
                  </button>
                );
              })}
              <input
                type="number"
                min={10}
                max={180}
                placeholder="Kustom (d)"
                value={customDuration}
                onChange={(e) => onChangeCustomDuration(e.target.value)}
                className="min-h-[36px] w-28 rounded-lg border border-white/10 bg-[#07070B] px-2.5 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            {uploadedVideo && selectedForMerge.length >= 2 && (
              <button
                type="button"
                disabled={isMerging}
                onClick={() => void handleMerge()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {isMerging ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Layers className="h-3.5 w-3.5" />
                )}
                Gabungkan {selectedForMerge.length} Klip Jadi MP4
              </button>
            )}
          </div>

          {analysisSummary && (
            <p className="mt-4 border-t border-white/10 pt-3 text-sm leading-relaxed text-slate-300">
              {analysisSummary}
            </p>
          )}
        </div>
      )}

      {!uploadedVideo && analysisSummary && (
        <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-5">
          <p className="text-sm leading-relaxed text-slate-300">{analysisSummary}</p>
        </div>
      )}

      {clips.length > 0 && (
        <div className="space-y-3">
          {clips.map((clip, idx) => {
            const checked = selectedForMerge.includes(clip.id);
            return (
              <div
                key={clip.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#0F1017] p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleMergeId(clip.id)}
                    className="mt-0.5 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:text-sky-400"
                    title="Pilih untuk digabungkan"
                  >
                    {checked ? (
                      <CheckSquare className="h-5 w-5 text-sky-400" />
                    ) : (
                      <Square className="h-5 w-5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                      <span className="font-semibold text-violet-300">Klip {idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {formatDuration(clip.startSec)} – {formatDuration(clip.endSec)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{Math.round(clip.durationSec)} detik</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-sky-300 font-semibold">
                        {clip.viralScore}/100 ({clip.viralTier})
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-semibold text-white">
                      {clip.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                      Hook: “{clip.selectedHook || clip.hooks[0]}”
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectClip(clip.id)}
                    className="min-h-[40px] rounded-xl border border-white/10 bg-white/5 px-3.5 text-xs font-medium text-slate-200 hover:bg-white/10"
                  >
                    Lihat Skor
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenEditor(clip.id)}
                    className="min-h-[40px] rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    Edit & Ekspor
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
