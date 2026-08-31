import AsyncStorage from '@react-native-async-storage/async-storage';

import api from '@services/api';

const SYNC_QUEUE_STORAGE = '@tobeapp:sync-queue';
const SYNC_LOG_STORAGE = '@tobeapp:sync-log';
const MAX_LOG_ENTRIES = 200;

export type SyncLogKind = 'queued' | 'success' | 'error' | 'info';

export type QueuedRequest = {
    id: string;
    userId: string;
    title: string;
    method: 'post' | 'put' | 'patch' | 'delete';
    url: string;
    data?: unknown;
    createdAt: string;
    attempts: number;
    lastError?: string;
};

export type SyncLogEntry = {
    id: string;
    userId: string;
    queueId?: string;
    kind: SyncLogKind;
    title: string;
    message: string;
    createdAt: string;
};

type QueueInput = Pick<QueuedRequest, 'userId' | 'title' | 'method' | 'url' | 'data'>;

function createId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function readArray<T>(key: string): Promise<T[]> {
    const value = await AsyncStorage.getItem(key);
    if (!value) return [];

    try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

async function appendLog(entry: Omit<SyncLogEntry, 'id' | 'createdAt'>) {
    const logs = await readArray<SyncLogEntry>(SYNC_LOG_STORAGE);
    const newEntry: SyncLogEntry = {
        ...entry,
        id: createId(),
        createdAt: new Date().toISOString(),
    };

    await AsyncStorage.setItem(
        SYNC_LOG_STORAGE,
        JSON.stringify([newEntry, ...logs].slice(0, MAX_LOG_ENTRIES)),
    );
}

export async function getQueuedRequests(userId: string) {
    const queue = await readArray<QueuedRequest>(SYNC_QUEUE_STORAGE);
    return queue.filter(item => item.userId === userId);
}

export async function getSyncLogs(userId: string) {
    const logs = await readArray<SyncLogEntry>(SYNC_LOG_STORAGE);
    return logs.filter(item => item.userId === userId);
}

export async function enqueueRequest(input: QueueInput) {
    const queue = await readArray<QueuedRequest>(SYNC_QUEUE_STORAGE);
    const item: QueuedRequest = {
        ...input,
        id: createId(),
        createdAt: new Date().toISOString(),
        attempts: 0,
    };

    await AsyncStorage.setItem(SYNC_QUEUE_STORAGE, JSON.stringify([...queue, item]));
    await appendLog({
        userId: item.userId,
        queueId: item.id,
        kind: 'queued',
        title: item.title,
        message: 'Salvo no aparelho e aguardando conexão.',
    });

    return item;
}

export async function synchronizeQueuedRequest(
    item: QueuedRequest,
    accessToken: string,
    signal: AbortSignal,
) {
    try {
        await api.request({
            method: item.method,
            url: item.url,
            data: item.data,
            headers: { Authorization: `Bearer ${accessToken}` },
            signal,
        });

        const queue = await readArray<QueuedRequest>(SYNC_QUEUE_STORAGE);
        await AsyncStorage.setItem(
            SYNC_QUEUE_STORAGE,
            JSON.stringify(queue.filter(current => current.id !== item.id)),
        );
        await appendLog({
            userId: item.userId,
            queueId: item.id,
            kind: 'success',
            title: item.title,
            message: 'Sincronizado com sucesso.',
        });
    } catch (error) {
        const message = error instanceof Error
            ? error.message
            : 'Falha desconhecida durante a sincronização.';
        const queue = await readArray<QueuedRequest>(SYNC_QUEUE_STORAGE);
        const updatedQueue = queue.map(current => current.id === item.id
            ? { ...current, attempts: current.attempts + 1, lastError: message }
            : current,
        );

        await AsyncStorage.setItem(SYNC_QUEUE_STORAGE, JSON.stringify(updatedQueue));
        await appendLog({
            userId: item.userId,
            queueId: item.id,
            kind: 'error',
            title: item.title,
            message,
        });
        throw error;
    }
}
