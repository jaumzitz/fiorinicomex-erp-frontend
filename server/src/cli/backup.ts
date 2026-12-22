// `npm run backup`: cópia manual, com o programa parado ou não.
import path from 'node:path'
import { copiarAnexos, copiarBanco } from '../backup/backup.js'
import { carregarConfig } from '../config.js'
import { encerrarComErro, log } from '../log.js'

try {
  const config = carregarConfig()
  const destino = copiarBanco(config.arquivoBanco, config.dirBackup)
  log.info(`Backup do banco: ${destino}`)
  const copiados = await copiarAnexos(config.dirAnexos, path.join(config.dirBackup, 'anexos'))
  log.info(`Backup dos anexos: ${copiados} arquivo(s) novo(s).`)
} catch (erro) {
  encerrarComErro(erro)
}
