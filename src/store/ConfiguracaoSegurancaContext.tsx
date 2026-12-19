import { createContext, useContext, useState, type ReactNode } from 'react'

import {
  validarConfiguracaoSeguranca,
  type ErrosConfiguracaoSeguranca,
} from '@/lib/configuracao-seguranca'
import { CONFIGURACAO_SEGURANCA_PADRAO, type ConfiguracaoSeguranca } from '@/types/domain'

/** `ok: true` quando aplicou; `ok: false` com erros por campo quando rejeitou (nada é alterado). */
export type ResultadoAtualizacaoSeguranca =
  | { ok: true }
  | { ok: false; erros: ErrosConfiguracaoSeguranca }

interface ConfiguracaoSegurancaContextValue {
  configuracao: ConfiguracaoSeguranca
  atualizarConfiguracao: (parcial: Partial<ConfiguracaoSeguranca>) => ResultadoAtualizacaoSeguranca
  restaurarPadrao: () => void
}

const ConfiguracaoSegurancaContext = createContext<ConfiguracaoSegurancaContextValue | null>(null)

export function ConfiguracaoSegurancaProvider({ children }: { children: ReactNode }) {
  const [configuracao, setConfiguracao] = useState<ConfiguracaoSeguranca>(
    CONFIGURACAO_SEGURANCA_PADRAO,
  )

  function atualizarConfiguracao(
    parcial: Partial<ConfiguracaoSeguranca>,
  ): ResultadoAtualizacaoSeguranca {
    // A validação real é no servidor (e nos CHECKs do banco); aqui é só retorno imediato na UI.
    const erros = validarConfiguracaoSeguranca(parcial)
    if (Object.keys(erros).length > 0) return { ok: false, erros }
    setConfiguracao((atual) => ({ ...atual, ...parcial, atualizadoEm: new Date().toISOString() }))
    return { ok: true }
  }

  function restaurarPadrao() {
    setConfiguracao({ ...CONFIGURACAO_SEGURANCA_PADRAO, atualizadoEm: new Date().toISOString() })
  }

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
