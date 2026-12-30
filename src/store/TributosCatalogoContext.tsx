import { createContext, useContext, type ReactNode } from 'react'

import { useEstadoAtual } from '@/hooks/use-estado-atual'
import { api } from '@/lib/api/cliente'
import { gravar } from '@/lib/api/gravacao'
import type { TributoCatalogo } from '@/types/domain'

interface TributosCatalogoContextValue {
  tributosCatalogo: TributoCatalogo[]
  // `false` quando nada foi gravado.
  adicionarTributoCatalogo: (nome: string) => Promise<boolean>
  alternarAtivoTributoCatalogo: (nome: string) => Promise<boolean>
  alternarPadraoTributoCatalogo: (nome: string) => Promise<boolean>
}

const TributosCatalogoContext = createContext<TributosCatalogoContextValue | null>(null)

const ROTA = '/interno/tributos-catalogo'

export function TributosCatalogoProvider({
  inicial,
  children,
}: {
  inicial: TributoCatalogo[]
  children: ReactNode
}) {
  const [tributosCatalogo, atual, mudarCatalogo] = useEstadoAtual(inicial)

  const guardar = (tributo: TributoCatalogo) =>
    mudarCatalogo((lista) =>
      lista.some((t) => t.id === tributo.id)
        ? lista.map((t) => (t.id === tributo.id ? tributo : t))
        : [...lista, tributo],
    )

  async function escrever(tarefa: () => Promise<TributoCatalogo | null>) {
    const resultado = await gravar(
      'tributos',
      async () => {
        const tributo = await tarefa()
        if (tributo) guardar(tributo)
        return true
      },
      async () => {
        const lista = await api.get<TributoCatalogo[]>(ROTA)
        mudarCatalogo(() => lista)
      },
    )
    return resultado === true
  }

  const porNome = (nome: string) =>
    atual.current.find((t) => t.nome.toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR'))

  function adicionarTributoCatalogo(nome: string) {
    const valor = nome.trim()
    return escrever(async () => {
      // Já cadastrado e ativo (o caso comum ao escolher no numerário): nada a fazer.
      if (!valor || porNome(valor)?.ativo) return null
      return api.post<TributoCatalogo>(ROTA, { nome: valor })
    })
  }

  const alternarAtivoTributoCatalogo = (nome: string) =>
    escrever(async () => {
      const t = porNome(nome)
      if (!t) return null
      return api.post<TributoCatalogo>(
        `${ROTA}/${encodeURIComponent(t.id)}/${t.ativo ? 'inativar' : 'reativar'}`,
      )
    })

  const alternarPadraoTributoCatalogo = (nome: string) =>
    escrever(async () => {
      const t = porNome(nome)
      if (!t) return null
      return api.patch<TributoCatalogo>(`${ROTA}/${encodeURIComponent(t.id)}`, {
        padrao: !t.padrao,
      })
    })

  return (
    <TributosCatalogoContext.Provider
      value={{
        tributosCatalogo,
        adicionarTributoCatalogo,
        alternarAtivoTributoCatalogo,
        alternarPadraoTributoCatalogo,
      }}
    >
      {children}
    </TributosCatalogoContext.Provider>
  )
}

export function useTributosCatalogo() {
  const ctx = useContext(TributosCatalogoContext)
  if (!ctx) {
    throw new Error('useTributosCatalogo deve ser usado dentro de TributosCatalogoProvider')
  }
  return ctx
}
