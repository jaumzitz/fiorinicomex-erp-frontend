import { copyFileSync, existsSync, mkdirSync, renameSync, rmdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { lerMigracoes } from '../banco/migracoes.js'
import { DIR_MIGRACOES } from '../caminhos.js'
import type { Config } from '../config.js'
import { ErroOperacao, mensagemDe } from '../log.js'
import { obterTrava } from '../trava.js'
import { carimbo, copiarAnexos, verificarIntegridade } from './backup.js'

/** O banco e os arquivos do WAL andam juntos: um `-wal` velho ao lado do banco restaurado o corromperia. */
const SUFIXOS = ['', '-wal', '-shm']

export interface ResultadoRestauracao {
  /** Onde o banco anterior foi guardado; `null` se não havia banco. */
  anterior: string | null
  anexosCopiados: number
}

/** Só aceita um banco íntegro, do Netuno e que este programa consiga abrir. */
function conferirOrigem(arquivo: string): void {
  try {
    verificarIntegridade(arquivo)
    const sqlite = new Database(arquivo, { fileMustExist: true })
    try {
      const aplicadas = sqlite.prepare('SELECT nome FROM _migracoes').all() as { nome: string }[]
      const conhecidas = new Set(lerMigracoes(DIR_MIGRACOES).map((m) => m.nome))
      const desconhecida = aplicadas.find((a) => !conhecidas.has(a.nome))
      if (desconhecida) {
        throw new ErroOperacao(
          `o backup é de uma versão mais nova do programa (${desconhecida.nome})`,
        )
      }
    } finally {
      sqlite.close()
    }
  } catch (erro) {
    throw new ErroOperacao(`Arquivo recusado, nada foi alterado: ${mensagemDe(erro)}`, {
      cause: erro,
    })
  }
}

export async function restaurar(arquivo: string, config: Config): Promise<ResultadoRestauracao> {
  if (!existsSync(arquivo)) throw new ErroOperacao(`Arquivo não encontrado: ${arquivo}`)

  const liberar = await obterTrava(config.dirDados)
  try {
    mkdirSync(config.dirDados, { recursive: true })
    // Verifica a cópia que de fato vai entrar no lugar, sem tocar no backup.
    const temporario = `${config.arquivoBanco}.restaurando`
    let anterior: string | null = null
    try {
      copyFileSync(arquivo, temporario)
      conferirOrigem(temporario)

      const movidos: [string, string][] = []
      const guarda = path.join(config.dirDados, 'antes-de-restaurar', carimbo())
      try {
        for (const sufixo of SUFIXOS) {
          const atual = `${config.arquivoBanco}${sufixo}`
          if (!existsSync(atual)) continue
          mkdirSync(guarda, { recursive: true })
          const destino = path.join(guarda, `${path.basename(config.arquivoBanco)}${sufixo}`)
          // Falha se outro programa estiver com o arquivo aberto.
          renameSync(atual, destino)
          movidos.push([atual, destino])
          anterior = guarda
        }
        renameSync(temporario, config.arquivoBanco)
      } catch (erro) {
        for (const [original, destino] of movidos.reverse()) renameSync(destino, original)
        // Nada ficou guardado: não deixa a pasta vazia para trás.
        if (existsSync(guarda)) rmdirSync(guarda)
        throw new ErroOperacao(
          `Não foi possível substituir o banco (feche outros programas que o estejam usando): ${mensagemDe(erro)}`,
          { cause: erro },
        )
      }
    } finally {
      for (const sufixo of SUFIXOS) rmSync(`${temporario}${sufixo}`, { force: true })
    }

    // Os anexos ficam ao lado dos backups do banco.
    const anexosCopiados = await copiarAnexos(
      path.join(path.dirname(arquivo), 'anexos'),
      config.dirAnexos,
    )
    return { anterior, anexosCopiados }
  } finally {
    await liberar()
  }
}
