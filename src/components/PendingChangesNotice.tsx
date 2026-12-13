import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { bffAuthProvider } from '../services/bff-auth';
import { countPendingChanges, observeLearningChanges } from '../services/learning-outbox';
import { pageStyles } from './PageFrame';

export function PendingChangesNotice() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let owner: string | null = null;
    let version = 0;
    const refresh = () => {
      const current = ++version;
      if (!owner) { setCount(0); return; }
      void countPendingChanges(owner).then(value => {
        if (current === version) setCount(value);
      }).catch(() => undefined);
    };
    const unsubscribe = observeLearningChanges(refresh);
    const stop = bffAuthProvider.observeUser(user => {
      owner = user?.uid ?? null;
      setCount(0);
      refresh();
    });
    return () => { version++; stop(); unsubscribe(); };
  }, []);
  return count > 0 ? <Text accessibilityLiveRegion="polite" style={pageStyles.paragraph}>
    Đã lưu trên máy · {count} thay đổi đang chờ đồng bộ
  </Text> : null;
}
