import path from 'node:path'
import type { Config } from '../config.js'
import { log, mensagemDe } from '../log.js'
import { copiarAnexos, copiarBanco, listarBackups } from './backup.js'

const DIA_MS = 24 * 60 * 60 * 1000
// Conferir de hora em hora (em vez de um timer de 24 h) cobre o computador que
// hiberna e tenta de novo depois de uma falha.
const INTERVALO_CONFERENCIA_MS = 60 * 60 * 1000

export interface EstadoBackup {
  situacao: 'ok' | 'falhou' | 'pendente'
  ultimoEm: string | null
  falhaEm: string | null
}

export function criarAgendadorBackup(config: Config) {
  let temporizador: NodeJS.Timeout | undefined
  let emCurso = false
  let anexosPendentes = false
  let falhaEm: Date | null = null

  async function conferir(): Promise<void> {
    if (emCurso) return
    emCurso = true
    try {
      const ultimo = listarBackups(config.dirBackup)[0]
      const idade = ultimo ? Date.now() - ultimo.quando.getTime() : Infinity
      // Idade negativa: relógio foi atrasado; não dá para confiar no último.
      const vencido = idade > DIA_MS || idade < 0
      if (vencido) {
        const destino = copiarBanco(config.arquivoBanco, config.dirBackup)
        log.info(`Backup do banco: ${destino}`)
        anexosPendentes = true
      }
      // Se só os anexos falharem, repete só eles: copiar o banco de novo a cada
      // hora gastaria a retenção.
      if (anexosPendentes) {
        const copiados = await copiarAnexos(config.dirAnexos, path.join(config.dirBackup, 'anexos'))
        if (copiados > 0) log.info(`Backup dos anexos: ${copiados} arquivo(s) novo(s).`)
        anexosPendentes = false
      }
      falhaEm = null
    } catch (erro) {
      falhaEm = new Date()
      log.erro(`Falha no backup: ${mensagemDe(erro)}`)
    } finally {
      emCurso = false
    }
  }

  return {
    iniciar(): void {
      void conferir()
      temporizador = setInterval(() => void conferir(), INTERVALO_CONFERENCIA_MS)
      temporizador.unref()
    },
    parar(): void {
      clearInterval(temporizador)
    },
    estado(): EstadoBackup {
      let ultimoEm: string | null = null
      let pastaIlegivel = false
      try {
        ultimoEm = listarBackups(config.dirBackup)[0]?.quando.toISOString() ?? null
      } catch {
        pastaIlegivel = true
      }
      const falhou = falhaEm !== null || pastaIlegivel
      return {
        situacao: falhou ? 'falhou' : ultimoEm ? 'ok' : 'pendente',
        ultimoEm,
        falhaEm: falhaEm?.toISOString() ?? null,
      }
    },
  }
}
