import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    const change = (value: boolean) => { if (active) setReduced(value); };
    void AccessibilityInfo.isReduceMotionEnabled().then(change).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', change);
    return () => { active = false; sub.remove(); };
  }, []);
  return reduced;
}
