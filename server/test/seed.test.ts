// Dados de demonstração: o que a API devolve tem de ser o que está no mock.
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { semearDemo } from '../scripts/seed-demo.js'
import {
  empresaConfigPadrao,
  empresas,
  processos,
  usuarios,
} from '../../src/data/mock-data.js'
import { carregarConfig } from '../src/config.js'
import { subirApi } from './apoio.js'

const ADMIN = '00000000-0000-4000-8000-000000000001'

let api: Awaited<ReturnType<typeof subirApi>>

before(async () => {
  api = await subirApi()
  semearDemo(api.sqlite)
})

after(() => api.fechar())

/** Como a API entrega: sem campo vazio. */
const semVazios = <T>(valor: T): T =>
  JSON.parse(JSON.stringify(valor, (_chave, v: unknown) => (v === '' ? undefined : v))) as T

const porId = <T extends { id: string }>(lista: T[]) =>
  [...lista].sort((a, b) => a.id.localeCompare(b.id))

describe('seed:demo', () => {
  it('processos voltam iguais ao mock (menos anexos)', async () => {
    const esperado = processos.map((p) => ({
      ...p,
      anexos: [],
      comentarios: p.comentarios.map((c) => ({ ...c, usuarioId: ADMIN })),
    }))
    assert.deepEqual(porId(await api.ok('GET', '/processos')), porId(esperado))
  })

  it('empresas na ordem do mock, usuários e dados da empresa', async () => {
    assert.deepEqual(await api.ok('GET', '/empresas'), semVazios(empresas))
    const lidos = await api.ok<{ email: string }[]>('GET', '/usuarios')
    assert.deepEqual(lidos.map((u) => u.email).sort(), usuarios.map((u) => u.email).sort())
    assert.deepEqual(await api.ok('GET', '/empresa-config'), empresaConfigPadrao)
    assert.equal((await api.ok('GET', '/preferencias')).proximoNumeroPi, 1027)
  })

  it('recusa um banco que já tem dados', () => {
    assert.throws(() => semearDemo(api.sqlite), /banco vazio/)
  })

  it('recusa a pasta de dados real', () => {
    assert.throws(
      () => carregarConfig(['--dev'], { NETUNO_DADOS: 'C:\\Netuno\\dados' }),
      /não usa as pastas/,
    )
  })
})
