/**
 * Escritas na API (docs/07-contrato-api.md):
 * - uma por vez em cada entidade, na ordem pedida: cada resposta traz a
 *   entidade inteira, e uma resposta atrasada não pode desfazer a seguinte;
 * - a falha vira aviso na tela e a promessa devolve `null`. Ninguém aplica
 *   valor otimista: a tela só muda com o que o servidor devolveu.
 */
import { avisar } from '@/lib/avisos'
import { ErroApi, servidorForaDoAr } from './cliente'

/** Recusa decidida no front, com a mensagem já pronta para o usuário. */
export class ErroDeTela extends Error {}

const filas = new Map<string, Promise<void>>()
let aguardando = 0
let enviandoArquivos = 0
/** Muda ao encerrar a sessão: o que sobrou na fila não roda sob a próxima. */
let geracao = 0
const camposNaoSalvos = new Map<object, string | undefined>()

const nada = () => {}

function naFila<T>(chave: string, tarefa: () => Promise<T>): Promise<T> {
  const anterior = filas.get(chave)
  let atual: Promise<T>
  if (anterior) {
    aguardando++
    atual = anterior.then(() => {
      aguardando--
      return tarefa()
    })
  } else {
    // Fila livre: começa já, sem esperar. É o que permite a requisição sair
    // mesmo quando o pedido vem do fechamento da aba.
    atual = tarefa()
  }
  const fim: Promise<void> = atual.then(nada, nada).then(() => {
    if (filas.get(chave) === fim) filas.delete(chave)
  })
  filas.set(chave, fim)
  return atual
}

/**
 * Enfileira a escrita. Em falha, avisa o usuário, chama `aoFalhar` (recarregar a
 * entidade, para o caso de a escrita ter acontecido sem resposta) e devolve `null`.
 */
export function gravar<T>(
  chave: string,
  tarefa: () => Promise<T>,
  aoFalhar?: () => Promise<unknown>,
): Promise<T | null> {
  const pedida = geracao
  return naFila(chave, async () => {
    if (pedida !== geracao) return null
    try {
      return await tarefa()
    } catch (erro) {
      avisar(mensagemDeErro(erro))
      await aoFalhar?.().catch(nada)
      return null
    }
  })
}

/** Espera as escritas já pedidas para a entidade, para uma leitura que precisa vê-las. */
export const aguardarFila = (chave: string) => filas.get(chave) ?? Promise.resolve()

/** Marca os campos do numerário de um PI, para não liberar com valor não salvo. */
export const grupoNumerario = (processoId: string) => `numerario:${processoId}`

/** Campos cujo texto digitado não foi salvo (ver `useRascunho`). */
export function marcarNaoSalvo(campo: object, naoSalvo: boolean, grupo?: string) {
  if (naoSalvo) camposNaoSalvos.set(campo, grupo)
  else camposNaoSalvos.delete(campo)
}

export function haNaoSalvo(grupo?: string) {
  if (grupo === undefined) return camposNaoSalvos.size > 0
  return [...camposNaoSalvos.values()].includes(grupo)
}

/** `true` se há escrita que se perderia ao fechar a página. */
export const haEscritaNaFila = () => aguardando > 0 || enviandoArquivos > 0

/** Upload não sobrevive ao fechamento da aba (não há `keepalive` para arquivos). */
export async function enviandoArquivo<T>(envio: () => Promise<T>): Promise<T> {
  enviandoArquivos++
  try {
    return await envio()
  } finally {
    enviandoArquivos--
  }
}

/**
 * Antes de encerrar a sessão: deixa as escritas pendentes terminarem (com teto) e
 * descarta as que ainda não tiverem começado.
 */
export async function aguardarEscritas(maximoMs = 5_000) {
  if (filas.size > 0) {
    await Promise.race([
      Promise.all(filas.values()),
      new Promise<void>((resolve) => setTimeout(resolve, maximoMs)),
    ])
  }
  geracao++
}

/**
 * Num `PATCH`, `null` limpa o campo e ausente não mexe. Uma chave presente com
 * `undefined` quer dizer "limpar", mas o JSON a descartaria: vira `null`.
 */
export function corpoPatch(patch: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(patch).map(([chave, valor]) => [chave, valor === undefined ? null : valor]),
  )
}

const NOMES_CAMPOS: Record<string, string> = {
  nome: 'Nome',
  nomeFantasia: 'Nome fantasia',
  razaoSocial: 'Razão social',
  tiposRelacionamento: 'Tipo de relacionamento',
  cnpj: 'CNPJ',
  taxId: 'Tax ID',
  pais: 'País',
  site: 'Site',
  telefone: 'Telefone',
  email: 'E-mail',
  cargo: 'Cargo',
  papel: 'Papel',
  responsavel: 'Responsável',
  endereco: 'Endereço',
  banco: 'Banco',
  agencia: 'Agência',
  conta: 'Conta',
  pix: 'PIX',
  texto: 'Comentário',
  quantidade: 'Quantidade',
  valor: 'Valor',
  descricao: 'Descrição',
  invoice: 'Invoice',
  cotacaoMoeda: 'Cotação da moeda',
  proximoNumeroPi: 'Próximo Nº PI',
  clienteId: 'Cliente',
  exportadorId: 'Exportador',
  fornecedorFreteId: 'Fornecedor de frete',
  fornecedoresCotadosIds: 'Fornecedores cotados',
  referenciaCliente: 'Referência do cliente',
  origem: 'Origem',
  destino: 'Destino',
  navio: 'Navio',
  hblHawb: 'HBL / HAWB',
  conhecimentoEmbarque: 'CE Mercante',
  numeroDi: 'Nº DI',
  nomeArquivo: 'Nome do anexo',
  arquivo: 'O arquivo',
  tiposPermitidos: 'Tipos permitidos',
  tamanhoMaximoMb: 'Tamanho máximo',
}

const MOTIVOS: Record<string, string> = {
  obrigatorio: 'é obrigatório',
  tipo_invalido: 'tem um valor inválido',
  formato_invalido: 'está em formato inválido',
  valor_invalido: 'tem um valor inválido',
  abaixo_do_minimo: 'está abaixo do mínimo permitido',
  acima_do_maximo: 'passa do limite permitido',
  campo_nao_permitido: 'não pode ser alterado',
  empresa_invalida: 'precisa ser uma empresa ativa com o papel correspondente',
  fornecedor_nao_cotado: 'precisa estar entre os fornecedores cotados',
  tipo_nao_permitido: 'é de um tipo não aceito',
  arquivo_vazio: 'está vazio',
  imagem_invalida: 'não é uma imagem válida',
}

const MENSAGENS_POR_CODIGO: Record<string, string> = {
  cnpj_duplicado: 'Já existe uma empresa com este CNPJ.',
  email_duplicado: 'Já existe um usuário com este e-mail.',
  auto_inativacao: 'Você não pode inativar a si mesmo.',
  ultimo_admin: 'O sistema precisa de pelo menos um administrador ativo.',
  transicao_invalida: 'O estado do numerário não permite esta operação.',
  nao_encontrado: 'O item não existe mais. Recarregue a página.',
  proibido: 'Seu papel não permite esta operação.',
  origem_invalida: 'O servidor recusou este endereço. Abra o sistema pelo endereço configurado.',
}

export function mensagemDeErro(erro: unknown, prefixo = 'Não foi salvo'): string {
  if (erro instanceof ErroDeTela) return erro.message
  if (!(erro instanceof ErroApi)) {
    return 'Algo deu errado. Recarregue a página e confira o que foi salvo.'
  }
  if (servidorForaDoAr(erro)) {
    return `${prefixo}: o servidor não respondeu. Verifique a conexão e tente de novo.`
  }
  if (erro.tipo === 'timeout') {
    return 'O servidor demorou demais para responder. Confira se a alteração foi salva.'
  }
  if (erro.codigo === 'validacao' && erro.campos?.length) {
    const problemas = erro.campos.map(({ campo, motivo }) => {
      const nome = campo.split('.').pop() ?? campo
      return `${NOMES_CAMPOS[nome] ?? nome} ${MOTIVOS[motivo] ?? 'foi recusado'}`
    })
    return `${prefixo}. ${problemas.join('; ')}.`
  }
  return `${prefixo}. ${MENSAGENS_POR_CODIGO[erro.codigo ?? ''] ?? erro.message}`
}
