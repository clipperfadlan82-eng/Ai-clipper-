import React, { useState } from 'react';
import { CheckCircle2, Globe, LogOut, Save } from 'lucide-react';
import type { ExportFps, ExportResolution, UserProfile } from '../types/viralcut';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  profile: UserProfile;
  onSaveSettings: (updates: Pick<
    UserProfile,
    'displayName' | 'preferredLanguage' | 'defaultResolution' | 'defaultFps' | 'defaultClipDuration' | 'premiumEnabled'
  >) => Promise<void>;
  onSignOut: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  onSaveSettings,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [preferredLanguage, setPreferredLanguage] = useState<'id' | 'en'>(profile.preferredLanguage);
  const [defaultResolution, setDefaultResolution] = useState<ExportResolution>(profile.defaultResolution);
  const [defaultFps, setDefaultFps] = useState<ExportFps>(profile.defaultFps);
  const [defaultClipDuration, setDefaultClipDuration] = useState<number>(profile.defaultClipDuration);
  const [premiumEnabled, setPremiumEnabled] = useState<boolean>(profile.premiumEnabled);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      displayName,
      preferredLanguage,
      defaultResolution,
      defaultFps,
      defaultClipDuration,
      premiumEnabled,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Pengaturan Studio
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Kelola preferensi ekspor default, akun, mode paket, dan akses cepat aplikasi web.
          </p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
        >
          <LogOut className="h-4 w-4" />
          Keluar Akun
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#0F1017] p-6 lg:col-span-7"
        >
          <h2 className="font-display text-base font-semibold text-white">
            Preferensi Akun & Ekspor Default
          </h2>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Email Akun</label>
            <input
              type="text"
              disabled
              value={profile.email}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Nama Tampilan</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3.5 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Bahasa Default</label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as 'id' | 'en')}
                className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3 text-xs text-white"
              >
                <option value="id">Indonesia</option>
                <option value="en">English</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Resolusi Default</label>
              <select
                value={defaultResolution}
                onChange={(e) => setDefaultResolution(e.target.value as ExportResolution)}
                className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3 text-xs text-white"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="4k">4K UHD</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">FPS Default</label>
              <select
                value={defaultFps}
                onChange={(e) => setDefaultFps(Number(e.target.value) as ExportFps)}
                className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#07070B] px-3 text-xs text-white"
              >
                <option value={30}>30 FPS</option>
                <option value={60}>60 FPS</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Durasi Klip Default ({defaultClipDuration} detik)
            </label>
            <input
              type="range"
              min={15}
              max={90}
              step={15}
              value={defaultClipDuration}
              onChange={(e) => setDefaultClipDuration(Number(e.target.value))}
              className="w-full accent-violet-500"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-[#07070B] p-4 text-xs">
            <div>
              <span className="font-semibold text-white">Mode Paket Premium (Tanpa Watermark)</span>
              <p className="mt-0.5 text-slate-400">
                Aktifkan untuk mengizinkan ekspor MP4 bersih tanpa watermark VIRALCUT AI.
              </p>
            </div>
            <input
              type="checkbox"
              checked={premiumEnabled}
              onChange={(e) => setPremiumEnabled(e.target.checked)}
              className="h-4 w-4 accent-sky-400"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              <Save className="h-4 w-4" />
              Simpan Pengaturan
            </button>
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Tersimpan
              </span>
            )}
          </div>
        </form>

        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0F1017] p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5 text-sky-300">
            <Globe className="h-5 w-5" />
            <h2 className="font-display text-base font-semibold text-white">
              Aplikasi Web & Akses Cepat (PWA)
            </h2>
          </div>

          <p className="text-xs leading-relaxed text-slate-400">
            VIRALCUT AI berjalan langsung di browser modern dengan pemrosesan FFmpeg dan AI di server. Anda juga dapat memasangnya ke layar utama atau desktop sebagai Web App standalone agar lebih cepat dibuka.
          </p>

          <div className="flex flex-wrap gap-2">
            <PWAInstallButton />
          </div>

          <div className="rounded-xl border border-white/10 bg-[#07070B] p-4 text-xs leading-relaxed text-slate-300 space-y-2">
            <p className="font-semibold text-violet-300">Spesifikasi Studio Web:</p>
            <ul className="space-y-1 text-slate-400">
              <li>• Format input: MP4, MOV, MKV, WebM, AVI (hingga 1.5 GB)</li>
              <li>• Output ekspor: MP4 H.264 + AAC (720p, 1080p, 4K · 30/60 FPS)</li>
              <li>• Subtitle: Hardcode permanen (.ASS) & unduh file .SRT</li>
              <li>• Penyimpanan proyek & histori tersinkron ke akun Anda</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
