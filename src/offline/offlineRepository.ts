import * as Crypto from 'expo-crypto';
import { PointsDTO, PointsItensDTO } from '@dtos/PointsDTO';
import { getDatabase } from './database';
import { notifyOfflineChange } from './events';
import { LocalPoint, LocalPointItem, QueueSummary, SyncStatus } from './types';

type PointRow = {
  local_id: string;
  server_id: number | null;
  display_json: string;
  sync_status: SyncStatus;
};

type ItemRow = PointRow & {
  point_local_id: string;
  point_server_id: number | null;
};

function pointFromRow(row: PointRow): LocalPoint {
  const display = JSON.parse(row.display_json) as PointsDTO;
  return {
    ...display,
    id: row.server_id ?? row.local_id,
    localId: row.local_id,
    serverId: row.server_id,
    syncStatus: row.sync_status,
  };
}

function itemFromRow(row: ItemRow): LocalPointItem {
  const display = JSON.parse(row.display_json) as PointsItensDTO;
  return {
    ...display,
    id: row.server_id ?? row.local_id,
    localId: row.local_id,
    serverId: row.server_id,
    pointLocalId: row.point_local_id,
    pointServerId: row.point_server_id,
    syncStatus: row.sync_status,
  };
}

export async function createLocalPoint(userId: string, payload: Record<string, unknown>) {
  const db = await getDatabase();
  const localId = Crypto.randomUUID();
  const operationId = Crypto.randomUUID();
  const now = new Date().toISOString();
  const typeLabels: Record<string, string> = {
    '1': 'Maquina', '2': 'Deposito', '3': 'Expedição', '4': 'Recebimento', '10': 'Outro',
  };
  const display: PointsDTO = {
    codigo: Number(payload.codigo ?? 0),
    codigoDeposito: String(payload.codigoDeposito ?? ''),
    dataApontamento: String(payload.dataApontamento ?? now),
    dataRegistro: String(payload.dataRegistro ?? now),
    depositoId: Number(payload.depositoId ?? 0),
    id: localId,
    items: [],
    latitude: String(payload.latitude ?? 0),
    loginRegistro: '',
    longitude: String(payload.longitude ?? 0),
    maquinaId: Number(payload.maquinaId ?? 0),
    matricula: String(payload.matricula ?? ''),
    modeloMaquina: String(payload.modeloMaquina ?? ''),
    nomeDeposito: String(payload.nomeDeposito ?? ''),
    quantidade: 0,
    tipoApontamento: typeLabels[String(payload.tipoApontamento)] ?? String(payload.tipoApontamento ?? ''),
    total: 0,
  };

  await db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `INSERT INTO local_points(local_id, server_id, user_id, payload_json, display_json, sync_status, created_at, updated_at)
       VALUES (?, NULL, ?, ?, ?, 'PENDING', ?, ?)`,
      localId,
      userId,
      JSON.stringify(payload),
      JSON.stringify(display),
      now,
      now
    );
    await transaction.runAsync(
      `INSERT INTO sync_queue(operation_id, entity_type, entity_local_id, user_id, operation_type, status, created_at)
       VALUES (?, 'POINT', ?, ?, 'CREATE', 'PENDING', ?)`,
      operationId,
      localId,
      userId,
      now
    );
  });
  console.info('[offline] Apontamento salvo na outbox', { localId });
  notifyOfflineChange('ENQUEUE');
  return pointFromRow({ local_id: localId, server_id: null, display_json: JSON.stringify(display), sync_status: 'PENDING' });
}

export async function createLocalItem(
  userId: string,
  point: PointsDTO,
  payload: Record<string, unknown>
) {
  const db = await getDatabase();
  const pointLocalId = point.localId;
  if (!pointLocalId) throw new Error('O apontamento não possui vínculo local. Atualize a listagem e tente novamente.');

  const localId = Crypto.randomUUID();
  const operationId = Crypto.randomUUID();
  const now = new Date().toISOString();
  const pointServerId = point.serverId ?? (typeof point.id === 'number' ? point.id : null);
  const dependency = pointServerId
    ? null
    : await db.getFirstAsync<{ operation_id: string }>(
        `SELECT operation_id FROM sync_queue
         WHERE entity_type = 'POINT' AND entity_local_id = ? AND operation_type = 'CREATE'`,
        pointLocalId
      );
  const display: PointsItensDTO = {
    apontamentoId: pointServerId ?? 0,
    codigoChave: String(payload.codigoChave ?? ''),
    codigoProduto: String(payload.codigoProduto ?? ''),
    id: localId,
    nFe: '',
    nomeProduto: String(payload.NomeProduto ?? payload.nomeProduto ?? ''),
    numeroSelecao: 0,
    produtoId: Number(payload.produtoId ?? 0),
    quantidade: Number(payload.quantidade ?? 0),
    serial: '',
    tipoApontamento: Number(point.tipoApontamento ?? 0),
    modeloMaquina: point.modeloMaquina ?? '',
    nomeDeposito: point.nomeDeposito ?? '',
  };
  const initialStatus: SyncStatus = pointServerId ? 'PENDING' : 'WAITING_DEPENDENCY';

  await db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `INSERT INTO local_items(local_id, server_id, point_local_id, point_server_id, user_id, payload_json, display_json, sync_status, created_at, updated_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
      localId,
      pointLocalId,
      pointServerId,
      userId,
      JSON.stringify(payload),
      JSON.stringify(display),
      initialStatus,
      now,
      now
    );
    await transaction.runAsync(
      `INSERT INTO sync_queue(operation_id, entity_type, entity_local_id, user_id, operation_type, dependency_operation_id, status, created_at)
       VALUES (?, 'ITEM', ?, ?, 'CREATE', ?, ?, ?)`,
      operationId,
      localId,
      userId,
      dependency?.operation_id ?? null,
      initialStatus,
      now
    );
  });
  console.info('[offline] Item salvo na outbox', { localId, pointLocalId });
  notifyOfflineChange('ENQUEUE');
  return itemFromRow({
    local_id: localId,
    server_id: null,
    point_local_id: pointLocalId,
    point_server_id: pointServerId,
    display_json: JSON.stringify(display),
    sync_status: initialStatus,
  });
}

export async function cacheRemotePoints(userId: string, points: PointsDTO[]) {
  if (!points.length) return;
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    for (const point of points) {
      const serverId = Number(point.id);
      if (!Number.isFinite(serverId)) continue;
      const existing = await transaction.getFirstAsync<{ local_id: string }>(
        'SELECT local_id FROM local_points WHERE user_id = ? AND server_id = ?',
        userId,
        serverId
      );
      if (existing) {
        await transaction.runAsync(
          `UPDATE local_points SET display_json = ?, sync_status = 'SYNCED', updated_at = ?, synced_at = ?
           WHERE local_id = ?`,
          JSON.stringify(point),
          now,
          now,
          existing.local_id
        );
      } else {
        await transaction.runAsync(
          `INSERT INTO local_points(local_id, server_id, user_id, payload_json, display_json, sync_status, created_at, updated_at, synced_at)
           VALUES (?, ?, ?, '{}', ?, 'SYNCED', ?, ?, ?)`,
          Crypto.randomUUID(),
          serverId,
          userId,
          JSON.stringify(point),
          now,
          now,
          now
        );
      }
    }
  });
  notifyOfflineChange();
}

export async function cacheRemotePointDetail(userId: string, point: PointsDTO) {
  await cacheRemotePoints(userId, [point]);
  const db = await getDatabase();
  const serverId = Number(point.id);
  const localPoint = await db.getFirstAsync<{ local_id: string }>(
    'SELECT local_id FROM local_points WHERE user_id = ? AND server_id = ?',
    userId,
    serverId
  );
  if (!localPoint || !Array.isArray(point.items)) return;
  const now = new Date().toISOString();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    for (const item of point.items.filter(Boolean)) {
      const itemServerId = Number(item.id);
      const existing = await transaction.getFirstAsync<{ local_id: string }>(
        'SELECT local_id FROM local_items WHERE user_id = ? AND server_id = ?',
        userId,
        itemServerId
      );
      if (existing) {
        await transaction.runAsync(
          `UPDATE local_items SET display_json = ?, sync_status = 'SYNCED', point_server_id = ?, updated_at = ?, synced_at = ?
           WHERE local_id = ?`,
          JSON.stringify(item), serverId, now, now, existing.local_id
        );
      } else {
        await transaction.runAsync(
          `INSERT INTO local_items(local_id, server_id, point_local_id, point_server_id, user_id, payload_json, display_json, sync_status, created_at, updated_at, synced_at)
           VALUES (?, ?, ?, ?, ?, '{}', ?, 'SYNCED', ?, ?, ?)`,
          Crypto.randomUUID(), itemServerId, localPoint.local_id, serverId, userId,
          JSON.stringify(item), now, now, now
        );
      }
    }
  });
  notifyOfflineChange();
}

export async function listLocalPoints(userId: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<PointRow>(
    `SELECT local_id, server_id, display_json,
       CASE WHEN sync_status = 'SYNCED' AND EXISTS (
         SELECT 1 FROM local_items i WHERE i.point_local_id = local_points.local_id AND i.sync_status <> 'SYNCED'
       ) THEN 'PENDING' ELSE sync_status END AS sync_status
     FROM local_points
     WHERE user_id = ? ORDER BY created_at DESC`,
    userId
  );
  return rows.map(pointFromRow);
}

export async function getLocalPoint(userId: string, pointId: number | string) {
  const db = await getDatabase();
  const row = typeof pointId === 'number'
    ? await db.getFirstAsync<PointRow>(
        `SELECT local_id, server_id, display_json, sync_status FROM local_points WHERE user_id = ? AND server_id = ?`,
        userId, pointId
      )
    : await db.getFirstAsync<PointRow>(
        `SELECT local_id, server_id, display_json, sync_status FROM local_points WHERE user_id = ? AND local_id = ?`,
        userId, pointId
      );
  return row ? pointFromRow(row) : null;
}

export async function listLocalItems(userId: string, pointLocalId: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ItemRow>(
    `SELECT local_id, server_id, point_local_id, point_server_id, display_json, sync_status
     FROM local_items WHERE user_id = ? AND point_local_id = ? ORDER BY created_at DESC`,
    userId, pointLocalId
  );
  return rows.map(itemFromRow);
}

export async function deleteUnsyncedPoint(userId: string, localId: string) {
  const db = await getDatabase();
  let deleted = false;
  await db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `DELETE FROM sync_queue WHERE user_id = ? AND entity_type = 'ITEM'
       AND entity_local_id IN (SELECT local_id FROM local_items WHERE point_local_id = ?)
       AND status NOT IN ('SYNCED', 'SYNCING', 'UNCERTAIN')`,
      userId, localId
    );
    await transaction.runAsync(
      `DELETE FROM sync_queue WHERE user_id = ? AND entity_type = 'POINT' AND entity_local_id = ?
       AND status NOT IN ('SYNCED', 'SYNCING', 'UNCERTAIN')`,
      userId, localId
    );
    const result = await transaction.runAsync(
      `DELETE FROM local_points WHERE user_id = ? AND local_id = ? AND server_id IS NULL
       AND sync_status NOT IN ('SYNCING', 'UNCERTAIN')`,
      userId, localId
    );
    deleted = result.changes > 0;
  });
  if (!deleted) throw new Error('Este apontamento está em processamento ou precisa de verificação antes de ser excluído.');
  notifyOfflineChange();
}

export async function deleteUnsyncedItem(userId: string, localId: string) {
  const db = await getDatabase();
  let deleted = false;
  await db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `DELETE FROM sync_queue WHERE user_id = ? AND entity_type = 'ITEM' AND entity_local_id = ?
       AND status NOT IN ('SYNCED', 'SYNCING', 'UNCERTAIN')`,
      userId, localId
    );
    const result = await transaction.runAsync(
      `DELETE FROM local_items WHERE user_id = ? AND local_id = ? AND server_id IS NULL
       AND sync_status NOT IN ('SYNCING', 'UNCERTAIN')`,
      userId, localId
    );
    deleted = result.changes > 0;
  });
  if (!deleted) throw new Error('Este item está em processamento ou precisa de verificação antes de ser excluído.');
  notifyOfflineChange();
}

export async function removeCachedPoint(userId: string, localId: string) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM local_points WHERE user_id = ? AND local_id = ? AND server_id IS NOT NULL', userId, localId);
  notifyOfflineChange();
}

export async function removeCachedItem(userId: string, localId: string) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM local_items WHERE user_id = ? AND local_id = ? AND server_id IS NOT NULL', userId, localId);
  notifyOfflineChange();
}

export async function getQueueSummary(userId: string): Promise<QueueSummary> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ pending: number; syncing: number; attention: number }>(
    `SELECT
       SUM(CASE WHEN status IN ('PENDING','RETRY','WAITING_DEPENDENCY','AUTH_REQUIRED') THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status = 'SYNCING' THEN 1 ELSE 0 END) AS syncing,
       SUM(CASE WHEN status IN ('FAILED','UNCERTAIN') THEN 1 ELSE 0 END) AS attention
     FROM sync_queue WHERE user_id = ? AND completed_at IS NULL`,
    userId
  );
  return { pending: row?.pending ?? 0, syncing: row?.syncing ?? 0, attention: row?.attention ?? 0 };
}

export async function getPendingCount(userId: string) {
  const summary = await getQueueSummary(userId);
  return summary.pending + summary.syncing + summary.attention;
}

export async function listAttentionOperations(userId: string) {
  const db = await getDatabase();
  return db.getAllAsync<{
    operation_id: string;
    entity_type: 'POINT' | 'ITEM';
    entity_local_id: string;
    status: 'FAILED' | 'UNCERTAIN';
    last_error: string | null;
    created_at: string;
  }>(
    `SELECT operation_id, entity_type, entity_local_id, status, last_error, created_at
     FROM sync_queue WHERE user_id = ? AND status IN ('FAILED', 'UNCERTAIN')
     ORDER BY created_at ASC`,
    userId
  );
}

export async function retryAttentionOperation(userId: string, operationId: string) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    const operation = await transaction.getFirstAsync<{ entity_type: 'POINT' | 'ITEM'; entity_local_id: string }>(
      `SELECT entity_type, entity_local_id FROM sync_queue
       WHERE user_id = ? AND operation_id = ? AND status IN ('FAILED', 'UNCERTAIN')`,
      userId, operationId
    );
    if (!operation) throw new Error('Pendência não encontrada ou já processada.');
    await transaction.runAsync(
      `UPDATE sync_queue SET status = 'PENDING', next_attempt_at = NULL, locked_at = NULL
       WHERE user_id = ? AND operation_id = ?`,
      userId, operationId
    );
    const table = operation.entity_type === 'POINT' ? 'local_points' : 'local_items';
    await transaction.runAsync(
      `UPDATE ${table} SET sync_status = 'PENDING', updated_at = ? WHERE local_id = ?`,
      new Date().toISOString(), operation.entity_local_id
    );
  });
  notifyOfflineChange('ENQUEUE');
}
