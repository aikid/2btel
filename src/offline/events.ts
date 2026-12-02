export type OfflineChangeReason = 'ENQUEUE' | 'STATE_CHANGED';
type Listener = (reason: OfflineChangeReason) => void;

const listeners = new Set<Listener>();

export function subscribeToOfflineChanges(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyOfflineChange(reason: OfflineChangeReason = 'STATE_CHANGED') {
  listeners.forEach((listener) => listener(reason));
}
