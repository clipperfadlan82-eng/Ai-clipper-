import React from 'react';
import { BarChart3, Captions, Sliders, Sparkles } from 'lucide-react';
import type { VideoClip } from '../types/viralcut';
import { formatDuration } from '../utils/srtExport';

interface RecommendationsViewProps {
  clips: VideoClip[];
  activeClipId: string | null;
  onSelectClip: (clipId: string) => void;
  onOpenScore: (clipId: string) => void;
  onOpenSubtitle: (clipId: string) => void;
  onOpenEditor: (clipId: string) => void;
  onGoUpload: () => void;
}

export const RecommendationsView: React.FC<RecommendationsViewProps> = ({
  clips,
  activeClipId,
  onSelectClip,
  onOpenScore,
  onOpenSubtitle,
  onOpenEditor,
  onGoUpload,
}) => {
  if (clips.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-8 text-center">
        <Sparkles className="mx-auto h-10 w-10 text-sky-400" />
        <h2 className="mt-4 font-display text-xl font-semibold text-white">
          Belum Ada Rekomendasi Klip
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Upload dan analisis video panjang Anda untuk melihat daftar klip pendek berpotensi viral.
        </p>
        <button
          type="button"
          onClick={onGoUpload}
          className="mt-5 min-h-[44px] rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
        >
          Upload Video Sekarang
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white">
          Rekomendasi Klip AI
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Diurutkan dari potensi viral tertinggi. Pilih klip untuk melihat rincian skor, mengedit subtitle, atau mengekspor MP4.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {clips.map((clip, idx) => {
          const isActive = clip.id === activeClipId;
          const scoreColor =
            clip.viralScore >= 90
              ? 'text-sky-300'
              : clip.viralScore >= 80
                ? 'text-violet-300'
                : 'text-slate-200';

          return (
            <div
              key={clip.id}
              onClick={() => onSelectClip(clip.id)}
              className={`cursor-pointer rounded-2xl border p-5 transition-colors ${
                isActive
                  ? 'border-violet-500/70 bg-[#141322]'
                  : 'border-white/10 bg-[#0F1017] hover:border-white/25'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono-tabular text-xs text-slate-400">
                    <span>Klip {idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{Math.round(clip.durationSec)} detik</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {formatDuration(clip.startSec)}–{formatDuration(clip.endSec)}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-lg font-semibold text-white">
                    {clip.title}
                  </h2>
                </div>

                <div className="shrink-0 text-right">
                  <div className={`font-mono-tabular text-2xl font-bold ${scoreColor}`}>
                    {clip.viralScore}
                    <span className="text-xs font-normal text-slate-400">/100</span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-400">{clip.viralTier}</p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                {clip.scoreReason}
              </p>

              <div className="mt-3 border-t border-white/10 pt-3 text-xs text-violet-300">
                Hook: “{clip.selectedHook || clip.hooks[0]}”
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenScore(clip.id);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-sky-400" />
                  Skor Viral
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSubtitle(clip.id);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  <Captions className="h-3.5 w-3.5 text-violet-400" />
                  Subtitle ({clip.subtitles.length})
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenEditor(clip.id);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  Buka Editor
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
