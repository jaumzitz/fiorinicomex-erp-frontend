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

export const PI_STATUS_LABELS: Record<PiStatus, string> = {
  aberto: 'Aberto',
  contratacao_frete: 'Contratação de Frete',
  em_transito: 'Em Trânsito',
  desembaraco: 'Desembaraço',
  carregamento: 'Carregamento',
  encerramento: 'Encerramento',
  cancelado: 'Cancelado',
}

export type Modal = 'maritimo' | 'rodoviario' | 'aereo' | 'ferroviario'

export const MODAL_LABELS: Record<Modal, string> = {
  maritimo: 'Marítimo',
  rodoviario: 'Rodoviário',
  aereo: 'Aéreo',
  ferroviario: 'Ferroviário',
}

export type TipoCarga = 'FCL' | 'LCL'

export const TIPO_CARGA_LABELS: Record<TipoCarga, string> = {
  FCL: 'FCL — Container fechado',
  LCL: 'LCL — Carga consolidada',
}

/** Nível de fiscalização aplicado pela Receita Federal na análise documental — só é conhecido depois que a DI é registrada. */
export const CANAIS_PARAMETRIZACAO = ['verde', 'amarelo', 'vermelho'] as const

export type CanalParametrizacao = (typeof CANAIS_PARAMETRIZACAO)[number]

export const CANAL_PARAMETRIZACAO_LABELS: Record<CanalParametrizacao, string> = {
  verde: 'Verde',
  amarelo: 'Amarelo',
  vermelho: 'Vermelho',
}

export const UNIDADES_MEDIDA = ['unidade', 'kg', 'caixa', 'tonelada', 'litro', 'm3'] as const

export type UnidadeMedida = (typeof UNIDADES_MEDIDA)[number]

export const UNIDADE_MEDIDA_LABELS: Record<UnidadeMedida, string> = {
  unidade: 'Unidade',
  kg: 'Kg',
  caixa: 'Caixa',
  tonelada: 'Tonelada',
  litro: 'Litro',
  m3: 'm³',
}

export const TIPOS_RELACIONAMENTO_EMPRESA = [
  'cliente',
  'exportador',
  'fornecedor_frete',
  'agente_carga',
  'transportador',
  'recinto',
] as const

export type TipoRelacionamentoEmpresa = (typeof TIPOS_RELACIONAMENTO_EMPRESA)[number]

export const TIPO_RELACIONAMENTO_EMPRESA_LABELS: Record<TipoRelacionamentoEmpresa, string> = {
  cliente: 'Cliente',
  exportador: 'Exportador',
  fornecedor_frete: 'Fornecedor de frete',
  agente_carga: 'Agente de carga',
  transportador: 'Transportador',
  recinto: 'Recinto',
}

export interface ContatoEmpresa {
  id: string
  nome: string
  telefone?: string
  email?: string
  /** Soft delete — contato inativo some das listagens mas nunca é removido. */
  ativo: boolean
}

export interface Empresa {
  id: string
  nomeFantasia: string
  razaoSocial: string
  tiposRelacionamento: TipoRelacionamentoEmpresa[]
  /** Empresa brasileira (false, usa cnpj) ou estrangeira (true, usa taxId + pais). */
  estrangeira: boolean
  cnpj?: string
  /** Identificador fiscal equivalente ao CNPJ para empresas estrangeiras (ex.: Tax ID/EIN nos EUA, VAT number na UE). */
  taxId?: string
  pais?: string
  site?: string
  telefone?: string
  email?: string
  contatos: ContatoEmpresa[]
  /** Soft delete — empresa inativa some das listagens/sugestões mas nunca é removida. */
  ativo: boolean
}

/**
 * Papéis internos (`usuarios.papel`). Ver docs/06-seguranca.md, seção 1.1.
 */
export const PAPEIS_USUARIO = ['admin', 'desenvolvedor'] as const

export type PapelUsuario = (typeof PAPEIS_USUARIO)[number]

export const PAPEL_USUARIO_LABELS: Record<PapelUsuario, string> = {
  admin: 'Administrador',
  desenvolvedor: 'Desenvolvedor',
}

export interface Usuario {
  id: string
  nome: string
  email: string
  cargo?: string
  /** Instante ISO 8601, do servidor. */
  criadoEm: string
  /** Soft delete — usuário inativo perde o acesso mas nunca é removido. */
  ativo: boolean
  /** Papel interno. Ausente = `admin` (padrão do banco). */
  papel?: PapelUsuario
}

export interface Comentario {
  id: string
  /** Nome de exibição; a referência é `usuarioId`. */
  autor: string
  /** Autor como usuário do sistema (FK). Ausente em comentários legados. */
  usuarioId?: string
  texto: string
  /** Instante ISO 8601, do servidor. */
  criadoEm: string
  visivelNoPortal: boolean
  estagio?: PiStatus
  /** Soft delete — comentário inativo some da timeline mas nunca é removido. */
  ativo: boolean
}

export interface Anexo {
  id: string
  /** Nome de exibição, editável depois do upload (no banco: sanitizado). */
  nomeArquivo: string
  /** Nome exatamente como enviado pelo usuário (só leitura, auditoria). */
  nomeOriginal?: string
  /** Tipo MIME declarado/validado no upload (ex.: `application/pdf`). */
  tipoMime?: string
  /** Tamanho em bytes, `>= 0`. */
  tamanhoBytes: number
  /** Instante ISO 8601, do servidor. O arquivo é baixado por rota própria da API. */
  enviadoEm: string
  visivelNoPortal: boolean
}

/** Tipo de arquivo do catálogo fechado da API. */
export interface TipoAnexoCatalogo {
  chave: string
  rotulo: string
  extensoes: string[]
  mime: string
}

/** O que o upload de anexos aceita agora. */
export interface TiposAnexoAceitos {
  tipos: TipoAnexoCatalogo[]
  tamanhoMaximoMb: number
  tamanhoMaximoBytes: number
}

/** Escolha do administrador dentro do catálogo (tela `/admin/anexos`). */
export interface ConfiguracaoAnexos {
  tiposPermitidos: string[]
  tamanhoMaximoMb: number
  /** Teto fixo do servidor. */
  tetoMb: number
  catalogo: TipoAnexoCatalogo[]
  atualizadoEm?: string
  /** `Usuario.id` de quem alterou por último. */
  atualizadoPor?: string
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
  /** Único, sem diferenciar maiúsculas. */
  nome: string
  ativo: boolean
  /** Entra automaticamente em todo numerário novo (ver criarNumerario() em ProcessoDrawer.tsx). */
  padrao: boolean
}

export interface DadosBancarios {
  banco: string
  agencia: string
  conta: string
  pix: string
}

export const NUMERARIO_STATUSES = ['nao_liberado', 'liberado', 'pago', 'cancelado'] as const

export type NumerarioStatus = (typeof NUMERARIO_STATUSES)[number]

export const NUMERARIO_STATUS_LABELS: Record<NumerarioStatus, string> = {
  nao_liberado: 'Em digitação',
  liberado: 'Aguardando pagamento',
  pago: 'Pago',
  cancelado: 'Cancelado',
}

export interface Numerario {
  invoice: string
  cotacaoMoeda: number
  tributos: ItemTributo[]
  status: NumerarioStatus
}

/**
 * Ações da auditoria do PI que o front conhece. A API pode gravar ações novas,
 * por isso `EventoAuditoria.acao` é `string`.
 */
export const ACOES_AUDITORIA = [
  'processo.criado',
  'processo.status_alterado',
  'processo.atualizado',
  'numerario.gravado',
  'numerario.liberado',
  'numerario.liberacao_desfeita',
  'numerario.enviado',
  'numerario.pago',
  'numerario.excluido',
  'comentario.visibilidade_alterada',
  'anexo.enviado',
  'anexo.visibilidade_alterada',
  'anexo.excluido',
] as const

export type AcaoAuditoria = (typeof ACOES_AUDITORIA)[number]

export const ACAO_AUDITORIA_LABELS: Record<AcaoAuditoria, string> = {
  'processo.criado': 'PI criado',
  'processo.status_alterado': 'Status alterado',
  'processo.atualizado': 'Dado atualizado',
  'numerario.gravado': 'Numerário salvo',
  'numerario.liberado': 'Numerário liberado',
  'numerario.liberacao_desfeita': 'Liberação do numerário desfeita',
  'numerario.enviado': 'Numerário enviado',
  'numerario.pago': 'Numerário pago',
  'numerario.excluido': 'Numerário excluído',
  'comentario.visibilidade_alterada': 'Visibilidade de comentário no portal alterada',
  'anexo.enviado': 'Anexo enviado',
  'anexo.visibilidade_alterada': 'Visibilidade de anexo no portal alterada',
  'anexo.excluido': 'Anexo excluído',
}

export interface MudancaAuditoria {
  /** Nome interno do campo (`camelCase`). */
  campo: string
  /** `null` quando não havia valor. O formato depende do campo. */
  antes: unknown
  depois: unknown
}

export interface EventoAuditoria {
  id: string
  /** Instante ISO 8601, do servidor. */
  criadoEm: string
  acao: string
  entidade: 'processos' | 'comentarios' | 'anexos'
  entidadeId: string | null
  /** `null` = ação do sistema. O papel é o da época da ação. */
  autor: { id: string; nome: string; papel: PapelUsuario } | null
  mudancas: MudancaAuditoria[]
}

/** Página da auditoria do PI, do mais recente ao mais antigo. */
export interface PaginaAuditoria {
  itens: EventoAuditoria[]
  /** Opaco; `null` na última página. */
  proximoCursor: string | null
}

export const SEPARADORES_NUMERO_PI = ['hifen', 'nenhum'] as const

export type SeparadorNumeroPi = (typeof SEPARADORES_NUMERO_PI)[number]

export const SEPARADOR_NUMERO_PI_LABELS: Record<SeparadorNumeroPi, string> = {
  hifen: 'Hífen (-)',
  nenhum: 'Nenhum',
}

/**
 * Configuração de sistema (linha única), separada de EmpresaConfig porque
 * não é dado institucional — são preferências de comportamento do
 * front-end, não do perfil da empresa.
 */
export interface PreferenciasSistema {
  /** Formato de exibição do número do PI (PI-123 vs PI123). A busca sempre entende os dois formatos independente desta escolha. */
  separadorNumeroPi: SeparadorNumeroPi
  /**
   * Número que o próximo PI criado vai receber (ex.: continuar a numeração de
   * uma planilha). Nunca vale menos que o maior PI existente + 1. No banco é uma
   * sequence: pode haver saltos depois de um cadastro que falhou.
   */
  proximoNumeroPi: number
}

/**
 * Parâmetros de segurança do link/OTP (linha única, tela `/admin/seguranca`).
 * Política de sistema, não preferência de interface: nunca vai para
 * localStorage. Ver docs/06-seguranca.md, seção 2.5.
 */
export interface ConfiguracaoSeguranca {
  /** Validade do código OTP, em minutos. */
  otpValidadeMin: number
  /** Duração absoluta da sessão aberta pelo link, em minutos (não renova). */
  sessaoLinkDuracaoMin: number
  /** Tentativas por código antes de invalidá-lo. */
  otpTentativas: number
  /** Intervalo mínimo entre envios de OTP, em segundos. */
  otpIntervaloEnvioSeg: number
  /** Envios de OTP por hora, por PI e por contato. */
  otpEnviosPorHora: number
  /** Dias de validade do link após encerramento/cancelamento do PI. */
  linkValidadeDiasPosEncerramento: number
  /** Metadados de auditoria (preenchidos pelo servidor). */
  atualizadoEm?: string
  /** `Usuario.id` de quem alterou por último. */
  atualizadoPor?: string
}

export const CAMPOS_CONFIGURACAO_SEGURANCA = [
  'otpValidadeMin',
  'sessaoLinkDuracaoMin',
  'otpTentativas',
  'otpIntervaloEnvioSeg',
  'otpEnviosPorHora',
  'linkValidadeDiasPosEncerramento',
] as const

export type CampoConfiguracaoSeguranca = (typeof CAMPOS_CONFIGURACAO_SEGURANCA)[number]

export const CAMPO_CONFIGURACAO_SEGURANCA_LABELS: Record<CampoConfiguracaoSeguranca, string> = {
  otpValidadeMin: 'Validade do código (OTP)',
  sessaoLinkDuracaoMin: 'Duração da sessão do link',
  otpTentativas: 'Tentativas por código',
  otpIntervaloEnvioSeg: 'Intervalo mínimo entre envios',
  otpEnviosPorHora: 'Envios por hora (por PI e por contato)',
  linkValidadeDiasPosEncerramento: 'Validade do link após encerramento do PI',
}

/** Unidade em que cada campo é guardado (banco e API). */
export const CAMPO_CONFIGURACAO_SEGURANCA_UNIDADES: Record<CampoConfiguracaoSeguranca, string> = {
  otpValidadeMin: 'min',
  sessaoLinkDuracaoMin: 'min',
  otpTentativas: 'tentativas',
  otpIntervaloEnvioSeg: 's',
  otpEnviosPorHora: 'envios',
  linkValidadeDiasPosEncerramento: 'dias',
}

/**
 * Limites e padrões, inclusive (min <= valor <= max). Fonte única para a UI e
 * para a validação no servidor; espelham os CHECKs de
 * `configuracao_seguranca` (db/migrations). Fixos no código: a tela não os edita.
 */
export const LIMITES_CONFIGURACAO_SEGURANCA: Record<
  CampoConfiguracaoSeguranca,
  { min: number; max: number; padrao: number }
> = {
  otpValidadeMin: { min: 1, max: 30, padrao: 5 },
  sessaoLinkDuracaoMin: { min: 15, max: 720, padrao: 240 },
  otpTentativas: { min: 3, max: 10, padrao: 5 },
  otpIntervaloEnvioSeg: { min: 30, max: 600, padrao: 60 },
  otpEnviosPorHora: { min: 1, max: 20, padrao: 5 },
  linkValidadeDiasPosEncerramento: { min: 1, max: 365, padrao: 30 },
}

export const CONFIGURACAO_SEGURANCA_PADRAO: ConfiguracaoSeguranca = {
  otpValidadeMin: LIMITES_CONFIGURACAO_SEGURANCA.otpValidadeMin.padrao,
  sessaoLinkDuracaoMin: LIMITES_CONFIGURACAO_SEGURANCA.sessaoLinkDuracaoMin.padrao,
  otpTentativas: LIMITES_CONFIGURACAO_SEGURANCA.otpTentativas.padrao,
  otpIntervaloEnvioSeg: LIMITES_CONFIGURACAO_SEGURANCA.otpIntervaloEnvioSeg.padrao,
  otpEnviosPorHora: LIMITES_CONFIGURACAO_SEGURANCA.otpEnviosPorHora.padrao,
  linkValidadeDiasPosEncerramento:
    LIMITES_CONFIGURACAO_SEGURANCA.linkValidadeDiasPosEncerramento.padrao,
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
  /** FK para Empresa com tiposRelacionamento incluindo 'exportador'. */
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
  /** Só é conhecido depois que a DI é registrada. */
  canalParametrizacao?: CanalParametrizacao
  dataEncerramento?: string
  produtos: Produto[]
  /** Instantes ISO 8601, do servidor. */
  criadoEm: string
  atualizadoEm: string
  comentarios: Comentario[]
  anexos: Anexo[]
}
