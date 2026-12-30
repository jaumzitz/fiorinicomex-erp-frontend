/**
 * Transforma os eventos da auditoria do PI (nomes internos de campo e valores
 * crus) em texto legível. Funções puras: quem resolve empresa e número do PI
 * vem por parâmetro.
 */
import { formatarData } from '@/lib/date'
import { formatarTamanho } from '@/lib/utils'
import type { BuscarEmpresa } from '@/store/EmpresasCadastradasContext'
import {
  ACAO_AUDITORIA_LABELS,
  NUMERARIO_STATUS_LABELS,
  PI_STATUS_LABELS,
  type AcaoAuditoria,
  type EventoAuditoria,
} from '@/types/domain'

export interface ContextoAuditoria {
  buscarEmpresa: BuscarEmpresa
  formatarPi: (numero: string) => string
}

export type ValorAuditoria =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'tributos'; itens: { descricao: string; valor: string }[] }

export interface LinhaAuditoria {
  campo: string
  rotulo: string
  /** `null` quando só há um valor a mostrar. */
  antes: ValorAuditoria | null
  depois: ValorAuditoria
}

/** Na ordem em que aparecem; campos fora da lista vêm depois, com o nome cru. */
const ROTULOS_CAMPOS: Record<string, string> = {
  numero: 'Número',
  clienteId: 'Cliente',
  status: 'Status',
  numeroDi: 'Nº DI',
  invoice: 'Invoice',
  cotacaoMoeda: 'Cotação moeda',
  tributos: 'Tributos / Despesas',
  numerarioEnviadoEm: 'Data de emissão',
  numerarioPagoEm: 'Data de pagamento',
  visivelNoPortal: 'Visível no portal',
  tipoMime: 'Tipo de arquivo',
  tamanhoBytes: 'Tamanho',
}

const ORDEM_CAMPOS = Object.keys(ROTULOS_CAMPOS)

const TIPOS_ARQUIVO: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/png': 'Imagem PNG',
  'image/jpeg': 'Imagem JPEG',
  'image/webp': 'Imagem WebP',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Planilha XLSX',
  'application/vnd.ms-excel': 'Planilha XLS',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Documento DOCX',
  'text/csv': 'CSV',
  'application/xml': 'XML',
  'text/xml': 'XML',
}

export function rotuloAcao(acao: string): string {
  return ACAO_AUDITORIA_LABELS[acao as AcaoAuditoria] ?? acao
}

const texto = (t: string): ValorAuditoria => ({ tipo: 'texto', texto: t })

const ehObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const moeda = (valor: unknown, casas = 2) =>
  Number(valor).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: casas,
  })

function formatarValor(
  acao: string,
  campo: string,
  valor: unknown,
  { buscarEmpresa, formatarPi }: ContextoAuditoria,
): ValorAuditoria {
  if (valor === null || valor === undefined || valor === '') return texto('(vazio)')

  if (campo === 'tributos' && Array.isArray(valor)) {
    if (valor.length === 0) return texto('Nenhum')
    return {
      tipo: 'tributos',
      itens: valor.filter(ehObjeto).map((item) => ({
        descricao: String(item.descricao || '(sem descrição)'),
        valor: moeda(item.valor),
      })),
    }
  }
  if (typeof valor === 'boolean') return texto(valor ? 'Sim' : 'Não')

  if (typeof valor === 'string') {
    // `status` é o do numerário nos eventos de numerário e o do PI nos demais.
    if (campo === 'status') {
      const rotulos: Record<string, string> = acao.startsWith('numerario.')
        ? NUMERARIO_STATUS_LABELS
        : PI_STATUS_LABELS
      return texto(rotulos[valor] ?? valor)
    }
    if (campo === 'clienteId') {
      return texto(buscarEmpresa(valor)?.nomeFantasia ?? 'Empresa não encontrada')
    }
    if (campo === 'numero') return texto(formatarPi(valor))
    if (campo === 'tipoMime') return texto(TIPOS_ARQUIVO[valor] ?? valor)
    // Só os campos de data: um nº de DI ou uma invoice podem ter esse formato.
    if (/(Em$|^data|^previsao)/.test(campo)) return texto(formatarData(valor))
    return texto(valor)
  }

  if (typeof valor === 'number') {
    if (campo === 'cotacaoMoeda') return texto(moeda(valor, 4))
    if (campo === 'tamanhoBytes') return texto(formatarTamanho(valor))
    return texto(valor.toLocaleString('pt-BR'))
  }

  return texto(JSON.stringify(valor))
}

export function linhasDoEvento(
  evento: EventoAuditoria,
  contexto: ContextoAuditoria,
): LinhaAuditoria[] {
  const { acao } = evento
  // A exclusão do numerário guarda o documento inteiro num campo só.
  const mudancas = evento.mudancas.flatMap((mudanca) =>
    mudanca.campo === 'excluido' && ehObjeto(mudanca.depois)
      ? Object.entries(mudanca.depois).map(([campo, depois]) => ({ campo, antes: null, depois }))
      : [mudanca],
  )
  const posicao = (campo: string) => {
    const i = ORDEM_CAMPOS.indexOf(campo)
    return i === -1 ? ORDEM_CAMPOS.length : i
  }

  return mudancas
    .sort((a, b) => posicao(a.campo) - posicao(b.campo))
    .map(({ campo, antes, depois }) => {
      const formatar = (valor: unknown) => formatarValor(acao, campo, valor, contexto)
      const linha = { campo, rotulo: ROTULOS_CAMPOS[campo] ?? campo }
      // Numa exclusão só existe o que havia antes.
      if (acao.endsWith('.excluido') && depois === null && antes !== null) {
        return { ...linha, antes: null, depois: formatar(antes) }
      }
      // Sem valor anterior só se mostra o novo, exceto no dado avulso do PI, em
      // que "estava vazio" é informação.
      const comAntes = antes !== null || acao === 'processo.atualizado'
      return { ...linha, antes: comAntes ? formatar(antes) : null, depois: formatar(depois) }
    })
}
