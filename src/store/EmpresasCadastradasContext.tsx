import { createContext, useContext, useMemo, type ReactNode } from 'react'

import { useEstadoAtual } from '@/hooks/use-estado-atual'
import { api } from '@/lib/api/cliente'
import { corpoPatch, ErroDeTela, gravar } from '@/lib/api/gravacao'
import type { ContatoEmpresa, Empresa, TipoRelacionamentoEmpresa } from '@/types/domain'

/** Campos que o `PATCH /empresas/{id}` aceita. `null` (ou `undefined` explícito) limpa. */
export type PatchEmpresa = {
  [C in
    | 'nomeFantasia'
    | 'razaoSocial'
    | 'tiposRelacionamento'
    | 'estrangeira'
    | 'cnpj'
    | 'taxId'
    | 'pais'
    | 'site'
    | 'telefone'
    | 'email']?: Empresa[C] | null
}

type PatchContato = Partial<Pick<ContatoEmpresa, 'nome' | 'telefone' | 'email'>>

interface EmpresasCadastradasContextValue {
  empresas: Empresa[]
  /** `null` se não foi criada (o usuário já foi avisado). */
  criarEmpresa: (dados: {
    nomeFantasia: string
    razaoSocial: string
    tiposRelacionamento: TipoRelacionamentoEmpresa[]
    estrangeira: boolean
    cnpj?: string
  }) => Promise<Empresa | null>
  /** Acha o exportador pelo nome ou o cadastra; `null` se não deu. */
  obterOuCriarExportador: (nome: string) => Promise<Empresa | null>
  // As escritas devolvem `false` quando nada foi gravado.
  atualizarEmpresa: (
    id: string,
    patch: PatchEmpresa | ((atual: Empresa) => PatchEmpresa),
  ) => Promise<boolean>
  alternarAtivoEmpresa: (id: string) => Promise<boolean>
  adicionarContato: (empresaId: string) => Promise<boolean>
  atualizarContato: (empresaId: string, contatoId: string, patch: PatchContato) => Promise<boolean>
  inativarContato: (empresaId: string, contatoId: string) => Promise<boolean>
}

const EmpresasCadastradasContext = createContext<EmpresasCadastradasContextValue | null>(null)

const rota = (id: string) => `/interno/empresas/${encodeURIComponent(id)}`

export function EmpresasCadastradasProvider({
  inicial,
  children,
}: {
  inicial: Empresa[]
  children: ReactNode
}) {
  const [empresas, atual, mudarEmpresas] = useEstadoAtual(inicial)

  const substituir = (nova: Empresa) =>
    mudarEmpresas((lista) => lista.map((e) => (e.id === nova.id ? nova : e)))

  async function escrever(
    id: string,
    tarefa: (empresa: Empresa) => Promise<Empresa>,
  ): Promise<boolean> {
    const resultado = await gravar(
      id,
      async () => {
        const empresa = atual.current.find((e) => e.id === id)
        if (empresa) substituir(await tarefa(empresa))
        return true
      },
      async () => substituir(await api.get<Empresa>(rota(id))),
    )
    return resultado === true
  }

  async function criar(dados: Parameters<EmpresasCadastradasContextValue['criarEmpresa']>[0]) {
    const nova = await api.post<Empresa>('/interno/empresas', dados)
    mudarEmpresas((lista) => [nova, ...lista])
    return nova
  }

  // Criações numa fila só: duas saídas do mesmo campo não duplicam o exportador.
  const criarEmpresa: EmpresasCadastradasContextValue['criarEmpresa'] = (dados) =>
    gravar('empresas:nova', () => criar(dados))

  const obterOuCriarExportador = (nome: string) =>
    gravar('empresas:nova', async () => {
      const mesmos = atual.current.filter(
        (e) =>
          e.tiposRelacionamento.includes('exportador') &&
          e.nomeFantasia.toLowerCase() === nome.toLowerCase(),
      )
      const ativo = mesmos.find((e) => e.ativo)
      if (ativo) return ativo
      if (mesmos.length > 0) {
        throw new ErroDeTela(
          `O exportador "${mesmos[0].nomeFantasia}" está inativo. Reative no cadastro de empresas.`,
        )
      }
      return criar({
        nomeFantasia: nome,
        razaoSocial: nome,
        tiposRelacionamento: ['exportador'],
        estrangeira: true,
      })
    })

  const atualizarEmpresa: EmpresasCadastradasContextValue['atualizarEmpresa'] = (id, patch) =>
    escrever(id, (empresa) =>
      api.patch<Empresa>(rota(id), corpoPatch(typeof patch === 'function' ? patch(empresa) : patch)),
    )

  const alternarAtivoEmpresa = (id: string) =>
    escrever(id, (empresa) =>
      api.post<Empresa>(`${rota(id)}/${empresa.ativo ? 'inativar' : 'reativar'}`),
    )

  const rotaContato = (empresaId: string, contatoId: string) =>
    `${rota(empresaId)}/contatos/${encodeURIComponent(contatoId)}`

  const adicionarContato = (empresaId: string) =>
    escrever(empresaId, () => api.post<Empresa>(`${rota(empresaId)}/contatos`))

  const atualizarContato = (empresaId: string, contatoId: string, patch: PatchContato) =>
    escrever(empresaId, () =>
      api.patch<Empresa>(rotaContato(empresaId, contatoId), corpoPatch(patch)),
    )

  const inativarContato = (empresaId: string, contatoId: string) =>
    escrever(empresaId, () =>
      api.post<Empresa>(`${rotaContato(empresaId, contatoId)}/inativar`),
    )

  return (
    <EmpresasCadastradasContext.Provider
      value={{
        empresas,
        criarEmpresa,
        obterOuCriarExportador,
        atualizarEmpresa,
        alternarAtivoEmpresa,
        adicionarContato,
        atualizarContato,
        inativarContato,
      }}
    >
      {children}
    </EmpresasCadastradasContext.Provider>
  )
}

export type BuscarEmpresa = (id: string) => Empresa | undefined

/** Busca empresa por id no estado vivo do Context (inclui as criadas na sessão). */
export function useBuscarEmpresa(): BuscarEmpresa {
  const { empresas } = useEmpresasCadastradas()
  return useMemo(() => {
    const porId = new Map(empresas.map((e) => [e.id, e]))
    return (id: string) => porId.get(id)
  }, [empresas])
}

export function useEmpresasCadastradas() {
  const ctx = useContext(EmpresasCadastradasContext)
  if (!ctx) {
    throw new Error('useEmpresasCadastradas deve ser usado dentro de EmpresasCadastradasProvider')
  }
  return ctx
}
