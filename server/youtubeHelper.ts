export interface ParsedYouTubeLink {
  youtubeVideoId: string;
  canonicalUrl: string;
  shortUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
}

export interface YouTubeMetadata extends ParsedYouTubeLink {
  title: string;
  authorName: string;
  authorUrl: string;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function parseYouTubeUrl(rawUrl: unknown): ParsedYouTubeLink {
  if (typeof rawUrl !== 'string') {
    throw new Error('Link YouTube harus berupa teks URL yang valid.');
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    throw new Error('Masukkan link video YouTube yang valid.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error('Format URL YouTube tidak valid.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('URL harus menggunakan protokol http atau https.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) {
    throw new Error('Hanya link resmi YouTube (youtube.com atau youtu.be) yang diperbolehkan.');
  }

  let videoId = '';
  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
    videoId = seg;
  } else {
    const vParam = parsed.searchParams.get('v');
    if (vParam) {
      videoId = vParam;
    } else {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'v')
      ) {
        videoId = parts[1];
      }
    }
  }

  if (!VIDEO_ID_REGEX.test(videoId)) {
    throw new Error('ID video YouTube tidak ditemukan pada link tersebut. Contoh: https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  }

  return {
    youtubeVideoId: videoId,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    shortUrl: `https://youtu.be/${videoId}`,
    embedUrl: `https://www.youtube.com/embed/${videoId}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };
}

export async function fetchYouTubeOEmbed(rawUrl: unknown): Promise<YouTubeMetadata> {
  const parsed = parseYouTubeUrl(rawUrl);
  const oembedEndpoint = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(parsed.canonicalUrl)}`;

  const res = await fetch(oembedEndpoint, {
    signal: AbortSignal.timeout(8000),
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      throw new Error('Video YouTube tidak ditemukan atau bersifat privat/terbatas.');
    }
    throw new Error(`Gagal mengambil informasi video YouTube (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    title?: string;
    author_name?: string;
    author_url?: string;
    thumbnail_url?: string;
  };

  let safeAuthorUrl = '';
  if (typeof data.author_url === 'string') {
    try {
      const u = new URL(data.author_url);
      if (u.protocol === 'https:' && YOUTUBE_HOSTS.has(u.hostname.toLowerCase())) {
        safeAuthorUrl = u.toString();
      }
    } catch {
      safeAuthorUrl = '';
    }
  }

  return {
    ...parsed,
    title: String(data.title || `Video YouTube (${parsed.youtubeVideoId})`).slice(0, 180),
    authorName: String(data.author_name || 'YouTube Creator').slice(0, 120),
    authorUrl: safeAuthorUrl,
    thumbnailUrl: parsed.thumbnailUrl,
  };
}
