// Tipos das tabelas para o Kysely. A referência é db/migrations/; booleanos são
// 0/1 e dinheiro, câmbio e quantidade são inteiros escalados (docs/04).
import type { Generated } from 'kysely'
import type {
  CanalParametrizacao,
  Modal,
  NumerarioStatus,
  PapelUsuario,
  PiStatus,
  SeparadorNumeroPi,
  TipoCarga,
  TipoRelacionamentoEmpresa,
  UnidadeMedida,
} from '../dominio.js'

export interface Banco {
  empresas: {
    id: string
    nome_fantasia: string
    razao_social: string
    estrangeira: Generated<number>
    cnpj: string | null
    tax_id: string | null
    pais: string | null
    site: string | null
    telefone: string | null
    email: string | null
    ativo: Generated<number>
    criado_em: Generated<string>
    atualizado_em: Generated<string>
  }
  empresa_relacionamentos: {
    empresa_id: string
    tipo: TipoRelacionamentoEmpresa
  }
  contatos_empresa: {
    id: string
    empresa_id: string
    nome: string
    telefone: string | null
    email: string | null
    ordem: Generated<number>
    ativo: Generated<number>
  }
  empresa_config: {
    id: number
    nome: Generated<string>
    razao_social: Generated<string>
    cnpj: Generated<string>
    responsavel: Generated<string>
    endereco: Generated<string>
    email: Generated<string>
    telefone: Generated<string>
    banco: Generated<string>
    agencia: Generated<string>
    conta: Generated<string>
    pix: Generated<string>
    logo_horizontal_caminho: string | null
    icone_caminho: string | null
    atualizado_em: Generated<string>
  }
  preferencias_sistema: {
    id: number
    separador_numero_pi: Generated<SeparadorNumeroPi>
  }
  usuarios: {
    id: string
    nome: string
    email: string
    cargo: string | null
    papel: Generated<PapelUsuario>
    auth_id: string | null
    ativo: Generated<number>
    criado_em: Generated<string>
  }
  configuracao_seguranca: {
    id: number
    otp_validade_min: Generated<number>
    sessao_link_duracao_min: Generated<number>
    otp_tentativas: Generated<number>
    otp_intervalo_envio_seg: Generated<number>
    otp_envios_por_hora: Generated<number>
    link_validade_dias_pos_encerramento: Generated<number>
    atualizado_em: string | null
    atualizado_por: string | null
  }
  auditoria: {
    id: string
    criado_em: Generated<string>
    usuario_id: string | null
    grupo: PapelUsuario | null
    acao: string
    entidade: string
    entidade_id: string | null
    valor_anterior: string | null
    valor_novo: string | null
    ip_truncado: string | null
  }
  pi_contador: {
    id: number
    ultimo_numero: Generated<number>
  }
  processos: {
    id: string
    numero: string
    cliente_id: string
    status: Generated<PiStatus>
    modal: Modal
    exportador_id: string | null
    referencia_cliente: string | null
    fornecedor_frete_id: string | null
    licenca_importacao: number | null
    tipo_carga: TipoCarga | null
    navio: string | null
    origem: string | null
    destino: string | null
    previsao_embarque: string | null
    previsao_chegada: string | null
    hbl_hawb: string | null
    conhecimento_embarque: string | null
    data_liberacao_mapa: string | null
    data_chegada: string | null
    data_presenca_carga: string | null
    numerario_enviado_em: string | null
    numerario_pago_em: string | null
    numero_di: string | null
    data_ci: string | null
    data_siscargo: string | null
    data_icms: string | null
    data_encerramento: string | null
    canal_parametrizacao: CanalParametrizacao | null
    link_token_version: Generated<number>
    criado_em: Generated<string>
    atualizado_em: Generated<string>
  }
  processo_fornecedores_cotados: {
    processo_id: string
    empresa_id: string
  }
  processo_produtos: {
    id: string
    processo_id: string
    nome: string
    quantidade_milesimos: Generated<number>
    unidade_medida: Generated<UnidadeMedida>
    ordem: Generated<number>
  }
  numerarios: {
    id: string
    processo_id: string
    invoice: Generated<string>
    cotacao_moeda_e4: Generated<number>
    status: Generated<NumerarioStatus>
  }
  tributos_catalogo: {
    id: string
    nome: string
    ativo: Generated<number>
    padrao: Generated<number>
  }
  numerario_tributos: {
    id: string
    numerario_id: string
    descricao: string
    valor_centavos: Generated<number>
    tributo_catalogo_id: string | null
    ordem: Generated<number>
  }
  comentarios: {
    id: string
    processo_id: string
    autor: string
    usuario_id: string | null
    texto: string
    criado_em: Generated<string>
    visivel_no_portal: Generated<number>
    estagio: PiStatus | null
    ativo: Generated<number>
  }
  anexos: {
    id: string
    processo_id: string
    nome_arquivo: string
    nome_original: string | null
    tipo_mime: string | null
    tamanho_bytes: number
    enviado_em: Generated<string>
    visivel_no_portal: Generated<number>
    caminho_arquivo: string
  }
}
