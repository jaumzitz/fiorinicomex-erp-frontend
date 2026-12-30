import { createContext, useContext, type ReactNode } from 'react'

import { useEstadoAtual } from '@/hooks/use-estado-atual'
import { api } from '@/lib/api/cliente'
import { enviandoArquivo, gravar } from '@/lib/api/gravacao'
import type { DadosBancarios, EmpresaConfig } from '@/types/domain'

export type TipoImagem = 'logo' | 'icone'

/** Logo e ícone entram pelo upload; `dadosBancarios` também é parcial. */
export type PatchEmpresaConfig = Partial<
  Omit<EmpresaConfig, 'dadosBancarios' | 'logoHorizontalUrl' | 'iconeUrl'>
> & { dadosBancarios?: Partial<DadosBancarios> }

interface EmpresaConfigContextValue {
  empresa: EmpresaConfig
  /** `false` quando nada foi gravado. */
  atualizarEmpresa: (patch: PatchEmpresaConfig) => Promise<boolean>
  enviarImagem: (tipo: TipoImagem, arquivo: File) => Promise<boolean>
  removerImagem: (tipo: TipoImagem) => Promise<boolean>
}

const EmpresaConfigContext = createContext<EmpresaConfigContextValue | null>(null)

const ROTA = '/interno/empresa-config'

export function EmpresaConfigProvider({
  inicial,
  children,
}: {
  inicial: EmpresaConfig
  children: ReactNode
}) {
  const [empresa, , mudarEmpresa] = useEstadoAtual(inicial)

  const substituir = (nova: EmpresaConfig) => mudarEmpresa(() => nova)

  async function escrever(tarefa: () => Promise<EmpresaConfig>) {
    const resultado = await gravar(
      'empresa-config',
      async () => {
        substituir(await tarefa())
        return true
      },
      async () => substituir(await api.get<EmpresaConfig>(ROTA)),
    )
    return resultado === true
  }

  const atualizarEmpresa = (patch: PatchEmpresaConfig) =>
    escrever(() => api.patch<EmpresaConfig>(ROTA, patch))

  const enviarImagem = (tipo: TipoImagem, arquivo: File) =>
    enviandoArquivo(() =>
      escrever(() => {
        const formulario = new FormData()
        formulario.append('arquivo', arquivo)
        return api.post<EmpresaConfig>(`${ROTA}/imagens/${tipo}`, formulario, {
          timeoutMs: 60_000,
        })
      }),
    )

  const removerImagem = (tipo: TipoImagem) =>
    escrever(() => api.delete<EmpresaConfig>(`${ROTA}/imagens/${tipo}`))

  return (
    <EmpresaConfigContext.Provider
      value={{ empresa, atualizarEmpresa, enviarImagem, removerImagem }}
    >
      {children}
    </EmpresaConfigContext.Provider>
  )
}

export function useEmpresaConfig() {
  const ctx = useContext(EmpresaConfigContext)
  if (!ctx) throw new Error('useEmpresaConfig deve ser usado dentro de EmpresaConfigProvider')
  return ctx
}
