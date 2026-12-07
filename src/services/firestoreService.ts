import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ExportRecord,
  UserProfile,
  VideoClip,
  VideoProject,
} from '../types/viralcut';

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const defaultProfile: UserProfile = {
      uid: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'Kreator').slice(0, 100),
      email: (user.email || 'user@viralcut.app').slice(0, 160),
      preferredLanguage: 'id',
      defaultResolution: '1080p',
      defaultFps: 30,
      defaultClipDuration: 30,
      premiumEnabled: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, defaultProfile);
    return defaultProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserSettings(
  uid: string,
  updates: Pick<
    UserProfile,
    'displayName' | 'preferredLanguage' | 'defaultResolution' | 'defaultFps' | 'defaultClipDuration' | 'premiumEnabled'
  >,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      displayName: updates.displayName.slice(0, 100) || 'Kreator',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAnalyzedProject(
  project: Omit<VideoProject, 'createdAt' | 'updatedAt'>,
  clips: VideoClip[],
): Promise<void> {
  const path = `projects/${project.id}`;
  try {
    const batch = writeBatch(db);
    const projectRef = doc(db, 'projects', project.id);
    batch.set(projectRef, {
      ...project,
      title: project.title.slice(0, 175),
      fileName: project.fileName.slice(0, 195),
      sourceYoutubeUrl: (project.sourceYoutubeUrl || '').slice(0, 290),
      youtubeChannel: (project.youtubeChannel || '').slice(0, 135),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const clip of clips) {
      const clipRef = doc(db, 'projects', project.id, 'clips', clip.id);
      batch.set(clipRef, {
        ...clip,
        title: clip.title.slice(0, 175),
        scoreReason: clip.scoreReason.slice(0, 1150),
        improvementTips: clip.improvementTips.slice(0, 1150),
        selectedHook: clip.selectedHook.slice(0, 235),
        hooks: clip.hooks.slice(0, 8),
        subtitles: clip.subtitles.slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProjectYouTubeLink(
  projectId: string,
  payload: {
    sourceYoutubeUrl: string;
    youtubeChannel: string;
    title?: string;
  },
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    const updates: Record<string, unknown> = {
      sourceYoutubeUrl: payload.sourceYoutubeUrl.slice(0, 290),
      youtubeChannel: payload.youtubeChannel.slice(0, 135),
      updatedAt: serverTimestamp(),
    };
    if (payload.title && payload.title.trim()) {
      updates.title = payload.title.trim().slice(0, 175);
    }
    await updateDoc(doc(db, 'projects', projectId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateClipInFirestore(
  projectId: string,
  clipId: string,
  patch: Pick<
    VideoClip,
    | 'title'
    | 'startSec'
    | 'endSec'
    | 'durationSec'
    | 'selectedHook'
    | 'aspectRatio'
    | 'templateId'
    | 'editorConfig'
    | 'subtitles'
  >,
): Promise<void> {
  const path = `projects/${projectId}/clips/${clipId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'clips', clipId), {
      ...patch,
      title: patch.title.slice(0, 175),
      selectedHook: patch.selectedHook.slice(0, 235),
      subtitles: patch.subtitles.slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordExportInFirestore(
  projectId: string,
  record: Omit<ExportRecord, 'createdAt'>,
): Promise<void> {
  const path = `projects/${projectId}/exports/${record.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'projects', projectId, 'exports', record.id), {
      ...record,
      fileName: record.fileName.slice(0, 195),
      downloadPath: record.downloadPath.slice(0, 390),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'projects', projectId), {
      status: 'exported',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserProjects(uid: string): Promise<VideoProject[]> {
  const path = 'projects';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VideoProject);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadProjectClips(projectId: string, uid: string): Promise<VideoClip[]> {
  const path = `projects/${projectId}/clips`;
  try {
    const q = query(
      collection(db, 'projects', projectId, 'clips'),
      where('ownerId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as VideoClip)
      .sort((a, b) => b.viralScore - a.viralScore);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadProjectExports(projectId: string, uid: string): Promise<ExportRecord[]> {
  const path = `projects/${projectId}/exports`;
  try {
    const q = query(
      collection(db, 'projects', projectId, 'exports'),
      where('ownerId', '==', uid),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExportRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteProjectFromFirestore(projectId: string, uid: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    const clips = await loadProjectClips(projectId, uid);
    for (const c of clips) {
      await deleteDoc(doc(db, 'projects', projectId, 'clips', c.id));
    }
    const exportsList = await loadProjectExports(projectId, uid);
    for (const e of exportsList) {
      await deleteDoc(doc(db, 'projects', projectId, 'exports', e.id));
    }
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
