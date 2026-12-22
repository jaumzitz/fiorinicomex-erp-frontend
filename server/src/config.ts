import { existsSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { ErroOperacao } from './log.js'

export const PORTA_PADRAO = 4780

const DADOS_PADRAO = 'C:\\Netuno\\dados'
const DADOS_DEV = 'C:\\Netuno\\dados-dev'
const BACKUP_SEM_ONEDRIVE = 'C:\\Netuno\\backups'
const BACKUP_DEV = 'C:\\Netuno\\backups-dev'

export interface Config {
  dev: boolean
  porta: number
  dirDados: string
  dirAnexos: string
  arquivoBanco: string
  dirBackup: string
}

const caminhoAbsoluto = z.string().refine((c) => path.isAbsolute(c), 'use um caminho completo')

const esquemaAmbiente = z.object({
  NETUNO_PORTA: z.coerce.number().int().min(1024).max(65535).default(PORTA_PADRAO),
  NETUNO_DADOS: caminhoAbsoluto.optional(),
  NETUNO_BACKUP: caminhoAbsoluto.optional(),
})

/** Resolve atalhos/junções do trecho que já existe (o resto ainda pode não existir). */
export function caminhoReal(caminho: string): string {
  let existente = path.resolve(caminho)
  const resto: string[] = []
  while (!existsSync(existente) && path.dirname(existente) !== existente) {
    resto.unshift(path.basename(existente))
    existente = path.dirname(existente)
  }
  if (existsSync(existente)) existente = realpathSync.native(existente)
  return path.join(existente, ...resto)
}

/** `true` se `caminho` é `pasta` ou está dentro dela (sem diferenciar maiúsculas, como o Windows). */
function estaDentro(caminho: string, pasta: string): boolean {
  const relativo = path.relative(pasta.toLowerCase(), caminho.toLowerCase())
  return relativo === '' || (!relativo.startsWith('..') && !path.isAbsolute(relativo))
}

/**
 * Sincronizar um banco em uso pode corrompê-lo. Detecta o OneDrive pelas
 * variáveis do Windows e os dois serviços pelo nome das pastas. Uma pasta
 * espelhada pelo Google Drive com outro nome não é detectável.
 */
export function servicoDeNuvem(caminho: string, ambiente: NodeJS.ProcessEnv): string | null {
  const real = caminhoReal(caminho)
  const raizesOneDrive = [ambiente.OneDrive, ambiente.OneDriveConsumer, ambiente.OneDriveCommercial]
  if (raizesOneDrive.some((raiz) => raiz && estaDentro(real, caminhoReal(raiz)))) return 'OneDrive'

  const partes = real.split(/[\\/]/)
  if (partes.some((p) => /^onedrive( - .*)?$/i.test(p))) return 'OneDrive'
  if (partes.some((p) => /^(google ?drive|my drive|meu drive|drivefs)$/i.test(p))) {
    return 'Google Drive'
  }
  return null
}

export function carregarConfig(
  argumentos: string[] = process.argv.slice(2),
  ambiente: NodeJS.ProcessEnv = process.env,
): Config {
  const dev = argumentos.includes('--dev')
  const lido = esquemaAmbiente.safeParse({
    // Variável definida e vazia vale como ausente.
    NETUNO_PORTA: ambiente.NETUNO_PORTA || undefined,
    NETUNO_DADOS: ambiente.NETUNO_DADOS || undefined,
    NETUNO_BACKUP: ambiente.NETUNO_BACKUP || undefined,
  })
  if (!lido.success) {
    const problemas = lido.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
    throw new ErroOperacao(`Configuração inválida. ${problemas.join('; ')}`)
  }

  const backupReal = ambiente.OneDrive
    ? path.join(ambiente.OneDrive, 'Netuno-backups')
    : BACKUP_SEM_ONEDRIVE

  const dirDados = path.resolve(lido.data.NETUNO_DADOS ?? (dev ? DADOS_DEV : DADOS_PADRAO))
  const dirBackup = path.resolve(lido.data.NETUNO_BACKUP ?? (dev ? BACKUP_DEV : backupReal))

  // Desenvolvimento nunca usa as pastas reais, mesmo por variável de ambiente:
  // os backups de teste empurrariam os verdadeiros para fora da retenção.
  if (dev && (estaDentro(dirDados, DADOS_PADRAO) || estaDentro(dirBackup, backupReal))) {
    throw new ErroOperacao(
      'O modo de desenvolvimento não usa as pastas de dados ou de backup reais. Ajuste NETUNO_DADOS / NETUNO_BACKUP.',
    )
  }

  const nuvem = servicoDeNuvem(dirDados, ambiente)
  if (nuvem) {
    throw new ErroOperacao(
      `A pasta de dados (${dirDados}) está dentro do ${nuvem}, e sincronizar um banco em uso pode corrompê-lo. Defina NETUNO_DADOS com uma pasta fora da nuvem (padrão: ${DADOS_PADRAO}).`,
    )
  }
  if (estaDentro(dirBackup, dirDados)) {
    throw new ErroOperacao('A pasta de backup não pode ficar dentro da pasta de dados.')
  }

  return {
    dev,
    porta: lido.data.NETUNO_PORTA,
    dirDados,
    dirAnexos: path.join(dirDados, 'anexos'),
    arquivoBanco: path.join(dirDados, 'netuno.db'),
    dirBackup,
  }
}
