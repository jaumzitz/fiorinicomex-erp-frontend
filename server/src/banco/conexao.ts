import Database from 'better-sqlite3'
import { Kysely, SqliteDialect } from 'kysely'

/** Tabelas do banco para o Kysely. Os tipos entram junto com o CRUD. */
export type Banco = Record<string, never>

export function abrirSqlite(arquivo: string): Database.Database {
  const sqlite = new Database(arquivo)
  // Antes das demais: trocar o journal_mode pode precisar esperar um backup em curso.
  sqlite.pragma('busy_timeout = 5000')
  sqlite.pragma('journal_mode = WAL')
  // Em WAL o padrão é NORMAL, que perde as últimas gravações numa queda de energia.
  sqlite.pragma('synchronous = FULL')
  sqlite.pragma('foreign_keys = ON')
  return sqlite
}

export function criarKysely(sqlite: Database.Database): Kysely<Banco> {
  return new Kysely<Banco>({ dialect: new SqliteDialect({ database: sqlite }) })
}
