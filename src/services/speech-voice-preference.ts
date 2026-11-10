import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCurrentAuthUserId } from './bff-auth';

export type SpeechVoicePreference = 'kokoro' | 'device';

const VOICE_PREFERENCE_KEY = 'elevate.settings.speech-voice.v1';

async function getStorageKey(): Promise<string> {
  const userId = await getCurrentAuthUserId();
  return `${VOICE_PREFERENCE_KEY}.${userId ? encodeURIComponent(userId) : 'guest'}`;
}

export async function loadSpeechVoicePreference(): Promise<SpeechVoicePreference> {
  try {
    const preference = await AsyncStorage.getItem(await getStorageKey());
    return preference === 'device' ? 'device' : 'kokoro';
  } catch {
    return 'kokoro';
  }
}

export async function saveSpeechVoicePreference(preference: SpeechVoicePreference): Promise<void> {
  await AsyncStorage.setItem(await getStorageKey(), preference);
}
