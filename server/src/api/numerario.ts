// Numerário (0 ou 1 por PI): `nao_liberado` -> `liberado` -> `pago`. Só o
// rascunho pode ser editado ou excluído. Toda rota devolve o PI completo.
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import type { Kysely } from 'kysely'
import { z } from 'zod'
import { hoje, paraCentavos, paraE4 } from '../banco/conversao.js'
import type { Banco } from '../banco/tabelas.js'
import type { NumerarioStatus, ProcessoImportacao } from '../dominio.js'
import { auditar } from './auditoria.js'
import { conflito, naoEncontrado } from './erros.js'
import { carregarProcesso, exigirProcesso } from './processos.js'
import { cambio, dataOpcional, dinheiro, semCorpo, textoLivre, validar } from './validacao.js'

const esquemaRascunho = z.strictObject({
  invoice: textoLivre(100),
  cotacaoMoeda: cambio,
  tributos: z.array(z.strictObject({ descricao: textoLivre(200), valor: dinheiro })).max(200),
})

const buscar = (db: Kysely<Banco>, processoId: string) =>
  db.selectFrom('numerarios').selectAll().where('processo_id', '=', processoId).executeTakeFirst()

async function exigirStatus(db: Kysely<Banco>, processoId: string, aceitos: NumerarioStatus[]) {
  const numerario = await buscar(db, processoId)
  if (!numerario) throw naoEncontrado()
  if (!aceitos.includes(numerario.status)) {
    throw conflito('transicao_invalida', 'O estado do numerário não permite esta operação.')
  }
  return numerario
}

async function gravarRascunho(
  db: Kysely<Banco>,
  processoId: string,
  dados: z.output<typeof esquemaRascunho>,
): Promise<{ criado: boolean }> {
  await exigirProcesso(db, processoId)
  const existente = await buscar(db, processoId)
  if (existente && existente.status !== 'nao_liberado') {
    throw conflito('transicao_invalida', 'Só o numerário em digitação pode ser alterado.')
  }
  const numerarioId = existente?.id ?? randomUUID()
  const campos = { invoice: dados.invoice, cotacao_moeda_e4: paraE4(dados.cotacaoMoeda) }
  if (existente) {
    await db.updateTable('numerarios').set(campos).where('id', '=', numerarioId).execute()
    await db.deleteFrom('numerario_tributos').where('numerario_id', '=', numerarioId).execute()
  } else {
    await db
      .insertInto('numerarios')
      .values({ id: numerarioId, processo_id: processoId, ...campos })
      .execute()
  }

  const catalogo = await db.selectFrom('tributos_catalogo').select(['id', 'nome']).execute()
  const porNome = new Map(catalogo.map((t) => [t.nome.toLowerCase(), t.id]))
  for (const [ordem, item] of dados.tributos.entries()) {
    await db
      .insertInto('numerario_tributos')
      .values({
        id: randomUUID(),
        numerario_id: numerarioId,
        descricao: item.descricao,
        valor_centavos: paraCentavos(item.valor),
        tributo_catalogo_id: porNome.get(item.descricao.toLowerCase()) ?? null,
        ordem,
      })
      .execute()
  }

  await auditar(db, {
    acao: 'numerario.gravado',
    entidade: 'processo',
    entidadeId: processoId,
    depois: dados,
  })
  return { criado: !existente }
}

type Rota = { Params: { id: string } }

export function rotasNumerario(app: FastifyInstance, db: Kysely<Banco>): void {
  const base = '/processos/:id/numerario'

  app.put<Rota>(base, async (req, reply) => {
    const dados = validar(esquemaRascunho, req.body)
    const { criado, processo } = await db.transaction().execute(async (trx) => {
      const resultado = await gravarRascunho(trx, req.params.id, dados)
      return { ...resultado, processo: await carregarProcesso(trx, req.params.id) }
    })
    return reply.code(criado ? 201 : 200).send(processo)
  })

  /** Escrita auditada seguida do PI atualizado, na mesma transação. */
  const acao = (
    processoId: string,
    nome: string,
    escrita: (trx: Kysely<Banco>) => Promise<object | undefined>,
  ): Promise<ProcessoImportacao> =>
    db.transaction().execute(async (trx) => {
      await exigirProcesso(trx, processoId)
      const depois = await escrita(trx)
      if (depois) {
        await auditar(trx, { acao: nome, entidade: 'processo', entidadeId: processoId, depois })
      }
      return carregarProcesso(trx, processoId)
    })

  const mudarStatus = async (trx: Kysely<Banco>, numerarioId: string, status: NumerarioStatus) => {
    await trx.updateTable('numerarios').set({ status }).where('id', '=', numerarioId).execute()
    return { status }
  }

  app.delete<Rota>(base, (req) => {
    semCorpo(req.body)
    return acao(req.params.id, 'numerario.excluido', async (trx) => {
      const numerario = await exigirStatus(trx, req.params.id, ['nao_liberado'])
      const excluido = (await carregarProcesso(trx, req.params.id)).numerario
      await trx.deleteFrom('numerarios').where('id', '=', numerario.id).execute()
      return { excluido }
    })
  })

  app.post<Rota>(`${base}/liberar`, (req) => {
    semCorpo(req.body)
    return acao(req.params.id, 'numerario.liberado', async (trx) => {
      const numerario = await exigirStatus(trx, req.params.id, ['nao_liberado'])
      return mudarStatus(trx, numerario.id, 'liberado')
    })
  })

  app.post<Rota>(`${base}/desfazer-liberacao`, (req) => {
    semCorpo(req.body)
    return acao(req.params.id, 'numerario.liberacao_desfeita', async (trx) => {
      const numerario = await exigirStatus(trx, req.params.id, ['liberado'])
      return mudarStatus(trx, numerario.id, 'nao_liberado')
    })
  })

  app.post<Rota>(`${base}/registrar-pagamento`, (req) => {
    const dados = validar(z.strictObject({ numerarioPagoEm: dataOpcional }), req.body)
    return acao(req.params.id, 'numerario.pago', async (trx) => {
      const numerario = await exigirStatus(trx, req.params.id, ['liberado'])
      const processo = await exigirProcesso(trx, req.params.id)
      const pagoEm = dados.numerarioPagoEm ?? processo.numerario_pago_em ?? hoje()
      await trx
        .updateTable('processos')
        .set({ numerario_pago_em: pagoEm })
        .where('id', '=', processo.id)
        .execute()
      return { ...(await mudarStatus(trx, numerario.id, 'pago')), numerarioPagoEm: pagoEm }
    })
  })

  // Só registra a data: o e-mail é enviado à mão (docs/09).
  app.post<Rota>(`${base}/enviar`, (req) => {
    semCorpo(req.body)
    return acao(req.params.id, 'numerario.enviado', async (trx) => {
      await exigirStatus(trx, req.params.id, ['liberado', 'pago'])
      const processo = await exigirProcesso(trx, req.params.id)
      if (processo.numerario_enviado_em) return undefined
      const enviadoEm = hoje()
      await trx
        .updateTable('processos')
        .set({ numerario_enviado_em: enviadoEm })
        .where('id', '=', processo.id)
        .execute()
      return { numerarioEnviadoEm: enviadoEm }
    })
  })
}
