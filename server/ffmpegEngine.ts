import { execFile, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export interface VideoMetadata {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  codecName: string;
  fileSizeBytes: number;
}

export interface SubtitleSegment {
  startSec: number;
  endSec: number;
  text: string;
  highlightWord?: string;
}

export interface SubtitleStyle {
  preset: 'tiktok_bold' | 'reels_clean' | 'karaoke_neon' | 'minimal_box';
  fontFamily: 'DejaVu Sans' | 'DejaVu Serif' | 'JetBrains Mono';
  fontSize: number;
  primaryColor: string;
  highlightColor: string;
  position: 'bottom' | 'middle' | 'top';
  animated: boolean;
}

export interface EditorConfig {
  brightness: number; // -0.5 to 0.5
  contrast: number;   // 0.5 to 2.0
  saturation: number; // 0.0 to 2.5
  filterPreset: 'normal' | 'cinematic' | 'vibrant' | 'bw' | 'warm' | 'neon';
  zoom: number;       // 1.0 to 1.8
  cropX: number;      // 0.0 to 1.0 (pan center)
  cropY: number;      // 0.0 to 1.0
  autoReframe: boolean;
  volume: number;     // 0.0 to 2.0
  denoiseAudio: boolean;
  bgMusicPreset: 'none' | 'lofi_chill' | 'upbeat_viral' | 'cinematic_rise' | 'podcast_warm';
  bgMusicVolume: number; // 0.0 to 1.0
  transition: 'none' | 'fade' | 'zoom_in';
  overlayText: string;
  watermarkText: string;
  watermarkLogoId?: string;
  burnSubtitles: boolean;
  subtitleStyle: SubtitleStyle;
}

export interface RenderOptions {
  sourceVideoPath: string;
  outputPath: string;
  workDir: string;
  startSec: number;
  endSec: number;
  aspectRatio: '9:16' | '16:9' | '1:1';
  resolution: '720p' | '1080p' | '4k';
  fps: 30 | 60;
  removeWatermark: boolean;
  watermarkLogoPath?: string | null;
  hookText: string;
  subtitles: SubtitleSegment[];
  editorConfig: EditorConfig;
  sourceHasAudio: boolean;
}

export async function ffprobeVideo(filePath: string): Promise<VideoMetadata> {
  const stats = fs.statSync(filePath);
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);

  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
    }>;
  };

  const videoStream = parsed.streams?.find((s) => s.codec_type === 'video');
  const audioStream = parsed.streams?.find((s) => s.codec_type === 'audio');

  let fps = 30;
  if (videoStream?.r_frame_rate && videoStream.r_frame_rate.includes('/')) {
    const [num, den] = videoStream.r_frame_rate.split('/').map(Number);
    if (den > 0 && Number.isFinite(num / den)) {
      fps = Math.round(num / den);
    }
  }

  return {
    durationSec: Math.max(0.1, Number(parsed.format?.duration || 0)),
    width: videoStream?.width || 1280,
    height: videoStream?.height || 720,
    fps: Math.max(1, Math.min(120, fps)),
    hasAudio: Boolean(audioStream),
    codecName: videoStream?.codec_name || 'h264',
    fileSizeBytes: stats.size,
  };
}

export async function extractAudioForAI(videoPath: string, outMp3Path: string): Promise<boolean> {
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', videoPath,
      '-vn',
      '-ac', '1',
      '-ar', '16000',
      '-b:a', '48k',
      '-t', '900', // up to 15 min audio track
      outMp3Path,
    ]);
    return fs.existsSync(outMp3Path) && fs.statSync(outMp3Path).size > 512;
  } catch {
    return false;
  }
}

export async function extractKeyframes(
  videoPath: string,
  outDir: string,
  durationSec: number,
  maxFrames = 8,
): Promise<string[]> {
  fs.mkdirSync(outDir, { recursive: true });
  const count = Math.max(2, Math.min(maxFrames, Math.floor(durationSec / 2) || 2));
  const interval = Math.max(0.5, durationSec / count);

  await execFileAsync('ffmpeg', [
    '-y',
    '-i', videoPath,
    '-vf', `fps=1/${interval.toFixed(2)},scale=480:-2`,
    '-frames:v', String(count),
    '-q:v', '4',
    path.join(outDir, 'frame_%02d.jpg'),
  ]);

  const files = fs
    .readdirSync(outDir)
    .filter((f) => f.endsWith('.jpg'))
    .sort()
    .map((f) => path.join(outDir, f));

  return files;
}

export async function extractSingleThumbnail(videoPath: string, outJpgPath: string, seekSec = 1): Promise<void> {
  await execFileAsync('ffmpeg', [
    '-y',
    '-ss', String(Math.max(0, seekSec)),
    '-i', videoPath,
    '-frames:v', '1',
    '-vf', 'scale=640:-2',
    '-q:v', '3',
    outJpgPath,
  ]);
}

function hexToAssColor(hex: string, alphaHex = '00'): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `&H${alphaHex}FFFFFF`;
  }
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  return `&H${alphaHex}${b}${g}${r}`.toUpperCase();
}

function formatAssTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.floor((clamped - Math.floor(clamped)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(text: string): string {
  return text
    .replace(/\\/g, ' ')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, '\\N')
    .trim();
}

export function buildAssSubtitleFile(
  outPath: string,
  subtitles: SubtitleSegment[],
  style: SubtitleStyle,
  targetW: number,
  targetH: number,
  clipStartSec: number,
  clipDurationSec: number,
  hookText: string,
): void {
  const alignment = style.position === 'top' ? 8 : style.position === 'middle' ? 5 : 2;
  const marginV = style.position === 'middle' ? 20 : Math.round(targetH * 0.12);
  const scaledFontSize = Math.round(style.fontSize * (targetW / 720));
  const primaryAss = hexToAssColor(style.primaryColor);
  const highlightAss = hexToAssColor(style.highlightColor);
  const outlineColor = style.preset === 'minimal_box' ? '&H80000000' : '&H00000000';
  const backColor = style.preset === 'minimal_box' ? '&H99090910' : '&H80000000';
  const borderStyle = style.preset === 'minimal_box' ? 3 : 1;
  const outlineWidth = style.preset === 'tiktok_bold' ? 4 : 2.5;

  const hookFontSize = Math.round(targetW * 0.052);
  const hookMarginV = Math.round(targetH * 0.08);

  const lines: string[] = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${targetW}`,
    `PlayResY: ${targetH}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${style.fontFamily},${scaledFontSize},${primaryAss},${highlightAss},${outlineColor},${backColor},-1,0,0,0,100,100,0,0,${borderStyle},${outlineWidth},1,${alignment},48,48,${marginV},1`,
    `Style: HookBanner,DejaVu Sans,${hookFontSize},&H00FFFFFF,&H0038BDF8,&H001E1B4B,&HCC6D28D9,-1,0,0,0,100,100,0,0,3,10,0,8,48,48,${hookMarginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  if (hookText.trim()) {
    const hookEnd = Math.min(clipDurationSec, 3.5);
    const safeHook = escapeAssText(hookText.trim());
    lines.push(
      `Dialogue: 2,0:00:00.00,${formatAssTime(hookEnd)},HookBanner,,0,0,0,,{\\fad(120,250)}${safeHook}`,
    );
  }

  for (const seg of subtitles) {
    const relStart = seg.startSec - clipStartSec;
    const relEnd = seg.endSec - clipStartSec;
    if (relEnd <= 0 || relStart >= clipDurationSec) continue;
    const clampedStart = Math.max(0, relStart);
    const clampedEnd = Math.min(clipDurationSec, relEnd);
    if (clampedEnd <= clampedStart + 0.05) continue;

    let text = escapeAssText(seg.text);
    if (seg.highlightWord && seg.highlightWord.trim()) {
      const targetWord = seg.highlightWord.trim();
      const idx = text.toLowerCase().indexOf(targetWord.toLowerCase());
      if (idx !== -1) {
        const before = text.slice(0, idx);
        const matched = text.slice(idx, idx + targetWord.length);
        const after = text.slice(idx + targetWord.length);
        text = `${before}{\\c${highlightAss}\\fscx110\\fscy110}${matched}{\\c${primaryAss}\\fscx100\\fscy100}${after}`;
      }
    }

    const animTag = style.animated ? '{\\fscx92\\fscy92\\t(0,110,\\fscx106\\fscy106)\\t(110,220,\\fscx100\\fscy100)}' : '';
    lines.push(
      `Dialogue: 1,${formatAssTime(clampedStart)},${formatAssTime(clampedEnd)},Default,,0,0,0,,${animTag}${text}`,
    );
  }

  fs.writeFileSync(outPath, lines.join('\n'), 'utf-8');
}

export async function generateBgMusicTrack(
  preset: EditorConfig['bgMusicPreset'],
  durationSec: number,
  outWavPath: string,
): Promise<boolean> {
  if (preset === 'none') return false;

  let expr = '0.15*sin(2*PI*220*t)*exp(-mod(t,1.0)*2.5)';
  if (preset === 'lofi_chill') {
    expr = '0.12*sin(2*PI*261.63*t)*exp(-mod(t,2)*1.2)+0.09*sin(2*PI*329.63*t)*exp(-mod(t,2)*1.5)+0.08*sin(2*PI*196*t)';
  } else if (preset === 'upbeat_viral') {
    expr = '0.14*sin(2*PI*392*t)*exp(-mod(t,0.5)*5)+0.12*sin(2*PI*523.25*t)*exp(-mod(t+0.25,0.5)*5)+0.10*sin(2*PI*130.81*t)*exp(-mod(t,0.5)*3)';
  } else if (preset === 'cinematic_rise') {
    expr = '0.16*sin(2*PI*110*t)+0.10*sin(2*PI*164.81*t)+0.06*sin(2*PI*220*t)*sin(2*PI*0.5*t)';
  } else if (preset === 'podcast_warm') {
    expr = '0.10*sin(2*PI*174.61*t)*exp(-mod(t,1.5)*1.4)+0.08*sin(2*PI*220*t)*exp(-mod(t,1.5)*1.8)';
  }

  await execFileAsync('ffmpeg', [
    '-y',
    '-f', 'lavfi',
    '-i', `aevalsrc='${expr}':s=44100:d=${Math.max(1, durationSec).toFixed(2)}`,
    '-af', 'lowpass=f=1800,afade=t=in:st=0:d=0.6,afade=t=out:st=' + Math.max(0, durationSec - 0.8).toFixed(2) + ':d=0.8',
    outWavPath,
  ]);

  return fs.existsSync(outWavPath);
}

function getTargetDimensions(
  aspectRatio: '9:16' | '16:9' | '1:1',
  resolution: '720p' | '1080p' | '4k',
): { width: number; height: number } {
  const scaleMap = {
    '720p': { '9:16': [720, 1280], '16:9': [1280, 720], '1:1': [720, 720] },
    '1080p': { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080] },
    '4k': { '9:16': [2160, 3840], '16:9': [3840, 2160], '1:1': [2160, 2160] },
  } as const;
  const [width, height] = scaleMap[resolution][aspectRatio];
  return { width, height };
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, ' ')
    .trim();
}

export async function renderClipWithFFmpeg(
  options: RenderOptions,
  onProgress: (percent: number) => void,
): Promise<void> {
  const {
    sourceVideoPath,
    outputPath,
    workDir,
    startSec,
    endSec,
    aspectRatio,
    resolution,
    fps,
    removeWatermark,
    watermarkLogoPath,
    hookText,
    subtitles,
    editorConfig,
    sourceHasAudio,
  } = options;

  fs.mkdirSync(workDir, { recursive: true });
  const clipDuration = Math.max(1, endSec - startSec);
  const { width: targetW, height: targetH } = getTargetDimensions(aspectRatio, resolution);

  const assPath = path.join(workDir, 'subtitles.ass');
  const shouldBurnAss = editorConfig.burnSubtitles || hookText.trim().length > 0;
  if (shouldBurnAss) {
    buildAssSubtitleFile(
      assPath,
      editorConfig.burnSubtitles ? subtitles : [],
      editorConfig.subtitleStyle,
      targetW,
      targetH,
      startSec,
      clipDuration,
      hookText,
    );
  }

  let bgMusicPath = '';
  if (editorConfig.bgMusicPreset !== 'none') {
    bgMusicPath = path.join(workDir, 'bg_music.wav');
    await generateBgMusicTrack(editorConfig.bgMusicPreset, clipDuration, bgMusicPath);
  }

  const videoFilters: string[] = [];

  // 1. Scale up with aspect fill + zoom, then crop to target dimensions
  const zoom = Math.max(1.0, Math.min(2.0, editorConfig.zoom || 1.0));
  const scaledW = Math.round(targetW * zoom);
  const scaledH = Math.round(targetH * zoom);
  const evenScaledW = scaledW % 2 === 0 ? scaledW : scaledW + 1;
  const evenScaledH = scaledH % 2 === 0 ? scaledH : scaledH + 1;

  videoFilters.push(
    `scale=${evenScaledW}:${evenScaledH}:force_original_aspect_ratio=increase`,
  );

  if (editorConfig.autoReframe) {
    videoFilters.push(
      `crop=${targetW}:${targetH}:'(iw-${targetW})/2 + ((iw-${targetW})/4)*sin(t*0.65)':'(ih-${targetH})*${editorConfig.cropY.toFixed(2)}'`,
    );
  } else {
    videoFilters.push(
      `crop=${targetW}:${targetH}:'(iw-${targetW})*${editorConfig.cropX.toFixed(2)}':'(ih-${targetH})*${editorConfig.cropY.toFixed(2)}'`,
    );
  }

  videoFilters.push(`fps=${fps}`);

  // 2. Color & filter grading
  const eqParts: string[] = [];
  if (editorConfig.brightness !== 0) {
    eqParts.push(`brightness=${editorConfig.brightness.toFixed(2)}`);
  }
  if (editorConfig.contrast !== 1) {
    eqParts.push(`contrast=${editorConfig.contrast.toFixed(2)}`);
  }
  if (editorConfig.saturation !== 1) {
    eqParts.push(`saturation=${editorConfig.saturation.toFixed(2)}`);
  }
  if (eqParts.length > 0) {
    videoFilters.push(`eq=${eqParts.join(':')}`);
  }

  if (editorConfig.filterPreset === 'bw') {
    videoFilters.push('hue=s=0');
  } else if (editorConfig.filterPreset === 'cinematic') {
    videoFilters.push('eq=contrast=1.08:saturation=0.9,colorbalance=bs=0.06:rm=0.04');
  } else if (editorConfig.filterPreset === 'vibrant') {
    videoFilters.push('eq=saturation=1.28:contrast=1.06');
  } else if (editorConfig.filterPreset === 'warm') {
    videoFilters.push('colorbalance=rs=0.09:gs=0.03:bs=-0.07');
  } else if (editorConfig.filterPreset === 'neon') {
    videoFilters.push('colorbalance=bs=0.10:rs=0.05,eq=contrast=1.12:saturation=1.22');
  }

  // 3. Transitions
  if (editorConfig.transition === 'fade' && clipDuration > 1.5) {
    videoFilters.push(`fade=t=in:st=0:d=0.35,fade=t=out:st=${(clipDuration - 0.35).toFixed(2)}:d=0.35`);
  } else if (editorConfig.transition === 'zoom_in' && clipDuration > 1.5) {
    videoFilters.push(
      `scale=w='trunc(iw*(1+0.08*max(0\\,1-t/1.2))/2)*2':h='trunc(ih*(1+0.08*max(0\\,1-t/1.2))/2)*2':eval=frame,crop=${targetW}:${targetH}`,
    );
  }

  // 4. Hardcoded subtitles & hook banner
  if (shouldBurnAss && fs.existsSync(assPath)) {
    const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
    videoFilters.push(`ass='${escapedAss}'`);
  }

  // 5. Custom text/emoji overlay
  if (editorConfig.overlayText.trim()) {
    const escapedText = escapeDrawtext(editorConfig.overlayText);
    const fontSize = Math.round(targetW * 0.045);
    videoFilters.push(
      `drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='${escapedText}':fontsize=${fontSize}:fontcolor=white:borderw=3:bordercolor=black@0.7:x=(w-text_w)/2:y=h*0.22`,
    );
  }

  // 6. Text watermark (when no image logo watermark or free-tier)
  const hasLogoFile = Boolean(watermarkLogoPath && fs.existsSync(watermarkLogoPath));
  const wmText = !removeWatermark
    ? (editorConfig.watermarkText.trim() || (hasLogoFile ? '' : 'VIRALCUT AI'))
    : editorConfig.watermarkText.trim();
  if (wmText) {
    const escapedWm = escapeDrawtext(wmText);
    const wmSize = Math.round(targetW * 0.028);
    videoFilters.push(
      `drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='${escapedWm}':fontsize=${wmSize}:fontcolor=white@0.68:borderw=2:bordercolor=black@0.45:x=w-text_w-28:y=32`,
    );
  }

  const args: string[] = [
    '-y',
    '-ss', startSec.toFixed(2),
    '-t', clipDuration.toFixed(2),
    '-i', sourceVideoPath,
  ];

  let nextInputIdx = 1;
  let audioInputIdx = -1;
  const hasBgMusic = Boolean(bgMusicPath && fs.existsSync(bgMusicPath));
  if (hasBgMusic) {
    args.push('-i', bgMusicPath);
    audioInputIdx = nextInputIdx++;
  } else if (!sourceHasAudio) {
    args.push('-f', 'lavfi', '-t', clipDuration.toFixed(2), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
    audioInputIdx = nextInputIdx++;
  }

  let logoInputIdx = -1;
  if (hasLogoFile && watermarkLogoPath) {
    args.push('-i', watermarkLogoPath);
    logoInputIdx = nextInputIdx++;
  }

  const filterComplexParts: string[] = [];
  if (logoInputIdx !== -1) {
    const logoWidth = Math.round(targetW * 0.16);
    filterComplexParts.push(`[0:v]${videoFilters.join(',')}[vbase]`);
    filterComplexParts.push(`[${logoInputIdx}:v]scale=${logoWidth}:-1[vlogo]`);
    filterComplexParts.push('[vbase][vlogo]overlay=W-w-28:28[vout]');
  } else {
    filterComplexParts.push(`[0:v]${videoFilters.join(',')}[vout]`);
  }

  if (sourceHasAudio) {
    const audioChain: string[] = [];
    if (editorConfig.denoiseAudio) {
      audioChain.push('highpass=f=85,afftdn=nf=-22');
    }
    audioChain.push(`volume=${Math.max(0, Math.min(2, editorConfig.volume)).toFixed(2)}`);
    filterComplexParts.push(`[0:a]${audioChain.join(',')}[a0]`);

    if (hasBgMusic && audioInputIdx !== -1) {
      filterComplexParts.push(`[${audioInputIdx}:a]volume=${Math.max(0, Math.min(1, editorConfig.bgMusicVolume)).toFixed(2)}[abg]`);
      filterComplexParts.push('[a0][abg]amix=inputs=2:duration=first:dropout_transition=2[aout]');
    } else {
      filterComplexParts.push('[a0]acopy[aout]');
    }
  } else if (hasBgMusic && audioInputIdx !== -1) {
    filterComplexParts.push(`[${audioInputIdx}:a]volume=${Math.max(0, Math.min(1, editorConfig.bgMusicVolume)).toFixed(2)}[aout]`);
  } else if (audioInputIdx !== -1) {
    filterComplexParts.push(`[${audioInputIdx}:a]acopy[aout]`);
  }

  args.push(
    '-filter_complex', filterComplexParts.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', resolution === '4k' ? '19' : '21',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    '-progress', 'pipe:1',
    outputPath,
  );

  await new Promise<void>((resolve, reject) => {
    const proc = spawn('ffmpeg', args);
    let stderrBuf = '';

    proc.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8');
      const match = text.match(/out_time_ms=(\d+)/);
      if (match) {
        const outSec = Number(match[1]) / 1_000_000;
        const pct = Math.min(99, Math.max(2, Math.round((outSec / clipDuration) * 100)));
        onProgress(pct);
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf-8');
      if (stderrBuf.length > 4000) stderrBuf = stderrBuf.slice(-4000);
    });

    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(outputPath)) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`FFmpeg gagal (kode ${code}): ${stderrBuf.slice(-600)}`));
      }
    });
  });
}

export async function mergeClipsWithFFmpeg(
  inputPaths: string[],
  outputPath: string,
  workDir: string,
): Promise<void> {
  if (inputPaths.length === 0) {
    throw new Error('Tidak ada klip untuk digabungkan.');
  }
  if (inputPaths.length === 1) {
    fs.copyFileSync(inputPaths[0], outputPath);
    return;
  }

  fs.mkdirSync(workDir, { recursive: true });
  const listFile = path.join(workDir, 'concat_list.txt');
  const normalizedInputs: string[] = [];

  for (let i = 0; i < inputPaths.length; i++) {
    const normPath = path.join(workDir, `norm_${i}.mp4`);
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', inputPaths[i],
      '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-ar', '44100',
      '-ac', '2',
      normPath,
    ]);
    normalizedInputs.push(normPath);
  }

  fs.writeFileSync(
    listFile,
    normalizedInputs.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
    'utf-8',
  );

  await execFileAsync('ffmpeg', [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', listFile,
    '-c', 'copy',
    '-movflags', '+faststart',
    outputPath,
  ]);
}
