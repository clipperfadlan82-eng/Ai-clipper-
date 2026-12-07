import React from 'react';
import { AlertCircle, BarChart3, Lightbulb, Sliders } from 'lucide-react';
import type { VideoClip } from '../types/viralcut';

interface ViralScoreViewProps {
  clips: VideoClip[];
  activeClip: VideoClip | null;
  onSelectClip: (clipId: string) => void;
  onOpenEditor: (clipId: string) => void;
}

const CRITERIA_LABELS: Array<{ key: keyof VideoClip['scoreBreakdown']; label: string }> = [
  { key: 'hook3s', label: 'Kekuatan Hook 3 Detik Pertama' },
  { key: 'contentAppeal', label: 'Daya Tarik Isi Video' },
  { key: 'retention', label: 'Potensi Penonton Bertahan' },
  { key: 'clarity', label: 'Kejelasan Pesan' },
  { key: 'emotionCuriosity', label: 'Emosi & Rasa Penasaran' },
  { key: 'engagement', label: 'Potensi Interaksi & Komentar' },
  { key: 'durationFit', label: 'Kesesuaian Durasi' },
  { key: 'audioVisualQuality', label: 'Kualitas Audio & Visual' },
];

export const ViralScoreView: React.FC<ViralScoreViewProps> = ({
  clips,
  activeClip,
  onSelectClip,
  onOpenEditor,
}) => {
  if (!activeClip || clips.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0F1017] p-8 text-center">
        <BarChart3 className="mx-auto h-10 w-10 text-violet-400" />
        <h2 className="mt-4 font-display text-xl font-semibold text-white">
          Belum Ada Data Viral Score
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Analisis video terlebih dahulu untuk melihat penilaian Viral Score AI (0–100) per klip.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Viral Score AI
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Evaluasi 8 parameter algoritma video pendek untuk setiap klip rekomendasi.
          </p>
        </div>

        <select
          value={activeClip.id}
          onChange={(e) => onSelectClip(e.target.value)}
          className="min-h-[42px] rounded-xl border border-white/10 bg-[#0F1017] px-3.5 text-sm text-white focus:border-violet-500 focus:outline-none"
        >
          {clips.map((c, idx) => (
            <option key={c.id} value={c.id}>
              Klip {idx + 1}: {c.viralScore}/100 – {c.viralTier} ({c.title.slice(0, 32)})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 rounded-2xl border border-white/10 bg-[#0F1017] p-6 lg:col-span-5">
          <div className="flex items-center gap-5">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center rounded-full border-4 border-violet-500/40 bg-[#07070B]">
              <div className="text-center">
                <div className="font-mono-tabular text-3xl font-bold text-sky-300">
                  {activeClip.viralScore}
                </div>
                <div className="font-mono-tabular text-[11px] text-slate-400">dari 100</div>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-violet-300">{activeClip.viralTier}</p>
              <h2 className="mt-1 font-display text-lg font-bold text-white">
                {activeClip.title}
              </h2>
            </div>
          </div>

          <div className="border-t border-white/10 pt-4">
            <h3 className="text-xs font-semibold text-slate-300">
              Alasan Penilaian AI
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              {activeClip.scoreReason}
            </p>
          </div>

          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <Lightbulb className="h-4 w-4" />
              Rekomendasi Peningkatan Skor
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
              {activeClip.improvementTips}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenEditor(activeClip.id)}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500"
          >
            <Sliders className="h-4 w-4" />
            Terapkan Perbaikan di Video Editor
          </button>
        </div>

        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0F1017] p-6 lg:col-span-7">
          <h3 className="font-display text-base font-semibold text-white">
            Rincian 8 Faktor Penilaian
          </h3>
          <div className="space-y-3.5">
            {CRITERIA_LABELS.map(({ key, label }) => {
              const val = activeClip.scoreBreakdown[key];
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">{label}</span>
                    <span className="font-mono-tabular font-semibold text-sky-300">
                      {val}/100
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400"
                      style={{ width: `${val}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-950/30 p-3.5 text-xs leading-relaxed text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p>
              <strong>Penting:</strong> Skor di atas merupakan estimasi analisis AI berdasarkan pola retensi dan audio-visual, bukan jaminan video pasti viral.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
