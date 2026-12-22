// Catálogo de tributos e usuários: soft delete.
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { sql, type Kysely, type Selectable } from 'kysely'
import { z } from 'zod'
import { dataDoInstante } from '../banco/conversao.js'
import type { Banco } from '../banco/tabelas.js'
import { PAPEIS_USUARIO, type TributoCatalogo, type Usuario } from '../dominio.js'
import { auditar, buscarAtor, diferencas, ID_ADMINISTRADOR } from './auditoria.js'
import { conflito, naoEncontrado } from './erros.js'
import { exigirEmail, semCorpo, textoObrigatorio, textoOpcional, validar } from './validacao.js'

type Rota = { Params: { id: string } }

const paraTributo = (t: Selectable<Banco['tributos_catalogo']>): TributoCatalogo => ({
  id: t.id,
  nome: t.nome,
  ativo: t.ativo === 1,
  padrao: t.padrao === 1,
})

const paraUsuario = (u: Selectable<Banco['usuarios']>): Usuario => ({
  id: u.id,
  nome: u.nome,
  email: u.email,
  cargo: u.cargo ?? undefined,
  criadoEm: dataDoInstante(u.criado_em),
  ativo: u.ativo === 1,
  papel: u.papel,
})

async function exigirTributo(db: Kysely<Banco>, tributoId: string) {
  const linha = await db
    .selectFrom('tributos_catalogo')
    .selectAll()
    .where('id', '=', tributoId)
    .executeTakeFirst()
  if (!linha) throw naoEncontrado()
  return linha
}

export function rotasTributos(app: FastifyInstance, db: Kysely<Banco>): void {
  app.get('/tributos-catalogo', async () => {
    const linhas = await db
      .selectFrom('tributos_catalogo')
      .selectAll()
      .orderBy(sql`rowid`)
      .execute()
    return linhas.map(paraTributo)
  })

  // Nome já cadastrado não duplica: reativa se estava inativo (200 nos dois casos).
  app.post('/tributos-catalogo', async (req, reply) => {
    const dados = validar(
      z.strictObject({ nome: textoObrigatorio(200), padrao: z.boolean().default(false) }),
      req.body,
    )
    const { criado, tributo } = await db.transaction().execute(async (trx) => {
      // Comparação no JavaScript: o NOCASE do SQLite não trata letra acentuada.
      const alvo = dados.nome.toLocaleLowerCase('pt-BR')
      const todos = await trx.selectFrom('tributos_catalogo').selectAll().execute()
      const existente = todos.find((t) => t.nome.toLocaleLowerCase('pt-BR') === alvo)
      if (existente) {
        if (!existente.ativo) {
          await trx
            .updateTable('tributos_catalogo')
            .set({ ativo: 1 })
            .where('id', '=', existente.id)
            .execute()
        }
        return { criado: false, tributo: await exigirTributo(trx, existente.id) }
      }
      const novoId = randomUUID()
      await trx
        .insertInto('tributos_catalogo')
        .values({ id: novoId, nome: dados.nome, padrao: Number(dados.padrao) })
        .execute()
      return { criado: true, tributo: await exigirTributo(trx, novoId) }
    })
    return reply.code(criado ? 201 : 200).send(paraTributo(tributo))
  })

  const alterar = (tributoId: string, campos: { ativo?: number; padrao?: number }) =>
    db.transaction().execute(async (trx) => {
      await exigirTributo(trx, tributoId)
      if (Object.values(campos).some((v) => v !== undefined)) {
        await trx
          .updateTable('tributos_catalogo')
          .set(campos)
          .where('id', '=', tributoId)
          .execute()
      }
      return paraTributo(await exigirTributo(trx, tributoId))
    })

  app.patch<Rota>('/tributos-catalogo/:id', (req) => {
    const { padrao } = validar(z.strictObject({ padrao: z.boolean().optional() }), req.body)
    return alterar(req.params.id, { padrao: padrao === undefined ? undefined : Number(padrao) })
  })

  app.post<Rota>('/tributos-catalogo/:id/inativar', (req) => {
    semCorpo(req.body)
    return alterar(req.params.id, { ativo: 0 })
  })

  app.post<Rota>('/tributos-catalogo/:id/reativar', (req) => {
    semCorpo(req.body)
    return alterar(req.params.id, { ativo: 1 })
  })
}

async function exigirUsuario(db: Kysely<Banco>, usuarioId: string) {
  const linha = await db
    .selectFrom('usuarios')
    .selectAll()
    .where('id', '=', usuarioId)
    .executeTakeFirst()
  if (!linha) throw naoEncontrado()
  return linha
}

async function exigirEmailLivre(db: Kysely<Banco>, email: string, atualId?: string) {
  const outro = await db
    .selectFrom('usuarios')
    .select('id')
    .where(sql<string>`lower(email)`, '=', email.toLowerCase())
    .executeTakeFirst()
  if (outro && outro.id !== atualId) {
    throw conflito('email_duplicado', 'Já existe um usuário com este e-mail.')
  }
}

const usuarioDoPrograma = () =>
  conflito('usuario_do_programa', 'O usuário do programa não pode ser inativado nem mudar de papel.')

const papel = z.enum(PAPEIS_USUARIO)

export function rotasUsuarios(app: FastifyInstance, db: Kysely<Banco>): void {
  app.get('/eu', async () => paraUsuario(await buscarAtor(db)))

  app.get('/usuarios', async () => {
    const linhas = await db
      .selectFrom('usuarios')
      .selectAll()
      .orderBy('criado_em', 'desc')
      .orderBy(sql`rowid`, 'desc')
      .execute()
    return linhas.map(paraUsuario)
  })

  app.post('/usuarios', async (req, reply) => {
    const dados = validar(
      z.strictObject({
        nome: textoObrigatorio(200),
        email: textoObrigatorio(200),
        cargo: textoOpcional(100),
        papel: papel.default('admin'),
      }),
      req.body,
    )
    exigirEmail('email', dados.email)
    const usuario = await db.transaction().execute(async (trx) => {
      await exigirEmailLivre(trx, dados.email)
      const novoId = randomUUID()
      await trx
        .insertInto('usuarios')
        .values({ id: novoId, ...dados, cargo: dados.cargo ?? null })
        .execute()
      await auditar(trx, {
        acao: 'usuario.criado',
        entidade: 'usuario',
        entidadeId: novoId,
        depois: dados,
      })
      return paraUsuario(await exigirUsuario(trx, novoId))
    })
    return reply.code(201).send(usuario)
  })

  app.patch<Rota>('/usuarios/:id', (req) => {
    const dados = validar(
      z.strictObject({
        nome: textoObrigatorio(200).optional(),
        email: textoObrigatorio(200).optional(),
        cargo: textoOpcional(100),
        papel: papel.optional(),
      }),
      req.body,
    )
    return db.transaction().execute(async (trx) => {
      const atual = await exigirUsuario(trx, req.params.id)
      if (atual.id === ID_ADMINISTRADOR && dados.papel && dados.papel !== atual.papel) {
        throw usuarioDoPrograma()
      }
      if (dados.email && dados.email !== atual.email) {
        exigirEmail('email', dados.email)
        await exigirEmailLivre(trx, dados.email, atual.id)
      }
      const mudou = diferencas(
        { nome: atual.nome, email: atual.email, cargo: atual.cargo, papel: atual.papel },
        dados,
      )
      if (mudou) {
        await trx.updateTable('usuarios').set(mudou.depois).where('id', '=', atual.id).execute()
        await auditar(trx, {
          acao: 'usuario.atualizado',
          entidade: 'usuario',
          entidadeId: atual.id,
          ...mudou,
        })
      }
      return paraUsuario(await exigirUsuario(trx, atual.id))
    })
  })

  for (const [caminho, ativo, acao] of [
    ['inativar', 0, 'usuario.inativado'],
    ['reativar', 1, 'usuario.reativado'],
  ] as const) {
    app.post<Rota>(`/usuarios/:id/${caminho}`, (req) => {
      semCorpo(req.body)
      return db.transaction().execute(async (trx) => {
        const atual = await exigirUsuario(trx, req.params.id)
        if (atual.ativo !== ativo) {
          if (atual.id === ID_ADMINISTRADOR && ativo === 0) throw usuarioDoPrograma()
          await trx.updateTable('usuarios').set({ ativo }).where('id', '=', atual.id).execute()
          await auditar(trx, { acao, entidade: 'usuario', entidadeId: atual.id })
        }
        return paraUsuario(await exigirUsuario(trx, atual.id))
      })
    })
  }
}
