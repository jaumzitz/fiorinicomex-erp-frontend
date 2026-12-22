// Sobe a API sobre um banco novo numa pasta temporária, sem abrir porta.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criarApp } from '../src/app.js'
import { abrirSqlite, criarKysely } from '../src/banco/conexao.js'
import { migrar } from '../src/banco/migracoes.js'
import { DIR_MIGRACOES } from '../src/caminhos.js'

const PORTA = 4999

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export async function subirApi() {
  const dir = mkdtempSync(path.join(tmpdir(), 'netuno-teste-'))
  const sqlite = abrirSqlite(path.join(dir, 'netuno.db'))
  migrar(sqlite, DIR_MIGRACOES)
  const db = criarKysely(sqlite)
  const app = await criarApp({
    porta: PORTA,
    dirFront: dir,
    db,
    bancoResponde: async () => true,
    estadoBackup: () => ({ situacao: 'pendente', ultimoEm: null, falhaEm: null }),
  })
  app.log.level = 'silent'

  async function chamar(
    metodo: Metodo,
    url: string,
    corpo?: unknown,
    cabecalhos: Record<string, string> = {},
  ) {
    const resposta = await app.inject({
      method: metodo,
      url: `/api/interno${url}`,
      headers: { host: `127.0.0.1:${PORTA}`, ...cabecalhos },
      payload: corpo as object | undefined,
    })
    return { status: resposta.statusCode, corpo: resposta.json() }
  }

  /** Chamada que precisa dar certo; devolve o corpo. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function ok<T = any>(metodo: Metodo, url: string, corpo?: unknown, status = 200): Promise<T> {
    const resposta = await chamar(metodo, url, corpo)
    assert.equal(resposta.status, status, `${metodo} ${url}: ${JSON.stringify(resposta.corpo)}`)
    return resposta.corpo as T
  }

  /** Chamada que precisa ser recusada com este status e código (e campo, se dado). */
  async function recusa(
    metodo: Metodo,
    url: string,
    corpo: unknown,
    status: number,
    codigo: string,
    campo?: string,
  ) {
    const resposta = await chamar(metodo, url, corpo)
    const contexto = `${metodo} ${url} ${JSON.stringify(corpo)}: ${JSON.stringify(resposta.corpo)}`
    assert.equal(resposta.status, status, contexto)
    assert.equal(resposta.corpo.codigo, codigo, contexto)
    if (campo) {
      const campos = (resposta.corpo.campos ?? []) as { campo: string }[]
      assert.ok(campos.some((c) => c.campo === campo), contexto)
    }
  }

  return {
    sqlite,
    chamar,
    ok,
    recusa,
    async fechar() {
      await app.close()
      await db.destroy()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
