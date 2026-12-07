import fs from 'fs';
import { GoogleGenAI, Type } from '@google/genai';
import type { SubtitleSegment } from './ffmpegEngine.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi di Secrets panel AI Studio.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface AnalyzedClipResult {
  title: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  viralScore: number;
  viralTier: string;
  scoreReason: string;
  improvementTips: string;
  scoreBreakdown: {
    hook3s: number;
    contentAppeal: number;
    retention: number;
    clarity: number;
    emotionCuriosity: number;
    engagement: number;
    durationFit: number;
    audioVisualQuality: number;
  };
  hooks: string[];
  subtitles: SubtitleSegment[];
}

export interface VideoAnalysisOutput {
  summary: string;
  detectedLanguage: 'id' | 'en';
  clips: AnalyzedClipResult[];
}

function getTierFromScore(score: number): string {
  if (score >= 90) return 'Potensi sangat tinggi';
  if (score >= 80) return 'Potensi tinggi';
  if (score >= 70) return 'Potensi bagus';
  return 'Potensi sedang';
}

export async function analyzeVideoWithGemini(params: {
  durationSec: number;
  width: number;
  height: number;
  language: 'id' | 'en';
  targetDurations: number[];
  templateId: string;
  audioPath: string | null;
  keyframePaths: string[];
}): Promise<VideoAnalysisOutput> {
  const ai = getAiClient();
  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.audioPath && fs.existsSync(params.audioPath)) {
    const audioBytes = fs.readFileSync(params.audioPath);
    if (audioBytes.length <= 18 * 1024 * 1024) {
      parts.push({
        inlineData: {
          mimeType: 'audio/mp3',
          data: audioBytes.toString('base64'),
        },
      });
    }
  }

  for (const framePath of params.keyframePaths.slice(0, 8)) {
    if (fs.existsSync(framePath)) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: fs.readFileSync(framePath).toString('base64'),
        },
      });
    }
  }

  const durationsText = params.targetDurations.join(', ');
  const langLabel = params.language === 'id' ? 'Bahasa Indonesia' : 'English';

  const prompt = `Anda adalah editor video profesional dan analis algoritma TikTok, Instagram Reels, dan YouTube Shorts untuk aplikasi VIRALCUT AI.

Tugas Anda:
Analisis konten audio/percakapan dan frame visual video berikut:
- Durasi total video: ${params.durationSec.toFixed(1)} detik.
- Resolusi asli: ${params.width}x${params.height}.
- Template gaya target: ${params.templateId}.
- Bahasa subtitle utama: ${langLabel}.
- Preferensi durasi klip yang diminta pengguna: ${durationsText} detik.

Instruksi penting:
1. Deteksi momen paling menarik, perubahan topik, kalimat penting, lucu, kontroversial, inspiratif, mengejutkan, serta perubahan ekspresi/aktivitas visual.
2. Buat 3 sampai 5 rekomendasi klip terbaik dengan rentang waktu (startSec, endSec) yang VALID dan berada di dalam [0, ${params.durationSec.toFixed(1)}]. Jika durasi video lebih pendek dari target durasi, sesuaikan durasi klip secara proporsional agar tidak melebihi ${params.durationSec.toFixed(1)} detik.
3. Hitung Viral Score (0-100) untuk setiap klip berdasarkan 8 faktor:
   - hook3s (kekuatan hook 3 detik pertama)
   - contentAppeal (daya tarik isi video)
   - retention (potensi membuat penonton bertahan)
   - clarity (kejelasan pesan)
   - emotionCuriosity (emosi dan rasa penasaran)
   - engagement (potensi interaksi dan komentar)
   - durationFit (kesesuaian durasi)
   - audioVisualQuality (kualitas audio dan visual)
4. Berikan alasan skor (scoreReason) dan rekomendasi peningkatan skor (improvementTips) dalam bahasa Indonesia yang jelas.
5. Buat 4 rekomendasi hook pembuka yang kuat (hooks) untuk setiap klip (contoh gaya: "Jangan sampai kamu melewatkan ini!", "Ternyata selama ini banyak orang salah paham!", "Ini alasan kenapa kamu harus tahu!", "Fakta yang jarang diketahui!").
6. Hasilkan segmen subtitle yang tersinkronisasi dengan audio/konten di rentang klip tersebut (dalam ${langLabel}), termasuk 1 kata penting yang disorot (highlightWord) per segmen.`;

  parts.push({ text: prompt });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          detectedLanguage: { type: Type.STRING, enum: ['id', 'en'] },
          clips: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                startSec: { type: Type.NUMBER },
                endSec: { type: Type.NUMBER },
                viralScore: { type: Type.INTEGER },
                scoreReason: { type: Type.STRING },
                improvementTips: { type: Type.STRING },
                scoreBreakdown: {
                  type: Type.OBJECT,
                  properties: {
                    hook3s: { type: Type.INTEGER },
                    contentAppeal: { type: Type.INTEGER },
                    retention: { type: Type.INTEGER },
                    clarity: { type: Type.INTEGER },
                    emotionCuriosity: { type: Type.INTEGER },
                    engagement: { type: Type.INTEGER },
                    durationFit: { type: Type.INTEGER },
                    audioVisualQuality: { type: Type.INTEGER },
                  },
                },
                hooks: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                subtitles: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      startSec: { type: Type.NUMBER },
                      endSec: { type: Type.NUMBER },
                      text: { type: Type.STRING },
                      highlightWord: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  return normalizeVideoAnalysisOutput(rawText, params.durationSec, params.targetDurations);
}

function normalizeVideoAnalysisOutput(
  rawText: string,
  durationSec: number,
  targetDurations: number[],
): VideoAnalysisOutput {
  const parsed = JSON.parse(rawText) as {
    summary?: string;
    detectedLanguage?: 'id' | 'en';
    clips?: Array<Partial<AnalyzedClipResult>>;
  };

  const maxDur = Math.max(2, Math.min(43200, durationSec));
  const safeClips: AnalyzedClipResult[] = (parsed.clips || []).slice(0, 6).map((c, idx) => {
    const startSec = Math.max(0, Math.min(maxDur - 1.5, Number(c.startSec ?? 0)));
    const rawEnd = Number(c.endSec ?? Math.min(maxDur, startSec + (targetDurations[0] || 30)));
    const boundedEnd = Math.min(startSec + 590, rawEnd);
    const endSec = Math.max(startSec + 1.5, Math.min(maxDur, boundedEnd));
    const viralScore = Math.max(10, Math.min(99, Math.round(Number(c.viralScore ?? 75))));

    const sb = c.scoreBreakdown || ({} as AnalyzedClipResult['scoreBreakdown']);
    const clamp100 = (n: unknown) => Math.max(10, Math.min(100, Math.round(Number(n ?? viralScore))));

    const subtitles: SubtitleSegment[] = (c.subtitles || []).map((s) => {
      const sStart = Math.max(startSec, Math.min(endSec - 0.3, Number(s.startSec ?? startSec)));
      const sEnd = Math.max(sStart + 0.3, Math.min(endSec, Number(s.endSec ?? endSec)));
      return {
        startSec: Number(sStart.toFixed(2)),
        endSec: Number(sEnd.toFixed(2)),
        text: String(s.text || '').trim(),
        highlightWord: s.highlightWord ? String(s.highlightWord).trim() : '',
      };
    }).filter((s) => s.text.length > 0);

    return {
      title: String(c.title || `Klip Viral #${idx + 1}`).slice(0, 140),
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      durationSec: Number((endSec - startSec).toFixed(2)),
      viralScore,
      viralTier: getTierFromScore(viralScore),
      scoreReason: String(c.scoreReason || 'Momen memiliki hook pembuka yang kuat dan topik relevan.').slice(0, 1000),
      improvementTips: String(c.improvementTips || 'Tambahkan teks hook besar pada 3 detik pertama dan musik latar pelan.').slice(0, 1000),
      scoreBreakdown: {
        hook3s: clamp100(sb.hook3s),
        contentAppeal: clamp100(sb.contentAppeal),
        retention: clamp100(sb.retention),
        clarity: clamp100(sb.clarity),
        emotionCuriosity: clamp100(sb.emotionCuriosity),
        engagement: clamp100(sb.engagement),
        durationFit: clamp100(sb.durationFit),
        audioVisualQuality: clamp100(sb.audioVisualQuality),
      },
      hooks: (c.hooks && c.hooks.length > 0
        ? c.hooks.slice(0, 5).map((h) => String(h).slice(0, 200))
        : [
            'Jangan sampai kamu melewatkan ini!',
            'Ternyata selama ini banyak orang salah paham!',
            'Ini alasan kenapa kamu harus tahu!',
            'Fakta yang jarang diketahui!',
          ]),
      subtitles,
    };
  });

  return {
    summary: String(parsed.summary || 'Analisis video selesai.'),
    detectedLanguage: parsed.detectedLanguage === 'en' ? 'en' : 'id',
    clips: safeClips,
  };
}

function extractJsonObjectFromText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) return trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return '{}';
}

export async function analyzeYouTubeLinkWithGemini(params: {
  canonicalUrl: string;
  title: string;
  authorName: string;
  language: 'id' | 'en';
  targetDurations: number[];
  templateId: string;
}): Promise<VideoAnalysisOutput & { estimatedDurationSec: number }> {
  const ai = getAiClient();
  const durationsText = params.targetDurations.join(', ');
  const langLabel = params.language === 'id' ? 'Bahasa Indonesia' : 'English';

  const prompt = `Anda adalah editor video profesional dan analis algoritma TikTok, Instagram Reels, dan YouTube Shorts untuk aplikasi VIRALCUT AI.

Tugas Anda:
Analisis video YouTube berikut secara menyeluruh:
- Judul YouTube: ${params.title}
- Channel: ${params.authorName}
- URL Asli: ${params.canonicalUrl}
- Template gaya target: ${params.templateId}.
- Bahasa subtitle utama: ${langLabel}.
- Preferensi durasi klip yang diminta pengguna: ${durationsText} detik.

Instruksi penting:
1. Perkirakan total durasi video dalam detik (estimatedDurationSec) secara akurat dari video YouTube tersebut.
2. Deteksi 3 sampai 5 momen paling menarik (perubahan topik, kalimat penting, lucu, kontroversial, inspiratif, mengejutkan, serta ekspresi visual) dengan timestamp startSec dan endSec yang VALID sesuai isi video.
3. Hitung Viral Score (0-100) berdasarkan 8 faktor (hook3s, contentAppeal, retention, clarity, emotionCuriosity, engagement, durationFit, audioVisualQuality).
4. Berikan alasan skor (scoreReason) dan rekomendasi peningkatan skor (improvementTips) dalam bahasa Indonesia yang jelas.
5. Buat 4 rekomendasi hook pembuka yang kuat (hooks) untuk setiap klip.
6. Hasilkan segmen subtitle yang tersinkronisasi dengan percakapan di rentang klip tersebut (dalam ${langLabel}), termasuk 1 highlightWord per segmen.`;

  let rawText = '{}';
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            fileData: {
              fileUri: params.canonicalUrl,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            estimatedDurationSec: { type: Type.NUMBER },
            summary: { type: Type.STRING },
            detectedLanguage: { type: Type.STRING, enum: ['id', 'en'] },
            clips: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  startSec: { type: Type.NUMBER },
                  endSec: { type: Type.NUMBER },
                  viralScore: { type: Type.INTEGER },
                  scoreReason: { type: Type.STRING },
                  improvementTips: { type: Type.STRING },
                  scoreBreakdown: {
                    type: Type.OBJECT,
                    properties: {
                      hook3s: { type: Type.INTEGER },
                      contentAppeal: { type: Type.INTEGER },
                      retention: { type: Type.INTEGER },
                      clarity: { type: Type.INTEGER },
                      emotionCuriosity: { type: Type.INTEGER },
                      engagement: { type: Type.INTEGER },
                      durationFit: { type: Type.INTEGER },
                      audioVisualQuality: { type: Type.INTEGER },
                    },
                  },
                  hooks: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  subtitles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        startSec: { type: Type.NUMBER },
                        endSec: { type: Type.NUMBER },
                        text: { type: Type.STRING },
                        highlightWord: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    rawText = extractJsonObjectFromText(response.text ?? '{}');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isAuthOrQuotaError =
      msg.includes('API_KEY_INVALID') ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      msg.includes('API key not valid');
    if (isAuthOrQuotaError) {
      throw err;
    }

    const fallbackPrompt = `${prompt}

Balas HANYA dengan objek JSON valid (tanpa teks tambahan) berstruktur:
{
  "estimatedDurationSec": number,
  "summary": string,
  "detectedLanguage": "id" | "en",
  "clips": [
    {
      "title": string,
      "startSec": number,
      "endSec": number,
      "viralScore": number,
      "scoreReason": string,
      "improvementTips": string,
      "scoreBreakdown": { "hook3s": number, "contentAppeal": number, "retention": number, "clarity": number, "emotionCuriosity": number, "engagement": number, "durationFit": number, "audioVisualQuality": number },
      "hooks": string[],
      "subtitles": [{ "startSec": number, "endSec": number, "text": string, "highlightWord": string }]
    }
  ]
}`;

    const fallbackRes = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fallbackPrompt,
      config: {
        tools: [{ urlContext: {} }, { googleSearch: {} }],
      },
    });
    rawText = extractJsonObjectFromText(fallbackRes.text ?? '{}');
  }

  const parsedRaw = JSON.parse(rawText) as {
    estimatedDurationSec?: number;
    clips?: Array<{ endSec?: number }>;
  };
  const maxClipEnd = (parsedRaw.clips || []).reduce((acc, c) => Math.max(acc, Number(c.endSec || 0)), 0);
  const estimatedDurationSec = Math.min(43200, Math.max(30, Number(parsedRaw.estimatedDurationSec || 0), maxClipEnd, 120));
  const normalized = normalizeVideoAnalysisOutput(rawText, estimatedDurationSec, params.targetDurations);
  return {
    ...normalized,
    estimatedDurationSec,
  };
}

export async function transcribeAudioClipWithGemini(params: {
  audioPath: string;
  startSec: number;
  endSec: number;
  language: 'id' | 'en';
}): Promise<SubtitleSegment[]> {
  const ai = getAiClient();
  const audioBytes = fs.readFileSync(params.audioPath);

  const transcribeRes = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: 'audio/mp3',
            data: audioBytes.toString('base64'),
          },
        },
        {
          text: `Transkripsikan suara pada audio ini dengan akurat dalam bahasa ${
            params.language === 'id' ? 'Indonesia' : 'Inggris'
          }.`,
        },
      ],
    },
  });

  const fullTranscript = (transcribeRes.text || '').trim();
  const clipDur = Math.max(1, params.endSec - params.startSec);

  const segmentRes = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: 'audio/mp3',
            data: audioBytes.toString('base64'),
          },
        },
        {
          text: `Berikut adalah transkrip audio klip berdurasi ${clipDur.toFixed(1)} detik (mulai ${params.startSec.toFixed(
            1,
          )}s sampai ${params.endSec.toFixed(1)}s):
"${fullTranscript}"

Pecah transkrip tersebut menjadi segmen subtitle pendek (maksimal 6-8 kata per segmen) dengan timestamp startSec dan endSec yang akurat antara ${params.startSec.toFixed(
            2,
          )} dan ${params.endSec.toFixed(2)}, serta pilih 1 kata kunci penting sebagai highlightWord pada setiap segmen.`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            startSec: { type: Type.NUMBER },
            endSec: { type: Type.NUMBER },
            text: { type: Type.STRING },
            highlightWord: { type: Type.STRING },
          },
        },
      },
    },
  });

  const parsed = JSON.parse((segmentRes.text ?? '[]').trim()) as Array<Partial<SubtitleSegment>>;
  return parsed
    .map((s) => {
      const sStart = Math.max(params.startSec, Math.min(params.endSec - 0.2, Number(s.startSec ?? params.startSec)));
      const sEnd = Math.max(sStart + 0.2, Math.min(params.endSec, Number(s.endSec ?? params.endSec)));
      return {
        startSec: Number(sStart.toFixed(2)),
        endSec: Number(sEnd.toFixed(2)),
        text: String(s.text || '').trim(),
        highlightWord: String(s.highlightWord || '').trim(),
      };
    })
    .filter((s) => s.text.length > 0);
}

export async function generateHooksWithGemini(params: {
  clipTitle: string;
  transcriptText: string;
  templateId: string;
  language: 'id' | 'en';
}): Promise<string[]> {
  const ai = getAiClient();
  const res = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Buat 5 kalimat hook pembuka video pendek (maksimal 10 kata per hook) yang sangat memancing rasa penasaran untuk 3 detik pertama di TikTok/Reels/Shorts.
Judul klip: ${params.clipTitle}
Template konten: ${params.templateId}
Bahasa: ${params.language === 'id' ? 'Bahasa Indonesia' : 'English'}
Ringkasan isi: ${params.transcriptText || params.clipTitle}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
    },
  });

  const hooks = JSON.parse((res.text ?? '[]').trim()) as string[];
  return hooks.slice(0, 6).map((h) => String(h).trim()).filter(Boolean);
}
