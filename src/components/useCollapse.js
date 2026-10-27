import { useEffect } from 'react';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

// Style for a collapsible body (height, fade and a small slide). It runs on the
// UI thread, so opening or closing a card stays smooth even while the script
// editor underneath is busy; the old JS-driven animation dropped frames.
export function useCollapseStyle(expanded, openHeight, duration = 260) {
  const progress = useSharedValue(expanded ? 1 : 0);

  useEffect(() => {
    progress.set(
      withTiming(expanded ? 1 : 0, {
        duration,
        easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      })
    );
  }, [expanded, duration, progress]);

  return useAnimatedStyle(() => ({
    maxHeight: progress.get() * openHeight,
    opacity: progress.get(),
    transform: [{ translateY: (progress.get() - 1) * 8 }],
  }));
}
