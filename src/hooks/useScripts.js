import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { listActiveScripts, listTrashedScripts, getScript, purgeExpiredTrash } from '../db/scripts';

export function useScripts() {
  const db = useSQLiteContext();
  const [scripts, setScripts] = useState([]);
  const [loading, setLoading] = useState(true);
  // True once the list has been read at least once (Home shows a shimmer
  // until then, and never again on later reloads).
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState('');

  // Loads every active script; the Home screen filters by `search` itself, so
  // typing in the search box no longer re-queries the database per keystroke.
  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await listActiveScripts(db);
      setScripts(rows);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { scripts, loading, loaded, search, setSearch, reload };
}

export function useTrash() {
  const db = useSQLiteContext();
  const [scripts, setScripts] = useState([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      await purgeExpiredTrash(db);
      const rows = await listTrashedScripts(db);
      setScripts(rows);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { scripts, loading, reload };
}

// `defer` (ms) postpones the read after the screen has opened, so a heavy
// script never holds up the page itself (the editor shows a skeleton meanwhile).
// `reloadOnFocus: false` lets a screen run its own focus reload instead (so the
// script is not read and parsed twice when the screen comes into view).
export function useScript(id, { defer = 0, reloadOnFocus = true } = {}) {
  const db = useSQLiteContext();
  const [script, setScript] = useState(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      setScript(await getScript(db, id));
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      if (!reloadOnFocus) return undefined;
      if (!defer) {
        reload();
        return undefined;
      }
      const timer = setTimeout(reload, defer);
      return () => clearTimeout(timer);
    }, [reload, defer, reloadOnFocus])
  );

  return { script, loading, reload };
}