import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Keyboard, UIManager, findNodeHandle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// How long a measured height must stay uncontaminated by the opening transition
// before we trust it as the keyboard-free one.
const IDLE_HEIGHT_SETTLE_MS = 250;
const APPLY_DURATION_MS = 160;

function measureInWindow(node) {
  return new Promise((resolve) => {
    const tag = typeof node === 'number' ? node : findNodeHandle(node);
    if (tag == null) {
      resolve(null);
      return;
    }
    UIManager.measureInWindow(tag, (x, y, width, height) => {
      resolve({ x, y, width, height });
    });
  });
}

/**
 * Bottom padding that keeps a vertically centred dialog inside the area the soft
 * keyboard leaves free. Returns an `Animated.Value` so it can be dropped straight
 * into an `Animated.View` style.
 *
 * `android.softwareKeyboardLayoutMode: "resize"` (app.json) maps to
 * `windowSoftInputMode="adjustResize"`, which shrinks the window when the IME
 * opens — but only while the app is not edge to edge. From Android 16 the OS
 * enforces edge to edge, so the window keeps its full height and the keyboard
 * floats over it instead.
 *
 * Rather than branch on the OS version, this compares the current height of the
 * tracked view against its keyboard-free height. Whatever the window failed to
 * absorb is exactly what still needs to be reserved, so the result is 0 on
 * platforms where the resize already did the work and only the leftover where it
 * did not. `basePadding` preserves the caller's own padding in the 0 case.
 *
 * @param {object} viewRef ref to the full-height backdrop wrapping the dialog
 * @param {number} basePadding the backdrop's own bottom padding
 */
export function useKeyboardOcclusion(viewRef, basePadding = 0) {
  const insets = useSafeAreaInsets();
  const [padding] = useState(() => new Animated.Value(basePadding));
  const imeHeight = useRef(0);
  const idleHeight = useRef(0);
  const pendingHeight = useRef(0);
  const timer = useRef(null);

  const clearTimer = useCallback(() => {
    if (timer.current != null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  // Only trust a height once the keyboard has stayed away long enough to rule out
  // having caught the opening transition's shrunken layout.
  const rememberIdleHeight = useCallback(
    (height) => {
      pendingHeight.current = height;
      clearTimer();
      timer.current = setTimeout(() => {
        timer.current = null;
        if (imeHeight.current === 0 && height > idleHeight.current) {
          idleHeight.current = height;
        }
      }, IDLE_HEIGHT_SETTLE_MS);
    },
    [clearTimer]
  );

  const apply = useCallback(
    (occlusion) => {
      Animated.timing(padding, {
        toValue: basePadding + occlusion,
        duration: APPLY_DURATION_MS,
        useNativeDriver: false,
      }).start();
    },
    [basePadding, padding]
  );

  const recompute = useCallback(async () => {
    const rect = await measureInWindow(viewRef?.current);
    // If the view cannot be measured, reserve the whole IME height: that can only
    // shift the dialog a little too high, never let the keyboard cover it.
    const absorbed = rect ? Math.max(0, idleHeight.current - rect.height) : 0;
    apply(Math.max(0, imeHeight.current + insets.bottom - absorbed));
  }, [apply, insets.bottom, viewRef]);

  const measureIdle = useCallback(() => {
    requestAnimationFrame(() => {
      measureInWindow(viewRef?.current)
        .then((rect) => {
          if (rect && imeHeight.current === 0) rememberIdleHeight(rect.height);
        })
        .catch(() => {});
    });
  }, [rememberIdleHeight, viewRef]);

  useEffect(() => {
    measureIdle();

    const didShow = Keyboard.addListener('keyboardDidShow', (event) => {
      imeHeight.current = event?.endCoordinates?.height ?? 0;
      clearTimer();
      recompute();
    });
    const didHide = Keyboard.addListener('keyboardDidHide', () => {
      imeHeight.current = 0;
      apply(0);
    });

    // A rotation or split-screen change invalidates the keyboard-free height.
    const dimensions = Dimensions.addEventListener('change', () => {
      idleHeight.current = 0;
    });

    return () => {
      didShow.remove();
      didHide.remove();
      dimensions.remove();
      clearTimer();
    };
  }, [apply, clearTimer, measureIdle, recompute]);

  return padding;
}