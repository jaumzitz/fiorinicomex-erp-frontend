// Empresas e contatos: soft delete, sem DELETE. Toda mutação devolve a
// `Empresa` completa.
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { sql, type Kysely, type Updateable } from 'kysely'
import { z } from 'zod'
import type { Banco } from '../banco/tabelas.js'
import {
  TIPOS_RELACIONAMENTO_EMPRESA,
  type Empresa,
  type TipoRelacionamentoEmpresa,
} from '../dominio.js'
import { auditar, diferencas } from './auditoria.js'
import { conflito, invalido, naoEncontrado } from './erros.js'
import {
  cnpjValido,
  exigirEmail,
  normalizarCnpj,
  semCorpo,
  textoLivre,
  textoObrigatorio,
  textoOpcional,
  validar,
} from './validacao.js'

export async function carregarEmpresas(db: Kysely<Banco>, empresaId?: string): Promise<Empresa[]> {
  const uma = empresaId !== undefined
  const empresas = await db
    .selectFrom('empresas')
    .selectAll()
    .$if(uma, (q) => q.where('id', '=', empresaId!))
    .orderBy('criado_em', 'desc')
    .orderBy(sql`rowid`, 'desc')
    .execute()
  const relacionamentos = await db
    .selectFrom('empresa_relacionamentos')
    .selectAll()
    .$if(uma, (q) => q.where('empresa_id', '=', empresaId!))
    .execute()
  const contatos = await db
    .selectFrom('contatos_empresa')
    .selectAll()
    .$if(uma, (q) => q.where('empresa_id', '=', empresaId!))
    .orderBy('ordem')
    .execute()

  return empresas.map((e) => ({
    id: e.id,
    nomeFantasia: e.nome_fantasia,
    razaoSocial: e.razao_social,
    tiposRelacionamento: TIPOS_RELACIONAMENTO_EMPRESA.filter((tipo) =>
      relacionamentos.some((r) => r.empresa_id === e.id && r.tipo === tipo),
    ),
    estrangeira: e.estrangeira === 1,
    cnpj: e.cnpj ?? undefined,
    taxId: e.tax_id ?? undefined,
    pais: e.pais ?? undefined,
    site: e.site ?? undefined,
    telefone: e.telefone ?? undefined,
    email: e.email ?? undefined,
    contatos: contatos
      .filter((c) => c.empresa_id === e.id)
      .map((c) => ({
        id: c.id,
        nome: c.nome,
        telefone: c.telefone ?? undefined,
        email: c.email ?? undefined,
        ativo: c.ativo === 1,
      })),
    ativo: e.ativo === 1,
  }))
}

async function carregarEmpresa(db: Kysely<Banco>, empresaId: string) {
  const [empresa] = await carregarEmpresas(db, empresaId)
  if (!empresa) throw naoEncontrado()
  return empresa
}

async function exigirEmpresa(db: Kysely<Banco>, empresaId: string) {
  const linha = await db
    .selectFrom('empresas')
    .selectAll()
    .where('id', '=', empresaId)
    .executeTakeFirst()
  if (!linha) throw naoEncontrado()
  return linha
}

/** Dígitos verificadores e unicidade, só quando o CNPJ muda. */
async function exigirCnpj(db: Kysely<Banco>, cnpj: string | null | undefined, atualId?: string) {
  if (!cnpj) return
  if (!cnpjValido(cnpj)) throw invalido('cnpj', 'formato_invalido')
  const outras = await db
    .selectFrom('empresas')
    .select(['id', 'cnpj'])
    .where('cnpj', 'is not', null)
    .execute()
  const alvo = normalizarCnpj(cnpj)
  if (outras.some((e) => e.id !== atualId && normalizarCnpj(e.cnpj!) === alvo)) {
    throw conflito('cnpj_duplicado', 'Já existe uma empresa com este CNPJ.')
  }
}

async function gravarTipos(
  db: Kysely<Banco>,
  empresaId: string,
  tipos: TipoRelacionamentoEmpresa[],
) {
  await db.deleteFrom('empresa_relacionamentos').where('empresa_id', '=', empresaId).execute()
  for (const tipo of new Set(tipos)) {
    await db.insertInto('empresa_relacionamentos').values({ empresa_id: empresaId, tipo }).execute()
  }
}

const tipos = z.array(z.enum(TIPOS_RELACIONAMENTO_EMPRESA)).max(20)

const esquemaContato = z.strictObject({
  nome: textoLivre(200).optional(),
  telefone: textoOpcional(50),
  email: textoOpcional(200),
})

const camposOpcionais = {
  cnpj: textoOpcional(30),
  taxId: textoOpcional(60),
  pais: textoOpcional(100),
  site: textoOpcional(300),
  telefone: textoOpcional(50),
  email: textoOpcional(200),
}

const esquemaCriar = z.strictObject({
  nomeFantasia: textoObrigatorio(200),
  razaoSocial: textoObrigatorio(200),
  tiposRelacionamento: tipos.min(1),
  estrangeira: z.boolean(),
  ...camposOpcionais,
  contatos: z.array(esquemaContato).max(50).optional(),
})

const esquemaPatch = z.strictObject({
  nomeFantasia: textoObrigatorio(200).optional(),
  razaoSocial: textoObrigatorio(200).optional(),
  // Pode ficar vazio: a tela marca e desmarca um papel por vez.
  tiposRelacionamento: tipos.optional(),
  estrangeira: z.boolean().optional(),
  ...camposOpcionais,
})

async function inserirContato(
  db: Kysely<Banco>,
  empresaId: string,
  contato: z.output<typeof esquemaContato>,
) {
  exigirEmail('email', contato.email)
  const { ordem } = await db
    .selectFrom('contatos_empresa')
    .select(sql<number>`coalesce(max(ordem), 0) + 1`.as('ordem'))
    .where('empresa_id', '=', empresaId)
    .executeTakeFirstOrThrow()
  await db
    .insertInto('contatos_empresa')
    .values({
      id: randomUUID(),
      empresa_id: empresaId,
      nome: contato.nome ?? '',
      telefone: contato.telefone ?? null,
      email: contato.email ?? null,
      ordem,
    })
    .execute()
}

type Rota = { Params: { id: string } }
type RotaContato = { Params: { id: string; contatoId: string } }

export function rotasEmpresas(app: FastifyInstance, db: Kysely<Banco>): void {
  const gravar = (empresaId: string, escrita: (trx: Kysely<Banco>) => Promise<unknown>) =>
    db.transaction().execute(async (trx) => {
      await escrita(trx)
      return carregarEmpresa(trx, empresaId)
    })

  app.get('/empresas', () => db.transaction().execute((trx) => carregarEmpresas(trx)))

  app.get<Rota>('/empresas/:id', (req) =>
    db.transaction().execute((trx) => carregarEmpresa(trx, req.params.id)),
  )

  app.post('/empresas', async (req, reply) => {
    const dados = validar(esquemaCriar, req.body)
    exigirEmail('email', dados.email)
    const novaId = randomUUID()
    const empresa = await gravar(novaId, async (trx) => {
      await exigirCnpj(trx, dados.cnpj)
      await trx
        .insertInto('empresas')
        .values({
          id: novaId,
          nome_fantasia: dados.nomeFantasia,
          razao_social: dados.razaoSocial,
          estrangeira: Number(dados.estrangeira),
          cnpj: dados.cnpj ?? null,
          tax_id: dados.taxId ?? null,
          pais: dados.pais ?? null,
          site: dados.site ?? null,
          telefone: dados.telefone ?? null,
          email: dados.email ?? null,
        })
        .execute()
      await gravarTipos(trx, novaId, dados.tiposRelacionamento)
      for (const contato of dados.contatos ?? []) await inserirContato(trx, novaId, contato)
      await auditar(trx, {
        acao: 'empresa.criada',
        entidade: 'empresa',
        entidadeId: novaId,
        depois: { cnpj: dados.cnpj ?? null, tiposRelacionamento: dados.tiposRelacionamento },
      })
    })
    return reply.code(201).send(empresa)
  })

  app.patch<Rota>('/empresas/:id', (req) => {
    const dados = validar(esquemaPatch, req.body)
    const empresaId = req.params.id
    return gravar(empresaId, async (trx) => {
      const atual = await exigirEmpresa(trx, empresaId)
      if (dados.cnpj !== atual.cnpj) await exigirCnpj(trx, dados.cnpj, empresaId)
      exigirEmail('email', dados.email, atual.email)

      const colunas: Updateable<Banco['empresas']> = {
        nome_fantasia: dados.nomeFantasia,
        razao_social: dados.razaoSocial,
        estrangeira: dados.estrangeira === undefined ? undefined : Number(dados.estrangeira),
        cnpj: dados.cnpj,
        tax_id: dados.taxId,
        pais: dados.pais,
        site: dados.site,
        telefone: dados.telefone,
        email: dados.email,
      }
      const mudou = diferencas(atual as Updateable<Banco['empresas']>, colunas)
      if (mudou) {
        await trx.updateTable('empresas').set(mudou.depois).where('id', '=', empresaId).execute()
      }

      let tiposAlterados: { antes: string[]; depois: string[] } | undefined
      if (dados.tiposRelacionamento) {
        const antes = (await carregarEmpresa(trx, empresaId)).tiposRelacionamento
        const depois = TIPOS_RELACIONAMENTO_EMPRESA.filter((t) =>
          dados.tiposRelacionamento!.includes(t),
        )
        if (antes.join() !== depois.join()) {
          await gravarTipos(trx, empresaId, depois)
          // Os papéis são de outra tabela: toca a empresa à mão.
          await trx
            .updateTable('empresas')
            .set({ atualizado_em: new Date().toISOString() })
            .where('id', '=', empresaId)
            .execute()
          tiposAlterados = { antes, depois }
        }
      }

      const cnpjMudou = mudou !== null && 'cnpj' in mudou.depois
      if (cnpjMudou || tiposAlterados) {
        await auditar(trx, {
          acao: 'empresa.atualizada',
          entidade: 'empresa',
          entidadeId: empresaId,
          antes: {
            cnpj: cnpjMudou ? atual.cnpj : undefined,
            tiposRelacionamento: tiposAlterados?.antes,
          },
          depois: {
            cnpj: cnpjMudou ? dados.cnpj : undefined,
            tiposRelacionamento: tiposAlterados?.depois,
          },
        })
      }
    })
  })

  for (const [caminho, ativo, acao] of [
    ['inativar', 0, 'empresa.inativada'],
    ['reativar', 1, 'empresa.reativada'],
  ] as const) {
    app.post<Rota>(`/empresas/:id/${caminho}`, (req) => {
      semCorpo(req.body)
      return gravar(req.params.id, async (trx) => {
        const atual = await exigirEmpresa(trx, req.params.id)
        if (atual.ativo === ativo) return
        await trx.updateTable('empresas').set({ ativo }).where('id', '=', atual.id).execute()
        await auditar(trx, { acao, entidade: 'empresa', entidadeId: atual.id })
      })
    })
  }

  // Contatos

  const exigirContato = async (trx: Kysely<Banco>, empresaId: string, contatoId: string) => {
    const linha = await trx
      .selectFrom('contatos_empresa')
      .selectAll()
      .where('id', '=', contatoId)
      .where('empresa_id', '=', empresaId)
      .executeTakeFirst()
    if (!linha) throw naoEncontrado()
    return linha
  }

  app.post<Rota>('/empresas/:id/contatos', async (req, reply) => {
    const dados = validar(esquemaContato, req.body)
    const empresa = await gravar(req.params.id, async (trx) => {
      await exigirEmpresa(trx, req.params.id)
      await inserirContato(trx, req.params.id, dados)
    })
    return reply.code(201).send(empresa)
  })

  app.patch<RotaContato>('/empresas/:id/contatos/:contatoId', (req) => {
    const dados = validar(esquemaContato, req.body)
    const { id: empresaId, contatoId } = req.params
    return gravar(empresaId, async (trx) => {
      const atual = await exigirContato(trx, empresaId, contatoId)
      exigirEmail('email', dados.email, atual.email)
      const mudou = diferencas(
        { nome: atual.nome, telefone: atual.telefone, email: atual.email },
        dados,
      )
      if (!mudou) return
      await trx
        .updateTable('contatos_empresa')
        .set(mudou.depois)
        .where('id', '=', contatoId)
        .execute()
    })
  })

  for (const [caminho, ativo] of [
    ['inativar', 0],
    ['reativar', 1],
  ] as const) {
    app.post<RotaContato>(`/empresas/:id/contatos/:contatoId/${caminho}`, (req) => {
      semCorpo(req.body)
      const { id: empresaId, contatoId } = req.params
      return gravar(empresaId, async (trx) => {
        await exigirContato(trx, empresaId, contatoId)
        await trx
          .updateTable('contatos_empresa')
          .set({ ativo })
          .where('id', '=', contatoId)
          .execute()
      })
    })
  }
}
