// Auditoria das escritas sensíveis (docs/06, seção 7). Sem login, o ator é
// sempre o administrador fixo criado pela migração.
import { randomUUID } from 'node:crypto'
import type { Kysely } from 'kysely'
import type { Banco } from '../banco/tabelas.js'

export const ID_ADMINISTRADOR = '00000000-0000-4000-8000-000000000001'

export function buscarAtor(db: Kysely<Banco>) {
  return db
    .selectFrom('usuarios')
    .selectAll()
    .where('id', '=', ID_ADMINISTRADOR)
    .executeTakeFirstOrThrow()
}

export interface Registro {
  acao: string
  entidade: string
  entidadeId?: string
  antes?: object
  depois?: object
}

/** Chamar dentro da mesma transação da escrita. */
export async function auditar(db: Kysely<Banco>, registro: Registro): Promise<void> {
  const ator = await buscarAtor(db)
  await db
    .insertInto('auditoria')
    .values({
      id: randomUUID(),
      usuario_id: ator.id,
      grupo: ator.papel,
      acao: registro.acao,
      entidade: registro.entidade,
      entidade_id: registro.entidadeId ?? null,
      valor_anterior: registro.antes ? JSON.stringify(registro.antes) : null,
      valor_novo: registro.depois ? JSON.stringify(registro.depois) : null,
    })
    .execute()
}

/** Só as colunas de `novo` que diferem de `atual`; `null` se nada muda. */
export function diferencas<T extends object>(atual: T, novo: Partial<T>) {
  const chaves = (Object.keys(novo) as (keyof T)[]).filter(
    (c) => novo[c] !== undefined && novo[c] !== atual[c],
  )
  if (chaves.length === 0) return null
  const recorte = (origem: Partial<T>) =>
    Object.fromEntries(chaves.map((c) => [c, origem[c]])) as Partial<T>
  return { antes: recorte(atual), depois: recorte(novo) }
}
