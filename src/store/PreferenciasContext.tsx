import { createContext, useContext, type ReactNode } from 'react'

import { useEstadoAtual } from '@/hooks/use-estado-atual'
import { api } from '@/lib/api/cliente'
import { gravar } from '@/lib/api/gravacao'
import { formatarNumeroPi } from '@/lib/numero-pi'
import type { PreferenciasSistema } from '@/types/domain'

interface PreferenciasContextValue {
  preferencias: PreferenciasSistema
  /** `false` quando nada foi gravado. */
  atualizarPreferencias: (patch: Partial<PreferenciasSistema>) => Promise<boolean>
  /** Relê do servidor (o contador anda a cada PI criado). */
  recarregarPreferencias: () => Promise<void>
}

const PreferenciasContext = createContext<PreferenciasContextValue | null>(null)

const ROTA = '/interno/preferencias'

export function PreferenciasProvider({
  inicial,
  children,
}: {
  inicial: PreferenciasSistema
  children: ReactNode
}) {
  const [preferencias, , mudarPreferencias] = useEstadoAtual(inicial)

  async function recarregarPreferencias() {
    const novas = await api.get<PreferenciasSistema>(ROTA)
    mudarPreferencias(() => novas)
  }

  async function atualizarPreferencias(patch: Partial<PreferenciasSistema>) {
    const resultado = await gravar(
      'preferencias',
      async () => {
        const novas = await api.patch<PreferenciasSistema>(ROTA, patch)
        mudarPreferencias(() => novas)
        return true
      },
      recarregarPreferencias,
    )
    return resultado === true
  }

  return (
    <PreferenciasContext.Provider
      value={{ preferencias, atualizarPreferencias, recarregarPreferencias }}
    >
      {children}
    </PreferenciasContext.Provider>
  )
}

export function usePreferencias() {
  const ctx = useContext(PreferenciasContext)
  if (!ctx) throw new Error('usePreferencias deve ser usado dentro de PreferenciasProvider')
  return ctx
}

/** Atalho para formatar um número de PI já usando a preferência atual do sistema. */
export function useFormatarNumeroPi() {
  const { preferencias } = usePreferencias()
  return (numero: string) => formatarNumeroPi(numero, preferencias.separadorNumeroPi)
}
