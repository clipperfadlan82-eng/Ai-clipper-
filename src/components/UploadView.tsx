import React, { useRef, useState } from 'react';
import { ExternalLink, Film, Link2, Loader2, Sparkles, Trash2, UploadCloud, Youtube } from 'lucide-react';
import { EDITING_TEMPLATES } from '../data/templates';
import type { UploadedVideoInfo, YouTubeVideoMeta } from '../types/viralcut';
import { formatBytes, formatDuration } from '../utils/srtExport';
import { isSafeYouTubeUrl } from '../utils/youtube';

interface UploadViewProps {
  uploadedVideo: UploadedVideoInfo | null;
  uploadProgress: number;
  isUploading: boolean;
  isAnalyzing: boolean;
  youtubeUrlInput: string;
  youtubeMeta: YouTubeVideoMeta | null;
  isResolvingYouTube: boolean;
  language: 'id' | 'en';
  selectedDurations: number[];
  customDuration: string;
  selectedTemplateId: string;
  errorMsg: string | null;
  onSelectFile: (file: File) => void;
  onChangeYouTubeUrlInput: (val: string) => void;
  onResolveYouTube: () => void;
  onAnalyzeYouTube: () => void;
  onClearYouTube: () => void;
  onChangeLanguage: (lang: 'id' | 'en') => void;
  onToggleDuration: (sec: number) => void;
  onChangeCustomDuration: (val: string) => void;
  onChangeTemplate: (id: string) => void;
  onStartAnalyze: () => void;
}

const PRESET_DURATIONS = [15, 30, 45, 60, 90];

export const UploadView: React.FC<UploadViewProps> = ({
  uploadedVideo,
  uploadProgress,
  isUploading,
  isAnalyzing,
  youtubeUrlInput,
  youtubeMeta,
  isResolvingYouTube,
  language,
  selectedDurations,
  customDuration,
  selectedTemplateId,
  errorMsg,
  onSelectFile,
  onChangeYouTubeUrlInput,
  onResolveYouTube,
  onAnalyzeYouTube,
  onClearYouTube,
  onChangeLanguage,
  onToggleDuration,
  onChangeCustomDuration,
  onChangeTemplate,
  onStartAnalyze,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onSelectFile(files[0]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-bold tracking-tight text-white md:text-3xl">
          Upload Video Panjang
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-400">
          Pilih video dari komputer atau galeri perangkat Anda (MP4, MOV, MKV, WebM, AVI). AI akan mendeteksi momen terbaik, menghitung Viral Score, membuat hook, dan menyusun subtitle otomatis.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                  <Youtube className="h-4 w-4 text-rose-400" />
                  Link Asli Video YouTube
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Tempel URL YouTube asli untuk mengambil metadata channel, menyimpan link sumber ke proyek, dan menganalisis klip langsung dengan AI.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={youtubeUrlInput}
                onChange={(e) => onChangeYouTubeUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onResolveYouTube();
                  }
                }}
                placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={isResolvingYouTube || isAnalyzing || !youtubeUrlInput.trim()}
                onClick={onResolveYouTube}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40"
              >
                {isResolvingYouTube ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memeriksa...
                  </>
                ) : (
                  <>
                    <Link2 className="h-4 w-4" />
                    Tautkan Link
                  </>
                )}
              </button>
            </div>

            {youtubeMeta && (
              <div className="rounded-xl border border-white/10 bg-[#07070B] p-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <img
                    src={youtubeMeta.thumbnailUrl}
                    alt={youtubeMeta.title}
                    referrerPolicy="no-referrer"
                    className="h-20 w-36 shrink-0 rounded-lg object-cover border border-white/10"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-display text-sm font-semibold text-white">
                      {youtubeMeta.title}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      Channel: {youtubeMeta.authorName}
                    </p>
                    {isSafeYouTubeUrl(youtubeMeta.canonicalUrl) && (
                      <a
                        href={youtubeMeta.canonicalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Buka Video Asli di YouTube
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onClearYouTube}
                    className="inline-flex min-h-[36px] min-w-[36px] self-start items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 hover:text-rose-400"
                    aria-label="Hapus tautan YouTube"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isUploading || isAnalyzing}
                    onClick={onAnalyzeYouTube}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Menganalisis...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Analisis AI Langsung dari Link
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-500">
                  Link asli YouTube akan otomatis tersimpan di proyek ini. Untuk merender &amp; mengekspor file MP4 dengan FFmpeg, upload juga file video MP4/MOV Anda pada area dropzone di bawah.
                </p>
              </div>
            )}
          </div>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center transition-colors ${
              isDragging
                ? 'border-sky-400 bg-sky-500/10'
                : 'border-white/15 bg-[#0F1017] hover:border-violet-400/50'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept="video/*,.mp4,.mov,.mkv,.webm,.avi,.m4v"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
              <UploadCloud className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-lg font-semibold text-white">
              {uploadedVideo ? 'Ganti Video Sumber' : 'Pilih atau Seret Video ke Sini'}
            </h2>
            <p className="mt-1.5 text-xs text-slate-400">
              Mendukung video berdurasi panjang hingga 1.5 GB · Format MP4, MOV, MKV, WebM
            </p>
            <button
              type="button"
              disabled={isUploading || isAnalyzing}
              onClick={() => inputRef.current?.click()}
              className="mt-5 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Mengupload ({uploadProgress}%)...
                </>
              ) : (
                <>
                  <Film className="h-4 w-4" />
                  Pilih File Video
                </>
              )}
            </button>

            {isUploading && (
              <div className="mt-4 w-full max-w-sm">
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {uploadedVideo && (
            <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-white">
                  {uploadedVideo.originalName}
                </p>
                <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-slate-400">
                  <span>{formatDuration(uploadedVideo.durationSec)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {uploadedVideo.width}x{uploadedVideo.height}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(uploadedVideo.fileSizeBytes)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{uploadedVideo.fps} FPS</span>
                </div>
              </div>
              <div className="overflow-hidden rounded-xl bg-black">
                <video
                  src={uploadedVideo.streamUrl}
                  controls
                  playsInline
                  poster={uploadedVideo.thumbnailUrl || undefined}
                  className="max-h-[340px] w-full object-contain"
                />
              </div>
            </div>
          )}
        </div>

        <div className="space-y-5 rounded-2xl border border-white/10 bg-[#0F1017] p-5 lg:col-span-5">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Pengaturan AI Auto Clipper
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Tentukan durasi klip pendek, bahasa subtitle, dan gaya template sebelum analisis dimulai.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              Target Durasi Klip (pilih 1 atau lebih)
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESET_DURATIONS.map((sec) => {
                const active = selectedDurations.includes(sec);
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onToggleDuration(sec)}
                    className={`min-h-[40px] rounded-lg border px-3.5 py-2 font-mono-tabular text-xs font-semibold transition-colors ${
                      active
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {sec} detik
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-duration" className="block text-xs font-medium text-slate-300">
              Durasi Kustom (opsional, detik)
            </label>
            <input
              id="custom-duration"
              type="number"
              min={10}
              max={180}
              placeholder="Contoh: 25"
              value={customDuration}
              onChange={(e) => onChangeCustomDuration(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              Bahasa Video & Subtitle Otomatis
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeLanguage('id')}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  language === 'id'
                    ? 'border-violet-500 bg-violet-600/25 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                Bahasa Indonesia
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  language === 'en'
                    ? 'border-violet-500 bg-violet-600/25 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="template-select" className="block text-xs font-medium text-slate-300">
              Template Editing Awal
            </label>
            <select
              id="template-select"
              value={selectedTemplateId}
              onChange={(e) => onChangeTemplate(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            >
              {EDITING_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} — {tpl.category}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={!uploadedVideo || isUploading || isAnalyzing}
            onClick={onStartAnalyze}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                AI Sedang Menganalisis Video...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Analisis Video dengan AI
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
