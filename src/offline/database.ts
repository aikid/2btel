import * as SQLite from 'expo-sqlite';

const DATABASE_NAME = '2btel-offline.db';
const SCHEMA_VERSION = 1;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrate(db: SQLite.SQLiteDatabase) {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const current = await db.getFirstAsync<{ version: number }>(
    'SELECT MAX(version) AS version FROM schema_migrations'
  );

  if ((current?.version ?? 0) < 1) {
    await db.withExclusiveTransactionAsync(async (transaction) => {
      await transaction.execAsync(`
        CREATE TABLE IF NOT EXISTS local_points (
          local_id TEXT PRIMARY KEY NOT NULL,
          server_id INTEGER,
          user_id TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          display_json TEXT NOT NULL,
          sync_status TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          synced_at TEXT,
          last_error TEXT
        );

        CREATE TABLE IF NOT EXISTS local_items (
          local_id TEXT PRIMARY KEY NOT NULL,
          server_id INTEGER,
          point_local_id TEXT NOT NULL,
          point_server_id INTEGER,
          user_id TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          display_json TEXT NOT NULL,
          sync_status TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          synced_at TEXT,
          last_error TEXT,
          FOREIGN KEY (point_local_id) REFERENCES local_points(local_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS sync_queue (
          operation_id TEXT PRIMARY KEY NOT NULL,
          entity_type TEXT NOT NULL,
          entity_local_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          operation_type TEXT NOT NULL,
          dependency_operation_id TEXT,
          status TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          last_attempt_at TEXT,
          next_attempt_at TEXT,
          last_error TEXT,
          http_status INTEGER,
          created_at TEXT NOT NULL,
          completed_at TEXT,
          locked_at TEXT,
          UNIQUE(entity_type, entity_local_id, operation_type),
          FOREIGN KEY (dependency_operation_id) REFERENCES sync_queue(operation_id)
        );

        CREATE TABLE IF NOT EXISTS reference_cache (
          user_id TEXT NOT NULL,
          reference_type TEXT NOT NULL,
          remote_id TEXT NOT NULL,
          searchable_text TEXT NOT NULL,
          data_json TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, reference_type, remote_id)
        );

        CREATE INDEX IF NOT EXISTS idx_points_user_status ON local_points(user_id, sync_status);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_points_user_server ON local_points(user_id, server_id) WHERE server_id IS NOT NULL;
        CREATE INDEX IF NOT EXISTS idx_items_point ON local_items(user_id, point_local_id);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_items_user_server ON local_items(user_id, server_id) WHERE server_id IS NOT NULL;
        CREATE INDEX IF NOT EXISTS idx_queue_eligible ON sync_queue(user_id, status, next_attempt_at, created_at);
        CREATE INDEX IF NOT EXISTS idx_reference_search ON reference_cache(user_id, reference_type, searchable_text);
      `);
      await transaction.runAsync(
        'INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (?, ?)',
        1,
        new Date().toISOString()
      );
    });
  }

  if (SCHEMA_VERSION !== 1) {
    throw new Error(`Versão de schema SQLite não tratada: ${SCHEMA_VERSION}`);
  }
}

export async function getDatabase() {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
      await migrate(db);
      console.info('[offline] Banco SQLite inicializado');
      return db;
    })().catch((error) => {
      databasePromise = null;
      console.error('[offline] Falha ao inicializar banco SQLite', error);
      throw error;
    });
  }
  return databasePromise;
}

export async function initializeDatabase() {
  await getDatabase();
}
