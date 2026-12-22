import { useState } from 'react'

import { mensagemErroAcesso } from '@/lib/auth/mensagens'
import { ErroEtapaExpirada } from '@/lib/auth/provedor'

/**
 * Estado de envio dos formulários de acesso. No sucesso `enviando` continua
 * `true`: a tela troca de etapa ou redireciona, e o botão não pisca.
 */
export function useEnvioAcesso(aoExpirar?: (mensagem: string) => void) {
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar(acao: () => Promise<void>) {
    if (enviando) return
    setEnviando(true)
    setErro(null)
    try {
      await acao()
    } catch (falha) {
      if (falha instanceof ErroEtapaExpirada && aoExpirar) {
        aoExpirar(falha.message)
        return
      }
      setErro(mensagemErroAcesso(falha))
      setEnviando(false)
    }
  }

  return { enviando, erro, enviar }
}
