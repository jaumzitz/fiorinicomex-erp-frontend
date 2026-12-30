import { useEffect, useState } from 'react'

import { api, ErroApi } from '@/lib/api/cliente'
import { aguardarFila } from '@/lib/api/gravacao'
import type { EventoAuditoria, PaginaAuditoria } from '@/types/domain'

export interface FiltrosAuditoria {
  acao?: string
  /** `YYYY-MM-DD`, inclusivos, no dia de Brasília. */
  de?: string
  ate?: string
}

/**
 * Auditoria de um PI, página a página. Lê de novo a cada montagem. Ao mudar o
 * PI ou os filtros, remonte o componente (`key`): as páginas não são zeradas.
 */
export function useAuditoria(processoId: string, { acao, de, ate }: FiltrosAuditoria) {
  const [eventos, setEventos] = useState<EventoAuditoria[]>([])
  const [proximoCursor, setProximoCursor] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  /** Página a buscar; um objeto novo com o mesmo cursor repete a tentativa. */
  const [pedido, setPedido] = useState<{ cursor?: string }>({})

  useEffect(() => {
    const controlador = new AbortController()
    const { signal } = controlador
    setCarregando(true)
    setErro(null)

    async function buscar() {
      try {
        // O campo que acabou de perder o foco pode ainda estar sendo gravado.
        await aguardarFila(processoId)
        if (signal.aborted) return
        const pagina = await api.get<PaginaAuditoria>(
          `/interno/processos/${encodeURIComponent(processoId)}/auditoria`,
          { params: { acao, de, ate, cursor: pedido.cursor }, signal },
        )
        if (signal.aborted) return
        setEventos((atual) => (pedido.cursor ? [...atual, ...pagina.itens] : pagina.itens))
        setProximoCursor(pagina.proximoCursor)
      } catch (falha) {
        if (signal.aborted) return
        setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível carregar os logs.')
      }
      setCarregando(false)
    }

    void buscar()
    return () => controlador.abort()
  }, [processoId, acao, de, ate, pedido])

  return {
    eventos,
    carregando,
    erro,
    temMais: proximoCursor !== null,
    carregarMais: () => setPedido({ cursor: proximoCursor ?? undefined }),
    tentarDeNovo: () => setPedido((atual) => ({ ...atual })),
  }
}
