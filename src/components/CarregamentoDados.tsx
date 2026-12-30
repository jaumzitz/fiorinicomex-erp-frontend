import { useEffect, useState, type ReactNode } from 'react'

import { TelaCarregando, TelaIndisponivel } from '@/components/TelasCarga'
import { carregarDados, type DadosIniciais } from '@/lib/api/dados'
import { haEscritaNaFila, haNaoSalvo } from '@/lib/api/gravacao'

/**
 * Carrega tudo antes de montar qualquer tela de negócio. Também cuida do
 * fechamento da aba (ou F5) com edição em andamento.
 */
export function CarregamentoDados({ children }: { children: (dados: DadosIniciais) => ReactNode }) {
  const [dados, setDados] = useState<DadosIniciais | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    const controlador = new AbortController()
    carregarDados(controlador.signal).then(
      (carregados) => {
        if (!controlador.signal.aborted) setDados(carregados)
      },
      () => {
        if (!controlador.signal.aborted) setFalhou(true)
      },
    )
    return () => controlador.abort()
  }, [tentativa])

  useEffect(() => {
    function aoSairDaPagina(e: BeforeUnloadEvent) {
      // O blur grava o campo em foco; a requisição é `keepalive` e sobrevive.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      // O que não chegou a sair, ou já falhou, se perderia: o navegador pergunta.
      if (haEscritaNaFila() || haNaoSalvo()) e.preventDefault()
    }
    window.addEventListener('beforeunload', aoSairDaPagina)
    return () => window.removeEventListener('beforeunload', aoSairDaPagina)
  }, [])

  if (dados) return children(dados)
  if (falhou) {
    return (
      <TelaIndisponivel
        aoTentarDeNovo={() => {
          setFalhou(false)
          setTentativa((n) => n + 1)
        }}
      />
    )
  }
  return <TelaCarregando />
}
