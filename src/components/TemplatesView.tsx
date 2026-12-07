import React from 'react';
import { Check, LayoutTemplate } from 'lucide-react';
import { EDITING_TEMPLATES, type EditingTemplate } from '../data/templates';

interface TemplatesViewProps {
  activeTemplateId: string;
  hasActiveClip: boolean;
  onApplyTemplate: (template: EditingTemplate) => void;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  activeTemplateId,
  hasActiveClip,
  onApplyTemplate,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white">
          Template Editing Video
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Terapkan gaya visual, rasio, font subtitle, dan musik latar otomatis sesuai kategori konten Anda.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {EDITING_TEMPLATES.map((tpl) => {
          const isCurrent = tpl.id === activeTemplateId;
          return (
            <div
              key={tpl.id}
              className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                isCurrent
                  ? 'border-violet-500 bg-[#141322]'
                  : 'border-white/10 bg-[#0F1017] hover:border-white/25'
              }`}
            >
              <div>
                <div className="mb-4 flex aspect-[16/9] flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#07070B] p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
                    <span>{tpl.aspectRatio}</span>
                    <span>{tpl.editorConfig.filterPreset}</span>
                  </div>
                  <div
                    className="rounded-lg px-2.5 py-1.5 text-center font-display text-xs font-bold text-white"
                    style={{ backgroundColor: `${tpl.accentHex}33`, border: `1px solid ${tpl.accentHex}66` }}
                  >
                    “{tpl.sampleHook}”
                  </div>
                  <div className="text-center text-[11px] font-bold tracking-wide" style={{ color: tpl.editorConfig.subtitleStyle.highlightColor }}>
                    Contoh Subtitle Sorotan
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-white">
                    {tpl.name}
                  </h2>
                  <span className="text-xs text-slate-400">{tpl.category}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {tpl.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onApplyTemplate(tpl)}
                className={`mt-5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-colors ${
                  isCurrent
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50'
                    : 'bg-violet-600 text-white hover:bg-violet-500'
                }`}
              >
                {isCurrent ? (
                  <>
                    <Check className="h-4 w-4" />
                    Sedang Dipakai
                  </>
                ) : (
                  <>
                    <LayoutTemplate className="h-4 w-4" />
                    {hasActiveClip ? 'Terapkan ke Klip Aktif' : 'Pilih sebagai Default'}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
