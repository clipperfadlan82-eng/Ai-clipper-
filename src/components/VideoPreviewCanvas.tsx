import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { AspectRatio, EditorConfig, SubtitleSegment } from '../types/viralcut';
import { formatDuration } from '../utils/srtExport';
import { extractYouTubeVideoId } from '../utils/youtube';

interface VideoPreviewCanvasProps {
  streamUrl: string | null;
  sourceYoutubeUrl?: string;
  startSec: number;
  endSec: number;
  aspectRatio: AspectRatio;
  editorConfig: EditorConfig;
  hookText: string;
  subtitles: SubtitleSegment[];
  removeWatermark: boolean;
  compact?: boolean;
}

export const VideoPreviewCanvas: React.FC<VideoPreviewCanvasProps> = ({
  streamUrl,
  sourceYoutubeUrl,
  startSec,
  endSec,
  aspectRatio,
  editorConfig,
  hookText,
  subtitles,
  removeWatermark,
  compact = false,
}) => {
  const ytId = extractYouTubeVideoId(sourceYoutubeUrl);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(startSec);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !streamUrl) return;
    if (vid.currentTime < startSec || vid.currentTime > endSec) {
      vid.currentTime = startSec;
      setCurrentTime(startSec);
    }
  }, [startSec, endSec, streamUrl]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.volume = Math.min(1, Math.max(0, editorConfig.volume));
  }, [editorConfig.volume]);

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const t = vid.currentTime;
    if (t >= endSec) {
      vid.currentTime = startSec;
      if (isPlaying) {
        void vid.play();
      }
      setCurrentTime(startSec);
    } else {
      setCurrentTime(t);
    }
  };

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      if (vid.currentTime < startSec || vid.currentTime >= endSec) {
        vid.currentTime = startSec;
      }
      void vid.play();
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const restartClip = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = startSec;
    setCurrentTime(startSec);
  };

  const toggleMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = !vid.muted;
    setIsMuted(vid.muted);
  };

  const activeSubtitle = useMemo(() => {
    return subtitles.find((s) => currentTime >= s.startSec && currentTime <= s.endSec) || null;
  }, [subtitles, currentTime]);

  const showHook = Boolean(
    hookText.trim() && currentTime >= startSec && currentTime <= startSec + 3.5,
  );

  const filterCss = useMemo(() => {
    const b = 1 + editorConfig.brightness;
    const c = editorConfig.contrast;
    const s = editorConfig.saturation;
    let extra = '';
    if (editorConfig.filterPreset === 'bw') extra = ' grayscale(1)';
    else if (editorConfig.filterPreset === 'cinematic') extra = ' contrast(1.08) saturate(0.9)';
    else if (editorConfig.filterPreset === 'vibrant') extra = ' saturate(1.28)';
    else if (editorConfig.filterPreset === 'warm') extra = ' sepia(0.22)';
    else if (editorConfig.filterPreset === 'neon') extra = ' hue-rotate(-10deg) saturate(1.25)';
    return `brightness(${b}) contrast(${c}) saturate(${s})${extra}`;
  }, [editorConfig]);

  const frameSizeClass =
    aspectRatio === '9:16'
      ? compact
        ? 'aspect-[9/16] max-w-[230px]'
        : 'aspect-[9/16] max-w-[300px]'
      : aspectRatio === '1:1'
        ? compact
          ? 'aspect-square max-w-[280px]'
          : 'aspect-square max-w-[380px]'
        : 'aspect-video max-w-full';

  const relTime = Math.max(0, currentTime - startSec);
  const clipDuration = Math.max(0.1, endSec - startSec);
  const progressPct = Math.min(100, Math.max(0, (relTime / clipDuration) * 100));

  const wmText = !removeWatermark
    ? editorConfig.watermarkText.trim() || 'VIRALCUT AI'
    : editorConfig.watermarkText.trim();

  const subtitlePosClass =
    editorConfig.subtitleStyle.position === 'top'
      ? 'top-14'
      : editorConfig.subtitleStyle.position === 'middle'
        ? 'top-1/2 -translate-y-1/2'
        : 'bottom-6';

  const renderHighlightedSubtitle = (seg: SubtitleSegment) => {
    const hw = seg.highlightWord?.trim();
    if (!hw) return seg.text;
    const idx = seg.text.toLowerCase().indexOf(hw.toLowerCase());
    if (idx === -1) return seg.text;
    const before = seg.text.slice(0, idx);
    const match = seg.text.slice(idx, idx + hw.length);
    const after = seg.text.slice(idx + hw.length);
    return (
      <>
        {before}
        <span style={{ color: editorConfig.subtitleStyle.highlightColor }}>{match}</span>
        {after}
      </>
    );
  };

  return (
    <div className="flex flex-col items-center">
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#050508] shadow-2xl ${frameSizeClass}`}
      >
        {streamUrl ? (
          <video
            ref={videoRef}
            src={streamUrl}
            playsInline
            onTimeUpdate={handleTimeUpdate}
            onEnded={() => setIsPlaying(false)}
            onClick={togglePlay}
            style={{
              filter: filterCss,
              transform: `scale(${editorConfig.zoom})`,
              objectPosition: `${Math.round(editorConfig.cropX * 100)}% ${Math.round(editorConfig.cropY * 100)}%`,
            }}
            className="h-full w-full cursor-pointer object-cover transition-transform duration-150"
          />
        ) : ytId ? (
          <iframe
            src={`https://www.youtube.com/embed/${ytId}?start=${Math.max(0, Math.floor(startSec))}&end=${Math.max(1, Math.ceil(endSec))}&rel=0`}
            title="Pratinjau Video Asli YouTube"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-xs text-slate-400">
            <p className="font-medium text-slate-300">Preview Video Belum Tersedia</p>
            <p className="mt-1 text-slate-500">
              Upload video sumber pada menu Upload Video untuk memutar dan merender MP4.
            </p>
          </div>
        )}

        {editorConfig.watermarkLogoUrl ? (
          <img
            src={editorConfig.watermarkLogoUrl}
            alt="Watermark logo"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute right-3 top-3 max-h-9 max-w-[72px] object-contain opacity-90"
          />
        ) : (
          wmText && (
            <div className="pointer-events-none absolute right-3 top-3 rounded bg-black/50 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white/75">
              {wmText}
            </div>
          )
        )}

        {showHook && (
          <div className="pointer-events-none absolute left-3 right-3 top-8 flex justify-center">
            <div className="rounded-lg bg-violet-600/95 px-3 py-1.5 text-center font-display text-xs font-bold leading-snug text-white shadow-lg">
              {hookText}
            </div>
          </div>
        )}

        {editorConfig.overlayText.trim() && (
          <div className="pointer-events-none absolute left-3 right-3 top-[23%] text-center text-sm font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            {editorConfig.overlayText}
          </div>
        )}

        {editorConfig.burnSubtitles && activeSubtitle && (
          <div className={`pointer-events-none absolute left-3 right-3 flex justify-center ${subtitlePosClass}`}>
            <div
              style={{
                color: editorConfig.subtitleStyle.primaryColor,
                fontSize: `${Math.max(12, Math.round(editorConfig.subtitleStyle.fontSize * 0.34))}px`,
                fontFamily:
                  editorConfig.subtitleStyle.fontFamily === 'JetBrains Mono'
                    ? 'JetBrains Mono, monospace'
                    : editorConfig.subtitleStyle.fontFamily === 'DejaVu Serif'
                      ? 'Georgia, serif'
                      : 'Outfit, sans-serif',
              }}
              className={`max-w-[92%] text-center font-bold leading-tight ${
                editorConfig.subtitleStyle.preset === 'minimal_box'
                  ? 'rounded-lg bg-black/75 px-2.5 py-1'
                  : 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]'
              }`}
            >
              {renderHighlightedSubtitle(activeSubtitle)}
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex w-full max-w-[380px] flex-col gap-2">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-100"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-slate-300">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!streamUrl}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white hover:bg-white/10 disabled:opacity-40"
              aria-label={isPlaying ? 'Jeda video' : 'Putar video'}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={restartClip}
              disabled={!streamUrl}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 disabled:opacity-40"
              aria-label="Ulangi dari awal klip"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              disabled={!streamUrl}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 disabled:opacity-40"
              aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
          <span className="font-mono-tabular text-xs text-slate-400">
            {formatDuration(relTime)} / {formatDuration(clipDuration)}
          </span>
        </div>
      </div>
    </div>
  );
};
