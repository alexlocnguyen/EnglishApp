import { apiPath, apiUrl } from './api-config';
import { ApiServiceError, isRecord } from './api-errors';
import { getSessionCacheScope, requestApi } from './bff-auth';

export type BackendAnalyzeResult = {
  filename: string;
  target_sentence: string;
  transcribed_text: string;
  score: number;
  feedback: string;
  words_analysis: { word: string; status: string; suggestion?: string }[];
};

export type LiveVoiceTurn = {
  transcript: string;
  translation: string;
  reply: string;
  suggestions: string[];
  feedback: string;
  pronunciationFeedback?: string;
  hasAudio?: boolean;
};

export type TopicVocabulary = {
  level: string;
  verbs: { word: string; definition: string; example: string; sourceUrl?: string }[];
  phrase: { phrase: string; definition: string; example: string; sourceUrl?: string };
};

const ANALYZE_PATH = process.env.EXPO_PUBLIC_AI_ANALYZE_PATH?.trim() || '/api/analyze';
const SPEECH_PATH = process.env.EXPO_PUBLIC_AI_SPEECH_PATH?.trim() || '/api/speech';
const TRANSLATE_PATH = process.env.EXPO_PUBLIC_AI_TRANSLATE_PATH?.trim() || '/api/translate';
const VOICE_TURN_PATH = process.env.EXPO_PUBLIC_AI_VOICE_TURN_PATH?.trim() || '/api/voice-turn';
const CHAT_TURN_PATH = process.env.EXPO_PUBLIC_AI_CHAT_TURN_PATH?.trim() || '/api/chat-turn';

function isWordAnalysis(value: unknown): value is BackendAnalyzeResult['words_analysis'][number] {
  return isRecord(value) && typeof value.word === 'string' && typeof value.status === 'string'
    && (value.suggestion === undefined || typeof value.suggestion === 'string');
}

function isAnalyzeResult(value: unknown): value is BackendAnalyzeResult {
  return isRecord(value) && typeof value.transcribed_text === 'string' && typeof value.filename === 'string'
    && typeof value.target_sentence === 'string' && typeof value.feedback === 'string'
    && typeof value.score === 'number' && Number.isFinite(value.score) && value.score >= 0 && value.score <= 100
    && Array.isArray(value.words_analysis) && value.words_analysis.every(isWordAnalysis);
}

export async function analyzeSpeakingAudio(uri: string, targetSentence: string): Promise<BackendAnalyzeResult> {
  const form = new FormData();
  form.append('target_sentence', targetSentence);
  if (typeof window !== 'undefined' && uri.startsWith('blob:')) {
    const audio = await fetch(uri).then((response) => response.blob());
    const mimeType = audio.type || 'audio/webm';
    const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    form.append('file', audio, `speaking.${extension}`);
  } else {
    form.append('file', { uri, name: 'speaking.m4a', type: 'audio/mp4' } as unknown as Blob);
  }

  const payload = await requestApi<unknown>(apiPath(ANALYZE_PATH), {
    method: 'POST', headers: { Accept: 'application/json' }, body: form,
  }, {
    networkMessage: 'Không thể kết nối backend. Hãy kiểm tra backend đang chạy và địa chỉ API.',
    httpErrorMessage: 'Backend phân tích audio bị lỗi',
    invalidResponseMessage: 'Backend trả về kết quả phân tích không đúng định dạng.',
  });
  if (!isAnalyzeResult(payload)) {
    throw new ApiServiceError('Backend trả về kết quả phân tích không đúng định dạng.', 'invalid-response');
  }
  return payload;
}

function parseVoiceTurn(payload: unknown): LiveVoiceTurn {
  if (!isRecord(payload) || typeof payload.transcript !== 'string' || typeof payload.translation !== 'string'
      || typeof payload.reply !== 'string' || typeof payload.feedback !== 'string' || !Array.isArray(payload.suggestions)
      || !payload.suggestions.every((item): item is string => typeof item === 'string')
      || (payload.pronunciation_feedback !== undefined && typeof payload.pronunciation_feedback !== 'string')) {
    throw new ApiServiceError('Backend trả về lượt nói không đúng định dạng.', 'invalid-response');
  }
  return {
    transcript: payload.transcript, translation: payload.translation, reply: payload.reply,
    suggestions: payload.suggestions, feedback: payload.feedback,
    pronunciationFeedback: payload.pronunciation_feedback ?? '',
  };
}

export async function processLiveVoiceTurn(audioBase64: string, topic: string, mimeType = 'audio/wav'): Promise<LiveVoiceTurn> {
  const payload = await requestApi<unknown>(apiPath(VOICE_TURN_PATH), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio_base64: audioBase64, mime_type: mimeType.split(';')[0], topic }),
    }, {
      networkMessage: 'Không thể gửi câu vừa nói tới backend. Kiểm tra backend và mạng Wi-Fi.',
      httpErrorMessage: 'Backend xử lý lượt nói bị lỗi',
      invalidResponseMessage: 'Backend trả về lượt nói không đúng định dạng.',
    });
  return { ...parseVoiceTurn(payload), hasAudio: true };
}

export async function processTextVoiceTurn(message: string, topic: string): Promise<LiveVoiceTurn> {
  const payload = await requestApi<unknown>(apiPath(CHAT_TURN_PATH), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, topic }),
    }, {
      networkMessage: 'Không thể kết nối backend. Hãy kiểm tra mạng và địa chỉ API.',
      httpErrorMessage: 'Backend xử lý tin nhắn bị lỗi',
      invalidResponseMessage: 'Backend trả về lượt nói không đúng định dạng.',
    });
  return { ...parseVoiceTurn(payload), hasAudio: false };
}

export async function processWebAudioTurn(uri: string, topic: string): Promise<LiveVoiceTurn> {
  const blob = await fetch(uri).then((response) => response.blob());
  const mimeType = blob.type || 'audio/webm';
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Không đọc được bản ghi âm.'));
    reader.onerror = () => reject(new Error('Không đọc được bản ghi âm.'));
    reader.readAsDataURL(blob);
  });
  return processLiveVoiceTurn(dataUrl, topic, mimeType);
}

export function getAiSpeechPath(text: string): string {
  return `${apiPath(SPEECH_PATH)}?text=${encodeURIComponent(text.slice(0, 200))}`;
}

export function getAiSpeechUrl(text: string): string {
  return apiUrl(getAiSpeechPath(text));
}

export async function translateAiSpeech(text: string, signal?: AbortSignal): Promise<string> {
  const payload = await requestApi<unknown>(apiPath(TRANSLATE_PATH), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal,
    }, {
      networkMessage: 'Không thể kết nối backend để dịch câu AI.',
      httpErrorMessage: 'Backend dịch trả về lỗi',
      invalidResponseMessage: 'Backend trả về bản dịch không đúng định dạng.',
    });
  if (typeof payload !== 'object' || payload === null || !('translation' in payload) || typeof payload.translation !== 'string') {
    throw new ApiServiceError('Backend trả về bản dịch không đúng định dạng.', 'invalid-response');
  }
  return payload.translation;
}

type Definition = { definition: string; example: string; sourceUrl?: string };

function isDefinition(value: unknown): value is Definition & Record<string, unknown> {
  return isRecord(value) && typeof value.definition === 'string' && typeof value.example === 'string'
    && (value.sourceUrl === undefined || (typeof value.sourceUrl === 'string' && /^https?:\/\//i.test(value.sourceUrl)));
}

function isTopicVocabulary(value: unknown): value is TopicVocabulary {
  return isRecord(value) && typeof value.level === 'string' && Array.isArray(value.verbs)
    && value.verbs.every(verb => isDefinition(verb) && typeof verb.word === 'string')
    && isDefinition(value.phrase) && typeof value.phrase.phrase === 'string';
}

async function fetchTopicVocabulary(topic: string, transcript: string): Promise<TopicVocabulary> {
  const payload = await requestApi<unknown>('/api/ai/topic-vocabulary', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, transcript }),
    }, {
      networkMessage: 'Không thể kết nối backend để lấy từ vựng.',
      httpErrorMessage: 'Backend lấy từ vựng bị lỗi',
      invalidResponseMessage: 'Backend trả về từ vựng không đúng định dạng.',
    });
  if (!isTopicVocabulary(payload)) {
    throw new ApiServiceError('Backend trả về từ vựng không đúng định dạng.', 'invalid-response');
  }
  return payload;
}

const vocabularyTtlMs = 5 * 60 * 1000;
const maxVocabularyEntries = 32;
let cacheScope: number | null = null;
const vocabularyCache = new Map<string, { value: TopicVocabulary; expires: number }>();
const pendingVocabulary = new Map<string, Promise<TopicVocabulary>>();

export async function getTopicVocabulary(topic: string, transcript: string): Promise<TopicVocabulary> {
  const scope = await getSessionCacheScope();
  if (scope !== cacheScope) {
    cacheScope = scope;
    vocabularyCache.clear();
    pendingVocabulary.clear();
  }
  if (scope === null) return fetchTopicVocabulary(topic, transcript);

  const key = JSON.stringify([topic, transcript]);
  const cached = vocabularyCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  const pending = pendingVocabulary.get(key);
  if (pending) return pending;

  const request = fetchTopicVocabulary(topic, transcript);
  pendingVocabulary.set(key, request);
  try {
    const value = await request;
    if (pendingVocabulary.get(key) === request) {
      vocabularyCache.delete(key);
      if (vocabularyCache.size >= maxVocabularyEntries) {
        const oldest = vocabularyCache.keys().next().value;
        if (oldest !== undefined) vocabularyCache.delete(oldest);
      }
      vocabularyCache.set(key, { value, expires: Date.now() + vocabularyTtlMs });
    }
    return value;
  } finally {
    if (pendingVocabulary.get(key) === request) pendingVocabulary.delete(key);
  }
}
