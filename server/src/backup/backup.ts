import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { copyFile, mkdir, readdir, rename } from 'node:fs/promises'
import path from 'node:path'
import Database from 'better-sqlite3'
import { ErroOperacao } from '../log.js'

/** Backups do banco mantidos na rotação normal (diários e manuais). */
export const MANTER_BACKUPS = 30
/** Cópias feitas antes de migrar ficam fora da rotação diária. */
const MANTER_ANTES_DE_MIGRAR = 10

export const PREFIXO_BACKUP = 'netuno'
export const PREFIXO_ANTES_DE_MIGRAR = 'netuno-antes-migracao'

export interface Backup {
  nome: string
  caminho: string
  quando: Date
}

/** `AAAAMMDD-HHMMSS-mmm` no horário local: ordena por nome e não depende do mtime (a nuvem o altera). */
export function carimbo(data: Date = new Date()): string {
  const n = (valor: number, casas = 2) => String(valor).padStart(casas, '0')
  return (
    `${data.getFullYear()}${n(data.getMonth() + 1)}${n(data.getDate())}-` +
    `${n(data.getHours())}${n(data.getMinutes())}${n(data.getSeconds())}-${n(data.getMilliseconds(), 3)}`
  )
}

/** Do mais novo para o mais antigo. */
export function listarBackups(dirBackup: string, prefixo = PREFIXO_BACKUP): Backup[] {
  if (!existsSync(dirBackup)) return []
  const padrao = new RegExp(`^${prefixo}-(\\d{4})(\\d\\d)(\\d\\d)-(\\d\\d)(\\d\\d)(\\d\\d)-(\\d{3})\\.db$`)
  return readdirSync(dirBackup)
    .flatMap((nome) => {
      const partes = padrao.exec(nome)
      if (!partes) return []
      const [ano, mes, dia, hora, min, seg, ms] = partes.slice(1).map(Number)
      const quando = new Date(ano, mes - 1, dia, hora, min, seg, ms)
      return [{ nome, caminho: path.join(dirBackup, nome), quando }]
    })
    .sort((a, b) => b.nome.localeCompare(a.nome))
}

/** Confere se o arquivo é um banco íntegro e sem referências quebradas. */
export function verificarIntegridade(arquivo: string): void {
  const sqlite = new Database(arquivo, { fileMustExist: true })
  try {
    const resultado = sqlite.pragma('integrity_check') as { integrity_check: string }[]
    if (resultado.length !== 1 || resultado[0].integrity_check !== 'ok') {
      throw new ErroOperacao(`O banco ${arquivo} falhou na verificação de integridade.`)
    }
    if ((sqlite.pragma('foreign_key_check') as unknown[]).length > 0) {
      throw new ErroOperacao(`O banco ${arquivo} tem referências quebradas entre tabelas.`)
    }
  } finally {
    sqlite.close()
  }
}

/**
 * Cópia consistente com `VACUUM INTO`, mesmo com o programa gravando. Usa uma
 * conexão própria (não esbarra em transação aberta) e só dá o nome final depois
 * de verificar a cópia; depois aplica a retenção.
 */
export function copiarBanco(
  arquivoBanco: string,
  dirBackup: string,
  prefixo = PREFIXO_BACKUP,
): string {
  if (!existsSync(arquivoBanco)) {
    throw new ErroOperacao(`Não há banco em ${arquivoBanco} para copiar.`)
  }
  mkdirSync(dirBackup, { recursive: true })
  const destino = path.join(dirBackup, `${prefixo}-${carimbo()}.db`)
  const parcial = `${destino}.parcial`

  const sqlite = new Database(arquivoBanco, { readonly: true, fileMustExist: true })
  try {
    sqlite.pragma('busy_timeout = 5000')
    sqlite.prepare('VACUUM INTO ?').run(parcial)
  } catch (erro) {
    rmSync(parcial, { force: true })
    throw erro
  } finally {
    sqlite.close()
  }

  try {
    verificarIntegridade(parcial)
    renameSync(parcial, destino)
  } catch (erro) {
    rmSync(parcial, { force: true })
    throw erro
  }

  const manter = prefixo === PREFIXO_BACKUP ? MANTER_BACKUPS : MANTER_ANTES_DE_MIGRAR
  for (const antigo of listarBackups(dirBackup, prefixo).slice(manter)) {
    rmSync(antigo.caminho, { force: true })
  }
  return destino
}

/**
 * Copia os arquivos que faltam no destino; nunca apaga nem sobrescreve. A cópia
 * passa por um `.parcial`, então um arquivo presente está completo.
 */
export async function copiarAnexos(origem: string, destino: string): Promise<number> {
  if (!existsSync(origem)) return 0
  await mkdir(destino, { recursive: true })
  let copiados = 0
  for (const item of await readdir(origem, { withFileTypes: true })) {
    const de = path.join(origem, item.name)
    const para = path.join(destino, item.name)
    if (item.isDirectory()) {
      copiados += await copiarAnexos(de, para)
    } else if (item.isFile() && !item.name.endsWith('.parcial') && !existsSync(para)) {
      await copyFile(de, `${para}.parcial`)
      await rename(`${para}.parcial`, para)
      copiados++
    }
  }
  return copiados
}
