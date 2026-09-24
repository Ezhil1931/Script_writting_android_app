import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { listActiveScripts, listTrashedScripts, getScript, purgeExpiredTrash } from '../db/scripts';

export function useScripts() {
  const db = useSQLiteContext();
  const [scripts, setScripts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await listActiveScripts(db, search);
      setScripts(rows);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, [db, search]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { scripts, loading, search, setSearch, reload };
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

export function useScript(id) {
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
      reload();
    }, [reload])
  );

  return { script, loading, reload };
}