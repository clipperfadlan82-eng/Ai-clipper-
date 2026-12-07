import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  Captions,
  History,
  LayoutTemplate,
  Loader2,
  Menu,
  Scissors,
  Settings,
  Sliders,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { AutoClipperView } from './components/AutoClipperView';
import { HistoryView } from './components/HistoryView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RecommendationsView } from './components/RecommendationsView';
import { SettingsView } from './components/SettingsView';
import { SubtitleView } from './components/SubtitleView';
import { TemplatesView } from './components/TemplatesView';
import { UploadView } from './components/UploadView';
import { VideoEditorView } from './components/VideoEditorView';
import { ViralScoreView } from './components/ViralScoreView';
import { EDITING_TEMPLATES, getTemplateById, type EditingTemplate } from './data/templates';
import { auth, googleProvider } from './firebase';
import {
  analyzeVideoOnServer,
  analyzeYouTubeLinkOnServer,
  checkRenderJobStatus,
  generateHooksOnServer,
  mergeClipsOnServer,
  refreshVideoStreamToken,
  resolveYouTubeUrl,
  startRenderJob,
  transcribeClipOnServer,
  uploadVideoWithProgress,
} from './services/apiClient';
import {
  deleteProjectFromFirestore,
  ensureUserProfile,
  loadProjectClips,
  loadUserProjects,
  recordExportInFirestore,
  saveAnalyzedProject,
  updateClipInFirestore,
  updateProjectYouTubeLink,
  updateUserSettings,
} from './services/firestoreService';
import type {
  DashboardTab,
  ExportFps,
  ExportResolution,
  UploadedVideoInfo,
  UserProfile,
  VideoClip,
  VideoProject,
  YouTubeVideoMeta,
} from './types/viralcut';

const NAV_ITEMS: Array<{
  id: DashboardTab;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}> = [
  { id: 'upload', label: 'Upload Video', shortLabel: 'Upload', icon: <UploadCloud className="h-4 w-4" /> },
  { id: 'autoclipper', label: 'AI Auto Clipper', shortLabel: 'Clipper', icon: <Scissors className="h-4 w-4" /> },
  { id: 'recommendations', label: 'Rekomendasi Klip', shortLabel: 'Klip', icon: <Sparkles className="h-4 w-4" /> },
  { id: 'viralscore', label: 'Viral Score', shortLabel: 'Skor', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'subtitle', label: 'Subtitle Otomatis', shortLabel: 'Subtitle', icon: <Captions className="h-4 w-4" /> },
  { id: 'editor', label: 'Video Editor', shortLabel: 'Editor', icon: <Sliders className="h-4 w-4" /> },
  { id: 'templates', label: 'Template', shortLabel: 'Template', icon: <LayoutTemplate className="h-4 w-4" /> },
  { id: 'history', label: 'Riwayat Proyek', shortLabel: 'Riwayat', icon: <History className="h-4 w-4" /> },
  { id: 'settings', label: 'Pengaturan', shortLabel: 'Atur', icon: <Settings className="h-4 w-4" /> },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>('upload');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [uploadedVideo, setUploadedVideo] = useState<UploadedVideoInfo | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [youtubeUrlInput, setYoutubeUrlInput] = useState('');
  const [youtubeMeta, setYoutubeMeta] = useState<YouTubeVideoMeta | null>(null);
  const [isResolvingYouTube, setIsResolvingYouTube] = useState(false);
  const [analysisSummary, setAnalysisSummary] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [language, setLanguage] = useState<'id' | 'en'>('id');
  const [selectedDurations, setSelectedDurations] = useState<number[]>([30, 45, 60]);
  const [customDuration, setCustomDuration] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(EDITING_TEMPLATES[0].id);

  const [activeProject, setActiveProject] = useState<VideoProject | null>(null);
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);

  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(false);

  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);

  const clipSaveTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const refreshProjects = useCallback(async (uid: string) => {
    setIsLoadingProjects(true);
    try {
      const list = await loadUserProjects(uid);
      setProjects(list);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        void ensureUserProfile(u)
          .then((prof) => {
            setProfile(prof);
            setLanguage(prof.preferredLanguage);
            setSelectedDurations([prof.defaultClipDuration]);
          })
          .catch((e) => setAuthError(e instanceof Error ? e.message : String(e)));
        void refreshProjects(u.uid);
      } else {
        setProfile(null);
        setProjects([]);
      }
    });
    return unsub;
  }, [refreshProjects]);

  const activeClip = useMemo(
    () => clips.find((c) => c.id === activeClipId) || clips[0] || null,
    [clips, activeClipId],
  );

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUploadedVideo(null);
    setActiveProject(null);
    setClips([]);
    setActiveClipId(null);
  };

  const handleSelectFile = async (file: File) => {
    setErrorMsg(null);
    setIsUploading(true);
    setUploadProgress(0);
    try {
      const info = await uploadVideoWithProgress(file, (pct) => setUploadProgress(pct));
      setUploadedVideo({
        ...info,
        sourceYoutubeUrl: youtubeMeta?.canonicalUrl || info.sourceYoutubeUrl,
        youtubeChannel: youtubeMeta?.authorName || info.youtubeChannel,
      });
      setActiveProject(null);
      setClips([]);
      setActiveClipId(null);
      showToast('Video berhasil diupload dan siap dianalisis AI.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengupload video.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleResolveYouTube = async () => {
    if (!youtubeUrlInput.trim()) return;
    setErrorMsg(null);
    setIsResolvingYouTube(true);
    try {
      const meta = await resolveYouTubeUrl(youtubeUrlInput.trim());
      setYoutubeMeta(meta);
      setYoutubeUrlInput(meta.canonicalUrl);
      showToast(`Link YouTube tertaut: ${meta.title}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memeriksa link YouTube.');
    } finally {
      setIsResolvingYouTube(false);
    }
  };

  const handleClearYouTube = () => {
    setYoutubeUrlInput('');
    setYoutubeMeta(null);
  };

  const toggleDuration = (sec: number) => {
    setSelectedDurations((prev) =>
      prev.includes(sec) ? (prev.length > 1 ? prev.filter((x) => x !== sec) : prev) : [...prev, sec],
    );
  };

  const handleStartAnalyze = async () => {
    if (!uploadedVideo || !user) return;
    setErrorMsg(null);
    setIsAnalyzing(true);
    setActiveTab('autoclipper');

    const parsedCustom = Number(customDuration);
    const targetDurations =
      Number.isFinite(parsedCustom) && parsedCustom >= 10 && parsedCustom <= 180
        ? [...selectedDurations, Math.round(parsedCustom)]
        : selectedDurations;

    try {
      const result = await analyzeVideoOnServer(uploadedVideo.videoId, {
        language,
        targetDurations,
        templateId: selectedTemplateId,
      });

      const template = getTemplateById(selectedTemplateId);
      const projectId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const builtClips: VideoClip[] = result.clips.map((c, idx) => ({
        id: `clip_${Date.now()}_${idx + 1}`,
        projectId,
        ownerId: user.uid,
        title: c.title,
        startSec: c.startSec,
        endSec: c.endSec,
        durationSec: c.durationSec,
        viralScore: c.viralScore,
        viralTier: c.viralTier,
        scoreReason: c.scoreReason,
        improvementTips: c.improvementTips,
        scoreBreakdown: c.scoreBreakdown,
        hooks: c.hooks,
        selectedHook: c.hooks[0] || template.sampleHook,
        aspectRatio: template.aspectRatio,
        templateId: template.id,
        editorConfig: structuredClone(template.editorConfig),
        subtitles: c.subtitles,
      }));

      builtClips.sort((a, b) => b.viralScore - a.viralScore);

      const topScore = builtClips.length > 0 ? builtClips[0].viralScore : 0;
      const newProject: Omit<VideoProject, 'createdAt' | 'updatedAt'> = {
        id: projectId,
        ownerId: user.uid,
        title:
          youtubeMeta?.title ||
          uploadedVideo.originalName.replace(/\.[^.]+$/, '') ||
          'Proyek Video Baru',
        sourceVideoId: uploadedVideo.videoId,
        fileName: uploadedVideo.originalName,
        durationSec: uploadedVideo.durationSec,
        width: uploadedVideo.width,
        height: uploadedVideo.height,
        fileSizeBytes: uploadedVideo.fileSizeBytes,
        language,
        status: 'analyzed',
        clipsCount: builtClips.length,
        topViralScore: topScore,
        templateId: selectedTemplateId,
        sourceYoutubeUrl: youtubeMeta?.canonicalUrl || uploadedVideo.sourceYoutubeUrl || '',
        youtubeChannel: youtubeMeta?.authorName || uploadedVideo.youtubeChannel || '',
      };

      await saveAnalyzedProject(newProject, builtClips);
      setActiveProject(newProject);
      setClips(builtClips);
      setActiveClipId(builtClips[0]?.id || null);
      setAnalysisSummary(result.summary);
      await refreshProjects(user.uid);
      showToast(`${builtClips.length} klip rekomendasi viral berhasil dibuat.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Analisis AI gagal.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAnalyzeYouTube = async () => {
    const targetUrl = youtubeMeta?.canonicalUrl || youtubeUrlInput.trim();
    if (!targetUrl || !user) return;
    setErrorMsg(null);
    setIsAnalyzing(true);
    setActiveTab('autoclipper');

    const parsedCustom = Number(customDuration);
    const targetDurations =
      Number.isFinite(parsedCustom) && parsedCustom >= 10 && parsedCustom <= 180
        ? [...selectedDurations, Math.round(parsedCustom)]
        : selectedDurations;

    try {
      const result = await analyzeYouTubeLinkOnServer({
        url: targetUrl,
        language,
        targetDurations,
        templateId: selectedTemplateId,
      });

      setYoutubeMeta(result.youtubeMeta);
      const template = getTemplateById(selectedTemplateId);
      const projectId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const builtClips: VideoClip[] = result.clips.map((c, idx) => ({
        id: `clip_${Date.now()}_${idx + 1}`,
        projectId,
        ownerId: user.uid,
        title: c.title,
        startSec: c.startSec,
        endSec: c.endSec,
        durationSec: c.durationSec,
        viralScore: c.viralScore,
        viralTier: c.viralTier,
        scoreReason: c.scoreReason,
        improvementTips: c.improvementTips,
        scoreBreakdown: c.scoreBreakdown,
        hooks: c.hooks,
        selectedHook: c.hooks[0] || template.sampleHook,
        aspectRatio: template.aspectRatio,
        templateId: template.id,
        editorConfig: structuredClone(template.editorConfig),
        subtitles: c.subtitles,
      }));

      builtClips.sort((a, b) => b.viralScore - a.viralScore);
      const topScore = builtClips.length > 0 ? builtClips[0].viralScore : 0;

      const newProject: Omit<VideoProject, 'createdAt' | 'updatedAt'> = {
        id: projectId,
        ownerId: user.uid,
        title: result.youtubeMeta.title || 'Proyek YouTube AI',
        sourceVideoId: `yt_${result.youtubeMeta.youtubeVideoId}`,
        fileName: `${result.youtubeMeta.youtubeVideoId}.mp4`,
        durationSec: result.estimatedDurationSec,
        width: 1920,
        height: 1080,
        fileSizeBytes: 0,
        language,
        status: 'analyzed',
        clipsCount: builtClips.length,
        topViralScore: topScore,
        templateId: selectedTemplateId,
        sourceYoutubeUrl: result.youtubeMeta.canonicalUrl,
        youtubeChannel: result.youtubeMeta.authorName,
      };

      await saveAnalyzedProject(newProject, builtClips);
      setActiveProject(newProject);
      setUploadedVideo(null);
      setClips(builtClips);
      setActiveClipId(builtClips[0]?.id || null);
      setAnalysisSummary(result.summary);
      await refreshProjects(user.uid);
      showToast(`${builtClips.length} klip rekomendasi viral dari YouTube berhasil dibuat.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Analisis link YouTube gagal.');
      setActiveTab('upload');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleUpdateProjectYouTubeLink = async (rawUrl: string) => {
    if (!activeProject || !user) return;
    if (!rawUrl.trim()) {
      await updateProjectYouTubeLink(activeProject.id, {
        sourceYoutubeUrl: '',
        youtubeChannel: '',
      });
      setActiveProject({ ...activeProject, sourceYoutubeUrl: '', youtubeChannel: '' });
      await refreshProjects(user.uid);
      showToast('Tautan YouTube dihapus dari proyek.');
      return;
    }

    const meta = await resolveYouTubeUrl(rawUrl.trim());
    await updateProjectYouTubeLink(activeProject.id, {
      sourceYoutubeUrl: meta.canonicalUrl,
      youtubeChannel: meta.authorName,
    });
    setActiveProject({
      ...activeProject,
      sourceYoutubeUrl: meta.canonicalUrl,
      youtubeChannel: meta.authorName,
    });
    setYoutubeMeta(meta);
    await refreshProjects(user.uid);
    showToast('Link asli YouTube berhasil diperbarui.');
  };

  const handleUpdateClip = useCallback(
    (patch: Partial<VideoClip>) => {
      if (!activeClip || !activeProject) return;
      const updatedClip: VideoClip = { ...activeClip, ...patch };
      setClips((prev) => prev.map((c) => (c.id === activeClip.id ? updatedClip : c)));

      if (clipSaveTimerRef.current) {
        window.clearTimeout(clipSaveTimerRef.current);
      }
      clipSaveTimerRef.current = window.setTimeout(() => {
        void updateClipInFirestore(activeProject.id, updatedClip.id, {
          title: updatedClip.title,
          startSec: updatedClip.startSec,
          endSec: updatedClip.endSec,
          durationSec: updatedClip.durationSec,
          selectedHook: updatedClip.selectedHook,
          aspectRatio: updatedClip.aspectRatio,
          templateId: updatedClip.templateId,
          editorConfig: updatedClip.editorConfig,
          subtitles: updatedClip.subtitles,
        });
      }, 1100);
    },
    [activeClip, activeProject],
  );

  const handleTranscribeAI = async (sttLang: 'id' | 'en') => {
    if (!activeClip || !activeProject) return;
    const videoId = uploadedVideo?.videoId || activeProject.sourceVideoId;
    const newSubs = await transcribeClipOnServer(videoId, {
      startSec: activeClip.startSec,
      endSec: activeClip.endSec,
      language: sttLang,
    });
    handleUpdateClip({ subtitles: newSubs });
    showToast(`Subtitle otomatis (${newSubs.length} baris) berhasil dibuat.`);
  };

  const handleGenerateHooks = async () => {
    if (!activeClip) return;
    const transcriptText = activeClip.subtitles.map((s) => s.text).join(' ');
    const newHooks = await generateHooksOnServer({
      clipTitle: activeClip.title,
      transcriptText,
      templateId: activeClip.templateId,
      language,
    });
    if (newHooks.length > 0) {
      handleUpdateClip({
        hooks: newHooks,
        selectedHook: newHooks[0],
      });
      showToast('Rekomendasi hook baru berhasil dibuat oleh AI.');
    }
  };

  const handleApplyTemplate = (template: EditingTemplate) => {
    setSelectedTemplateId(template.id);
    if (activeClip) {
      handleUpdateClip({
        templateId: template.id,
        aspectRatio: template.aspectRatio,
        editorConfig: structuredClone(template.editorConfig),
      });
      showToast(`Template "${template.name}" diterapkan ke klip aktif.`);
      setActiveTab('editor');
    } else {
      showToast(`Template "${template.name}" dipilih sebagai default.`);
    }
  };

  const handleExportMp4 = async (params: {
    resolution: ExportResolution;
    fps: ExportFps;
    removeWatermark: boolean;
  }) => {
    if (!activeClip || !activeProject || !user) {
      throw new Error('Tidak ada klip aktif untuk diekspor.');
    }
    const videoId = uploadedVideo?.videoId || activeProject.sourceVideoId;
    setIsRendering(true);
    setRenderProgress(2);

    try {
      const { jobId, exportId } = await startRenderJob({
        videoId,
        clipTitle: activeClip.title,
        startSec: activeClip.startSec,
        endSec: activeClip.endSec,
        aspectRatio: activeClip.aspectRatio,
        resolution: params.resolution,
        fps: params.fps,
        removeWatermark: params.removeWatermark,
        hookText: activeClip.selectedHook,
        subtitles: activeClip.subtitles,
        editorConfig: activeClip.editorConfig,
      });

      while (true) {
        await new Promise((r) => setTimeout(r, 700));
        const st = await checkRenderJobStatus(jobId);
        setRenderProgress(st.progress);
        if (st.status === 'done' && st.downloadUrl && st.fileName) {
          await recordExportInFirestore(activeProject.id, {
            id: exportId,
            projectId: activeProject.id,
            clipId: activeClip.id,
            ownerId: user.uid,
            resolution: params.resolution,
            fps: params.fps,
            fileName: st.fileName,
            fileSizeBytes: st.fileSizeBytes || 0,
            downloadPath: st.downloadUrl,
          });
          await refreshProjects(user.uid);
          showToast('Ekspor MP4 selesai dan siap disimpan ke galeri.');
          return {
            downloadUrl: st.downloadUrl,
            fileName: st.fileName,
            fileSizeBytes: st.fileSizeBytes || 0,
          };
        }
        if (st.status === 'error') {
          throw new Error(st.error || 'Proses rendering FFmpeg gagal.');
        }
      }
    } finally {
      setIsRendering(false);
    }
  };

  const handleMergeSelected = async (clipIds: string[]) => {
    if (!activeProject) return;
    const videoId = uploadedVideo?.videoId || activeProject.sourceVideoId;
    const chosen = clips.filter((c) => clipIds.includes(c.id));
    if (chosen.length < 2) return;

    const res = await mergeClipsOnServer({
      segments: chosen.map((c) => ({
        videoId,
        startSec: c.startSec,
        endSec: c.endSec,
        aspectRatio: c.aspectRatio,
        hookText: c.selectedHook,
        subtitles: c.subtitles,
        editorConfig: c.editorConfig,
      })),
      resolution: '1080p',
      removeWatermark: Boolean(profile?.premiumEnabled),
    });

    const a = document.createElement('a');
    a.href = res.downloadUrl;
    a.download = res.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(`Video gabungan (${res.fileName}) berhasil dirender & diunduh.`);
  };

  const handleOpenProject = async (project: VideoProject) => {
    if (!user) return;
    setActiveProject(project);
    const loadedClips = await loadProjectClips(project.id, user.uid);
    setClips(loadedClips);
    setActiveClipId(loadedClips[0]?.id || null);

    try {
      const media = await refreshVideoStreamToken(project.sourceVideoId);
      setUploadedVideo({
        videoId: project.sourceVideoId,
        originalName: project.fileName,
        durationSec: project.durationSec,
        width: project.width,
        height: project.height,
        fps: 30,
        hasAudio: true,
        codecName: 'h264',
        fileSizeBytes: project.fileSizeBytes,
        streamUrl: media.streamUrl,
        thumbnailUrl: media.thumbnailUrl,
      });
    } catch {
      setUploadedVideo(null);
    }
    setActiveTab('recommendations');
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!user) return;
    await deleteProjectFromFirestore(projectId, user.uid);
    if (activeProject?.id === projectId) {
      setActiveProject(null);
      setClips([]);
      setActiveClipId(null);
    }
    await refreshProjects(user.uid);
    showToast('Proyek dihapus dari riwayat.');
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07070B] text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#07070B] p-6">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#0F1017] p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-sky-500 font-display text-2xl font-bold text-white">
            V
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-white">
            VIRALCUT AI
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Ubah video panjang menjadi klip pendek viral untuk TikTok, Instagram Reels, dan YouTube Shorts lengkap dengan Viral Score AI, subtitle otomatis, dan ekspor MP4.
          </p>

          {authError && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void handleGoogleSignIn()}
            className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-5 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 hover:opacity-95 disabled:opacity-50"
          >
            {isSigningIn ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Masuk dengan Akun Google
          </button>

          <div className="mt-5 flex justify-center">
            <PWAInstallButton />
          </div>
        </div>
      </div>
    );
  }

  const streamUrl = uploadedVideo?.streamUrl || null;
  const maxDur = uploadedVideo?.durationSec || activeProject?.durationSec || 120;

  return (
    <div className="min-h-screen bg-[#07070B] text-slate-100 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/10 bg-[#0B0B11] lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 font-display text-base font-bold text-white">
            V
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            VIRALCUT AI
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-violet-600/20 text-white border border-violet-500/40'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                }`}
              >
                <span className={active ? 'text-sky-400' : 'text-slate-500'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <p className="truncate text-xs font-medium text-slate-200">
            {profile?.displayName || user.displayName || 'Kreator'}
          </p>
          <p className="truncate text-[11px] text-slate-500">{user.email}</p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Top Bar (3-zone contract) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/10 bg-[#07070B]/90 px-4 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-base font-bold text-white whitespace-nowrap lg:hidden">
              VIRALCUT AI
            </span>
            <span className="hidden text-sm font-medium text-slate-300 truncate lg:inline">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className="min-h-[38px] rounded-xl bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
            >
              Video Baru
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-6 lg:p-8">
          {activeTab === 'upload' && (
            <UploadView
              uploadedVideo={uploadedVideo}
              uploadProgress={uploadProgress}
              isUploading={isUploading}
              isAnalyzing={isAnalyzing}
              youtubeUrlInput={youtubeUrlInput}
              youtubeMeta={youtubeMeta}
              isResolvingYouTube={isResolvingYouTube}
              language={language}
              selectedDurations={selectedDurations}
              customDuration={customDuration}
              selectedTemplateId={selectedTemplateId}
              errorMsg={errorMsg}
              onSelectFile={(f) => void handleSelectFile(f)}
              onChangeYouTubeUrlInput={setYoutubeUrlInput}
              onResolveYouTube={() => void handleResolveYouTube()}
              onAnalyzeYouTube={() => void handleAnalyzeYouTube()}
              onClearYouTube={handleClearYouTube}
              onChangeLanguage={setLanguage}
              onToggleDuration={toggleDuration}
              onChangeCustomDuration={setCustomDuration}
              onChangeTemplate={setSelectedTemplateId}
              onStartAnalyze={() => void handleStartAnalyze()}
            />
          )}

          {activeTab === 'autoclipper' && (
            <AutoClipperView
              uploadedVideo={uploadedVideo}
              sourceYoutubeUrl={activeProject?.sourceYoutubeUrl || uploadedVideo?.sourceYoutubeUrl}
              clips={clips}
              isAnalyzing={isAnalyzing}
              analysisSummary={analysisSummary}
              selectedDurations={selectedDurations}
              customDuration={customDuration}
              onToggleDuration={toggleDuration}
              onChangeCustomDuration={setCustomDuration}
              onReanalyze={() => void handleStartAnalyze()}
              onSelectClip={(id) => {
                setActiveClipId(id);
                setActiveTab('viralscore');
              }}
              onOpenEditor={(id) => {
                setActiveClipId(id);
                setActiveTab('editor');
              }}
              onMergeSelected={handleMergeSelected}
              onGoUpload={() => setActiveTab('upload')}
            />
          )}

          {activeTab === 'recommendations' && (
            <RecommendationsView
              clips={clips}
              activeClipId={activeClip?.id || null}
              onSelectClip={setActiveClipId}
              onOpenScore={(id) => {
                setActiveClipId(id);
                setActiveTab('viralscore');
              }}
              onOpenSubtitle={(id) => {
                setActiveClipId(id);
                setActiveTab('subtitle');
              }}
              onOpenEditor={(id) => {
                setActiveClipId(id);
                setActiveTab('editor');
              }}
              onGoUpload={() => setActiveTab('upload')}
            />
          )}

          {activeTab === 'viralscore' && (
            <ViralScoreView
              clips={clips}
              activeClip={activeClip}
              onSelectClip={setActiveClipId}
              onOpenEditor={(id) => {
                setActiveClipId(id);
                setActiveTab('editor');
              }}
            />
          )}

          {activeTab === 'subtitle' && (
            <SubtitleView
              activeClip={activeClip}
              streamUrl={streamUrl}
              sourceYoutubeUrl={activeProject?.sourceYoutubeUrl || uploadedVideo?.sourceYoutubeUrl}
              removeWatermark={Boolean(profile?.premiumEnabled)}
              onUpdateClip={handleUpdateClip}
              onTranscribeAI={handleTranscribeAI}
            />
          )}

          {activeTab === 'editor' && (
            <VideoEditorView
              activeClip={activeClip}
              maxDurationSec={maxDur}
              streamUrl={streamUrl}
              sourceYoutubeUrl={activeProject?.sourceYoutubeUrl || uploadedVideo?.sourceYoutubeUrl}
              youtubeChannel={activeProject?.youtubeChannel || uploadedVideo?.youtubeChannel}
              premiumEnabled={Boolean(profile?.premiumEnabled)}
              defaultResolution={profile?.defaultResolution || '1080p'}
              defaultFps={profile?.defaultFps || 30}
              onUpdateClip={handleUpdateClip}
              onUpdateYouTubeLink={activeProject ? handleUpdateProjectYouTubeLink : undefined}
              onGoUpload={() => setActiveTab('upload')}
              onGenerateHooks={handleGenerateHooks}
              onExportMp4={handleExportMp4}
              renderProgress={renderProgress}
              isRendering={isRendering}
            />
          )}

          {activeTab === 'templates' && (
            <TemplatesView
              activeTemplateId={activeClip?.templateId || selectedTemplateId}
              hasActiveClip={Boolean(activeClip)}
              onApplyTemplate={handleApplyTemplate}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              projects={projects}
              isLoading={isLoadingProjects}
              activeProjectId={activeProject?.id || null}
              onOpenProject={(p) => void handleOpenProject(p)}
              onDeleteProject={(id) => void handleDeleteProject(id)}
            />
          )}

          {activeTab === 'settings' && profile && (
            <SettingsView
              profile={profile}
              onSaveSettings={async (updates) => {
                await updateUserSettings(profile.uid, updates);
                setProfile({ ...profile, ...updates });
                setLanguage(updates.preferredLanguage);
                showToast('Pengaturan akun berhasil disimpan.');
              }}
              onSignOut={() => void handleSignOut()}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb-Zone Nav Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 items-center border-t border-white/10 bg-[#0B0B11]/95 backdrop-blur-md lg:hidden">
        {(['upload', 'autoclipper', 'recommendations', 'editor'] as DashboardTab[]).map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 text-[10px] font-medium ${
                active ? 'text-sky-400' : 'text-slate-400'
              }`}
            >
              {item.icon}
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="flex min-h-[48px] flex-col items-center justify-center gap-1 text-[10px] font-medium text-slate-300"
        >
          <Menu className="h-4 w-4" />
          <span>Menu</span>
        </button>
      </nav>

      {/* Mobile Full Menu Sheet */}
      {mobileSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm lg:hidden">
          <div className="w-full rounded-t-3xl border-t border-white/10 bg-[#0F1017] p-5 pb-8">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-display text-base font-bold text-white">
                Semua Menu VIRALCUT AI
              </span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-white/5 text-slate-300"
                aria-label="Tutup menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileSheetOpen(false);
                  }}
                  className={`flex min-h-[46px] items-center gap-2.5 rounded-xl border px-3.5 text-xs font-semibold ${
                    activeTab === item.id
                      ? 'border-violet-500 bg-violet-600/25 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="fixed right-4 top-16 z-50 rounded-xl border border-sky-500/40 bg-[#101322] px-4 py-2.5 text-xs font-medium text-sky-200 shadow-xl">
          {toastMsg}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
