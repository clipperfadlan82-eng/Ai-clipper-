const CANONICAL_YOUTUBE_RE = /^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})$/;

export function isSafeYouTubeUrl(url?: string | null): url is string {
  if (typeof url !== 'string') return false;
  return CANONICAL_YOUTUBE_RE.test(url.trim());
}

export function extractYouTubeVideoId(url?: string | null): string | null {
  if (!isSafeYouTubeUrl(url)) return null;
  const match = url.trim().match(CANONICAL_YOUTUBE_RE);
  return match ? match[1] : null;
}

export function buildYouTubeCreditText(params: {
  sourceYoutubeUrl: string;
  youtubeChannel?: string;
  title?: string;
}): string {
  const parts: string[] = [];
  if (params.title) {
    parts.push(`Sumber video asli: ${params.title}`);
  } else {
    parts.push('Sumber video asli:');
  }
  if (params.youtubeChannel) {
    parts.push(`Channel: ${params.youtubeChannel}`);
  }
  parts.push(`Tonton full video di YouTube: ${params.sourceYoutubeUrl}`);
  return parts.join('\n');
}
