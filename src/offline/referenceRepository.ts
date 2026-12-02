import { getDatabase } from './database';
import { ReferenceType } from './types';

type ReferenceRow = { data_json: string };

export async function cacheReferences(
  userId: string,
  type: ReferenceType,
  records: any[]
) {
  if (!records.length) return;
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    for (const record of records) {
      if (record?.id == null) continue;
      const searchable = [record.codigo, record.matricula, record.modelo, record.descricao, record.descricaoSubCategoria]
        .filter(Boolean)
        .join(' ')
        .toUpperCase();
      await transaction.runAsync(
        `INSERT INTO reference_cache(user_id, reference_type, remote_id, searchable_text, data_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, reference_type, remote_id) DO UPDATE SET
           searchable_text = excluded.searchable_text,
           data_json = excluded.data_json,
           updated_at = excluded.updated_at`,
        userId,
        type,
        String(record.id),
        searchable,
        JSON.stringify(record),
        now
      );
    }
  });
}

export async function searchCachedReferences(userId: string, type: ReferenceType, search: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ReferenceRow>(
    `SELECT data_json FROM reference_cache
     WHERE user_id = ? AND reference_type = ? AND searchable_text LIKE ?
     ORDER BY updated_at DESC LIMIT 50`,
    userId,
    type,
    `%${search.toUpperCase()}%`
  );
  return rows.map((row) => JSON.parse(row.data_json));
}
