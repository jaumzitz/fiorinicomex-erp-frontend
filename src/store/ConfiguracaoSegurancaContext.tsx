import { createContext, useContext, type ReactNode } from 'react'

import { useEstadoAtual } from '@/hooks/use-estado-atual'
import { api } from '@/lib/api/cliente'
import { gravar } from '@/lib/api/gravacao'
import {
  validarConfiguracaoSeguranca,
  type ErrosConfiguracaoSeguranca,
} from '@/lib/configuracao-seguranca'
import type { ConfiguracaoSeguranca } from '@/types/domain'

/**
 * `ok: false` quando nada foi alterado: `erros` traz os limites recusados aqui;
 * vazio quando o servidor não gravou (o usuário já foi avisado).
 */
export type ResultadoAtualizacaoSeguranca =
  | { ok: true; configuracao: ConfiguracaoSeguranca }
  | { ok: false; erros: ErrosConfiguracaoSeguranca }

interface ConfiguracaoSegurancaContextValue {
  configuracao: ConfiguracaoSeguranca
  atualizarConfiguracao: (
    parcial: Partial<ConfiguracaoSeguranca>,
  ) => Promise<ResultadoAtualizacaoSeguranca>
  restaurarPadrao: () => Promise<ConfiguracaoSeguranca | null>
}

const ConfiguracaoSegurancaContext = createContext<ConfiguracaoSegurancaContextValue | null>(null)

const ROTA = '/interno/configuracao-seguranca'

export function ConfiguracaoSegurancaProvider({
  inicial,
  children,
}: {
  inicial: ConfiguracaoSeguranca
  children: ReactNode
}) {
  const [configuracao, , mudarConfiguracao] = useEstadoAtual(inicial)

  const escrever = (tarefa: () => Promise<ConfiguracaoSeguranca>) =>
    gravar(
      'configuracao-seguranca',
      async () => {
        const nova = await tarefa()
        mudarConfiguracao(() => nova)
        return nova
      },
      async () => {
        const salva = await api.get<ConfiguracaoSeguranca>(ROTA)
        mudarConfiguracao(() => salva)
      },
    )

  async function atualizarConfiguracao(
    parcial: Partial<ConfiguracaoSeguranca>,
  ): Promise<ResultadoAtualizacaoSeguranca> {
    // A validação real é no servidor (e nos CHECKs do banco); aqui é só retorno imediato na UI.
    const erros = validarConfiguracaoSeguranca(parcial)
    if (Object.keys(erros).length > 0) return { ok: false, erros }
    const nova = await escrever(() => api.patch<ConfiguracaoSeguranca>(ROTA, parcial))
    return nova ? { ok: true, configuracao: nova } : { ok: false, erros: {} }
  }

  const restaurarPadrao = () =>
    escrever(() => api.post<ConfiguracaoSeguranca>(`${ROTA}/restaurar-padrao`))

  return (
    <ConfiguracaoSegurancaContext.Provider
      value={{ configuracao, atualizarConfiguracao, restaurarPadrao }}
    >
      {children}
    </ConfiguracaoSegurancaContext.Provider>
  )
}

export function useConfiguracaoSeguranca() {
  const ctx = useContext(ConfiguracaoSegurancaContext)
  if (!ctx) {
    throw new Error(
      'useConfiguracaoSeguranca deve ser usado dentro de ConfiguracaoSegurancaProvider',
    )
  }
  return ctx
}
