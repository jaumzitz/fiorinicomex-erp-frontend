import { createContext, useContext, useState, type ReactNode } from 'react'

import { useEstadoAtual } from '@/hooks/use-estado-atual'
import { api } from '@/lib/api/cliente'
import {
  corpoPatch,
  enviandoArquivo,
  ErroDeTela,
  gravar,
  grupoNumerario,
  haNaoSalvo,
  mensagemDeErro,
} from '@/lib/api/gravacao'
import { usePreferencias } from '@/store/PreferenciasContext'
import type {
  Anexo,
  Comentario,
  ItemTributo,
  Numerario,
  PiStatus,
  ProcessoImportacao,
  Produto,
} from '@/types/domain'

/** Campos que o `PATCH /processos/{id}` aceita (docs/07, seção 2.1). */
type CampoProcesso =
  | 'exportadorId'
  | 'fornecedorFreteId'
  | 'fornecedoresCotadosIds'
  | 'referenciaCliente'
  | 'licencaImportacao'
  | 'tipoCarga'
  | 'modal'
  | 'navio'
  | 'origem'
  | 'destino'
  | 'previsaoEmbarque'
  | 'previsaoChegada'
  | 'hblHawb'
  | 'conhecimentoEmbarque'
  | 'dataLiberacaoMapa'
  | 'dataChegada'
  | 'dataPresencaCarga'
  | 'numerarioEnviadoEm'
  | 'numerarioPagoEm'
  | 'numeroDi'
  | 'dataCi'
  | 'dataSiscargo'
  | 'dataIcms'
  | 'canalParametrizacao'
  | 'dataEncerramento'

/** `null` (ou `undefined` explícito) limpa o campo. */
export type PatchProcesso = { [C in CampoProcesso]?: ProcessoImportacao[C] | null }

/** 25 MB numa conexão lenta. */
const TIMEOUT_UPLOAD_MS = 10 * 60_000

/**
 * Tributo com uma chave que só existe na tela: a API não dá id à linha, e a
 * posição muda quando uma é removida. Nunca vai no corpo do `PUT`.
 */
export type TributoNaTela = ItemTributo & { chave: string }

/** Guarda as chaves das linhas de tributo entre uma resposta e outra. */
function chavear(processo: ProcessoImportacao, chaves: string[] = []): ProcessoImportacao {
  if (!processo.numerario) return processo
  const tributos: TributoNaTela[] = processo.numerario.tributos.map((item, i) => ({
    ...item,
    chave: chaves[i] ?? crypto.randomUUID(),
  }))
  return { ...processo, numerario: { ...processo.numerario, tributos } }
}

const chavesDe = (processo: ProcessoImportacao | undefined) =>
  (processo?.numerario?.tributos as TributoNaTela[] | undefined)?.map((t) => t.chave)

interface ProcessosContextValue {
  processos: ProcessoImportacao[]
  /** `null` se não foi criado (o usuário já foi avisado). */
  criarProcesso: (dados: {
    clienteId: string
    modal: ProcessoImportacao['modal']
  }) => Promise<ProcessoImportacao | null>
  // Todas as escritas devolvem `false` quando nada foi gravado.
  atualizarProcesso: (id: string, patch: PatchProcesso) => Promise<boolean>
  alterarStatus: (id: string, status: PiStatus) => Promise<boolean>
  adicionarComentario: (
    id: string,
    comentario: Pick<Comentario, 'texto' | 'visivelNoPortal' | 'estagio'>,
  ) => Promise<boolean>
  atualizarComentario: (
    id: string,
    comentarioId: string,
    patch: Partial<Pick<Comentario, 'texto' | 'visivelNoPortal'>>,
  ) => Promise<boolean>
  inativarComentario: (id: string, comentarioId: string) => Promise<boolean>
  /** Um arquivo por vez; vários entram na fila do PI. */
  enviarAnexo: (id: string, arquivo: File) => Promise<boolean>
  /** Quantos envios do PI ainda não terminaram. */
  anexosEnviando: (id: string) => number
  atualizarAnexo: (
    id: string,
    anexoId: string,
    patch: Partial<Pick<Anexo, 'nomeArquivo' | 'visivelNoPortal'>>,
  ) => Promise<boolean>
  removerAnexo: (id: string, anexoId: string) => Promise<boolean>
  alternarFornecedorCotado: (id: string, fornecedorId: string) => Promise<boolean>
  definirFornecedorAceito: (id: string, fornecedorId: string | undefined) => Promise<boolean>
  adicionarProduto: (id: string, produto: Omit<Produto, 'id'>) => Promise<boolean>
  atualizarProduto: (
    id: string,
    produtoId: string,
    patch: Partial<Omit<Produto, 'id'>>,
  ) => Promise<boolean>
  removerProduto: (id: string, produtoId: string) => Promise<boolean>
  criarNumerario: (id: string, tributos: ItemTributo[]) => Promise<boolean>
  /** Recebe o numerário atual e devolve o novo; só vale em digitação. */
  alterarNumerario: (id: string, mudar: (atual: Numerario) => Numerario) => Promise<boolean>
  excluirNumerario: (id: string) => Promise<boolean>
  liberarNumerario: (id: string) => Promise<boolean>
  desfazerLiberacaoNumerario: (id: string) => Promise<boolean>
  registrarPagamentoNumerario: (id: string) => Promise<boolean>
  /** Só registra a data: o e-mail é enviado fora do sistema. */
  registrarEnvioNumerario: (id: string) => Promise<boolean>
}

const ProcessosContext = createContext<ProcessosContextValue | null>(null)

const rota = (id: string) => `/interno/processos/${encodeURIComponent(id)}`

export function ProcessosProvider({
  inicial,
  children,
}: {
  inicial: ProcessoImportacao[]
  children: ReactNode
}) {
  const [processos, atual, mudarProcessos] = useEstadoAtual(inicial.map((p) => chavear(p)))
  const { recarregarPreferencias } = usePreferencias()
  const [envios, setEnvios] = useState<Record<string, number>>({})

  const buscar = (id: string) => atual.current.find((p) => p.id === id)

  function substituir(novo: ProcessoImportacao, chaves?: string[]) {
    mudarProcessos((lista) =>
      lista.map((p) => (p.id === novo.id ? chavear(novo, chaves ?? chavesDe(p)) : p)),
    )
  }

  /** Escrita em um PI: a tarefa devolve o PI do servidor, ou `null` se não havia o que fazer. */
  async function escrever(
    id: string,
    tarefa: (processo: ProcessoImportacao) => Promise<ProcessoImportacao | null>,
    chaves?: () => string[] | undefined,
  ): Promise<boolean> {
    const resultado = await gravar(
      id,
      async () => {
        const processo = buscar(id)
        const novo = processo ? await tarefa(processo) : null
        if (novo) substituir(novo, chaves?.())
        return true
      },
      recarregar(id),
    )
    return resultado === true
  }

  const recarregar = (id: string) => async () =>
    substituir(await api.get<ProcessoImportacao>(rota(id)))

  // Anexos: a API devolve só o anexo (ou nada), não o PI. A fila é a mesma do PI,
  // para uma resposta atrasada com o PI inteiro não sumir com um anexo novo.

  const mudarAnexos = (id: string, mudar: (anexos: Anexo[]) => Anexo[]) =>
    mudarProcessos((lista) =>
      lista.map((p) => (p.id === id ? { ...p, anexos: mudar(p.anexos) } : p)),
    )

  async function escreverAnexo(id: string, tarefa: () => Promise<void>): Promise<boolean> {
    const resultado = await gravar(
      id,
      async () => {
        await tarefa()
        return true
      },
      recarregar(id),
    )
    return resultado === true
  }

  const rotaAnexo = (id: string, anexoId: string) =>
    `${rota(id)}/anexos/${encodeURIComponent(anexoId)}`

  async function enviarAnexo(id: string, arquivo: File) {
    const contar = (n: number) =>
      setEnvios((atual) => ({ ...atual, [id]: (atual[id] ?? 0) + n }))
    contar(1)
    const gravou = await enviandoArquivo(() =>
      escreverAnexo(id, async () => {
        const formulario = new FormData()
        formulario.append('arquivo', arquivo)
        try {
          const anexo = await api.post<Anexo>(`${rota(id)}/anexos`, formulario, {
            timeoutMs: TIMEOUT_UPLOAD_MS,
          })
          mudarAnexos(id, (anexos) => [...anexos.filter((a) => a.id !== anexo.id), anexo])
        } catch (erro) {
          // A mensagem precisa dizer qual arquivo foi recusado.
          throw new ErroDeTela(mensagemDeErro(erro, `Não foi enviado "${arquivo.name}"`))
        }
      }),
    )
    contar(-1)
    return gravou
  }

  const atualizarAnexo: ProcessosContextValue['atualizarAnexo'] = (id, anexoId, mudancas) =>
    escreverAnexo(id, async () => {
      const anexo = await api.patch<Anexo>(rotaAnexo(id, anexoId), mudancas)
      mudarAnexos(id, (anexos) => anexos.map((a) => (a.id === anexo.id ? anexo : a)))
    })

  const removerAnexo = (id: string, anexoId: string) =>
    escreverAnexo(id, async () => {
      await api.delete(rotaAnexo(id, anexoId))
      mudarAnexos(id, (anexos) => anexos.filter((a) => a.id !== anexoId))
    })

  async function criarProcesso(dados: { clienteId: string; modal: ProcessoImportacao['modal'] }) {
    return gravar('processos:novo', async () => {
      const novo = await api.post<ProcessoImportacao>('/interno/processos', dados)
      mudarProcessos((lista) => [novo, ...lista])
      // O contador andou. Se esta leitura falhar, o PI já foi criado.
      await recarregarPreferencias().catch(() => {})
      return novo
    })
  }

  const patch = (id: string, corpo: object) =>
    api.patch<ProcessoImportacao>(rota(id), corpoPatch(corpo))

  const atualizarProcesso = (id: string, mudancas: PatchProcesso) =>
    escrever(id, () => patch(id, mudancas))

  const alterarStatus = (id: string, status: PiStatus) =>
    escrever(id, () => api.post<ProcessoImportacao>(`${rota(id)}/status`, { status }))

  const alternarFornecedorCotado = (id: string, fornecedorId: string) =>
    escrever(id, (processo) => {
      const cotados = processo.fornecedoresCotadosIds ?? []
      // O servidor desfaz o "aceito" quando a cotação dele sai.
      return patch(id, {
        fornecedoresCotadosIds: cotados.includes(fornecedorId)
          ? cotados.filter((f) => f !== fornecedorId)
          : [...cotados, fornecedorId],
      })
    })

  const definirFornecedorAceito = (id: string, fornecedorId: string | undefined) =>
    atualizarProcesso(id, { fornecedorFreteId: fornecedorId ?? null })

  const adicionarProduto = (id: string, produto: Omit<Produto, 'id'>) =>
    escrever(id, () => api.post<ProcessoImportacao>(`${rota(id)}/produtos`, produto))

  const rotaProduto = (id: string, produtoId: string) =>
    `${rota(id)}/produtos/${encodeURIComponent(produtoId)}`

  const atualizarProduto = (
    id: string,
    produtoId: string,
    mudancas: Partial<Omit<Produto, 'id'>>,
  ) =>
    // Linha já removida: nada a gravar.
    escrever(id, async (processo) =>
      processo.produtos.some((p) => p.id === produtoId)
        ? api.patch<ProcessoImportacao>(rotaProduto(id, produtoId), mudancas)
        : null,
    )

  const removerProduto = (id: string, produtoId: string) =>
    escrever(id, async (processo) =>
      processo.produtos.some((p) => p.id === produtoId)
        ? api.delete<ProcessoImportacao>(rotaProduto(id, produtoId))
        : null,
    )

  const adicionarComentario = (
    id: string,
    { texto, visivelNoPortal, estagio }: Pick<Comentario, 'texto' | 'visivelNoPortal' | 'estagio'>,
  ) =>
    escrever(id, () =>
      api.post<ProcessoImportacao>(`${rota(id)}/comentarios`, { texto, visivelNoPortal, estagio }),
    )

  const rotaComentario = (id: string, comentarioId: string) =>
    `${rota(id)}/comentarios/${encodeURIComponent(comentarioId)}`

  const atualizarComentario = (
    id: string,
    comentarioId: string,
    mudancas: Partial<Pick<Comentario, 'texto' | 'visivelNoPortal'>>,
  ) =>
    escrever(id, () =>
      api.patch<ProcessoImportacao>(rotaComentario(id, comentarioId), mudancas),
    )

  const inativarComentario = (id: string, comentarioId: string) =>
    escrever(id, () => api.delete<ProcessoImportacao>(rotaComentario(id, comentarioId)))

  // Numerário: o rascunho é gravado inteiro (`PUT`), montado na hora de enviar.

  const rotaNumerario = (id: string) => `${rota(id)}/numerario`

  const enviarRascunho = (id: string, { invoice, cotacaoMoeda, tributos }: Numerario) =>
    api.put<ProcessoImportacao>(rotaNumerario(id), {
      invoice,
      cotacaoMoeda,
      tributos: tributos.map(({ descricao, valor }) => ({ descricao, valor })),
    })

  const criarNumerario = (id: string, tributos: ItemTributo[]) =>
    escrever(id, async (processo) =>
      // Clique duplo não pode sobrescrever o que já existe.
      processo.numerario
        ? null
        : enviarRascunho(id, {
            invoice: '',
            cotacaoMoeda: 0,
            tributos,
            status: 'nao_liberado',
          }),
    )

  function alterarNumerario(id: string, mudar: (atual: Numerario) => Numerario) {
    let chaves: string[] | undefined
    return escrever(
      id,
      async ({ numerario }) => {
        // Excluído enquanto a edição esperava: o `PUT` o recriaria.
        if (!numerario) return null
        const novo = mudar(numerario)
        chaves = (novo.tributos as TributoNaTela[]).map((t) => t.chave)
        return enviarRascunho(id, novo)
      },
      () => chaves,
    )
  }

  const excluirNumerario = (id: string) =>
    escrever(id, () => api.delete<ProcessoImportacao>(rotaNumerario(id)))

  const acaoNumerario = (id: string, acao: string) =>
    escrever(id, () => api.post<ProcessoImportacao>(`${rotaNumerario(id)}/${acao}`))

  const liberarNumerario = (id: string) =>
    escrever(id, async () => {
      // Deixa o campo que acabou de perder o foco registrar o resultado.
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (haNaoSalvo(grupoNumerario(id))) {
        throw new ErroDeTela('Há um valor do numerário que não foi salvo. Corrija antes de liberar.')
      }
      return api.post<ProcessoImportacao>(`${rotaNumerario(id)}/liberar`)
    })

  return (
    <ProcessosContext.Provider
      value={{
        processos,
        criarProcesso,
        atualizarProcesso,
        alterarStatus,
        adicionarComentario,
        atualizarComentario,
        inativarComentario,
        enviarAnexo,
        anexosEnviando: (id) => envios[id] ?? 0,
        atualizarAnexo,
        removerAnexo,
        alternarFornecedorCotado,
        definirFornecedorAceito,
        adicionarProduto,
        atualizarProduto,
        removerProduto,
        criarNumerario,
        alterarNumerario,
        excluirNumerario,
        liberarNumerario,
        desfazerLiberacaoNumerario: (id) => acaoNumerario(id, 'desfazer-liberacao'),
        registrarPagamentoNumerario: (id) => acaoNumerario(id, 'registrar-pagamento'),
        registrarEnvioNumerario: (id) => acaoNumerario(id, 'enviar'),
      }}
    >
      {children}
    </ProcessosContext.Provider>
  )
}

export function useProcessos() {
  const ctx = useContext(ProcessosContext)
  if (!ctx) throw new Error('useProcessos deve ser usado dentro de ProcessosProvider')
  return ctx
}
