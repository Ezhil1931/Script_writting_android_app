import { useCallback, useEffect, useRef } from 'react';
import { Keyboard, ScrollView, TextInput, UIManager, findNodeHandle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Breathing room kept between the focused input and the keyboard. Deliberately
// small: this is the only spacing added anywhere.
const KEYBOARD_GAP = 12;

// How long to wait before trusting a viewport height as the keyboard-free one.
const IDLE_HEIGHT_SETTLE_MS = 250;

// Window-relative rect for a native node, or null once the node is gone.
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

// A ScrollView that keeps the focused TextInput clear of the soft keyboard.
//
// Android's `windowSoftInputMode="adjustResize"` (set through
// `android.softwareKeyboardLayoutMode` in app.json) shrinks the window when the
// IME opens, but only while the app is *not* edge to edge. From Android 16 the
// OS enforces edge to edge, the window keeps its full height and the keyboard
// simply floats over it. Rather than guess which mode is active, this measures
// how much of the keyboard the viewport failed to absorb and works from that, so
// both behave identically and no bottom padding is ever needed.
//
// Works for any number of inputs: it asks TextInput which field is focused right
// now instead of tracking fields by index or position, and it adds no padding, so
// no empty gap is left below the focused input.
export function KeyboardScrollView({ onScroll, onLayout, children, ...props }) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const offsetY = useRef(0);
  const imeHeight = useRef(0);
  const keyboardVisible = useRef(false);
  const idleHeight = useRef(0);
  const pendingIdleHeight = useRef(0);
  const idleTimer = useRef(null);

  const clearIdleTimer = useCallback(() => {
    if (idleTimer.current != null) {
      clearTimeout(idleTimer.current);
      idleTimer.current = null;
    }
  }, []);

  // Only trust a viewport height once the keyboard has stayed away long enough to
  // rule out having caught the opening transition's shrunken layout.
  const rememberIdleHeight = useCallback(
    (height) => {
      pendingIdleHeight.current = height;
      clearIdleTimer();
      idleTimer.current = setTimeout(() => {
        idleTimer.current = null;
        if (!keyboardVisible.current) {
          idleHeight.current = pendingIdleHeight.current;
        }
      }, IDLE_HEIGHT_SETTLE_MS);
    },
    [clearIdleTimer]
  );

  const scrollFocusedInputIntoView = useCallback(() => {
    const scroll = scrollRef.current;
    if (!scroll || !keyboardVisible.current) return;

    const focused = TextInput.State.currentlyFocusedInput?.();
    if (!focused) return;

    const inputTag = findNodeHandle(focused);
    const scrollTag = findNodeHandle(scroll);
    if (inputTag == null || scrollTag == null) return;

    Promise.all([measureInWindow(inputTag), measureInWindow(scrollTag)])
      .then(([input, viewport]) => {
        if (!input || !viewport) return;

        // adjustResize shrinks the viewport by the whole IME inset; edge to edge
        // shrinks it by nothing. Whatever the viewport did not absorb still needs
        // to be treated as covered.
        const fullImeInset = imeHeight.current + insets.bottom;
        const absorbed = Math.max(0, idleHeight.current - viewport.height);
        const occluded = Math.max(0, fullImeInset - absorbed);

        const visibleTop = viewport.y;
        const visibleBottom = viewport.y + viewport.height - occluded;

        const inputTop = input.y;
        const inputBottom = input.y + input.height;

        // Smallest scroll that reveals the field, in either direction.
        let delta = 0;
        if (inputBottom > visibleBottom - KEYBOARD_GAP) {
          delta = inputBottom - (visibleBottom - KEYBOARD_GAP);
        } else if (inputTop < visibleTop + KEYBOARD_GAP) {
          delta = inputTop - (visibleTop + KEYBOARD_GAP);
        }

        if (delta === 0) return;
        scroll.scrollTo({
          x: 0,
          y: Math.max(0, offsetY.current + delta),
          animated: true,
        });
      })
      .catch(() => {});
  }, [insets.bottom]);

  useEffect(() => {
    const didShow = Keyboard.addListener('keyboardDidShow', (event) => {
      imeHeight.current = event?.endCoordinates?.height ?? 0;
      keyboardVisible.current = true;
      clearIdleTimer();
      requestAnimationFrame(scrollFocusedInputIntoView);
    });
    const didHide = Keyboard.addListener('keyboardDidHide', () => {
      imeHeight.current = 0;
      keyboardVisible.current = false;
    });
    return () => {
      didShow.remove();
      didHide.remove();
      clearIdleTimer();
    };
  }, [clearIdleTimer, scrollFocusedInputIntoView]);

  const handleScroll = useCallback(
    (event) => {
      offsetY.current = event?.nativeEvent?.contentOffset?.y ?? 0;
      onScroll?.(event);
    },
    [onScroll]
  );

  const handleLayout = useCallback(
    (event) => {
      onLayout?.(event);
      if (keyboardVisible.current) {
        // adjustResize resizes this view, so re-check once the new height lands.
        requestAnimationFrame(scrollFocusedInputIntoView);
      } else {
        rememberIdleHeight(event?.nativeEvent?.layout?.height ?? 0);
      }
    },
    [onLayout, rememberIdleHeight, scrollFocusedInputIntoView]
  );

  return (
    <ScrollView
      {...props}
      ref={scrollRef}
      onScroll={handleScroll}
      onLayout={handleLayout}
      scrollEventThrottle={16}
    >
      {children}
    </ScrollView>
  );
}