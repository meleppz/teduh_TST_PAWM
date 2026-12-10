/**
 * A stand-in for the phone's database: the app's real schema (read from db.ts) on Node's built-in
 * SQLite, with the few expo-sqlite methods the services use. So the SQL itself is tested too.
 */
const fs = require('fs');
const path = require('path');

export function createTestDb() {
  const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const source = fs.readFileSync(path.join(process.cwd(), 'src/services/db.ts'), 'utf8');
  raw.exec(source.match(/const SCHEMA = `([\s\S]*?)`;/)[1]);

  const db = {
    getAllAsync: async (sql: string, ...args: unknown[]) => raw.prepare(sql).all(...args),
    getFirstAsync: async (sql: string, ...args: unknown[]) => raw.prepare(sql).get(...args) ?? null,
    runAsync: async (sql: string, ...args: unknown[]) => {
      const result = raw.prepare(sql).run(...args);
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
    withTransactionAsync: async (task: () => Promise<void>) => task(),
  };
  const count = (table: string): number => raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  return { db, raw, count };
}
