// Processos (PI), produtos e comentários. Toda mutação devolve o
// `ProcessoImportacao` completo.
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { sql, type Kysely, type Updateable } from 'kysely'
import { z } from 'zod'
import {
  dataDoInstante,
  deCentavos,
  deE4,
  deMilesimos,
  paraMilesimos,
} from '../banco/conversao.js'
import type { Banco } from '../banco/tabelas.js'
import {
  CANAIS_PARAMETRIZACAO,
  MODAIS,
  PI_STATUSES,
  TIPOS_CARGA,
  UNIDADES_MEDIDA,
  type ProcessoImportacao,
  type TipoRelacionamentoEmpresa,
} from '../dominio.js'
import { auditar, buscarAtor, diferencas } from './auditoria.js'
import { invalido, naoEncontrado } from './erros.js'
import {
  dataOpcional,
  id,
  quantidade,
  semCorpo,
  textoLivre,
  textoObrigatorio,
  textoOpcional,
  validar,
} from './validacao.js'

function agrupar<T, R>(linhas: T[], chave: (linha: T) => string, mapear: (linha: T) => R) {
  const grupos = new Map<string, R[]>()
  for (const linha of linhas) {
    const grupo = grupos.get(chave(linha))
    if (grupo) grupo.push(mapear(linha))
    else grupos.set(chave(linha), [mapear(linha)])
  }
  return grupos
}

/** Todos os PIs, ou só um. Chamar dentro de uma transação, para a leitura ser consistente. */
export async function carregarProcessos(
  db: Kysely<Banco>,
  processoId?: string,
): Promise<ProcessoImportacao[]> {
  const um = processoId !== undefined
  const processos = await db
    .selectFrom('processos')
    .selectAll()
    .$if(um, (q) => q.where('id', '=', processoId!))
    .orderBy('criado_em', 'desc')
    .orderBy(sql`cast(substr(numero, 4) as integer)`, 'desc')
    .execute()
  const cotados = await db
    .selectFrom('processo_fornecedores_cotados')
    .selectAll()
    .$if(um, (q) => q.where('processo_id', '=', processoId!))
    .orderBy(sql`rowid`)
    .execute()
  const produtos = await db
    .selectFrom('processo_produtos')
    .selectAll()
    .$if(um, (q) => q.where('processo_id', '=', processoId!))
    .orderBy('ordem')
    .execute()
  const numerarios = await db
    .selectFrom('numerarios')
    .selectAll()
    .$if(um, (q) => q.where('processo_id', '=', processoId!))
    .execute()
  const tributos = await db
    .selectFrom('numerario_tributos as t')
    .innerJoin('numerarios as n', 'n.id', 't.numerario_id')
    .select(['t.numerario_id', 't.descricao', 't.valor_centavos'])
    .$if(um, (q) => q.where('n.processo_id', '=', processoId!))
    .orderBy('t.ordem')
    .execute()
  const comentarios = await db
    .selectFrom('comentarios')
    .selectAll()
    .$if(um, (q) => q.where('processo_id', '=', processoId!))
    .orderBy('criado_em')
    .orderBy(sql`rowid`)
    .execute()
  const anexos = await db
    .selectFrom('anexos')
    .selectAll()
    .$if(um, (q) => q.where('processo_id', '=', processoId!))
    .orderBy('enviado_em')
    .execute()

  const cotadosPor = agrupar(cotados, (c) => c.processo_id, (c) => c.empresa_id)
  const produtosPor = agrupar(produtos, (p) => p.processo_id, (p) => ({
    id: p.id,
    nome: p.nome,
    quantidade: deMilesimos(p.quantidade_milesimos),
    unidadeMedida: p.unidade_medida,
  }))
  const tributosPor = agrupar(tributos, (t) => t.numerario_id, (t) => ({
    descricao: t.descricao,
    valor: deCentavos(t.valor_centavos),
  }))
  const numerarioPor = new Map(
    numerarios.map((n) => [
      n.processo_id,
      {
        invoice: n.invoice,
        cotacaoMoeda: deE4(n.cotacao_moeda_e4),
        tributos: tributosPor.get(n.id) ?? [],
        status: n.status,
      },
    ]),
  )
  const comentariosPor = agrupar(comentarios, (c) => c.processo_id, (c) => ({
    id: c.id,
    autor: c.autor,
    usuarioId: c.usuario_id ?? undefined,
    texto: c.texto,
    criadoEm: dataDoInstante(c.criado_em),
    visivelNoPortal: c.visivel_no_portal === 1,
    estagio: c.estagio ?? undefined,
    ativo: c.ativo === 1,
  }))
  const anexosPor = agrupar(anexos, (a) => a.processo_id, (a) => ({
    id: a.id,
    nomeArquivo: a.nome_arquivo,
    nomeOriginal: a.nome_original ?? undefined,
    tipoMime: a.tipo_mime ?? undefined,
    tamanhoBytes: a.tamanho_bytes,
    enviadoEm: dataDoInstante(a.enviado_em),
    visivelNoPortal: a.visivel_no_portal === 1,
  }))

  // `undefined` não sai no JSON: opcional vazio chega ausente ao front.
  return processos.map((p) => ({
    id: p.id,
    numero: p.numero,
    clienteId: p.cliente_id,
    status: p.status,
    modal: p.modal,
    fornecedoresCotadosIds: cotadosPor.get(p.id),
    fornecedorFreteId: p.fornecedor_frete_id ?? undefined,
    exportadorId: p.exportador_id ?? undefined,
    referenciaCliente: p.referencia_cliente ?? undefined,
    licencaImportacao: p.licenca_importacao === null ? undefined : p.licenca_importacao === 1,
    tipoCarga: p.tipo_carga ?? undefined,
    navio: p.navio ?? undefined,
    origem: p.origem ?? undefined,
    destino: p.destino ?? undefined,
    previsaoEmbarque: p.previsao_embarque ?? undefined,
    previsaoChegada: p.previsao_chegada ?? undefined,
    hblHawb: p.hbl_hawb ?? undefined,
    conhecimentoEmbarque: p.conhecimento_embarque ?? undefined,
    dataLiberacaoMapa: p.data_liberacao_mapa ?? undefined,
    dataChegada: p.data_chegada ?? undefined,
    dataPresencaCarga: p.data_presenca_carga ?? undefined,
    numerario: numerarioPor.get(p.id),
    numerarioEnviadoEm: p.numerario_enviado_em ?? undefined,
    numerarioPagoEm: p.numerario_pago_em ?? undefined,
    numeroDi: p.numero_di ?? undefined,
    dataCi: p.data_ci ?? undefined,
    dataSiscargo: p.data_siscargo ?? undefined,
    dataIcms: p.data_icms ?? undefined,
    canalParametrizacao: p.canal_parametrizacao ?? undefined,
    dataEncerramento: p.data_encerramento ?? undefined,
    produtos: produtosPor.get(p.id) ?? [],
    criadoEm: dataDoInstante(p.criado_em),
    atualizadoEm: dataDoInstante(p.atualizado_em),
    comentarios: comentariosPor.get(p.id) ?? [],
    anexos: anexosPor.get(p.id) ?? [],
  }))
}

export async function carregarProcesso(db: Kysely<Banco>, processoId: string) {
  const [processo] = await carregarProcessos(db, processoId)
  if (!processo) throw naoEncontrado()
  return processo
}

export async function exigirProcesso(db: Kysely<Banco>, processoId: string) {
  const linha = await db
    .selectFrom('processos')
    .selectAll()
    .where('id', '=', processoId)
    .executeTakeFirst()
  if (!linha) throw naoEncontrado()
  return linha
}

/** A empresa escolhida precisa estar ativa e ter o papel certo. */
async function exigirEmpresa(
  db: Kysely<Banco>,
  campo: string,
  empresaId: string,
  tipo: TipoRelacionamentoEmpresa,
) {
  const achada = await db
    .selectFrom('empresas as e')
    .innerJoin('empresa_relacionamentos as r', 'r.empresa_id', 'e.id')
    .select('e.id')
    .where('e.id', '=', empresaId)
    .where('e.ativo', '=', 1)
    .where('r.tipo', '=', tipo)
    .executeTakeFirst()
  if (!achada) throw invalido(campo, 'empresa_invalida')
}

const esquemaCriar = z.strictObject({ clienteId: id, modal: z.enum(MODAIS) })

const idOpcional = id.or(z.literal('')).nullable().transform((v) => v || null).optional()

const esquemaPatch = z.strictObject({
  exportadorId: idOpcional,
  fornecedorFreteId: idOpcional,
  /** Substitui o conjunto inteiro. */
  fornecedoresCotadosIds: z.array(id).max(200).nullable().optional(),
  referenciaCliente: textoOpcional(200),
  licencaImportacao: z.boolean().nullable().optional(),
  tipoCarga: z.enum(TIPOS_CARGA).nullable().optional(),
  modal: z.enum(MODAIS).optional(),
  navio: textoOpcional(200),
  origem: textoOpcional(200),
  destino: textoOpcional(200),
  previsaoEmbarque: dataOpcional,
  previsaoChegada: dataOpcional,
  hblHawb: textoOpcional(100),
  conhecimentoEmbarque: textoOpcional(100),
  dataLiberacaoMapa: dataOpcional,
  dataChegada: dataOpcional,
  dataPresencaCarga: dataOpcional,
  numerarioEnviadoEm: dataOpcional,
  numerarioPagoEm: dataOpcional,
  numeroDi: textoOpcional(100),
  dataCi: dataOpcional,
  dataSiscargo: dataOpcional,
  dataIcms: dataOpcional,
  canalParametrizacao: z.enum(CANAIS_PARAMETRIZACAO).nullable().optional(),
  dataEncerramento: dataOpcional,
})

/** Colunas cuja mudança entra na auditoria. */
const AUDITADAS = ['numerario_enviado_em', 'numerario_pago_em', 'numero_di'] as const

async function atualizarProcesso(
  db: Kysely<Banco>,
  processoId: string,
  patch: z.output<typeof esquemaPatch>,
) {
  const atual = await exigirProcesso(db, processoId)
  const cotadosAtuais = (
    await db
      .selectFrom('processo_fornecedores_cotados')
      .select('empresa_id')
      .where('processo_id', '=', processoId)
      .execute()
  ).map((c) => c.empresa_id)

  if (patch.exportadorId && patch.exportadorId !== atual.exportador_id) {
    await exigirEmpresa(db, 'exportadorId', patch.exportadorId, 'exportador')
  }

  const cotadosNovos =
    patch.fornecedoresCotadosIds === undefined
      ? cotadosAtuais
      : [...new Set(patch.fornecedoresCotadosIds ?? [])]
  const incluidos = cotadosNovos.filter((f) => !cotadosAtuais.includes(f))
  const removidos = cotadosAtuais.filter((f) => !cotadosNovos.includes(f))
  for (const fornecedor of incluidos) {
    await exigirEmpresa(db, 'fornecedoresCotadosIds', fornecedor, 'fornecedor_frete')
  }

  // O fornecedor aceito precisa estar entre os cotados. Tirar a cotação do
  // aceito o desfaz (mesmo comportamento da tela).
  let freteId = patch.fornecedorFreteId
  if (freteId === undefined) {
    if (atual.fornecedor_frete_id && removidos.includes(atual.fornecedor_frete_id)) freteId = null
  } else if (freteId && freteId !== atual.fornecedor_frete_id) {
    if (!cotadosNovos.includes(freteId)) throw invalido('fornecedorFreteId', 'fornecedor_nao_cotado')
    await exigirEmpresa(db, 'fornecedorFreteId', freteId, 'fornecedor_frete')
  } else if (freteId && removidos.includes(freteId)) {
    throw invalido('fornecedorFreteId', 'fornecedor_nao_cotado')
  }

  // Lista explícita: nada além disto chega ao banco.
  const colunas: Updateable<Banco['processos']> = {
    exportador_id: patch.exportadorId,
    fornecedor_frete_id: freteId,
    referencia_cliente: patch.referenciaCliente,
    licenca_importacao:
      typeof patch.licencaImportacao === 'boolean'
        ? Number(patch.licencaImportacao)
        : patch.licencaImportacao,
    tipo_carga: patch.tipoCarga,
    modal: patch.modal,
    navio: patch.navio,
    origem: patch.origem,
    destino: patch.destino,
    previsao_embarque: patch.previsaoEmbarque,
    previsao_chegada: patch.previsaoChegada,
    hbl_hawb: patch.hblHawb,
    conhecimento_embarque: patch.conhecimentoEmbarque,
    data_liberacao_mapa: patch.dataLiberacaoMapa,
    data_chegada: patch.dataChegada,
    data_presenca_carga: patch.dataPresencaCarga,
    numerario_enviado_em: patch.numerarioEnviadoEm,
    numerario_pago_em: patch.numerarioPagoEm,
    numero_di: patch.numeroDi,
    data_ci: patch.dataCi,
    data_siscargo: patch.dataSiscargo,
    data_icms: patch.dataIcms,
    canal_parametrizacao: patch.canalParametrizacao,
    data_encerramento: patch.dataEncerramento,
  }
  const mudou = diferencas(atual as Updateable<Banco['processos']>, colunas)
  if (mudou) {
    await db.updateTable('processos').set(mudou.depois).where('id', '=', processoId).execute()
  }

  if (removidos.length > 0) {
    await db
      .deleteFrom('processo_fornecedores_cotados')
      .where('processo_id', '=', processoId)
      .where('empresa_id', 'in', removidos)
      .execute()
  }
  for (const empresa_id of incluidos) {
    await db
      .insertInto('processo_fornecedores_cotados')
      .values({ processo_id: processoId, empresa_id })
      .execute()
  }

  if (mudou) {
    const sensiveis = AUDITADAS.filter((c) => c in mudou.depois)
    if (sensiveis.length > 0) {
      await auditar(db, {
        acao: 'processo.atualizado',
        entidade: 'processo',
        entidadeId: processoId,
        antes: Object.fromEntries(sensiveis.map((c) => [c, mudou.antes[c]])),
        depois: Object.fromEntries(sensiveis.map((c) => [c, mudou.depois[c]])),
      })
    }
  }
}

const esquemaProduto = z.strictObject({
  nome: textoLivre(300),
  quantidade,
  unidadeMedida: z.enum(UNIDADES_MEDIDA),
})

const esquemaComentario = z.strictObject({
  texto: textoObrigatorio(5000),
  visivelNoPortal: z.boolean().default(false),
  estagio: z.enum(PI_STATUSES).nullable().optional(),
})

const esquemaComentarioPatch = z.strictObject({
  texto: textoObrigatorio(5000).optional(),
  visivelNoPortal: z.boolean().optional(),
})

type Item<C extends string> = { Params: { id: string } & Record<C, string> }

export function rotasProcessos(app: FastifyInstance, db: Kysely<Banco>): void {
  /** Executa a escrita e devolve o PI atualizado, na mesma transação. */
  const gravar = (processoId: string, escrita: (trx: Kysely<Banco>) => Promise<unknown>) =>
    db.transaction().execute(async (trx) => {
      await escrita(trx)
      return carregarProcesso(trx, processoId)
    })

  app.get('/processos', () => db.transaction().execute((trx) => carregarProcessos(trx)))

  app.get<{ Params: { id: string } }>('/processos/:id', (req) =>
    db.transaction().execute((trx) => carregarProcesso(trx, req.params.id)),
  )

  app.post('/processos', async (req, reply) => {
    const dados = validar(esquemaCriar, req.body)
    const novoId = randomUUID()
    const processo = await gravar(novoId, async (trx) => {
      await exigirEmpresa(trx, 'clienteId', dados.clienteId, 'cliente')
      // O contador anda na mesma transação do insert: se falhar, o número volta.
      const { ultimo_numero } = await trx
        .updateTable('pi_contador')
        .set((eb) => ({ ultimo_numero: eb('ultimo_numero', '+', 1) }))
        .where('id', '=', 1)
        .returning('ultimo_numero')
        .executeTakeFirstOrThrow()
      const numero = `PI-${ultimo_numero}`
      await trx
        .insertInto('processos')
        .values({ id: novoId, numero, cliente_id: dados.clienteId, modal: dados.modal })
        .execute()
      await auditar(trx, {
        acao: 'processo.criado',
        entidade: 'processo',
        entidadeId: novoId,
        depois: { numero, clienteId: dados.clienteId },
      })
    })
    return reply.code(201).send(processo)
  })

  app.patch<{ Params: { id: string } }>('/processos/:id', (req) => {
    const patch = validar(esquemaPatch, req.body)
    return gravar(req.params.id, (trx) => atualizarProcesso(trx, req.params.id, patch))
  })

  app.post<{ Params: { id: string } }>('/processos/:id/status', (req) => {
    const { status } = validar(z.strictObject({ status: z.enum(PI_STATUSES) }), req.body)
    return gravar(req.params.id, async (trx) => {
      const atual = await exigirProcesso(trx, req.params.id)
      if (atual.status === status) return
      await trx.updateTable('processos').set({ status }).where('id', '=', atual.id).execute()
      await auditar(trx, {
        acao: 'processo.status_alterado',
        entidade: 'processo',
        entidadeId: atual.id,
        antes: { status: atual.status },
        depois: { status },
      })
    })
  })

  // Produtos: exclusão real.

  const exigirProduto = async (trx: Kysely<Banco>, processoId: string, produtoId: string) => {
    const linha = await trx
      .selectFrom('processo_produtos')
      .select('id')
      .where('id', '=', produtoId)
      .where('processo_id', '=', processoId)
      .executeTakeFirst()
    if (!linha) throw naoEncontrado()
  }

  app.post<{ Params: { id: string } }>('/processos/:id/produtos', async (req, reply) => {
    const dados = validar(esquemaProduto, req.body)
    const processo = await gravar(req.params.id, async (trx) => {
      await exigirProcesso(trx, req.params.id)
      const { ordem } = await trx
        .selectFrom('processo_produtos')
        .select(sql<number>`coalesce(max(ordem), 0) + 1`.as('ordem'))
        .where('processo_id', '=', req.params.id)
        .executeTakeFirstOrThrow()
      await trx
        .insertInto('processo_produtos')
        .values({
          id: randomUUID(),
          processo_id: req.params.id,
          nome: dados.nome,
          quantidade_milesimos: paraMilesimos(dados.quantidade),
          unidade_medida: dados.unidadeMedida,
          ordem,
        })
        .execute()
    })
    return reply.code(201).send(processo)
  })

  app.patch<Item<'produtoId'>>('/processos/:id/produtos/:produtoId', (req) => {
    const dados = validar(esquemaProduto.partial(), req.body)
    const { id: processoId, produtoId } = req.params
    return gravar(processoId, async (trx) => {
      await exigirProduto(trx, processoId, produtoId)
      const colunas = {
        nome: dados.nome,
        quantidade_milesimos:
          dados.quantidade === undefined ? undefined : paraMilesimos(dados.quantidade),
        unidade_medida: dados.unidadeMedida,
      }
      if (Object.values(colunas).every((v) => v === undefined)) return
      await trx.updateTable('processo_produtos').set(colunas).where('id', '=', produtoId).execute()
    })
  })

  app.delete<Item<'produtoId'>>('/processos/:id/produtos/:produtoId', (req) => {
    semCorpo(req.body)
    const { id: processoId, produtoId } = req.params
    return gravar(processoId, async (trx) => {
      await exigirProduto(trx, processoId, produtoId)
      await trx.deleteFrom('processo_produtos').where('id', '=', produtoId).execute()
    })
  })

  // Comentários: soft delete. Autor vem do usuário do programa, não do corpo.

  const exigirComentario = async (
    trx: Kysely<Banco>,
    processoId: string,
    comentarioId: string,
  ) => {
    const linha = await trx
      .selectFrom('comentarios')
      .selectAll()
      .where('id', '=', comentarioId)
      .where('processo_id', '=', processoId)
      .where('ativo', '=', 1)
      .executeTakeFirst()
    if (!linha) throw naoEncontrado()
    return linha
  }

  app.post<{ Params: { id: string } }>('/processos/:id/comentarios', async (req, reply) => {
    const dados = validar(esquemaComentario, req.body)
    const processo = await gravar(req.params.id, async (trx) => {
      await exigirProcesso(trx, req.params.id)
      const autor = await buscarAtor(trx)
      const comentarioId = randomUUID()
      await trx
        .insertInto('comentarios')
        .values({
          id: comentarioId,
          processo_id: req.params.id,
          autor: autor.nome,
          usuario_id: autor.id,
          texto: dados.texto,
          visivel_no_portal: Number(dados.visivelNoPortal),
          estagio: dados.estagio ?? null,
        })
        .execute()
      if (dados.visivelNoPortal) {
        await auditar(trx, {
          acao: 'comentario.visibilidade_alterada',
          entidade: 'comentario',
          entidadeId: comentarioId,
          depois: { visivelNoPortal: true },
        })
      }
    })
    return reply.code(201).send(processo)
  })

  app.patch<Item<'comentarioId'>>('/processos/:id/comentarios/:comentarioId', (req) => {
    const dados = validar(esquemaComentarioPatch, req.body)
    const { id: processoId, comentarioId } = req.params
    return gravar(processoId, async (trx) => {
      const atual = await exigirComentario(trx, processoId, comentarioId)
      const mudou = diferencas(
        { texto: atual.texto, visivel_no_portal: atual.visivel_no_portal },
        {
          texto: dados.texto,
          visivel_no_portal:
            dados.visivelNoPortal === undefined ? undefined : Number(dados.visivelNoPortal),
        },
      )
      if (!mudou) return
      await trx.updateTable('comentarios').set(mudou.depois).where('id', '=', comentarioId).execute()
      if (mudou.depois.visivel_no_portal !== undefined) {
        await auditar(trx, {
          acao: 'comentario.visibilidade_alterada',
          entidade: 'comentario',
          entidadeId: comentarioId,
          antes: { visivelNoPortal: atual.visivel_no_portal === 1 },
          depois: { visivelNoPortal: mudou.depois.visivel_no_portal === 1 },
        })
      }
    })
  })

  app.delete<Item<'comentarioId'>>('/processos/:id/comentarios/:comentarioId', (req) => {
    semCorpo(req.body)
    const { id: processoId, comentarioId } = req.params
    return gravar(processoId, async (trx) => {
      await exigirComentario(trx, processoId, comentarioId)
      await trx.updateTable('comentarios').set({ ativo: 0 }).where('id', '=', comentarioId).execute()
    })
  })
}
