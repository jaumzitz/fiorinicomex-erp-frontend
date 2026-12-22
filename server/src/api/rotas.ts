// Rotas `/api/interno/*` (docs/07-contrato-api.md). Sem login no modo local: a
// barreira é o programa só atender o próprio computador (app.ts).
import type { FastifyInstance } from 'fastify'
import type { Kysely } from 'kysely'
import type { Banco } from '../banco/tabelas.js'
import { rotasTributos, rotasUsuarios } from './cadastros.js'
import { rotasConfiguracoes } from './configuracoes.js'
import { rotasEmpresas } from './empresas.js'
import { rotasNumerario } from './numerario.js'
import { rotasProcessos } from './processos.js'

export async function registrarRotasInternas(app: FastifyInstance, db: Kysely<Banco>) {
  await app.register(
    async (interno) => {
      rotasProcessos(interno, db)
      rotasNumerario(interno, db)
      rotasEmpresas(interno, db)
      rotasTributos(interno, db)
      rotasUsuarios(interno, db)
      rotasConfiguracoes(interno, db)
    },
    { prefix: '/api/interno' },
  )
}
