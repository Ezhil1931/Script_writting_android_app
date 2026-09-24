import { useCallback, useRef, useState } from 'react';

// Compact undo/redo history manager for the screenplay editor.
// `value` is the live array; use `commit` for every mutation.
export function useHistory(initial) {
  const [value, setValue] = useState(initial);
  const valueRef = useRef(initial);
  const pastRef = useRef([]);
  const futureRef = useRef([]);
  const sessionRef = useRef(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncFlags = () => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  };

  const commit = useCallback((next, opts = {}) => {
    const { session } = opts;
    const inSession = session != null && sessionRef.current === session;
    if (!inSession) {
      pastRef.current = [...pastRef.current, valueRef.current].slice(-100);
      sessionRef.current = session ?? null;
      futureRef.current = [];
    }
    valueRef.current = next;
    setValue(next);
    syncFlags();
  }, []);

  const undo = useCallback(() => {
    const last = pastRef.current[pastRef.current.length - 1];
    if (!last) return;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, valueRef.current];
    sessionRef.current = null;
    valueRef.current = last;
    setValue(last);
    syncFlags();
  }, []);

  const redo = useCallback(() => {
    const next = futureRef.current[futureRef.current.length - 1];
    if (!next) return;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current, valueRef.current];
    sessionRef.current = null;
    valueRef.current = next;
    setValue(next);
    syncFlags();
  }, []);

  const reset = useCallback((value) => {
    pastRef.current = [];
    futureRef.current = [];
    sessionRef.current = null;
    valueRef.current = value;
    setValue(value);
    syncFlags();
  }, []);

  return { value, setValue: commit, reset, undo, redo, canUndo, canRedo };
}