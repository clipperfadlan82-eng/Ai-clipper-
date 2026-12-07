import React from 'react';
import { ExternalLink, FolderOpen, History, Loader2, Trash2 } from 'lucide-react';
import type { VideoProject } from '../types/viralcut';
import { formatBytes, formatDuration } from '../utils/srtExport';
import { isSafeYouTubeUrl } from '../utils/youtube';

interface HistoryViewProps {
  projects: VideoProject[];
  isLoading: boolean;
  activeProjectId: string | null;
  onOpenProject: (project: VideoProject) => void;
  onDeleteProject: (projectId: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  projects,
  isLoading,
  activeProjectId,
  onOpenProject,
  onDeleteProject,
}) => {
  if (isLoading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-white/10 bg-[#0F1017]">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
          Memuat riwayat proyek dari database...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white">
          Riwayat Proyek
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Seluruh proyek, klip rekomendasi AI, subtitle, dan pengaturan editor tersimpan aman di akun Anda.
        </p>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-8 text-center">
          <History className="mx-auto h-10 w-10 text-violet-400" />
          <h2 className="mt-4 font-display text-lg font-semibold text-white">
            Belum Ada Proyek Tersimpan
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Upload dan analisis video pertama Anda untuk menyimpannya secara otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {projects.map((p) => {
            const isCurrent = p.id === activeProjectId;
            return (
              <div
                key={p.id}
                className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                  isCurrent
                    ? 'border-violet-500/60 bg-[#141322]'
                    : 'border-white/10 bg-[#0F1017]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-slate-400">
                    <span className="text-sky-300 font-semibold">
                      Skor Tertinggi: {p.topViralScore}/100
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{p.clipsCount} Klip</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(p.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(p.fileSizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{p.status}</span>
                  </div>
                  <h2 className="mt-1 truncate font-display text-base font-semibold text-white">
                    {p.title}
                  </h2>
                  {isSafeYouTubeUrl(p.sourceYoutubeUrl) && (
                    <a
                      href={p.sourceYoutubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-sky-200 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        Link Asli YouTube{p.youtubeChannel ? ` · ${p.youtubeChannel}` : ''}
                      </span>
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenProject(p)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Buka Proyek
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(p.id)}
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                    aria-label="Hapus proyek"
                  >
                    <Trash2 className="h-4 w-4" />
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
