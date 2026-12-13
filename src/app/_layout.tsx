import { bffAuthProvider } from '../services/bff-auth';
import { syncLearningChanges } from '../services/learning-outbox';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { syncPendingPracticeSessions } from '../services/practice-history';
import { restoreAccountReminders, syncPendingVocabulary } from '../services/learning-api';

export default function RootLayout() {
  useEffect(() => {
    const stopObserving = bffAuthProvider.observeUser(user => {
      void restoreAccountReminders(user?.uid ?? null).catch(() => undefined);
    });
    let syncing = false;
    const sync = async () => {
      if (syncing || AppState.currentState !== 'active') return;
      syncing = true;
      try {
        await Promise.all([syncPendingPracticeSessions(), syncPendingVocabulary()]);
        await syncLearningChanges();
      } finally {
        syncing = false;
      }
    };
    void sync().catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync().catch(() => undefined);
    });
    const timer = setInterval(() => { void sync().catch(() => undefined); }, 60_000);
    return () => { stopObserving(); subscription.remove(); clearInterval(timer); };
  }, []);
  return <Stack screenOptions={{ headerShown: false }} />;
}
