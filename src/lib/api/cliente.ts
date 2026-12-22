/**
 * Cliente HTTP da API (Fase 2). Por enquanto só a autenticação o usa: os
 * Contexts ainda são mock. Contrato proposto em docs/07-contrato-api.md.
 *
 * Regras (docs/06-seguranca.md):
 * - a sessão interna é um cookie `httpOnly` enviado pelo navegador (mesma
 *   origem, base `/api`): não há token no JavaScript. `Authorization` só com
 *   token explícito (rotas `/link/*`);
 * - o fim da sessão é avisado por uma função injetada em `configurarClienteApi`
 *   (pelo `AuthProvider`), então este módulo não importa o React;
 * - nada de token, cabeçalhos nem corpo vai para log (o corpo pode ter dado
 *   pessoal): só método, caminho sem query e status;
 * - sem retry automático. Escrita repetida pode duplicar, e leitura repetida
 *   é decisão da tela;
 * - `VITE_API_URL` é pública. Segredo nunca entra aqui.
 */

export const TIMEOUT_PADRAO_MS = 15_000

const BASE_PADRAO = '/api'

/** Mensagens ao usuário por status: genéricas, sem detalhe do servidor. */
const MENSAGEM_POR_STATUS: Record<number, string> = {
  400: 'Os dados enviados são inválidos. Revise e tente novamente.',
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Você não tem permissão para esta ação.',
  404: 'O item procurado não foi encontrado.',
  409: 'Esta alteração conflita com o estado atual. Atualize a tela e tente de novo.',
  413: 'O arquivo ou os dados enviados são grandes demais.',
  422: 'Os dados enviados são inválidos. Revise e tente novamente.',
  429: 'Muitas tentativas. Aguarde um pouco e tente novamente.',
}

const MENSAGEM_SERVIDOR = 'O servidor não conseguiu concluir a operação. Tente novamente em instantes.'
const MENSAGEM_REDE = 'Não foi possível conectar ao servidor. Verifique sua conexão.'
const MENSAGEM_TIMEOUT = 'O servidor demorou demais para responder. Tente novamente.'

export type TipoErroApi = 'http' | 'rede' | 'timeout' | 'cancelada'

/** Erro de campo devolvido pelo servidor em validações (nome do campo e motivo, nunca o valor enviado). */
export interface CampoInvalido {
  campo: string
  motivo: string
}

export class ErroApi extends Error {
  readonly tipo: TipoErroApi
  /** Status HTTP; `0` quando não houve resposta. */
  readonly status: number
  /** Código estável do servidor (ex.: `validacao`, `conflito`), se vier. */
  readonly codigo?: string
  readonly campos?: CampoInvalido[]
  /** Mensagem técnica do servidor. SÓ PARA LOG, nunca para a interface. */
  readonly detalhe?: string

  constructor(init: {
    tipo: TipoErroApi
    status?: number
    mensagem: string
    codigo?: string
    campos?: CampoInvalido[]
    detalhe?: string
  }) {
    super(init.mensagem)
    this.name = 'ErroApi'
    this.tipo = init.tipo
    this.status = init.status ?? 0
    this.codigo = init.codigo
    this.campos = init.campos
    this.detalhe = init.detalhe
  }
}

interface ConfiguracaoCliente {
  /** Chamado em 401 de uma rota autenticada (a sessão acabou). */
  aoNaoAutorizado: () => void
}

let configuracao: ConfiguracaoCliente | null = null
let encerrandoSessao = false

export function configurarClienteApi(nova: ConfiguracaoCliente) {
  configuracao = nova
}

export interface OpcoesRequisicao {
  /** Parâmetros de query. Valores `undefined` são omitidos. */
  params?: Record<string, string | number | boolean | undefined>
  /** Cancelamento externo (ex.: componente desmontou). */
  signal?: AbortSignal
  timeoutMs?: number
  /**
   * Credencial própria, enviada como `Bearer` (ex.: o JWT do link do PI, lido do
   * fragmento da URL). Com ela o cookie da sessão interna não vai junto e um 401
   * NÃO encerra a sessão interna.
   */
  token?: string
  /**
   * `false` para rotas em que um 401 não significa "sessão expirada" (login,
   * recuperação de senha, restauração da sessão). O cookie é enviado igual.
   */
  autenticada?: boolean
}

function urlBase() {
  return (import.meta.env.VITE_API_URL?.trim() || BASE_PADRAO).replace(/\/+$/, '')
}

function montarUrl(base: string, caminho: string, params?: OpcoesRequisicao['params']) {
  if (!caminho.startsWith('/')) throw new Error('O caminho da API deve começar com "/".')
  const url = new URL(base + caminho, window.location.origin)
  for (const [chave, valor] of Object.entries(params ?? {})) {
    if (valor !== undefined) url.searchParams.set(chave, String(valor))
  }
  return url
}

function mensagemPorStatus(status: number) {
  return MENSAGEM_POR_STATUS[status] ?? (status >= 500 ? MENSAGEM_SERVIDOR : 'Não foi possível concluir a operação.')
}

/**
 * Lê o corpo de erro `{ codigo, mensagem?, campos? }` sem confiar no formato.
 * `code`/`message` cobrem os erros das rotas de autenticação (Better Auth).
 */
async function lerCorpoErro(resposta: Response) {
  try {
    const dados: unknown = await resposta.json()
    if (typeof dados !== 'object' || dados === null) return {}
    const d = dados as Record<string, unknown>
    const campos = Array.isArray(d.campos)
      ? d.campos
          .filter(
            (c): c is CampoInvalido =>
              typeof c === 'object' && c !== null &&
              typeof (c as CampoInvalido).campo === 'string' &&
              typeof (c as CampoInvalido).motivo === 'string',
          )
          .map((c) => ({ campo: c.campo, motivo: c.motivo }))
      : undefined
    const codigo = d.codigo ?? d.code
    const detalhe = d.mensagem ?? d.message
    return {
      codigo: typeof codigo === 'string' ? codigo : undefined,
      detalhe: typeof detalhe === 'string' ? detalhe : undefined,
      campos,
    }
  } catch {
    return {}
  }
}

function registrar(metodo: string, caminho: string, resultado: string) {
  // Só em desenvolvimento; nunca token, cabeçalhos, query nem corpo.
  if (import.meta.env.DEV) console.warn(`[api] ${metodo} ${caminho} -> ${resultado}`)
}

async function requisitar<T>(
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  caminho: string,
  corpo: unknown,
  opcoes: OpcoesRequisicao = {},
): Promise<T> {
  const url = montarUrl(urlBase(), caminho, opcoes.params)
  const autenticada = opcoes.autenticada !== false
  const cabecalhos: Record<string, string> = { Accept: 'application/json' }
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json'

  if (opcoes.token !== undefined) cabecalhos.Authorization = `Bearer ${opcoes.token}`

  const controlador = new AbortController()
  let expirou = false
  const timer = setTimeout(() => {
    expirou = true
    controlador.abort()
  }, opcoes.timeoutMs ?? TIMEOUT_PADRAO_MS)
  const aoCancelarFora = () => controlador.abort()
  if (opcoes.signal?.aborted) controlador.abort()
  else opcoes.signal?.addEventListener('abort', aoCancelarFora, { once: true })

  let resposta: Response
  try {
    resposta = await fetch(url, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: controlador.signal,
      // Plano é mesma origem. Uma base em outra origem não recebe o cookie, de propósito.
      credentials: opcoes.token === undefined ? 'same-origin' : 'omit',
      cache: 'no-store',
      // Nunca manda caminho nem query. `no-referrer` poderia zerar o header
      // `Origin`, que a API confere nas escritas (CSRF).
      referrerPolicy: 'strict-origin',
    })
  } catch {
    registrar(metodo, url.pathname, expirou ? 'timeout' : 'falha de rede')
    if (expirou) throw new ErroApi({ tipo: 'timeout', mensagem: MENSAGEM_TIMEOUT })
    if (opcoes.signal?.aborted) throw new ErroApi({ tipo: 'cancelada', mensagem: 'Requisição cancelada.' })
    throw new ErroApi({ tipo: 'rede', mensagem: MENSAGEM_REDE })
  } finally {
    clearTimeout(timer)
    opcoes.signal?.removeEventListener('abort', aoCancelarFora)
  }

  registrar(metodo, url.pathname, String(resposta.status))

  if (!resposta.ok) {
    const { codigo, detalhe, campos } = await lerCorpoErro(resposta)
    const sessaoInternaExpirou = resposta.status === 401 && autenticada && opcoes.token === undefined
    if (sessaoInternaExpirou && !encerrandoSessao) {
      // Evita N chamadas a `sair()` quando várias requisições falham juntas.
      encerrandoSessao = true
      setTimeout(() => {
        encerrandoSessao = false
      }, 1_000)
      configuracao?.aoNaoAutorizado()
    }
    throw new ErroApi({
      tipo: 'http',
      status: resposta.status,
      mensagem: mensagemPorStatus(resposta.status),
      codigo,
      campos,
      detalhe,
    })
  }

  if (resposta.status === 204) return undefined as T
  try {
    return (await resposta.json()) as T
  } catch {
    throw new ErroApi({ tipo: 'http', status: resposta.status, mensagem: MENSAGEM_SERVIDOR })
  }
}

/**
 * Atalhos tipados. O parâmetro `T` é uma promessa do chamador sobre o formato
 * da resposta; quando houver schema compartilhado (Zod), validar aqui.
 */
export const api = {
  get: <T>(caminho: string, opcoes?: OpcoesRequisicao) => requisitar<T>('GET', caminho, undefined, opcoes),
  post: <T>(caminho: string, corpo?: unknown, opcoes?: OpcoesRequisicao) =>
    requisitar<T>('POST', caminho, corpo ?? {}, opcoes),
  put: <T>(caminho: string, corpo: unknown, opcoes?: OpcoesRequisicao) =>
    requisitar<T>('PUT', caminho, corpo, opcoes),
  patch: <T>(caminho: string, corpo: unknown, opcoes?: OpcoesRequisicao) =>
    requisitar<T>('PATCH', caminho, corpo, opcoes),
  delete: <T = void>(caminho: string, opcoes?: OpcoesRequisicao) =>
    requisitar<T>('DELETE', caminho, undefined, opcoes),
}
