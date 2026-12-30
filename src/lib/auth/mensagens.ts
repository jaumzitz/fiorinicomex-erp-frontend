import { ErroApi, servidorForaDoAr } from '@/lib/api/cliente'
import { ErroAutenticacao } from './provedor'

/** Mensagem das telas de acesso. Fora dos casos úteis ao usuário, é genérica. */
export function mensagemErroAcesso(erro: unknown): string {
  if (erro instanceof ErroAutenticacao) return erro.message
  if (erro instanceof ErroApi) {
    if (erro.status === 429) {
      if (!erro.aguardeSegundos) return erro.message
      const minutos = Math.ceil(erro.aguardeSegundos / 60)
      const espera = erro.aguardeSegundos < 60 ? `${erro.aguardeSegundos} segundos` : `${minutos} min`
      return `Muitas tentativas. Aguarde ${espera} e tente novamente.`
    }
    if (erro.tipo === 'timeout') return erro.message
    if (servidorForaDoAr(erro)) {
      return 'Não foi possível conectar ao servidor. Tente novamente em instantes.'
    }
    if (erro.codigo === 'origem_invalida') {
      return 'O servidor recusou este endereço. Abra o sistema pelo endereço configurado.'
    }
    if (erro.status === 422) return 'Confira os dados informados e tente novamente.'
  }
  return 'Não foi possível concluir agora. Tente novamente em instantes.'
}
