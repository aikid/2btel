import axios from 'axios';
import NetInfo from '@react-native-community/netinfo';
import api from '@services/api';
import { getDatabase } from './database';
import { notifyOfflineChange } from './events';
import { SyncStatus } from './types';
import { calculateNextRetry, classifyHttpFailure } from './syncPolicy';

type QueueRow = {
  operation_id: string;
  entity_type: 'POINT' | 'ITEM';
  entity_local_id: string;
  attempts: number;
};

type PointSyncRow = { payload_json: string; user_id: string };
type ItemSyncRow = { payload_json: string; point_server_id: number | null; point_local_id: string; user_id: string };

let running = false;
let activeUserId: string | null = null;
const recoveredUsers = new Set<string>();

class UncertainSyncError extends Error {}

export function setActiveSyncUser(userId: string | null) {
  activeUserId = userId;
}

export async function resumeAuthenticatedOperations(userId: string) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `UPDATE sync_queue SET status = 'PENDING', next_attempt_at = NULL
       WHERE user_id = ? AND status = 'AUTH_REQUIRED'`,
      userId
    );
    await transaction.runAsync(
      `UPDATE local_points SET sync_status = 'PENDING' WHERE user_id = ? AND sync_status = 'AUTH_REQUIRED'`,
      userId
    );
    await transaction.runAsync(
      `UPDATE local_items SET sync_status = 'PENDING' WHERE user_id = ? AND sync_status = 'AUTH_REQUIRED'`,
      userId
    );
  });
}

async function setFailure(
  operation: QueueRow,
  status: SyncStatus,
  message: string,
  httpStatus?: number,
  retryAfterSeconds?: number
) {
  const db = await getDatabase();
  const nextAttempt = status === 'RETRY' ? calculateNextRetry(operation.attempts + 1, Date.now(), retryAfterSeconds) : null;
  await db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `UPDATE sync_queue SET status = ?, attempts = attempts + 1, last_error = ?, http_status = ?,
       next_attempt_at = ?, locked_at = NULL WHERE operation_id = ?`,
      status, message.slice(0, 1000), httpStatus ?? null, nextAttempt, operation.operation_id
    );
    const table = operation.entity_type === 'POINT' ? 'local_points' : 'local_items';
    await transaction.runAsync(
      `UPDATE ${table} SET sync_status = ?, last_error = ?, updated_at = ? WHERE local_id = ?`,
      status, message.slice(0, 1000), new Date().toISOString(), operation.entity_local_id
    );
  });
  console.warn('[offline] Falha de sincronização', {
    operationId: operation.operation_id,
    entity: operation.entity_type,
    status,
    httpStatus,
    nextAttempt,
  });
}

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const apiError = error.response?.data?.errors?.[0] ?? error.response?.data?.message;
    return String(apiError ?? error.message ?? 'Falha na comunicação com a API');
  }
  return error instanceof Error ? error.message : 'Erro desconhecido de sincronização';
}

async function handleSyncError(operation: QueueRow, error: unknown) {
  if (error instanceof UncertainSyncError) {
    await setFailure(operation, 'UNCERTAIN', error.message);
    return;
  }
  if (!axios.isAxiosError(error)) {
    await setFailure(operation, 'FAILED', errorMessage(error));
    return;
  }
  const status = error.response?.status;
  const message = errorMessage(error);
  const classification = classifyHttpFailure(status);
  if (classification === 'RETRY') {
    const retryAfter = Number(error.response?.headers?.['retry-after']);
    await setFailure(operation, 'RETRY', message, status, Number.isFinite(retryAfter) ? retryAfter : undefined);
  } else {
    await setFailure(operation, classification, message, status);
  }
}

async function syncPoint(operation: QueueRow, accessToken: string) {
  const db = await getDatabase();
  const point = await db.getFirstAsync<PointSyncRow>(
    'SELECT payload_json, user_id FROM local_points WHERE local_id = ?', operation.entity_local_id
  );
  if (!point) throw new Error('Apontamento local não encontrado');
  const response = await api.post('/inventario', JSON.parse(point.payload_json), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  try {
    const serverId = Number(response.data?.id);
    if (!Number.isFinite(serverId)) throw new Error('A API confirmou o cadastro sem retornar o identificador esperado');
    const now = new Date().toISOString();
    await db.withExclusiveTransactionAsync(async (transaction) => {
    // A listagem pode ter armazenado a mesma entidade remota enquanto o POST estava em voo.
    // Remove apenas essa cópia de cache, que não possui operação de outbox.
    await transaction.runAsync(
      `DELETE FROM local_points
       WHERE user_id = ? AND server_id = ? AND local_id <> ?
         AND payload_json = '{}' AND NOT EXISTS (
           SELECT 1 FROM sync_queue q WHERE q.entity_local_id = local_points.local_id
         )`,
      point.user_id, serverId, operation.entity_local_id
    );
    await transaction.runAsync(
      `UPDATE local_points SET server_id = ?, sync_status = 'SYNCED', synced_at = ?, updated_at = ?, last_error = NULL
       WHERE local_id = ?`,
      serverId, now, now, operation.entity_local_id
    );
    await transaction.runAsync(
      `UPDATE sync_queue SET status = 'SYNCED', completed_at = ?, locked_at = NULL, last_error = NULL, http_status = ?
       WHERE operation_id = ?`,
      now, response.status, operation.operation_id
    );
    await transaction.runAsync(
      `UPDATE local_items SET point_server_id = ?,
       sync_status = CASE WHEN sync_status = 'WAITING_DEPENDENCY' THEN 'PENDING' ELSE sync_status END,
       updated_at = ? WHERE point_local_id = ?`,
      serverId, now, operation.entity_local_id
    );
    await transaction.runAsync(
      `UPDATE sync_queue SET status = 'PENDING', dependency_operation_id = NULL
       WHERE entity_type = 'ITEM' AND dependency_operation_id = ? AND status = 'WAITING_DEPENDENCY'`,
      operation.operation_id
    );
    });
    console.info('[offline] Apontamento sincronizado', { localId: operation.entity_local_id, serverId });
  } catch (error) {
    throw new UncertainSyncError(errorMessage(error));
  }
}

async function syncItem(operation: QueueRow, accessToken: string) {
  const db = await getDatabase();
  const item = await db.getFirstAsync<ItemSyncRow>(
    `SELECT payload_json, point_server_id, point_local_id, user_id FROM local_items WHERE local_id = ?`,
    operation.entity_local_id
  );
  if (!item) throw new Error('Item local não encontrado');
  if (!item.point_server_id) {
    await setFailure(operation, 'WAITING_DEPENDENCY', 'Aguardando o identificador remoto do apontamento');
    return;
  }
  const payload = { ...JSON.parse(item.payload_json), apontamentoId: item.point_server_id };
  const response = await api.post(`/inventario/${item.point_server_id}/item`, payload, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  try {
    const serverId = Number(response.data?.id);
    if (!Number.isFinite(serverId)) throw new Error('A API confirmou o item sem retornar o identificador esperado');
    const now = new Date().toISOString();
    await db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `DELETE FROM local_items
       WHERE user_id = ? AND server_id = ? AND local_id <> ?
         AND payload_json = '{}' AND NOT EXISTS (
           SELECT 1 FROM sync_queue q WHERE q.entity_local_id = local_items.local_id
         )`,
      item.user_id, serverId, operation.entity_local_id
    );
    await transaction.runAsync(
      `UPDATE local_items SET server_id = ?, sync_status = 'SYNCED', synced_at = ?, updated_at = ?, last_error = NULL
       WHERE local_id = ?`,
      serverId, now, now, operation.entity_local_id
    );
    await transaction.runAsync(
      `UPDATE sync_queue SET status = 'SYNCED', completed_at = ?, locked_at = NULL, last_error = NULL, http_status = ?
       WHERE operation_id = ?`,
      now, response.status, operation.operation_id
    );
    });
    console.info('[offline] Item sincronizado', { localId: operation.entity_local_id, serverId });
  } catch (error) {
    throw new UncertainSyncError(errorMessage(error));
  }
}

async function recoverInterrupted(userId: string) {
  const db = await getDatabase();
  const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const firstRecovery = !recoveredUsers.has(userId);
  const stale = await db.getAllAsync<QueueRow>(
    `SELECT operation_id, entity_type, entity_local_id, attempts FROM sync_queue
     WHERE user_id = ? AND status = 'SYNCING' AND (? = 1 OR locked_at < ?)`,
    userId, firstRecovery ? 1 : 0, staleBefore
  );
  for (const operation of stale) {
    await setFailure(
      operation,
      'UNCERTAIN',
      'O aplicativo foi interrompido durante o envio. Verifique no servidor antes de tentar novamente.'
    );
  }
  recoveredUsers.add(userId);
}

export async function synchronize(userId: string, accessToken: string) {
  if (running || !userId || !accessToken) return;
  const network = await NetInfo.fetch();
  if (!network.isConnected || network.isInternetReachable === false) return;
  running = true;
  notifyOfflineChange();
  console.info('[offline] Sincronização iniciada', { userId });
  try {
    await recoverInterrupted(userId);
    const db = await getDatabase();
    while (activeUserId === userId) {
      const now = new Date().toISOString();
      const operation = await db.getFirstAsync<QueueRow>(
        `SELECT operation_id, entity_type, entity_local_id, attempts
         FROM sync_queue
         WHERE user_id = ?
           AND status IN ('PENDING', 'RETRY')
           AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
           AND (dependency_operation_id IS NULL OR EXISTS (
             SELECT 1 FROM sync_queue parent WHERE parent.operation_id = sync_queue.dependency_operation_id AND parent.status = 'SYNCED'
           ))
         ORDER BY created_at ASC LIMIT 1`,
        userId, now
      );
      if (!operation) break;
      await db.withExclusiveTransactionAsync(async (transaction) => {
        await transaction.runAsync(
          `UPDATE sync_queue SET status = 'SYNCING', locked_at = ?, last_attempt_at = ? WHERE operation_id = ?`,
          now, now, operation.operation_id
        );
        const table = operation.entity_type === 'POINT' ? 'local_points' : 'local_items';
        await transaction.runAsync(
          `UPDATE ${table} SET sync_status = 'SYNCING', updated_at = ? WHERE local_id = ?`,
          now, operation.entity_local_id
        );
      });
      notifyOfflineChange();
      try {
        if (operation.entity_type === 'POINT') await syncPoint(operation, accessToken);
        else await syncItem(operation, accessToken);
      } catch (error) {
        await handleSyncError(operation, error);
      }
      notifyOfflineChange();
    }
  } finally {
    running = false;
    notifyOfflineChange(activeUserId && activeUserId !== userId ? 'ENQUEUE' : 'STATE_CHANGED');
    console.info('[offline] Sincronização finalizada', { userId });
  }
}

export function isSynchronizationRunning() {
  return running;
}
