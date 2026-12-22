import { existsSync } from 'node:fs'
import path from 'node:path'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyError, type FastifyInstance, type FastifyReply } from 'fastify'
import type { Kysely } from 'kysely'
import { ErroApi } from './api/erros.js'
import { registrarRotasInternas } from './api/rotas.js'
import type { EstadoBackup } from './backup/agendador.js'
import type { Banco } from './banco/tabelas.js'

export const HOST = '127.0.0.1'

export interface OpcoesApp {
  porta: number
  dirFront: string
  db: Kysely<Banco>
  /** Origens aceitas além do próprio programa (o Vite, em desenvolvimento). */
  origensExtras?: string[]
  bancoResponde: () => Promise<boolean>
  estadoBackup: () => EstadoBackup
}

// Mesmo formato de erro de docs/07-contrato-api.md (seção 1.1).
const erro = (codigo: string, mensagem: string) => ({ codigo, mensagem })

const caminhoDe = (url: string) => url.split('?')[0]
const ehApi = (url: string) => /^\/+api(\/|$)/i.test(caminhoDe(url))

export async function criarApp(opcoes: OpcoesApp): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      // Só avisos e erros: o registro de cada requisição (nível info) fica de fora.
      level: 'warn',
      serializers: {
        // Sem a query: uma busca pode carregar dado pessoal.
        req: (req) => ({ method: req.method, url: caminhoDe(req.url ?? '') }),
      },
    },
    frameworkErrors: (_erro, _req, reply) => {
      // Os genéricos deste callback não resolvem o tipo do corpo; daí a conversão.
      void (reply as FastifyReply).code(400).send(erro('requisicao_invalida', 'Requisição inválida.'))
    },
  })

  // O programa só atende o próprio endereço. `Host` de fora barra DNS rebinding
  // (um domínio externo apontado para 127.0.0.1); `Origin` e `Sec-Fetch-Site`
  // barram páginas de terceiros abertas no mesmo navegador.
  const hosts = new Set([`${HOST}:${opcoes.porta}`, `localhost:${opcoes.porta}`])
  const origens = new Set([
    ...[...hosts].map((host) => `http://${host}`),
    ...(opcoes.origensExtras ?? []),
  ])

  app.addHook('onRequest', async (req, reply) => {
    reply.headers({
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'same-origin',
    })
    if (ehApi(req.url)) reply.header('Cache-Control', 'no-store')

    const host = req.headers.host?.toLowerCase()
    const origem = req.headers.origin?.toLowerCase()
    const site = req.headers['sec-fetch-site']
    const recusada =
      !host ||
      !hosts.has(host) ||
      (origem !== undefined && !origens.has(origem)) ||
      (ehApi(req.url) && site !== undefined && site !== 'same-origin' && site !== 'none')
    if (recusada) {
      return reply.code(403).send(erro('origem_recusada', 'Acesso permitido só neste computador.'))
    }
  })

  app.setErrorHandler((falha: FastifyError | ErroApi, req, reply) => {
    if (falha instanceof ErroApi) {
      // Só o código: nada do que foi enviado vai para o log.
      req.log.warn({ req, codigo: falha.codigo, status: falha.statusCode }, 'requisição recusada')
      return reply.code(falha.statusCode).send(falha.corpo())
    }
    const status =
      falha.statusCode && falha.statusCode >= 400 && falha.statusCode < 500 ? falha.statusCode : 500
    if (status === 500) {
      req.log.error({ req, err: falha }, 'erro na requisição')
      return reply.code(500).send(erro('erro_interno', 'Erro interno.'))
    }
    // A mensagem de um 4xx pode repetir o que foi enviado: não vai para o log.
    req.log.warn({ req, codigo: falha.code, status }, 'requisição recusada')
    const codigo = status === 413 ? 'muito_grande' : 'requisicao_invalida'
    return reply.code(status).send(erro(codigo, 'Requisição inválida.'))
  })

  await registrarRotasInternas(app, opcoes.db)

  app.get('/api/saude', async (_req, reply) => {
    const bancoOk = await opcoes.bancoResponde()
    return reply.code(bancoOk ? 200 : 503).send({
      status: bancoOk ? 'ok' : 'erro',
      backup: opcoes.estadoBackup(),
    })
  })

  const naoEncontrado = erro('nao_encontrado', 'Recurso não encontrado.')
  // Rota desconhecida da API nunca cai no `index.html`.
  for (const rota of ['/api', '/api/*']) {
    app.all(rota, (_req, reply) => reply.code(404).send(naoEncontrado))
  }

  const temFront = existsSync(path.join(opcoes.dirFront, 'index.html'))
  if (temFront) await app.register(fastifyStatic, { root: opcoes.dirFront })

  app.setNotFoundHandler((req, reply) => {
    const caminho = caminhoDe(req.url)
    // Rotas do React Router não têm extensão; um arquivo que sumiu é 404 mesmo.
    const rotaDoFront =
      (req.method === 'GET' || req.method === 'HEAD') && !ehApi(caminho) && !path.extname(caminho)
    if (temFront && rotaDoFront) return reply.sendFile('index.html')
    return reply.code(404).send(naoEncontrado)
  })

  return app
}
