// Cópia do que a API usa de `src/types/domain.ts` (a fonte de verdade). O build
// do programa não alcança arquivos fora de `server/src`; `test/dominio.test.ts`
// quebra o typecheck ou o teste se os dois divergirem.

export const PI_STATUSES = [
  'aberto',
  'contratacao_frete',
  'em_transito',
  'desembaraco',
  'carregamento',
  'encerramento',
  'cancelado',
] as const
export type PiStatus = (typeof PI_STATUSES)[number]

export const MODAIS = ['maritimo', 'rodoviario', 'aereo', 'ferroviario'] as const
export type Modal = (typeof MODAIS)[number]

export const TIPOS_CARGA = ['FCL', 'LCL'] as const
export type TipoCarga = (typeof TIPOS_CARGA)[number]

export const CANAIS_PARAMETRIZACAO = ['verde', 'amarelo', 'vermelho'] as const
export type CanalParametrizacao = (typeof CANAIS_PARAMETRIZACAO)[number]

export const UNIDADES_MEDIDA = ['unidade', 'kg', 'caixa', 'tonelada', 'litro', 'm3'] as const
export type UnidadeMedida = (typeof UNIDADES_MEDIDA)[number]

export const TIPOS_RELACIONAMENTO_EMPRESA = [
  'cliente',
  'exportador',
  'fornecedor_frete',
  'agente_carga',
  'transportador',
  'recinto',
] as const
export type TipoRelacionamentoEmpresa = (typeof TIPOS_RELACIONAMENTO_EMPRESA)[number]

export const PAPEIS_USUARIO = ['admin', 'desenvolvedor'] as const
export type PapelUsuario = (typeof PAPEIS_USUARIO)[number]

export const NUMERARIO_STATUSES = ['nao_liberado', 'liberado', 'pago', 'cancelado'] as const
export type NumerarioStatus = (typeof NUMERARIO_STATUSES)[number]

export const SEPARADORES_NUMERO_PI = ['hifen', 'nenhum'] as const
export type SeparadorNumeroPi = (typeof SEPARADORES_NUMERO_PI)[number]

export interface ContatoEmpresa {
  id: string
  nome: string
  telefone?: string
  email?: string
  ativo: boolean
}

export interface Empresa {
  id: string
  nomeFantasia: string
  razaoSocial: string
  tiposRelacionamento: TipoRelacionamentoEmpresa[]
  estrangeira: boolean
  cnpj?: string
  taxId?: string
  pais?: string
  site?: string
  telefone?: string
  email?: string
  contatos: ContatoEmpresa[]
  ativo: boolean
}

export interface Usuario {
  id: string
  nome: string
  email: string
  cargo?: string
  criadoEm: string
  ativo: boolean
  papel?: PapelUsuario
}

export interface Comentario {
  id: string
  autor: string
  usuarioId?: string
  texto: string
  criadoEm: string
  visivelNoPortal: boolean
  estagio?: PiStatus
  ativo: boolean
}

export interface Anexo {
  id: string
  nomeArquivo: string
  nomeOriginal?: string
  tipoMime?: string
  tamanhoBytes: number
  enviadoEm: string
  visivelNoPortal: boolean
  url?: string
}

export interface ItemTributo {
  descricao: string
  valor: number
}

export interface Produto {
  id: string
  nome: string
  quantidade: number
  unidadeMedida: UnidadeMedida
}

export interface TributoCatalogo {
  id: string
  nome: string
  ativo: boolean
  padrao: boolean
}

export interface DadosBancarios {
  banco: string
  agencia: string
  conta: string
  pix: string
}

export interface Numerario {
  invoice: string
  cotacaoMoeda: number
  tributos: ItemTributo[]
  status: NumerarioStatus
}

export interface PreferenciasSistema {
  separadorNumeroPi: SeparadorNumeroPi
  proximoNumeroPi: number
}

export interface ConfiguracaoSeguranca {
  otpValidadeMin: number
  sessaoLinkDuracaoMin: number
  otpTentativas: number
  otpIntervaloEnvioSeg: number
  otpEnviosPorHora: number
  linkValidadeDiasPosEncerramento: number
  atualizadoEm?: string
  atualizadoPor?: string
}

export const LIMITES_CONFIGURACAO_SEGURANCA = {
  otpValidadeMin: { min: 1, max: 30, padrao: 5 },
  sessaoLinkDuracaoMin: { min: 15, max: 720, padrao: 240 },
  otpTentativas: { min: 3, max: 10, padrao: 5 },
  otpIntervaloEnvioSeg: { min: 30, max: 600, padrao: 60 },
  otpEnviosPorHora: { min: 1, max: 20, padrao: 5 },
  linkValidadeDiasPosEncerramento: { min: 1, max: 365, padrao: 30 },
}

export interface EmpresaConfig {
  nome: string
  razaoSocial: string
  cnpj: string
  responsavel: string
  endereco: string
  email: string
  telefone: string
  dadosBancarios: DadosBancarios
  logoHorizontalUrl?: string
  iconeUrl?: string
}

export interface ProcessoImportacao {
  id: string
  numero: string
  clienteId: string
  status: PiStatus
  modal: Modal
  fornecedoresCotadosIds?: string[]
  fornecedorFreteId?: string
  exportadorId?: string
  referenciaCliente?: string
  licencaImportacao?: boolean
  tipoCarga?: TipoCarga
  navio?: string
  origem?: string
  destino?: string
  previsaoEmbarque?: string
  previsaoChegada?: string
  hblHawb?: string
  conhecimentoEmbarque?: string
  dataLiberacaoMapa?: string
  dataChegada?: string
  dataPresencaCarga?: string
  numerario?: Numerario
  numerarioEnviadoEm?: string
  numerarioPagoEm?: string
  numeroDi?: string
  dataCi?: string
  dataSiscargo?: string
  dataIcms?: string
  canalParametrizacao?: CanalParametrizacao
  dataEncerramento?: string
  produtos: Produto[]
  criadoEm: string
  atualizadoEm: string
  comentarios: Comentario[]
  anexos: Anexo[]
}
