import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { createContext, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@hooks/useAuth';
import { initializeDatabase } from '@offline/database';
import { subscribeToOfflineChanges } from '@offline/events';
import { getQueueSummary } from '@offline/offlineRepository';
import { isSynchronizationRunning, resumeAuthenticatedOperations, setActiveSyncUser, synchronize } from '@offline/syncService';
import { QueueSummary } from '@offline/types';
import { getOfflineOwnerId } from '@offline/identity';

type SyncContextData = {
  isOnline: boolean | null;
  isSyncing: boolean;
  summary: QueueSummary;
  synchronizeNow: () => Promise<void>;
  refreshSummary: () => Promise<void>;
};

const emptySummary: QueueSummary = { pending: 0, syncing: 0, attention: 0 };

export const SyncContext = createContext<SyncContextData>({} as SyncContextData);

export function SyncContextProvider({ children }: { children: ReactNode }) {
  const { user, isLoadingStorageData } = useAuth();
  const ownerId = user.id ? getOfflineOwnerId(user) : '';
  const [isOnline, setIsOnline] = useState<boolean | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [summary, setSummary] = useState<QueueSummary>(emptySummary);

  const refreshSummary = useCallback(async () => {
    if (!user.id) {
      setSummary(emptySummary);
      setIsSyncing(false);
      return;
    }
    const next = await getQueueSummary(ownerId);
    setSummary(next);
    setIsSyncing(isSynchronizationRunning() || next.syncing > 0);
  }, [ownerId, user.id]);

  const synchronizeNow = useCallback(async () => {
    if (!user.id || !user.accessToken) return;
    setIsSyncing(true);
    try {
      await synchronize(ownerId, user.accessToken);
    } finally {
      await refreshSummary();
    }
  }, [ownerId, refreshSummary, user.accessToken, user.id]);

  useEffect(() => {
    let mounted = true;
    initializeDatabase().catch((error) => console.error('[offline] Inicialização indisponível', error));
    const unsubscribeNetwork = NetInfo.addEventListener((state) => {
      const online = state.isConnected === true && state.isInternetReachable !== false;
      if (mounted) setIsOnline(online);
      console.info('[offline] Conectividade alterada', { online, type: state.type });
    });
    return () => {
      mounted = false;
      unsubscribeNetwork();
    };
  }, []);

  useEffect(() => subscribeToOfflineChanges((reason) => {
    void refreshSummary();
    if (reason === 'ENQUEUE') void synchronizeNow();
  }), [refreshSummary, synchronizeNow]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void synchronizeNow();
    });
    return () => subscription.remove();
  }, [synchronizeNow]);

  useEffect(() => {
    setActiveSyncUser(ownerId || null);
  }, [ownerId]);

  useEffect(() => {
    if (!user.id || !user.accessToken) return;
    void resumeAuthenticatedOperations(ownerId).then(synchronizeNow);
  }, [ownerId, synchronizeNow, user.accessToken, user.id]);

  useEffect(() => {
    if (isOnline === true) void synchronizeNow();
  }, [isOnline, synchronizeNow]);

  useEffect(() => {
    if (isLoadingStorageData) return;
    void refreshSummary();
    if (user.id) void synchronizeNow();
  }, [isLoadingStorageData, refreshSummary, synchronizeNow, user.id]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (summary.pending + summary.syncing > 0 && isOnline !== false) void synchronizeNow();
    }, 30_000);
    return () => clearInterval(interval);
  }, [isOnline, summary.pending, summary.syncing, synchronizeNow]);

  const value = useMemo(
    () => ({ isOnline, isSyncing, summary, synchronizeNow, refreshSummary }),
    [isOnline, isSyncing, refreshSummary, summary, synchronizeNow]
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
