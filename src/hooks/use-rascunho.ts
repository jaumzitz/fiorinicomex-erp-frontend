import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { marcarNaoSalvo } from '@/lib/api/gravacao'

/**
 * Campo de texto que grava ao sair (blur, Enter ou desmontagem), não a cada
 * tecla. Enquanto há rascunho, a resposta do servidor não sobrescreve o que está
 * sendo digitado. Se a gravação falha, o texto fica no campo marcado como não
 * salvo (`falhou`) e a próxima saída tenta de novo.
 *
 * `aoSalvar` devolve `false` quando nada foi gravado. Um campo por entidade:
 * dê `key` com o id dela, para o rascunho não passar de um registro a outro.
 */
export function useRascunho(
  salvo: string,
  aoSalvar: (valor: string) => Promise<boolean>,
  { desativado = false, grupo }: { desativado?: boolean; grupo?: string } = {},
) {
  const [rascunho, setRascunho] = useState<string | null>(null)
  const [falhou, setFalhou] = useState(false)
  const ref = useRef({
    rascunho: null as string | null,
    enviado: null as string | null,
    salvo,
    aoSalvar,
    desativado,
    grupo,
  })
  const [marca] = useState(() => ({}))
  const montado = useRef(true)

  useLayoutEffect(() => {
    Object.assign(ref.current, { salvo, aoSalvar, desativado, grupo })
  })

  const marcarFalha = useCallback(
    (valor: boolean) => {
      marcarNaoSalvo(marca, valor, ref.current.grupo)
      setFalhou(valor)
    },
    [marca],
  )

  const limpar = useCallback(() => {
    ref.current.rascunho = null
    setRascunho(null)
    marcarFalha(false)
  }, [marcarFalha])

  const mudar = useCallback(
    (valor: string) => {
      ref.current.rascunho = valor
      setRascunho(valor)
      marcarFalha(false)
    },
    [marcarFalha],
  )

  const confirmar = useCallback(() => {
    const atual = ref.current
    const valor = atual.rascunho
    if (valor === null || atual.desativado) return
    // Comparar com o que está a caminho evita gravar duas vezes e permite voltar
    // ao valor antigo antes de a resposta chegar.
    if (valor === (atual.enviado ?? atual.salvo)) {
      if (atual.enviado === null) limpar()
      return
    }
    atual.enviado = valor
    void atual.aoSalvar(valor).then((gravou) => {
      if (atual.enviado === valor) atual.enviado = null
      // Sem o campo na tela, o aviso de falha basta: marcá-lo prenderia a marca para sempre.
      if (!montado.current || atual.rascunho !== valor) return
      if (gravou) limpar()
      else marcarFalha(true)
    })
  }, [limpar, marcarFalha])

  // Campo que passou a bloqueado mostra o que está salvo.
  useEffect(() => {
    if (desativado) limpar()
  }, [desativado, limpar])

  // Fechar o drawer ou trocar de aba/tela não passa pelo blur.
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
      confirmar()
      marcarNaoSalvo(marca, false)
    }
  }, [confirmar, marca])

  return {
    valor: desativado ? salvo : (rascunho ?? salvo),
    mudar,
    confirmar,
    falhou,
  }
}
