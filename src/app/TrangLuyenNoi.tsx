import ui from '../i18n/speaking.vi.json';
import { SpeakingButton } from '../components/SpeakingButton';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { uploadPracticeRecording } from '../services/learning-api';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { AudioModule, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioStream, type AudioStreamBuffer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Eye, EyeOff, Languages, Mic, PhoneOff, Play, Send, Sparkles } from 'lucide';
import { MorphIcon } from 'morphicons/react-native';
import {
  Linking,
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getAiSpeechPath, getAiSpeechUrl, processLiveVoiceTurn, processTextVoiceTurn, processWebAudioTurn, translateAiSpeech, type LiveVoiceTurn } from '../services/backend-ai';
import { getApiAuthHeaders, requestApiResponse } from '../services/bff-auth';
import { pcmChunksToWavBase64 } from '../services/live-audio';
import { savePracticeSession } from '../services/practice-history';
import { loadSpeechVoicePreference, type SpeechVoicePreference } from '../services/speech-voice-preference';

const COLORS = {
  background: '#142052',
  purple: '#8ABF26',
  purpleDark: '#456514',
  white: '#FFFFFF',
  text: '#17234E',
  muted: '#D9DEEC',
  red: '#B52D43',
};

type PlaybackTrace = { stopped: number; received: number; id: string };

type LiveTurnItem = LiveVoiceTurn & { id: string; status: 'done' | 'error'; receivedAt?: number; displayText?: string; error?: string };

const monotonicNow = () => performance.now();

function createPracticeSessionId(): string {
  return `practice-${Date.now()}`;
}

function ActivityMarks({ reduced, wave = false }: { reduced: boolean; wave?: boolean }) {
  const [phase] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.timing(phase, { toValue: 1, duration: wave ? 650 : 1000,
      isInteraction: false, useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [phase, reduced, wave]);
  return <View accessible={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
    {[0, 1, 2].map(i => {
      const pulse = phase.interpolate({ inputRange: [0, (i + 1) / 4, 1], outputRange: [0.4, 1, 0.4] });
      return <Animated.View key={i} style={{ width: 3, height: wave ? [9, 14, 10][i] : 3, borderRadius: 2,
        backgroundColor: COLORS.purpleDark, opacity: reduced ? 1 : pulse,
        transform: [{ scaleY: wave && !reduced ? pulse : 1 }] }} />;
    })}
  </View>;
}

function ReplyBubble({ reduced, created, maxWidth, children }: { reduced: boolean; created?: number; maxWidth?: number; children: React.ReactNode }) {
  const [opacity] = useState(() => new Animated.Value(!reduced && created && monotonicNow() - created < 300 ? 0 : 1));
  useEffect(() => {
    if (reduced) { opacity.setValue(1); return; }
    const fade = Animated.timing(opacity, { toValue: 1, duration: 150, isInteraction: false, useNativeDriver: Platform.OS !== 'web' });
    fade.start();
    return () => fade.stop();
  }, [opacity, reduced]);
  return <Animated.View style={[styles.aiMessage, maxWidth !== undefined && [styles.compactBubble, { maxWidth }], { opacity }]}>{children}</Animated.View>;
}

function SessionClock({ started }: { started: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [started]);
  return <Text style={styles.timerText}>{ui.timer} · {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</Text>;
}

export default function SpeakingScreen() {
  const { width } = useWindowDimensions();
  const compact = width <= 760;
  const bubbleWidth = compact ? Math.min(420, (width - 24) * 0.88) : undefined;
  const params = useLocalSearchParams<{ topic?: string; prompt?: string; lessonId?: string }>();
  const topic = Array.isArray(params.topic) ? params.topic[0] : params.topic;
  const prompt = Array.isArray(params.prompt) ? params.prompt[0] : params.prompt;
  const preRollChunks = useRef<Uint8Array[]>([]);
  const utteranceChunks = useRef<Uint8Array[]>([]);
  const utteranceActive = useRef(false);
  const utteranceSilenceMs = useRef(0);
  const utteranceSpeechMs = useRef(0);
  const utteranceSampleRate = useRef(16000);
  const utteranceChannels = useRef(1);
  const turnId = useRef(0);
  const audioSegments = useRef<Record<string, string>>({});
  const turnsRef = useRef<LiveTurnItem[]>([]);
  const processingQueue = useRef<Promise<void>>(Promise.resolve());
  const submitSegment = useRef<(chunks: Uint8Array[], sampleRate: number, channels: number) => void>(() => undefined);
  const playSuggestedSentenceRef = useRef<(text: string, key: string, trace?: PlaybackTrace) => Promise<void>>(async () => undefined);
  const webRecorder = useRef<MediaRecorder | null>(null);
  const webStream = useRef<MediaStream | null>(null);
  const webChunks = useRef<Blob[]>([]);
  const webAudioUri = useRef<string | null>(null);
  const mounted = useRef(true);
  const micStartInProgress = useRef(false);
  const [micPulse] = useState(() => new Animated.Value(0));
  const reduceMotion = useReducedMotion();
  const [listening, setListening] = useState(false);
  const [hasListened, setHasListened] = useState(false);
  const list = useRef<FlatList<LiveTurnItem>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const scrollPending = useRef(false);
  const [selection, setSelection] = useState<{ start: number; end: number }>();
  const [translationAttempt, retryTranslation] = useState(0);
  const [micStarting, setMicStarting] = useState(false);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [liveTurns, setLiveTurns] = useState<LiveTurnItem[]>([]);
  const [speechError, setSpeechError] = useState('');
  const [speechVoice, setSpeechVoice] = useState<SpeechVoicePreference>('kokoro');
  const [speechAudioUri, setSpeechAudioUri] = useState<string | null>(null);
  const [systemSpeaking, setSystemSpeaking] = useState(false);
  const pendingSpeechFallback = useRef<string | null>(null);
  const webSpeechObjectUrl = useRef<string | null>(null);
  const speechPlayer = useAudioPlayer(null);
  const speechStatus = useAudioPlayerStatus(speechPlayer);
  const playBusy = useRef(false);
  const playRequestId = useRef(0);
  const deviceSpeechBusy = useRef(false);
  const playTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playLoading, setPlayLoading] = useState(false);
  const [playKey, setPlayKey] = useState('');
  const [playFailed, setPlayFailed] = useState(false);
  const [pendingVoice, setPendingVoice] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const [sessionStarted] = useState(Date.now);
  const playbackTrace = useRef<PlaybackTrace | null>(null);
  const webSpeechText = useRef('');
  const [failedWebUri, setFailedWebUri] = useState('');
  const retryWebUri = useRef('');
  const [failedText, setFailedText] = useState('');
  const retrying = useRef(false);

  const recordPlayback = useCallback(() => {
    const trace = playbackTrace.current;
    if (!trace) return;
    playbackTrace.current = null;
    const now = monotonicNow();
    console.info('[voice-latency]', { turn: trace.id, replyToAudioMs: Math.round(now - trace.received), stopToAudioMs: Math.round(now - trace.stopped) });
  }, []);
  const [translationOn, setTranslationOn] = useState(true);
  const [tipsVisible, setTipsVisible] = useState(true);
  const [translationResult, setTranslationResult] = useState<{ phrase: string; text: string; error: string }>({ phrase: '', text: '', error: '' });
  const [endConfirmationVisible, setEndConfirmationVisible] = useState(false);
  const [messageDraft, setMessageDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  useEffect(() => {
    if (!listening || reduceMotion) {
      micPulse.setValue(0);
      return;
    }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(micPulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.timing(micPulse, { toValue: 0, duration: 800, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [listening, micPulse, reduceMotion]);

  const handleAudioBuffer = useCallback((buffer: AudioStreamBuffer) => {
    if (Platform.OS === 'web') return;
    const bytes = new Uint8Array(buffer.data.slice(0));
    const sampleCount = bytes.byteLength / 2;
    if (sampleCount === 0) return;
    const pcmView = new DataView(buffer.data);
    let sumSquares = 0;
    for (let offset = 0; offset < buffer.data.byteLength; offset += 2) {
      const sample = pcmView.getInt16(offset, true) / 32768;
      sumSquares += sample * sample;
    }
    const rms = Math.sqrt(sumSquares / sampleCount);
    const durationMs = sampleCount / (buffer.sampleRate * buffer.channels) * 1000;
    const hasSpeech = rms > 0.014;
    utteranceSampleRate.current = buffer.sampleRate;
    utteranceChannels.current = buffer.channels;

    if (!utteranceActive.current) {
      if (hasSpeech) {
        utteranceActive.current = true;
        utteranceChunks.current = [...preRollChunks.current, bytes];
        utteranceSpeechMs.current = durationMs;
        utteranceSilenceMs.current = 0;
        preRollChunks.current = [];
      } else {
        preRollChunks.current.push(bytes);
        if (preRollChunks.current.length > 8) preRollChunks.current.shift();
      }
      return;
    }

    utteranceChunks.current.push(bytes);
    if (hasSpeech) {
      utteranceSpeechMs.current += durationMs;
      utteranceSilenceMs.current = 0;
    } else {
      utteranceSilenceMs.current += durationMs;
    }

    if (utteranceSilenceMs.current >= 700 || utteranceSpeechMs.current >= 20000) {
      const chunks = utteranceChunks.current;
      const speechMs = utteranceSpeechMs.current;
      const sampleRate = utteranceSampleRate.current;
      const channels = utteranceChannels.current;
      utteranceChunks.current = [];
      utteranceActive.current = false;
      utteranceSilenceMs.current = 0;
      utteranceSpeechMs.current = 0;
      if (speechMs >= 350) submitSegment.current(chunks, sampleRate, channels);
    }
  }, []);
  const { stream: liveAudioStream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'int16',
    onBuffer: handleAudioBuffer,
  });


  useEffect(() => {
    let active = true;
    void loadSpeechVoicePreference().then((preference) => {
      if (active) setSpeechVoice(preference);
    });
    return () => {
      active = false;
    };
  }, []);

  const startWebRecording = useCallback(async () => {
    if (typeof window === 'undefined' || !window.isSecureContext) {
      throw new Error(ui.secure);
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error(ui.unsupportedBrowser);
    }
    const existingRecorder = webRecorder.current;
    if (existingRecorder?.state === 'paused') {
      existingRecorder.resume();
      setHasListened(true);
      setListening(true);
      setSpeechError(ui.recording);
      return;
    }

    try {
      const audio = { echoCancellation: true, noiseSuppression: true };
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio });
      } catch (firstError: unknown) {
        const errorName = typeof firstError === 'object' && firstError !== null && 'name' in firstError
          ? String(firstError.name)
          : '';
        const errorMessage = firstError instanceof Error ? firstError.message : String(firstError);
        if (errorName !== 'NotReadableError' || !/device was removed/i.test(errorMessage)) throw firstError;

        // Windows can remove/recreate an audio endpoint while the browser is opening it.
        // Refresh the device list, then retry the system default before trying active inputs.
        await new Promise((resolve) => setTimeout(resolve, 300));
        if (!mounted.current) throw firstError;
        const inputs = (await navigator.mediaDevices.enumerateDevices())
          .filter((device) => device.kind === 'audioinput' && device.deviceId);
        const deviceIds = [...new Set(inputs.map((device) => device.deviceId))];
        let lastError: unknown = firstError;
        const attempts: MediaStreamConstraints['audio'][] = [audio, ...deviceIds.map((deviceId) => ({
          ...audio,
          deviceId: { exact: deviceId },
        }))];

        for (const audioConstraints of attempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
            break;
          } catch (retryError: unknown) {
            lastError = retryError;
          }
        }
        if (!stream) throw lastError;
      }
      if (!stream) throw new Error(ui.streamFailed);
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      webStream.current = stream;
      webChunks.current = [];
      webAudioUri.current = null;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : undefined;
      const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) webChunks.current.push(event.data);
      });
      mediaRecorder.addEventListener('stop', () => {
        const audio = new Blob(webChunks.current, { type: mediaRecorder.mimeType || 'audio/webm' });
        if (audio.size > 0) webAudioUri.current = URL.createObjectURL(audio);
        webStream.current?.getTracks().forEach((track) => track.stop());
        webStream.current = null;
      });
      webRecorder.current = mediaRecorder;
      mediaRecorder.start(1000);
      setHasListened(true);
      setListening(true);
      setSpeechError(ui.recording);
    } catch (error: unknown) {
      if (!mounted.current) return;
      const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
      const detail = error instanceof Error ? error.message : String(error);
      setListening(false);
      const message = name === 'NotAllowedError' || name === 'SecurityError'
        ? ui.permissionBrowser
        : name === 'NotFoundError'
          ? ui.noDevice
          : name === 'NotReadableError'
            ? ui.deviceBusy
            : detail || ui.cannotOpen;
      setSpeechError(message);
    }
  }, []);

  function finishWebRecording(): Promise<string | null> {
    const mediaRecorder = webRecorder.current;
    if (!mediaRecorder || mediaRecorder.state === 'inactive') return Promise.resolve(webAudioUri.current);
    return new Promise((resolve) => {
      mediaRecorder.addEventListener('stop', () => resolve(webAudioUri.current), { once: true });
      mediaRecorder.stop();
    });
  }

  async function submitWebRecording(previousUri?: string) {
    const stopped = monotonicNow();
    setListening(false);
    const uri = previousUri ?? await finishWebRecording();
    if (!uri) {
      setSpeechError(ui.noAudio);
      return;
    }
    scrollPending.current = true;
    setPendingVoice(n => n + 1);
    setSpeechError('');
    try {
      const result = await processWebAudioTurn(uri, topic ?? ui.freeTopic);
      if (!result.transcript) {
        URL.revokeObjectURL(uri);
        if (retryWebUri.current === uri) { retryWebUri.current = ''; setFailedWebUri(''); }
        setSpeechError(ui.unclear);
        return;
      }
      const item: LiveTurnItem = { id: String(++turnId.current), ...result, displayText: result.transcript, status: 'done', receivedAt: monotonicNow() };
      turnsRef.current = [...turnsRef.current, item];
      scrollPending.current = true;
      setLiveTurns(turnsRef.current);
      setSpeechError(ui.replyReady);
      if (result.reply) {
        const received = monotonicNow();
        console.info('[voice-latency]', { turn: item.id, stopToTranscriptAndReplyMs: Math.round(received - stopped) });
        void playSuggestedSentence(result.reply, item.id, { id: item.id, stopped, received });
      }
      URL.revokeObjectURL(uri);
      if (retryWebUri.current === uri) { retryWebUri.current = ''; setFailedWebUri(''); }
    } catch (error) {
      if (retryWebUri.current && retryWebUri.current !== uri) URL.revokeObjectURL(retryWebUri.current);
      retryWebUri.current = uri;
      setFailedWebUri(uri);
      setSpeechError(error instanceof Error ? error.message : ui.voiceError);
    } finally {
      if (webAudioUri.current === uri) webAudioUri.current = null;
      setPendingVoice(n => n - 1);
    }
  }

  async function sendTextMessage(text = messageDraft) {
    const message = text.trim();
    if (!message || sendingMessage) return;
    setFailedText('');
    setSendingMessage(true);
    scrollPending.current = true;
    setMessageDraft('');
    setSpeechError(ui.typing);
    try {
      const result = await processTextVoiceTurn(message, topic ?? ui.freeTopic);
      const item: LiveTurnItem = { id: String(++turnId.current), ...result, displayText: message, status: 'done', receivedAt: monotonicNow() };
      turnsRef.current = [...turnsRef.current, item];
      scrollPending.current = true;
      setLiveTurns(turnsRef.current);
      setSpeechError(ui.textReady);
      if (result.reply) void playSuggestedSentence(result.reply, item.id);
    } catch (error) {
      setFailedText(message);
      setMessageDraft(message);
      setSpeechError(error instanceof Error ? error.message : ui.textError);
    } finally {
      setSendingMessage(false);
    }
  }

  const inFlightTurns = useRef(new Set<string>());
  const sendNativeTurn = useCallback((id: string, encode: () => string) => {
    if (inFlightTurns.current.has(id)) return;
    inFlightTurns.current.add(id);
    scrollPending.current = true;
    setPendingVoice(n => n + 1);
    const stopped = monotonicNow();
    processingQueue.current = processingQueue.current
      .then(async () => {
        if (!mounted.current) return;
        try {
          const audioBase64 = encode();
          audioSegments.current[id] = audioBase64;
          const result = await processLiveVoiceTurn(audioBase64, topic ?? ui.freeTopic);
          if (!mounted.current) return;
          if (!result.transcript) return;
          const completed: LiveTurnItem = { id, ...result, status: 'done', receivedAt: monotonicNow() };
          turnsRef.current = turnsRef.current.some(turn => turn.id === id)
            ? turnsRef.current.map(turn => turn.id === id ? completed : turn)
            : [...turnsRef.current, completed];
          scrollPending.current = true;
          setLiveTurns(turnsRef.current);
          const received = monotonicNow();
          console.info('[voice-latency]', { turn: id, stopToTranscriptAndReplyMs: Math.round(received - stopped) });
          if (result.reply) {
            void playSuggestedSentenceRef.current(result.reply, id, { stopped, received, id });
          }
        } catch (error) {
          if (!mounted.current) return;
          turnsRef.current = [...turnsRef.current.filter(turn => turn.id !== id), { id, status: 'error', transcript: '', translation: '', reply: '', suggestions: [], feedback: '', error: error instanceof Error ? error.message : ui.turnError }];
          scrollPending.current = true;
          setLiveTurns(turnsRef.current);
        } finally {
          inFlightTurns.current.delete(id);
          if (mounted.current) setPendingVoice(n => n - 1);
        }
      });
  }, [topic]);
  const processVoiceSegment = useCallback((chunks: Uint8Array[], sampleRate: number, channels: number) => {
    if (Platform.OS === 'web' || !chunks.length) return;
    sendNativeTurn(String(++turnId.current), () => pcmChunksToWavBase64(chunks, sampleRate, channels));
  }, [sendNativeTurn]);
  useEffect(() => {
    submitSegment.current = processVoiceSegment;
  }, [processVoiceSegment]);

  function flushCurrentUtterance() {
    if (!utteranceActive.current) return;
    const chunks = utteranceChunks.current;
    const speechMs = utteranceSpeechMs.current;
    const sampleRate = utteranceSampleRate.current;
    const channels = utteranceChannels.current;
    utteranceChunks.current = [];
    utteranceActive.current = false;
    utteranceSilenceMs.current = 0;
    utteranceSpeechMs.current = 0;
    preRollChunks.current = [];
    if (speechMs >= 350) submitSegment.current(chunks, sampleRate, channels);
  }


  const conversationContext = `${topic ?? ''} ${prompt ?? ''}`.toLowerCase();
  const phrase = /interview|position|phỏng vấn/.test(conversationContext)
    ? ui.openings.interview
    : /introduce yourself|giới thiệu bản thân/.test(conversationContext)
      ? ui.openings.introductions
      : /daily routine|thói quen/.test(conversationContext)
        ? ui.openings.routine
        : /coworker|colleague|đồng nghiệp/.test(conversationContext)
          ? ui.openings.colleagues
          : /update|tiến độ/.test(conversationContext)
            ? ui.openings.project
            : /help|giúp đỡ/.test(conversationContext)
              ? ui.openings.help
              : /repeat|nhắc lại/.test(conversationContext)
                ? ui.openings.repeat
                : /meeting|cuộc họp/.test(conversationContext)
                  ? ui.openings.meeting
                  : /job|work|công việc/.test(conversationContext)
                    ? ui.openings.work
                    : ui.openings.general;

  const hasCurrentTranslation = translationResult.phrase === phrase;
  const translation = hasCurrentTranslation ? translationResult.text : '';
  const translationError = hasCurrentTranslation ? translationResult.error : '';
  useEffect(() => {
    if (!translationOn) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      setTranslationResult({ phrase, text: '', error: ui.translationTimeout });
    }, 5000);
    void translateAiSpeech(phrase, controller.signal)
      .then(text => {
        if (!controller.signal.aborted) setTranslationResult({ phrase, text, error: text.trim() ? '' : ui.translationFailed });
      })
      .catch(() => {
        if (!controller.signal.aborted) setTranslationResult({ phrase, text: '', error: ui.translationFailed });
      })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [phrase, translationOn, translationAttempt]);

  function toggleTranslation() {
    setTranslationResult({ phrase: '', text: '', error: '' });
    setTranslationOn(value => !value);
  }

  const startListening = useCallback(async () => {
    const alreadyRecording = Platform.OS === 'web'
      ? webRecorder.current?.state === 'recording'
      : Boolean(liveAudioStream?.isStreaming);
    if (micStartInProgress.current || alreadyRecording || !mounted.current) return;
    micStartInProgress.current = true;
    setMicStarting(true);
    setSpeechError(ui.starting);
    try {
      if (Platform.OS === 'web') {
        await startWebRecording();
        return;
      }

      if (!liveAudioStream) {
        throw new Error(ui.unsupported);
      }
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!mounted.current) return;
      if (!permission.granted) {
        setMicPermissionDenied(true);
        setSpeechError(ui.allow);
        return;
      }
      setMicPermissionDenied(false);
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      if (!mounted.current) return;
      await liveAudioStream.start();
      setHasListened(true);
      setListening(true);
      setSpeechError(ui.autoDetect);
    } catch (error) {
      setListening(false);
      setSpeechError(error instanceof Error ? error.message : ui.startFailed);
    } finally {
      micStartInProgress.current = false;
      if (mounted.current) setMicStarting(false);
    }
  }, [liveAudioStream, startWebRecording]);

  async function toggleListening() {
    if (micStartInProgress.current) return;
    if (Platform.OS === 'web') {
      const activeRecorder = webRecorder.current;
      if (activeRecorder?.state === 'recording') {
        await submitWebRecording();
      } else {
        await startListening();
      }
      return;
    }

    if (liveAudioStream?.isStreaming) {
      liveAudioStream.stop();
      flushCurrentUtterance();
      setListening(false);
      setSpeechError(ui.paused);
    } else {
      await startListening();
    }
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (retryWebUri.current) URL.revokeObjectURL(retryWebUri.current);
      const activeRecorder = webRecorder.current;
      if (activeRecorder && activeRecorder.state !== 'inactive') activeRecorder.stop();
      webStream.current?.getTracks().forEach((track) => track.stop());
      webStream.current = null;
      if (liveAudioStream?.isStreaming) liveAudioStream.stop();
      if (webSpeechObjectUrl.current) URL.revokeObjectURL(webSpeechObjectUrl.current);
      webSpeechObjectUrl.current = null;
    };
  }, [liveAudioStream]);

  function endSession() {
    setEndConfirmationVisible(true);
  }

  async function confirmEndSession() {
    const elapsedSeconds = Math.floor((Date.now() - sessionStarted) / 1000);
    setEndConfirmationVisible(false);
    setFinishing(true);
    try {
      let audioUri: string | null = null;
      let transcript = turnsRef.current
        .filter((turn) => turn.status === 'done' && turn.transcript)
        .map((turn) => turn.transcript)
        .join(' ');
      if (Platform.OS === 'web') {
        audioUri = await finishWebRecording();
      } else {
        if (liveAudioStream?.isStreaming) liveAudioStream.stop();
        flushCurrentUtterance();
        await processingQueue.current;
        transcript = turnsRef.current.map((turn) => turn.transcript).filter(Boolean).join(' ');
        if (!transcript) {
          setFinishing(false);
          setSpeechError(ui.noTurn);
          return;
        }
      }
      const sessionId = createPracticeSessionId();
      await savePracticeSession({
        id: sessionId,
        topic: topic ?? ui.freeTopic,
        ...(params.lessonId ? { lessonId: Number(params.lessonId) } : {}),
        createdAt: new Date().toISOString(),
        durationSeconds: elapsedSeconds,
        transcript,
        turns: turnsRef.current
          .filter((turn) => turn.status === 'done' && turn.transcript)
          .map(({ id, transcript: userText, translation: userTranslation, reply, suggestions, feedback, pronunciationFeedback, hasAudio }) => ({
            transcript: userText,
            translation: userTranslation,
            reply,
            suggestions,
            feedback,
            pronunciationFeedback,
            hasAudio,
            ...(audioSegments.current[id] ? { audioBase64: audioSegments.current[id] } : {}),
          })),
      });
      if (audioUri) await uploadPracticeRecording(sessionId, audioUri);
      router.replace({
        pathname: '/TrangPhanHoi',
        params: {
          topic: topic ?? ui.freeTopic,
          targetSentence: phrase,
          ...(audioUri ? { audioUri } : {}),
          ...(transcript ? { transcript } : {}),
          insufficientData: Platform.OS === 'web' && elapsedSeconds < 2 * 60 ? 'true' : 'false',
          durationSeconds: String(elapsedSeconds),
          sessionId,
        },
      });
    } catch (error) {
      setFinishing(false);
      setSpeechError(error instanceof Error ? ui.saveFailed + ' ' + error.message : ui.saveFailed);
    }
  }

  async function getSpeechAudioSource(text: string): Promise<{ uri: string; headers?: Record<string, string> }> {
    const uri = getAiSpeechUrl(text);
    if (Platform.OS !== 'web') return { uri, headers: await getApiAuthHeaders() };

    if (webSpeechText.current === text && webSpeechObjectUrl.current) return { uri: webSpeechObjectUrl.current };
    const response = await requestApiResponse(getAiSpeechPath(text), {}, {
      networkMessage: ui.voiceNetwork,
      httpErrorMessage: ui.serverError,
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().startsWith('audio/')) {
      throw new Error(ui.invalidAudio);
    }
    const audioBlob = await response.blob();
    if (audioBlob.size < 44) throw new Error(ui.invalidAudio);

    const objectUrl = URL.createObjectURL(audioBlob);
    if (webSpeechObjectUrl.current) URL.revokeObjectURL(webSpeechObjectUrl.current);
    webSpeechText.current = text;
    webSpeechObjectUrl.current = objectUrl;
    return { uri: objectUrl };
  }

  async function playAiSpeech(text: string, trace?: PlaybackTrace) {
    if (playBusy.current) return;
    playbackTrace.current = trace ?? null;
    speechPlayer.pause();
    void Speech.stop();
    deviceSpeechBusy.current = false;
    setSystemSpeaking(false);
    const requestId = ++playRequestId.current;
    playBusy.current = true;
    setPlayLoading(true);
    if (playTimeout.current) clearTimeout(playTimeout.current);
    playTimeout.current = setTimeout(() => {
      if (playRequestId.current !== requestId) return;
      playRequestId.current += 1;
      playBusy.current = false;
      setPlayLoading(false);
      speakWithDeviceVoice(text, ui.voiceSlow);
    }, 12_000);
    try {
      const source = await getSpeechAudioSource(text);
      if (playRequestId.current !== requestId) return;
      const uri = source.uri;
      pendingSpeechFallback.current = text;
      if (speechAudioUri !== uri) {
        speechPlayer.replace(source);
        setSpeechAudioUri(uri);
      } else {
        await speechPlayer.seekTo(0);
      }
      speechPlayer.play();
    } catch (error) {
      if (playRequestId.current !== requestId) return;
      if (playTimeout.current) clearTimeout(playTimeout.current);
      playBusy.current = false;
      setPlayLoading(false);
      speakWithDeviceVoice(text, error instanceof Error ? error.message + ' ' + ui.deviceVoice : ui.deviceVoice);
    }
  }

  function stopPlayback() {
    playRequestId.current += 1;
    if (playTimeout.current) clearTimeout(playTimeout.current);
    playBusy.current = false;
    deviceSpeechBusy.current = false;
    setPlayLoading(false);
    pendingSpeechFallback.current = null;
    speechPlayer.pause();
    void Speech.stop();
    setSystemSpeaking(false);
  }

  async function playSuggestedSentence(text: string, key: string, trace?: PlaybackTrace) {
    if (playBusy.current || deviceSpeechBusy.current) return;
    setPlayKey(key);
    setPlayFailed(false);
    if (speechVoice === 'device') {
      playbackTrace.current = trace ?? null;
      speakWithDeviceVoice(text, ui.systemVoice);
      return;
    }
    await playAiSpeech(text, trace);
  }
  useEffect(() => {
    playSuggestedSentenceRef.current = playSuggestedSentence;
  });

  const speakWithDeviceVoice = useCallback((text: string, status: string) => {
    if (deviceSpeechBusy.current) return;
    deviceSpeechBusy.current = true;
    pendingSpeechFallback.current = null;
    setSpeechError(status);
    const request = ++playRequestId.current;
    setPlayLoading(true);
    const finish = () => {
      if (playRequestId.current !== request) return;
      if (playTimeout.current) clearTimeout(playTimeout.current);
      deviceSpeechBusy.current = false;
      setPlayLoading(false);
      setSystemSpeaking(false);
    };
    const fail = () => {
      if (playRequestId.current !== request) return;
      finish();
      playRequestId.current++;
      setPlayFailed(true);
      setSpeechError(ui.unsupportedSpeech);
    };
    playTimeout.current = setTimeout(() => {
      if (playRequestId.current !== request) return;
      fail();
      void Speech.stop();
    }, 12000);
    try {
      Speech.speak(text, {
      language: 'en-US',
      rate: 0.86,
      onStart: () => {
        if (playRequestId.current !== request) return;
        if (playTimeout.current) clearTimeout(playTimeout.current);
        recordPlayback();
        setPlayLoading(false);
        setSystemSpeaking(true);
      },
      onDone: finish,
      onStopped: finish,
      onError: fail,
      });
    } catch { fail(); }
  }, [recordPlayback]);

  useEffect(() => {
    if (deviceSpeechBusy.current) return;
    if (speechStatus.playing || speechStatus.error) {
      playBusy.current = false;
      if (speechStatus.playing) queueMicrotask(() => setPlayLoading(false));
      if (playTimeout.current) clearTimeout(playTimeout.current);
    }
    if (speechStatus.playing) {
      recordPlayback();
      pendingSpeechFallback.current = null;
      return;
    }
    if (!speechStatus.error || !pendingSpeechFallback.current) return;
    speakWithDeviceVoice(
      pendingSpeechFallback.current,
      ui.fallback,
    );
  }, [speechStatus.error, speechStatus.playing, recordPlayback, speakWithDeviceVoice]);

  useEffect(() => () => {
    playRequestId.current++;
    if (playTimeout.current) clearTimeout(playTimeout.current);
    if (deviceSpeechBusy.current) void Speech.stop();
  }, []);

  const starterReplies = /interview|position|phỏng vấn/.test(conversationContext)
    ? ui.replies.interview
    : /introduce yourself|giới thiệu bản thân/.test(conversationContext) ? ui.replies.introductions
    : /job|work|công việc/.test(conversationContext) ? ui.replies.work : ui.replies.general;
  let suggestedReplies = starterReplies;
  for (let i = liveTurns.length - 1; i >= 0; i--) {
    if (liveTurns[i].suggestions.length) { suggestedReplies = liveTurns[i].suggestions; break; }
  }

  function insertSuggestion(text: string, offset = text.indexOf('___')) {
    setMessageDraft(text);
    const start = offset < 0 ? text.length : offset;
    setSelection({ start, end: offset < 0 ? start : start + 3 });
    requestAnimationFrame(() => input.current?.focus());
  }

  const notice = [ui.starting, ui.recording, ui.autoDetect, ui.paused, ui.typing, ui.replyReady, ui.textReady, ui.systemVoice].includes(speechError) ? '' : speechError;
  const answered = liveTurns.some(turn => turn.status === 'done' && !!turn.transcript);
  const micLabel = listening ? ui.pause : hasListened ? ui.resume : ui.listen;
  function playbackButton(key: string, text: string) {
    const selected = playKey === key;
    const loading = selected && playLoading;
    const playing = selected && !loading && (speechStatus.playing || systemSpeaking);
    const label = loading ? ui.loading : playing ? ui.stop : selected && playFailed ? ui.retry : ui.play;
    return <SpeakingButton label={label} disabled={playLoading || (systemSpeaking && !selected)}
      accessibilityState={{ busy: loading }} style={[styles.messageAction, { minWidth: 88 }]}
      onPress={() => playing ? stopPlayback() : void playSuggestedSentence(text, key)}>
      {loading && !reduceMotion ? <ActivityIndicator size="small" color={COLORS.purpleDark} /> :
        playing ? <ActivityMarks reduced={reduceMotion} wave /> : <MorphIcon icon={Play} size={16} color={COLORS.purpleDark} />}
      <Text style={styles.messageActionText}>{label}</Text>
    </SpeakingButton>;
  }
  const translationLabel = translationOn ? ui.hideTranslation : ui.showTranslation;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardFrame}>
        <View style={[styles.page, !compact && styles.desktopPage, !compact && !liveTurns.length && styles.introPage]}>
          <View style={[styles.header, compact && styles.compactHeader]}>
            <SpeakingButton label={ui.back} onPress={() => router.back()} style={styles.backButton}><Text style={styles.backArrow}>‹</Text></SpeakingButton>
            {width >= 360 && <Image accessible={false} source={require('@/assets/images/elevate-mascot.png')} style={styles.brandAvatar} />}
            <View style={styles.headerCopy}>
              <Text style={styles.brand}>{ui.brand}</Text>
              <Text numberOfLines={1} style={styles.topic}>{topic || ui.topic}</Text>
              <SessionClock started={sessionStarted} />
            </View>
            <View style={styles.headerActions}>
              <SpeakingButton tooltip label={tipsVisible ? ui.hideTips : ui.showTips} accessibilityState={{ selected: tipsVisible }} onPress={() => setTipsVisible(value => !value)} style={styles.headerIconButton}>
                <MorphIcon icon={tipsVisible ? EyeOff : Eye} size={18} color={COLORS.white} />
              </SpeakingButton>
              <SpeakingButton tooltip label={translationLabel} accessibilityState={{ selected: translationOn }} onPress={toggleTranslation} style={styles.headerIconButton}>
                <MorphIcon icon={Languages} size={18} color={COLORS.white} />
              </SpeakingButton>
              <SpeakingButton tooltip label={ui.end} onPress={endSession}>
                <View style={[styles.buttonFace, styles.endButton, compact && styles.compactFace]}>
                  <MorphIcon icon={PhoneOff} size={compact ? 16 : 18} color="#FFD3D9" />
                </View>
              </SpeakingButton>
            </View>
          </View>

          <FlatList ref={list} keyboardShouldPersistTaps="handled" onContentSizeChange={() => {
            if (scrollPending.current) {
              scrollPending.current = false;
              list.current?.scrollToEnd({ animated: !reduceMotion });
            }
          }} data={liveTurns} keyExtractor={turn => turn.id} initialNumToRender={6} windowSize={5}
            contentContainerStyle={[styles.content, compact && styles.compactContent]} showsVerticalScrollIndicator={false} style={[styles.chatScroll, !compact && !liveTurns.length && styles.introScroll]}
            ListHeaderComponent={<View style={{ gap: compact ? 9 : 14 }}>
            <View style={styles.missionCard}>
              <View style={styles.missionIcon}>
                <MorphIcon icon={Sparkles} size={21} color={COLORS.text} strokeWidth={2} spring="snappy" />
              </View>
              <View style={styles.missionCopy}>
                <Text style={styles.missionLabel}>{ui.mission}</Text>
                <Text style={styles.missionText}>{prompt || ui.missionDefault}</Text>
              </View>
              <Text accessibilityLabel={ui.goal + ' ' + ui.goals[Number(answered)]} style={styles.goal}>{ui.goals[Number(answered)]}</Text>
            </View>

            <View style={[styles.aiMessage, compact && [styles.compactBubble, { maxWidth: bubbleWidth }]]}>
              <Text style={[styles.messageName, compact && styles.compactName]}>{ui.ai}</Text>
              <Text style={[styles.englishText, compact && styles.compactEnglish]}>{phrase}</Text>
              {translationOn && <View accessibilityLiveRegion="polite" style={[styles.translationSlot, compact && styles.compactTranslationSlot]}>
                {translation ? <Text style={[styles.vietnameseText, compact && styles.compactTranslation]}>{translation}</Text> : translationError ?
                  <><Text style={styles.vietnameseText}>{translationError}</Text><SpeakingButton label={ui.retry} onPress={() => {
                    setTranslationResult({ phrase: '', text: '', error: '' }); retryTranslation(value => value + 1);
                  }}><Text style={styles.messageActionText}>{ui.retry}</Text></SpeakingButton></> :
                  <>{!reduceMotion && <ActivityIndicator size="small" color={COLORS.purpleDark} />}<Text style={styles.vietnameseText}>{ui.loadingTranslation}…</Text></>}
              </View>}
              <View style={[styles.messageActions, compact && styles.compactActions]}>
                {playbackButton('opening', phrase)}
                <SpeakingButton label={translationLabel} onPress={toggleTranslation} style={styles.messageAction}>
                  <MorphIcon icon={Languages} size={16} color={COLORS.purpleDark} strokeWidth={2} spring="snappy" />
                  <Text style={styles.messageActionText}>{translationLabel}</Text>
                </SpeakingButton>
              </View>
            </View>

            </View>}
            renderItem={({ item: turn }) => (
              <View key={turn.id} style={styles.turnGroup}>
                {turn.displayText || turn.transcript ? (
                  <View style={[styles.userMessage, compact && [styles.compactBubble, { maxWidth: bubbleWidth }]]}>
                    <Text style={styles.messageNameUser}>{ui.you}</Text>
                    <Text style={styles.userMessageText}>{turn.displayText || turn.transcript}</Text>
                    {tipsVisible && turn.displayText && turn.displayText !== turn.transcript ? <Text style={styles.userEnglishVersion}>{ui.english} · {turn.transcript}</Text> : null}
                    {translationOn && turn.translation ? <Text style={styles.userTranslation}>{turn.translation}</Text> : null}
                  </View>
                ) : null}
                {turn.reply ? (
                  <ReplyBubble created={turn.receivedAt} reduced={reduceMotion} maxWidth={bubbleWidth}>
                    <Text style={[styles.messageName, compact && styles.compactName]}>{ui.ai}</Text>
                    <Text style={[styles.englishText, compact && styles.compactEnglish]}>{turn.reply}</Text>
                    {tipsVisible && turn.feedback ? <Text style={styles.feedbackText}>{ui.feedback} · {turn.feedback}</Text> : null}
                    <View style={[styles.messageActions, compact && styles.compactActions]}>
                      {playbackButton(turn.id, turn.reply)}

                    </View>
                  </ReplyBubble>
                ) : turn.error ? <View><Text style={styles.errorMessage}>{turn.error}</Text><SpeakingButton label={ui.retrySend} onPress={() => sendNativeTurn(turn.id, () => audioSegments.current[turn.id])}><Text style={styles.permissionSettingsText}>{ui.retrySend}</Text></SpeakingButton></View> : null}
              </View>
            )}
            ListFooterComponent={<View>
            {!!notice && <Text accessibilityLiveRegion="polite" style={styles.errorMessage}>{notice}</Text>}
            {(failedWebUri || failedText) && !sendingMessage ? <SpeakingButton label={ui.retrySend} onPress={async () => {
                if (retrying.current) return;
                retrying.current = true;
                try { if (failedWebUri) await submitWebRecording(failedWebUri); else await sendTextMessage(failedText); }
                finally { retrying.current = false; }
              }}><Text style={styles.permissionSettingsText}>{ui.retrySend}</Text></SpeakingButton> : null}
            {(sendingMessage || pendingVoice > 0) && <View style={styles.waitingBubble} accessibilityLiveRegion="polite">
              <ActivityMarks reduced={reduceMotion} />
              <Text style={styles.thinkingMessage}>{pendingVoice > 0 ? 'Đang chép lời…' : ui.thinking}</Text>
            </View>}
            {micPermissionDenied && Platform.OS !== 'web' ? (
              <SpeakingButton label={ui.permission} onPress={() => void Linking.openSettings()} style={styles.permissionSettingsButton}>
                <Text style={styles.permissionSettingsText}>{ui.permission}</Text>
              </SpeakingButton>
            ) : null}
          </View>} />

          <View style={styles.composerPanel}>
            <View style={styles.suggestionsHeading}>
              <Text style={styles.suggestionsTitle}>{ui.suggestions}</Text>
              <Text style={styles.suggestionsHint}>{ui.chipHint}</Text>
            </View>
            <ScrollView horizontal keyboardShouldPersistTaps="handled" style={styles.chipScroll} contentContainerStyle={styles.suggestionList} showsHorizontalScrollIndicator={false}>
              {suggestedReplies.slice(0, 3).map((sentence, i) => <View key={i + sentence} style={styles.chip}>
                {sentence.split(/(___)/).map((part, j, parts) => part ? <SpeakingButton key={j}
                  label={part === '___' ? ui.blank + ' · ' + ((j + 1) / 2) : ui.insert + ' · ' + sentence}
                  disabled={sendingMessage} onPress={() => insertSuggestion(sentence, part === '___' ? parts.slice(0, j).join('').length : sentence.indexOf('___'))}
                  style={part === '___' ? styles.blankButton : styles.chipPart}>
                  <Text style={part === '___' ? styles.blankText : styles.suggestionText}>{part}</Text>
                </SpeakingButton> : null)}
              </View>)}
            </ScrollView>
            <View style={styles.composerRow}>
              <TextInput ref={input} accessibilityLabel={ui.input} editable={!sendingMessage} multiline
                selection={selection} onSelectionChange={() => setSelection(undefined)}
                onChangeText={setMessageDraft} onSubmitEditing={() => void sendTextMessage()}
                placeholder={ui.placeholder} placeholderTextColor="#586481" returnKeyType="send"
                style={styles.messageInput} value={messageDraft} />
              {!!messageDraft.trim() && <SpeakingButton label={ui.send} disabled={sendingMessage} onPress={() => void sendTextMessage()}>
                <View style={[styles.buttonFace, styles.sendButton, compact && styles.compactFace]}>
                  <MorphIcon icon={Send} size={compact ? 16 : 19} color={COLORS.white} />
                </View>
              </SpeakingButton>}
              <View style={styles.micContainer}>
                {listening && !reduceMotion && <Animated.View pointerEvents="none" style={[styles.micPulse, compact && styles.compactPulse, { opacity: micPulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: micPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }] }]} />}
                <SpeakingButton label={micLabel} accessibilityState={{ busy: micStarting, selected: listening }} disabled={micStarting || sendingMessage || (Platform.OS === 'web' && pendingVoice > 0)}
                  onPress={() => void toggleListening()}>
                  <View style={[styles.buttonFace, styles.micButton, compact && styles.compactPulse, listening ? styles.micButtonActive : hasListened && styles.micButtonPaused]}>
                    {micStarting && !reduceMotion ? <ActivityIndicator size="small" color={COLORS.text} /> : <MorphIcon icon={listening || !hasListened ? Mic : Play} size={compact ? 17 : 20} color={listening ? COLORS.white : COLORS.text} />}
                  </View>
                </SpeakingButton>
              </View>
            </View>
            <Text accessibilityLiveRegion="polite" style={styles.micHint}>
              {listening ? '●　' + ui.listening : micStarting ? ui.starting : pendingVoice ? 'Đang chép lời…' : 'Chạm micro để nói'}
            </Text>
          </View>
        </View>

        <Modal animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => setEndConfirmationVisible(false)} transparent visible={endConfirmationVisible}>
          <View style={styles.confirmationOverlay}>
            <View accessibilityRole="alert" style={styles.confirmationCard}>
              <Text style={styles.confirmationTitle}>{ui.endTitle}</Text>
              <Text style={styles.confirmationMessage}>{ui.endMessage}</Text>
              <View style={styles.confirmationActions}>
                <SpeakingButton label={ui.continue} onPress={() => setEndConfirmationVisible(false)} style={({ pressed }) => [styles.confirmationButton, styles.cancelButton, pressed && styles.confirmationPressed]}>
                  <Text style={styles.cancelButtonText}>{ui.continue}</Text>
                </SpeakingButton>
                <SpeakingButton label={ui.finish} onPress={() => void confirmEndSession()} disabled={finishing} style={({ pressed }) => [styles.confirmationButton, styles.finishButton, pressed && styles.confirmationPressed]}>
                  <Text style={styles.finishButtonText}>{finishing ? ui.saving : ui.finish}</Text>
                </SpeakingButton>
              </View>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  micButtonPaused: { backgroundColor: '#E2E7F1' },
  blankText: { color: '#D3F398', fontSize: 16, fontWeight: '800', backgroundColor: '#3C5045', paddingHorizontal: 4, borderRadius: 4 },
  blankButton: { minWidth: 44, paddingHorizontal: 3 },
  chipPart: { minWidth: 0, paddingHorizontal: 3 },
  chip: { backgroundColor: '#27395D', borderColor: '#4A5C7E', borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  chipScroll: { flexGrow: 0 },
  translationSlot: { minHeight: 44, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  goal: { fontSize: 13, fontWeight: '700', color: '#D3F398', backgroundColor: '#314563', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  safeArea: { backgroundColor: COLORS.background, flex: 1 },
  keyboardFrame: { flex: 1, justifyContent: 'center' },
  compactHeader: { paddingVertical: 4 },
  compactContent: { paddingHorizontal: 12, gap: 9 },
  compactBubble: { width: 'auto', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  compactEnglish: { fontSize: 16, lineHeight: 22 },
  compactTranslation: { fontSize: 14, lineHeight: 20 },
  compactTranslationSlot: { minHeight: 0, gap: 4 },
  compactName: { marginBottom: 4 },
  compactActions: { marginTop: 5, gap: 4 },
  introPage: { flexBasis: 'auto', flexGrow: 0, flexShrink: 1, maxHeight: '100%' },
  introScroll: { flexBasis: 'auto', flexGrow: 0, flexShrink: 1 },
  page: { alignSelf: 'center', backgroundColor: COLORS.background, flex: 1, maxWidth: 760, width: '100%' },
  desktopPage: { maxHeight: 800 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 4, paddingHorizontal: 6, paddingVertical: 8, zIndex: 3 },
  backButton: { width: 44, height: 44 },
  backArrow: { color: COLORS.white, fontFamily: 'serif', fontSize: 36, lineHeight: 40 },
  brandAvatar: { backgroundColor: '#FFFFFF22', borderRadius: 22, width: 44, height: 44 },
  headerCopy: { flex: 1, minWidth: 0, marginHorizontal: 4 },
  brand: { color: COLORS.white, fontSize: 24, fontFamily: 'serif', fontStyle: 'italic' },
  topic: { color: COLORS.white, fontSize: 13, fontWeight: '600' },
  headerActions: { flexDirection: 'row', gap: 1 },
  timerText: { color: COLORS.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  headerIconButton: { width: 44, height: 44 },
  chatScroll: { flex: 1, zIndex: 1 },
  content: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 12, gap: 12, flexGrow: 1 },
  missionCard: { alignItems: 'center', backgroundColor: '#23345D', borderColor: '#3D5076', borderWidth: 1, borderRadius: 14, padding: 11, gap: 10, flexDirection: 'row' },
  missionIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#B3DF64' },
  missionCopy: { flex: 1 },
  missionLabel: { color: '#C4ED82', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  missionText: { color: COLORS.white, fontSize: 15, marginTop: 2 },
  aiMessage: { backgroundColor: COLORS.white, borderRadius: 18, borderTopLeftRadius: 5, padding: 19, width: '96%', alignSelf: 'flex-start' },
  messageName: { color: '#526079', fontSize: 12, fontWeight: '800', letterSpacing: 1, marginBottom: 7 },
  englishText: { color: COLORS.text, fontSize: 21, lineHeight: 30, fontWeight: '600' },
  vietnameseText: { color: '#515E72', fontSize: 15, lineHeight: 21, flexShrink: 1 },
  messageActions: { borderTopWidth: 1, borderTopColor: '#DFE5EA', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  messageAction: { flexDirection: 'row', gap: 6, paddingHorizontal: 5 },
  waitingBubble: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, paddingLeft: 12 },
  messageActionText: { color: COLORS.purpleDark, fontSize: 14, fontWeight: '700' },
  turnGroup: { alignItems: 'stretch', gap: 10, width: '100%' },
  userMessage: { alignSelf: 'flex-end', backgroundColor: '#A8D65A', borderRadius: 12, maxWidth: '92%', padding: 13, width: '90%' },
  messageNameUser: { fontSize: 12, fontWeight: '800', color: '#354919' },
  userMessageText: { color: '#17234E', fontSize: 15, fontWeight: '600', lineHeight: 22 },
  userEnglishVersion: { color: '#354919', fontSize: 12, lineHeight: 18, marginTop: 6 },
  userTranslation: { borderTopColor: '#17234E35', borderTopWidth: 1, color: '#354919', fontSize: 12, lineHeight: 18, marginTop: 7, paddingTop: 6 },
  feedbackText: { color: '#667085', fontSize: 12, lineHeight: 18, marginTop: 8 },
  errorMessage: { alignSelf: 'flex-start', color: '#FFC2CB', fontSize: 12, marginLeft: 8 },
  thinkingMessage: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 12, color: '#667085', fontSize: 13, paddingHorizontal: 13, paddingVertical: 9 },
  permissionSettingsButton: { alignSelf: 'center', padding: 8 },
  permissionSettingsText: { color: '#A8D65A', fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' },
  composerPanel: { backgroundColor: '#1B2858', borderTopWidth: 1, borderTopColor: '#435278', paddingHorizontal: 12, paddingVertical: 6, gap: 4 },
  suggestionsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  suggestionsTitle: { fontSize: 12, letterSpacing: 1, fontWeight: '800', color: '#C4ED82' },
  suggestionsHint: { fontSize: 12, color: COLORS.muted },
  suggestionList: { gap: 8, alignItems: 'center', paddingVertical: 1 },
  suggestionText: { color: '#EAF1F7', fontSize: 14 },
  composerRow: { alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 18, flexDirection: 'row', gap: 4, paddingHorizontal: 5, minHeight: 54 },
  messageInput: { color: COLORS.text, flex: 1, minWidth: 0, fontSize: 15, maxHeight: 68, minHeight: 44, padding: 10 },
  sendButton: { backgroundColor: '#233960', borderRadius: 14 },
  buttonFace: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  compactFace: { width: 32, height: 32, borderRadius: 10 },
  compactPulse: { width: 34, height: 34, borderRadius: 17 },
  micHint: { color: '#F9DCE1', fontSize: 12, paddingHorizontal: 3 },
  micContainer: { width: 46, height: 46, justifyContent: 'center', alignItems: 'center' },
  micPulse: { backgroundColor: COLORS.red, borderRadius: 25, height: 46, position: 'absolute', width: 46 },
  micButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#ACE253' },
  micButtonActive: { backgroundColor: COLORS.red },
  endButton: { backgroundColor: '#543047', width: 44, height: 44 },
  confirmationOverlay: { alignItems: 'center', backgroundColor: '#080D20B8', flex: 1, justifyContent: 'center', padding: 24 },
  confirmationCard: { backgroundColor: COLORS.white, borderRadius: 20, maxWidth: 360, padding: 22, width: '100%' },
  confirmationTitle: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  confirmationMessage: { color: '#68708D', fontSize: 15, lineHeight: 22, marginTop: 9 },
  confirmationActions: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginTop: 22 },
  confirmationButton: { alignItems: 'center', borderRadius: 12, justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
  cancelButton: { backgroundColor: '#EEF0F8' },
  finishButton: { backgroundColor: COLORS.purple },
  cancelButtonText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  finishButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  confirmationPressed: { opacity: 0.78 },
});
