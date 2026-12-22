// Programa local do Netuno ERP (docs/09-implantacao-local.md).
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { sql } from 'kysely'
import { criarApp, HOST } from './app.js'
import { criarAgendadorBackup } from './backup/agendador.js'
import { copiarBanco, listarBackups, PREFIXO_ANTES_DE_MIGRAR } from './backup/backup.js'
import { abrirSqlite, criarKysely } from './banco/conexao.js'
import { migrar } from './banco/migracoes.js'
import { DIR_FRONT, DIR_MIGRACOES } from './caminhos.js'
import { carregarConfig } from './config.js'
import { encerrarComErro, ErroOperacao, log } from './log.js'
import { obterTrava } from './trava.js'

async function iniciar(): Promise<void> {
  const config = carregarConfig()
  // Antes de abrir o banco: só um programa por pasta de dados.
  const liberarTrava = await obterTrava(config.dirDados)

  mkdirSync(config.dirAnexos, { recursive: true })
  log.info(`Dados: ${config.dirDados}${config.dev ? ' (desenvolvimento)' : ''}`)
  log.info(`Backups: ${config.dirBackup}`)
  if (!existsSync(config.arquivoBanco) && listarBackups(config.dirBackup).length > 0) {
    log.aviso(
      'Não havia banco e um novo será criado, mas existem backups. Se a intenção era recuperar os dados, pare o programa e use "npm run restaurar".',
    )
  }

  const sqlite = abrirSqlite(config.arquivoBanco)
  migrar(sqlite, DIR_MIGRACOES, {
    antesDeAplicar: () => {
      const copia = copiarBanco(config.arquivoBanco, config.dirBackup, PREFIXO_ANTES_DE_MIGRAR)
      log.info(`Cópia antes de migrar: ${copia}`)
    },
  })

  const db = criarKysely(sqlite)
  const agendador = criarAgendadorBackup(config)

  if (!existsSync(path.join(DIR_FRONT, 'index.html'))) {
    log.aviso('Front não compilado: só a API vai responder. Rode "npm run build:local" na raiz.')
  } else if (!existsSync(path.join(DIR_FRONT, 'netuno-local.json'))) {
    log.aviso(
      'O dist/ não foi gerado por "npm run build:local": a tela vai pedir um login que o programa local não tem.',
    )
  }

  const app = await criarApp({
    porta: config.porta,
    dirFront: DIR_FRONT,
    db,
    // O Vite encaminha `/api` para cá só no desenvolvimento (dados de teste).
    origensExtras: config.dev ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : [],
    bancoResponde: async () => {
      try {
        await sql`select 1`.execute(db)
        return true
      } catch {
        return false
      }
    },
    estadoBackup: agendador.estado,
  })

  try {
    await app.listen({ host: HOST, port: config.porta })
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      throw new ErroOperacao(
        `A porta ${config.porta} está ocupada por outro programa. Defina NETUNO_PORTA.`,
      )
    }
    throw erro
  }
  log.info(`Netuno em http://${HOST}:${config.porta}`)
  agendador.iniciar()

  const encerrar = async () => {
    agendador.parar()
    await app.close()
    await db.destroy()
    await liberarTrava()
    process.exit(0)
  }
  process.once('SIGINT', () => void encerrar())
  process.once('SIGTERM', () => void encerrar())
}

iniciar().catch(encerrarComErro)
