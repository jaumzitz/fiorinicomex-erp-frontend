import { createHash } from 'node:crypto'
import { createServer } from 'node:net'
import { caminhoReal } from './config.js'
import { ErroOperacao } from './log.js'

/**
 * Trava de instância por pasta de dados: um named pipe (no Linux, um socket
 * abstrato), que o sistema libera quando o processo termina, mesmo à força. Não
 * sobra arquivo de trava velho. Usada pelo programa e pela restauração, que
 * exige o programa parado.
 */
export async function obterTrava(dirDados: string): Promise<() => Promise<void>> {
  const id = createHash('sha256')
    .update(caminhoReal(dirDados).toLowerCase())
    .digest('hex')
    .slice(0, 16)
  const nome = process.platform === 'win32' ? `\\\\.\\pipe\\netuno-${id}` : `\0netuno-${id}`
  const servidor = createServer((conexao) => conexao.destroy())

  await new Promise<void>((resolver, rejeitar) => {
    servidor.once('error', (erro: NodeJS.ErrnoException) => {
      rejeitar(
        erro.code === 'EADDRINUSE'
          ? new ErroOperacao(
              `O Netuno já está em execução com a pasta ${dirDados}. Feche o programa e tente de novo.`,
            )
          : erro,
      )
    })
    servidor.listen(nome, resolver)
  })

  return () => new Promise<void>((resolver) => servidor.close(() => resolver()))
}
