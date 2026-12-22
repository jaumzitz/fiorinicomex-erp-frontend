// Linhas únicas: preferências, dados da empresa e configuração de segurança.
import type { FastifyInstance } from 'fastify'
import { sql, type Kysely } from 'kysely'
import { z } from 'zod'
import type { Banco } from '../banco/tabelas.js'
import {
  LIMITES_CONFIGURACAO_SEGURANCA,
  SEPARADORES_NUMERO_PI,
  type ConfiguracaoSeguranca,
  type EmpresaConfig,
  type PreferenciasSistema,
} from '../dominio.js'
import { auditar, diferencas, ID_ADMINISTRADOR } from './auditoria.js'
import { invalido } from './erros.js'
import { cnpjValido, exigirEmail, semCorpo, textoLivre, validar } from './validacao.js'

async function carregarPreferencias(db: Kysely<Banco>): Promise<PreferenciasSistema> {
  const preferencias = await db
    .selectFrom('preferencias_sistema')
    .selectAll()
    .executeTakeFirstOrThrow()
  const contador = await db.selectFrom('pi_contador').selectAll().executeTakeFirstOrThrow()
  return {
    separadorNumeroPi: preferencias.separador_numero_pi,
    proximoNumeroPi: contador.ultimo_numero + 1,
  }
}

const esquemaPreferencias = z.strictObject({
  separadorNumeroPi: z.enum(SEPARADORES_NUMERO_PI).optional(),
  proximoNumeroPi: z.number().int().min(1).max(999_999_999).optional(),
})

async function carregarEmpresaConfig(db: Kysely<Banco>): Promise<EmpresaConfig> {
  const e = await db.selectFrom('empresa_config').selectAll().executeTakeFirstOrThrow()
  // Logo e ícone entram com o upload (etapa 3).
  return {
    nome: e.nome,
    razaoSocial: e.razao_social,
    cnpj: e.cnpj,
    responsavel: e.responsavel,
    endereco: e.endereco,
    email: e.email,
    telefone: e.telefone,
    dadosBancarios: { banco: e.banco, agencia: e.agencia, conta: e.conta, pix: e.pix },
  }
}

const esquemaEmpresaConfig = z.strictObject({
  nome: textoLivre(200).optional(),
  razaoSocial: textoLivre(200).optional(),
  cnpj: textoLivre(30).optional(),
  responsavel: textoLivre(200).optional(),
  endereco: textoLivre(300).optional(),
  email: textoLivre(200).optional(),
  telefone: textoLivre(50).optional(),
  dadosBancarios: z
    .strictObject({
      banco: textoLivre(100).optional(),
      agencia: textoLivre(30).optional(),
      conta: textoLivre(40).optional(),
      pix: textoLivre(200).optional(),
    })
    .optional(),
})

async function carregarSeguranca(db: Kysely<Banco>): Promise<ConfiguracaoSeguranca> {
  const c = await db.selectFrom('configuracao_seguranca').selectAll().executeTakeFirstOrThrow()
  return {
    otpValidadeMin: c.otp_validade_min,
    sessaoLinkDuracaoMin: c.sessao_link_duracao_min,
    otpTentativas: c.otp_tentativas,
    otpIntervaloEnvioSeg: c.otp_intervalo_envio_seg,
    otpEnviosPorHora: c.otp_envios_por_hora,
    linkValidadeDiasPosEncerramento: c.link_validade_dias_pos_encerramento,
    atualizadoEm: c.atualizado_em ?? undefined,
    atualizadoPor: c.atualizado_por ?? undefined,
  }
}

const faixa = (campo: keyof typeof LIMITES_CONFIGURACAO_SEGURANCA) => {
  const { min, max } = LIMITES_CONFIGURACAO_SEGURANCA[campo]
  return z.number().int().min(min).max(max).optional()
}

const esquemaSeguranca = z.strictObject({
  otpValidadeMin: faixa('otpValidadeMin'),
  sessaoLinkDuracaoMin: faixa('sessaoLinkDuracaoMin'),
  otpTentativas: faixa('otpTentativas'),
  otpIntervaloEnvioSeg: faixa('otpIntervaloEnvioSeg'),
  otpEnviosPorHora: faixa('otpEnviosPorHora'),
  linkValidadeDiasPosEncerramento: faixa('linkValidadeDiasPosEncerramento'),
})

async function atualizarSeguranca(db: Kysely<Banco>, dados: z.output<typeof esquemaSeguranca>) {
  const atual = await db
    .selectFrom('configuracao_seguranca')
    .selectAll()
    .executeTakeFirstOrThrow()
  const mudou = diferencas(
    {
      otp_validade_min: atual.otp_validade_min,
      sessao_link_duracao_min: atual.sessao_link_duracao_min,
      otp_tentativas: atual.otp_tentativas,
      otp_intervalo_envio_seg: atual.otp_intervalo_envio_seg,
      otp_envios_por_hora: atual.otp_envios_por_hora,
      link_validade_dias_pos_encerramento: atual.link_validade_dias_pos_encerramento,
    },
    {
      otp_validade_min: dados.otpValidadeMin,
      sessao_link_duracao_min: dados.sessaoLinkDuracaoMin,
      otp_tentativas: dados.otpTentativas,
      otp_intervalo_envio_seg: dados.otpIntervaloEnvioSeg,
      otp_envios_por_hora: dados.otpEnviosPorHora,
      link_validade_dias_pos_encerramento: dados.linkValidadeDiasPosEncerramento,
    },
  )
  if (!mudou) return
  await db
    .updateTable('configuracao_seguranca')
    .set({ ...mudou.depois, atualizado_por: ID_ADMINISTRADOR })
    .execute()
  await auditar(db, {
    acao: 'configuracao_seguranca.atualizada',
    entidade: 'configuracao_seguranca',
    ...mudou,
  })
}

export function rotasConfiguracoes(app: FastifyInstance, db: Kysely<Banco>): void {
  app.get('/preferencias', () => db.transaction().execute(carregarPreferencias))

  app.patch('/preferencias', (req) => {
    const dados = validar(esquemaPreferencias, req.body)
    return db.transaction().execute(async (trx) => {
      const antes = await carregarPreferencias(trx)
      const { separadorNumeroPi, proximoNumeroPi } = dados
      if (proximoNumeroPi !== undefined && proximoNumeroPi !== antes.proximoNumeroPi) {
        const { maior } = await trx
          .selectFrom('processos')
          .select(sql<number>`coalesce(max(cast(substr(numero, 4) as integer)), 0)`.as('maior'))
          .executeTakeFirstOrThrow()
        if (proximoNumeroPi <= maior) throw invalido('proximoNumeroPi', 'abaixo_do_minimo')
        await trx
          .updateTable('pi_contador')
          .set({ ultimo_numero: proximoNumeroPi - 1 })
          .execute()
      }
      if (separadorNumeroPi) {
        await trx
          .updateTable('preferencias_sistema')
          .set({ separador_numero_pi: separadorNumeroPi })
          .execute()
      }
      const depois = await carregarPreferencias(trx)
      const mudou = diferencas(antes, depois)
      if (mudou) {
        await auditar(trx, { acao: 'preferencias.atualizada', entidade: 'preferencias', ...mudou })
      }
      return depois
    })
  })

  app.get('/empresa-config', () => carregarEmpresaConfig(db))

  app.patch('/empresa-config', (req) => {
    const dados = validar(esquemaEmpresaConfig, req.body)
    return db.transaction().execute(async (trx) => {
      const atual = await trx.selectFrom('empresa_config').selectAll().executeTakeFirstOrThrow()
      if (dados.cnpj && dados.cnpj !== atual.cnpj && !cnpjValido(dados.cnpj)) {
        throw invalido('cnpj', 'formato_invalido')
      }
      exigirEmail('email', dados.email, atual.email)
      const mudou = diferencas(
        {
          nome: atual.nome,
          razao_social: atual.razao_social,
          cnpj: atual.cnpj,
          responsavel: atual.responsavel,
          endereco: atual.endereco,
          email: atual.email,
          telefone: atual.telefone,
          banco: atual.banco,
          agencia: atual.agencia,
          conta: atual.conta,
          pix: atual.pix,
        },
        {
          nome: dados.nome,
          razao_social: dados.razaoSocial,
          cnpj: dados.cnpj,
          responsavel: dados.responsavel,
          endereco: dados.endereco,
          email: dados.email,
          telefone: dados.telefone,
          ...dados.dadosBancarios,
        },
      )
      if (mudou) {
        await trx.updateTable('empresa_config').set(mudou.depois).execute()
        // Dados bancários vão no numerário do cliente: guarda o antes e o depois.
        await auditar(trx, { acao: 'empresa_config.atualizada', entidade: 'empresa_config', ...mudou })
      }
      return carregarEmpresaConfig(trx)
    })
  })

  app.get('/configuracao-seguranca', () => carregarSeguranca(db))

  app.patch('/configuracao-seguranca', (req) => {
    const dados = validar(esquemaSeguranca, req.body)
    return db.transaction().execute(async (trx) => {
      await atualizarSeguranca(trx, dados)
      return carregarSeguranca(trx)
    })
  })

  app.post('/configuracao-seguranca/restaurar-padrao', (req) => {
    semCorpo(req.body)
    const padrao = Object.fromEntries(
      Object.entries(LIMITES_CONFIGURACAO_SEGURANCA).map(([campo, l]) => [campo, l.padrao]),
    )
    return db.transaction().execute(async (trx) => {
      await atualizarSeguranca(trx, padrao)
      return carregarSeguranca(trx)
    })
  })
}
