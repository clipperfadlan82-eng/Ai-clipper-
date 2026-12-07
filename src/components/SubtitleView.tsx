import React, { useState } from 'react';
import { Captions, Download, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { SubtitleSegment, SubtitleStyle, VideoClip } from '../types/viralcut';
import { downloadSrtFile } from '../utils/srtExport';
import { VideoPreviewCanvas } from './VideoPreviewCanvas';

interface SubtitleViewProps {
  activeClip: VideoClip | null;
  streamUrl: string | null;
  sourceYoutubeUrl?: string;
  removeWatermark: boolean;
  onUpdateClip: (patch: Partial<VideoClip>) => void;
  onTranscribeAI: (language: 'id' | 'en') => Promise<void>;
}

const SUBTITLE_PRESETS: Array<{
  id: SubtitleStyle['preset'];
  label: string;
  primaryColor: string;
  highlightColor: string;
  fontFamily: SubtitleStyle['fontFamily'];
}> = [
  {
    id: 'tiktok_bold',
    label: 'TikTok Bold',
    primaryColor: '#FFFFFF',
    highlightColor: '#FACC15',
    fontFamily: 'DejaVu Sans',
  },
  {
    id: 'reels_clean',
    label: 'Reels Clean',
    primaryColor: '#FFFFFF',
    highlightColor: '#38BDF8',
    fontFamily: 'DejaVu Sans',
  },
  {
    id: 'karaoke_neon',
    label: 'Karaoke Neon',
    primaryColor: '#F8FAFC',
    highlightColor: '#C084FC',
    fontFamily: 'DejaVu Sans',
  },
  {
    id: 'minimal_box',
    label: 'Minimal Box',
    primaryColor: '#F8FAFC',
    highlightColor: '#38BDF8',
    fontFamily: 'JetBrains Mono',
  },
];

export const SubtitleView: React.FC<SubtitleViewProps> = ({
  activeClip,
  streamUrl,
  sourceYoutubeUrl,
  removeWatermark,
  onUpdateClip,
  onTranscribeAI,
}) => {
  const [sttLang, setSttLang] = useState<'id' | 'en'>('id');
  const [isTranscribing, setIsTranscribing] = useState(false);

  if (!activeClip) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-8 text-center">
        <Captions className="mx-auto h-10 w-10 text-violet-400" />
        <h2 className="mt-4 font-display text-xl font-semibold text-white">
          Pilih Klip Terlebih Dahulu
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Upload video dan pilih salah satu klip untuk mengedit atau membuat subtitle otomatis.
        </p>
      </div>
    );
  }

  const style = activeClip.editorConfig.subtitleStyle;

  const updateStyle = (patch: Partial<SubtitleStyle>) => {
    onUpdateClip({
      editorConfig: {
        ...activeClip.editorConfig,
        subtitleStyle: { ...style, ...patch },
      },
    });
  };

  const updateSegment = (index: number, patch: Partial<SubtitleSegment>) => {
    const next = activeClip.subtitles.map((seg, i) => (i === index ? { ...seg, ...patch } : seg));
    onUpdateClip({ subtitles: next });
  };

  const addSegment = () => {
    const lastEnd =
      activeClip.subtitles.length > 0
        ? activeClip.subtitles[activeClip.subtitles.length - 1].endSec
        : activeClip.startSec;
    const newStart = Math.min(activeClip.endSec - 0.5, lastEnd);
    const newEnd = Math.min(activeClip.endSec, newStart + 2.0);
    onUpdateClip({
      subtitles: [
        ...activeClip.subtitles,
        {
          startSec: Number(newStart.toFixed(2)),
          endSec: Number(newEnd.toFixed(2)),
          text: 'Teks subtitle baru',
          highlightWord: 'baru',
        },
      ],
    });
  };

  const removeSegment = (index: number) => {
    onUpdateClip({
      subtitles: activeClip.subtitles.filter((_, i) => i !== index),
    });
  };

  const handleTranscribe = async () => {
    setIsTranscribing(true);
    try {
      await onTranscribeAI(sttLang);
    } finally {
      setIsTranscribing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Subtitle Otomatis AI
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Ubah suara menjadi teks, atur gaya ala TikTok & Reels, sorot kata kunci, atau unduh file SRT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sttLang}
            onChange={(e) => setSttLang(e.target.value as 'id' | 'en')}
            className="min-h-[42px] rounded-xl border border-white/10 bg-[#0F1017] px-3 text-xs font-medium text-white"
          >
            <option value="id">Bahasa Indonesia</option>
            <option value="en">English</option>
          </select>

          <button
            type="button"
            disabled={isTranscribing || !streamUrl}
            title={!streamUrl ? 'Upload file video MP4/MOV terlebih dahulu untuk STT audio' : undefined}
            onClick={() => void handleTranscribe()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {isTranscribing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Generate Subtitle (STT AI)
          </button>

          <button
            type="button"
            onClick={() => downloadSrtFile(activeClip.subtitles, activeClip.title, activeClip.startSec)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh .SRT
          </button>
        </div>
      </div>

      {!streamUrl && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
          Subtitle awal dari analisis link YouTube sudah tersedia dan dapat diedit atau diunduh (.SRT) langsung. Untuk menjalankan Speech-to-Text audio presisi (STT AI), upload file video MP4/MOV di menu <strong>Upload Video</strong>.
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-5 lg:col-span-4">
          <VideoPreviewCanvas
            streamUrl={streamUrl}
            sourceYoutubeUrl={sourceYoutubeUrl}
            startSec={activeClip.startSec}
            endSec={activeClip.endSec}
            aspectRatio={activeClip.aspectRatio}
            editorConfig={activeClip.editorConfig}
            hookText={activeClip.selectedHook}
            subtitles={activeClip.subtitles}
            removeWatermark={removeWatermark}
            compact
          />
        </div>

        <div className="space-y-5 lg:col-span-8">
          <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-white">
                Gaya & Template Subtitle
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={activeClip.editorConfig.burnSubtitles}
                  onChange={(e) =>
                    onUpdateClip({
                      editorConfig: {
                        ...activeClip.editorConfig,
                        burnSubtitles: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 accent-violet-500"
                />
                Tempel Permanen di Video (Hardcode MP4)
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SUBTITLE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    updateStyle({
                      preset: p.id,
                      primaryColor: p.primaryColor,
                      highlightColor: p.highlightColor,
                      fontFamily: p.fontFamily,
                    })
                  }
                  className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    style.preset === p.id
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Font</label>
                <select
                  value={style.fontFamily}
                  onChange={(e) =>
                    updateStyle({ fontFamily: e.target.value as SubtitleStyle['fontFamily'] })
                  }
                  className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3 text-xs text-white"
                >
                  <option value="DejaVu Sans">Sans Modern</option>
                  <option value="DejaVu Serif">Editorial Serif</option>
                  <option value="JetBrains Mono">Mono Tajam</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Posisi</label>
                <select
                  value={style.position}
                  onChange={(e) =>
                    updateStyle({ position: e.target.value as SubtitleStyle['position'] })
                  }
                  className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3 text-xs text-white"
                >
                  <option value="bottom">Bawah</option>
                  <option value="middle">Tengah</option>
                  <option value="top">Atas</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Ukuran ({style.fontSize}px)
                </label>
                <input
                  type="range"
                  min={28}
                  max={64}
                  value={style.fontSize}
                  onChange={(e) => updateStyle({ fontSize: Number(e.target.value) })}
                  className="mt-2 w-full accent-violet-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                Warna Teks
                <input
                  type="color"
                  value={style.primaryColor}
                  onChange={(e) => updateStyle({ primaryColor: e.target.value })}
                  className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-transparent"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                Warna Sorotan Kata
                <input
                  type="color"
                  value={style.highlightColor}
                  onChange={(e) => updateStyle({ highlightColor: e.target.value })}
                  className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-transparent"
                />
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={style.animated}
                  onChange={(e) => updateStyle({ animated: e.target.checked })}
                  className="h-4 w-4 accent-sky-400"
                />
                Subtitle Animasi Pop
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Daftar Segmen Subtitle ({activeClip.subtitles.length})
              </h2>
              <button
                type="button"
                onClick={addSegment}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Baris
              </button>
            </div>

            <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
              {activeClip.subtitles.map((seg, i) => (
                <div
                  key={`${i}-${seg.startSec}`}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#07070B] p-3 sm:grid-cols-12 sm:items-center"
                >
                  <div className="flex items-center gap-1.5 sm:col-span-3">
                    <input
                      type="number"
                      step="0.1"
                      value={seg.startSec}
                      onChange={(e) => updateSegment(i, { startSec: Number(e.target.value) })}
                      className="w-16 rounded-lg border border-white/10 bg-[#101018] px-2 py-1.5 font-mono-tabular text-xs text-slate-200"
                    />
                    <span className="text-xs text-slate-500">–</span>
                    <input
                      type="number"
                      step="0.1"
                      value={seg.endSec}
                      onChange={(e) => updateSegment(i, { endSec: Number(e.target.value) })}
                      className="w-16 rounded-lg border border-white/10 bg-[#101018] px-2 py-1.5 font-mono-tabular text-xs text-slate-200"
                    />
                  </div>

                  <input
                    type="text"
                    value={seg.text}
                    onChange={(e) => updateSegment(i, { text: e.target.value })}
                    placeholder="Teks subtitle..."
                    className="rounded-lg border border-white/10 bg-[#101018] px-3 py-1.5 text-xs text-white sm:col-span-5"
                  />

                  <input
                    type="text"
                    value={seg.highlightWord || ''}
                    onChange={(e) => updateSegment(i, { highlightWord: e.target.value })}
                    placeholder="Kata disorot"
                    className="rounded-lg border border-white/10 bg-[#101018] px-2.5 py-1.5 text-xs text-sky-300 placeholder:text-slate-600 sm:col-span-3"
                  />

                  <button
                    type="button"
                    onClick={() => removeSegment(i)}
                    className="flex min-h-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 sm:col-span-1"
                    aria-label="Hapus baris subtitle"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
