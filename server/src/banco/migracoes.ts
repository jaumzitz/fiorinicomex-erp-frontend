import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type Database from 'better-sqlite3'
import { ErroOperacao, log, mensagemDe } from '../log.js'

export interface Migracao {
  nome: string
  sql: string
  hash: string
}

/** Arquivos `*.sql` da pasta, em ordem de nome. */
export function lerMigracoes(dir: string): Migracao[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((nome) => nome.toLowerCase().endsWith('.sql'))
    .sort()
    .map((nome) => {
      // BOM e CRLF variam com o editor e o git; não são mudança de conteúdo.
      const sql = readFileSync(path.join(dir, nome), 'utf8')
        .replace(/^\uFEFF/, '')
        .replace(/\r\n/g, '\n')
      return { nome, sql, hash: createHash('sha256').update(sql).digest('hex') }
    })
}

/**
 * Cada migração roda numa transação (o arquivo não deve ter BEGIN/COMMIT). As
 * chaves estrangeiras ficam desligadas durante a execução, porque recriar uma
 * tabela no SQLite exige isso, e são conferidas antes do COMMIT.
 */
function aplicar(sqlite: Database.Database, migracao: Migracao): void {
  sqlite.pragma('foreign_keys = OFF')
  try {
    sqlite.exec('BEGIN IMMEDIATE')
    sqlite.exec(migracao.sql)
    if (!sqlite.inTransaction) {
      throw new Error('o arquivo encerrou a transação (remova BEGIN/COMMIT)')
    }
    const violacoes = sqlite.pragma('foreign_key_check') as unknown[]
    if (violacoes.length > 0) {
      throw new Error(`${violacoes.length} referência(s) quebrada(s) entre tabelas`)
    }
    sqlite
      .prepare('INSERT INTO _migracoes (nome, hash, aplicada_em) VALUES (?, ?, ?)')
      .run(migracao.nome, migracao.hash, new Date().toISOString())
    sqlite.exec('COMMIT')
  } catch (erro) {
    if (sqlite.inTransaction) sqlite.exec('ROLLBACK')
    throw new ErroOperacao(`Falha na migração ${migracao.nome}: ${mensagemDe(erro)}`, {
      cause: erro,
    })
  } finally {
    sqlite.pragma('foreign_keys = ON')
  }
}

export interface OpcoesMigracao {
  /** Chamada quando há migração pendente num banco que já existia. Se falhar, nada é aplicado. */
  antesDeAplicar?: () => void
}

/** Aplica o que falta e devolve os nomes aplicados. */
export function migrar(
  sqlite: Database.Database,
  dir: string,
  opcoes: OpcoesMigracao = {},
): string[] {
  const migracoes = lerMigracoes(dir)
  const bancoExistente =
    sqlite
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .get() !== undefined

  sqlite.exec(
    'CREATE TABLE IF NOT EXISTS _migracoes (nome TEXT PRIMARY KEY, hash TEXT NOT NULL, aplicada_em TEXT NOT NULL)',
  )
  const aplicadas = sqlite.prepare('SELECT nome, hash FROM _migracoes ORDER BY nome').all() as {
    nome: string
    hash: string
  }[]

  const porNome = new Map(migracoes.map((m) => [m.nome, m]))
  const desconhecida = aplicadas.find((a) => !porNome.has(a.nome))
  if (desconhecida) {
    throw new ErroOperacao(
      `O banco tem uma migração que este programa não conhece (${desconhecida.nome}). Atualize o programa antes de abrir este banco.`,
    )
  }
  for (const { nome, hash } of aplicadas) {
    if (porNome.get(nome)?.hash !== hash) {
      log.aviso(
        `A migração ${nome} mudou depois de aplicada e não será reaplicada. Mudanças de schema vão em um arquivo novo.`,
      )
    }
  }

  const jaAplicadas = new Set(aplicadas.map((a) => a.nome))
  const pendentes = migracoes.filter((m) => !jaAplicadas.has(m.nome))
  if (pendentes.length === 0) return []

  if (bancoExistente) opcoes.antesDeAplicar?.()
  for (const migracao of pendentes) {
    aplicar(sqlite, migracao)
    log.info(`Migração aplicada: ${migracao.nome}`)
  }
  return pendentes.map((m) => m.nome)
}
