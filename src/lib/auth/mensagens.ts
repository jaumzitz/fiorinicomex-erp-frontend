import { ErroApi } from '@/lib/api/cliente'
import { ErroAutenticacao } from './provedor'

/** Mensagem das telas de acesso. Fora dos casos úteis ao usuário, é genérica. */
export function mensagemErroAcesso(erro: unknown): string {
  if (erro instanceof ErroAutenticacao) return erro.message
  if (erro instanceof ErroApi && (erro.status === 429 || erro.tipo === 'rede' || erro.tipo === 'timeout')) {
    return erro.message
  }
  return 'Não foi possível concluir agora. Tente novamente em instantes.'
}
