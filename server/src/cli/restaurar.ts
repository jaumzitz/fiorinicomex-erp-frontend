// `npm run restaurar -- <arquivo>`: exige o programa parado.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { listarBackups, PREFIXO_ANTES_DE_MIGRAR } from '../backup/backup.js'
import { restaurar } from '../backup/restaurar.js'
import { carregarConfig } from '../config.js'
import { encerrarComErro, log } from '../log.js'

try {
  const config = carregarConfig()
  const argumento = process.argv.slice(2).find((a) => !a.startsWith('--'))

  if (!argumento) {
    const backups = [
      ...listarBackups(config.dirBackup),
      ...listarBackups(config.dirBackup, PREFIXO_ANTES_DE_MIGRAR),
    ]
    console.log(`Uso: npm run restaurar -- <arquivo>\n\nBackups em ${config.dirBackup}:`)
    for (const b of backups) console.log(`  ${b.nome}`)
    if (backups.length === 0) console.log('  (nenhum)')
    process.exit(1)
  }

  // O npm roda o script dentro de `server/`; o caminho digitado vale a partir de
  // onde o comando foi chamado. Só o nome do arquivo procura na pasta de backup.
  let arquivo = path.resolve(process.env.INIT_CWD ?? process.cwd(), argumento)
  if (!existsSync(arquivo) && path.basename(argumento) === argumento) {
    arquivo = path.join(config.dirBackup, argumento)
  }

  const { anterior, anexosCopiados } = await restaurar(arquivo, config)
  log.info(`Banco restaurado em ${config.arquivoBanco} a partir de ${arquivo}.`)
  if (anterior) log.info(`O banco anterior foi guardado em ${anterior}.`)
  log.info(`Anexos recuperados: ${anexosCopiados}.`)
} catch (erro) {
  encerrarComErro(erro)
}
