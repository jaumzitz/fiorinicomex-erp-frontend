// `npm run seed:demo`: carrega src/data/mock-data.ts num banco de
// DESENVOLVIMENTO (C:\Netuno\dados-dev, ou NETUNO_DADOS). Sem anexos.
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import type Database from 'better-sqlite3'
import {
  empresaConfigPadrao,
  empresas,
  preferenciasSistemaPadrao,
  processos,
  TRIBUTOS_CATALOGO_PADRAO,
  usuarios,
} from '../../src/data/mock-data.js'
import { ID_ADMINISTRADOR } from '../src/api/auditoria.js'
import { paraCentavos, paraE4, paraMilesimos } from '../src/banco/conversao.js'
import { abrirSqlite } from '../src/banco/conexao.js'
import { migrar } from '../src/banco/migracoes.js'
import { DIR_MIGRACOES } from '../src/caminhos.js'
import { carregarConfig } from '../src/config.js'
import { encerrarComErro, ErroOperacao, log } from '../src/log.js'

/** Meio-dia local: a volta para data não muda de dia em nenhum fuso. */
function instante(data: string, segundos = 0): string {
  const [ano, mes, dia] = data.split('-').map(Number)
  return new Date(ano, mes - 1, dia, 12, 0, segundos).toISOString()
}

const linhas = (sqlite: Database.Database, tabela: string) =>
  (sqlite.prepare(`select count(*) as n from ${tabela}`).get() as { n: number }).n

/** Grava direto no banco, para preservar ids, números e datas do mock. */
export function semearDemo(sqlite: Database.Database): void {
  const gravar = (tabela: string, linha: Record<string, string | number | null>) => {
    const colunas = Object.keys(linha)
    sqlite
      .prepare(
        `insert into ${tabela} (${colunas.join(', ')}) values (${colunas.map(() => '?').join(', ')})`,
      )
      .run(...Object.values(linha))
  }

  const semear = sqlite.transaction(() => {
    if (linhas(sqlite, 'processos') > 0 || linhas(sqlite, 'empresas') > 0) {
      throw new ErroOperacao(
        'O banco já tem processos ou empresas. Os dados de demonstração só entram num banco vazio.',
      )
    }

    // A lista mostra as empresas da mais nova para a mais antiga: mantém a ordem do mock.
    const agora = Date.now()
    for (const [posicao, e] of empresas.entries()) {
      gravar('empresas', {
        id: e.id,
        nome_fantasia: e.nomeFantasia,
        razao_social: e.razaoSocial,
        estrangeira: Number(e.estrangeira),
        cnpj: e.cnpj || null,
        tax_id: e.taxId || null,
        pais: e.pais || null,
        site: e.site || null,
        telefone: e.telefone || null,
        email: e.email || null,
        ativo: Number(e.ativo),
        criado_em: new Date(agora - posicao * 1000).toISOString(),
      })
      for (const tipo of e.tiposRelacionamento) {
        gravar('empresa_relacionamentos', { empresa_id: e.id, tipo })
      }
      for (const [ordem, c] of e.contatos.entries()) {
        gravar('contatos_empresa', {
          id: c.id,
          empresa_id: e.id,
          nome: c.nome,
          telefone: c.telefone || null,
          email: c.email || null,
          ordem,
          ativo: Number(c.ativo),
        })
      }
    }

    // O administrador já existe (migração); os demais entram pelo e-mail.
    for (const u of usuarios) {
      const existe = sqlite.prepare('select 1 from usuarios where email = ?').get(u.email)
      if (existe) continue
      gravar('usuarios', {
        id: u.id,
        nome: u.nome,
        email: u.email,
        cargo: u.cargo ?? null,
        papel: u.papel ?? 'admin',
        ativo: Number(u.ativo),
        criado_em: instante(u.criadoEm),
      })
    }

    for (const t of TRIBUTOS_CATALOGO_PADRAO) {
      const existe = sqlite.prepare('select 1 from tributos_catalogo where nome = ?').get(t.nome)
      if (existe) continue
      gravar('tributos_catalogo', {
        id: t.id,
        nome: t.nome,
        ativo: Number(t.ativo),
        padrao: Number(t.padrao),
      })
    }

    const c = empresaConfigPadrao
    sqlite
      .prepare(
        `update empresa_config set nome = ?, razao_social = ?, cnpj = ?, responsavel = ?,
           endereco = ?, email = ?, telefone = ?, banco = ?, agencia = ?, conta = ?, pix = ?`,
      )
      .run(
        c.nome,
        c.razaoSocial,
        c.cnpj,
        c.responsavel,
        c.endereco,
        c.email,
        c.telefone,
        c.dadosBancarios.banco,
        c.dadosBancarios.agencia,
        c.dadosBancarios.conta,
        c.dadosBancarios.pix,
      )
    sqlite
      .prepare('update preferencias_sistema set separador_numero_pi = ?')
      .run(preferenciasSistemaPadrao.separadorNumeroPi)

    for (const p of processos) {
      gravar('processos', {
        id: p.id,
        numero: p.numero,
        cliente_id: p.clienteId,
        status: p.status,
        modal: p.modal,
        exportador_id: p.exportadorId ?? null,
        referencia_cliente: p.referenciaCliente ?? null,
        fornecedor_frete_id: p.fornecedorFreteId ?? null,
        licenca_importacao:
          p.licencaImportacao === undefined ? null : Number(p.licencaImportacao),
        tipo_carga: p.tipoCarga ?? null,
        navio: p.navio ?? null,
        origem: p.origem ?? null,
        destino: p.destino ?? null,
        previsao_embarque: p.previsaoEmbarque ?? null,
        previsao_chegada: p.previsaoChegada ?? null,
        hbl_hawb: p.hblHawb ?? null,
        conhecimento_embarque: p.conhecimentoEmbarque ?? null,
        data_liberacao_mapa: p.dataLiberacaoMapa ?? null,
        data_chegada: p.dataChegada ?? null,
        data_presenca_carga: p.dataPresencaCarga ?? null,
        numerario_enviado_em: p.numerarioEnviadoEm ?? null,
        numerario_pago_em: p.numerarioPagoEm ?? null,
        numero_di: p.numeroDi ?? null,
        data_ci: p.dataCi ?? null,
        data_siscargo: p.dataSiscargo ?? null,
        data_icms: p.dataIcms ?? null,
        data_encerramento: p.dataEncerramento ?? null,
        canal_parametrizacao: p.canalParametrizacao ?? null,
        criado_em: instante(p.criadoEm),
      })
      for (const empresa_id of p.fornecedoresCotadosIds ?? []) {
        gravar('processo_fornecedores_cotados', { processo_id: p.id, empresa_id })
      }
      for (const [ordem, item] of p.produtos.entries()) {
        gravar('processo_produtos', {
          id: item.id,
          processo_id: p.id,
          nome: item.nome,
          quantidade_milesimos: paraMilesimos(item.quantidade),
          unidade_medida: item.unidadeMedida,
          ordem,
        })
      }
      if (p.numerario) {
        const numerarioId = randomUUID()
        gravar('numerarios', {
          id: numerarioId,
          processo_id: p.id,
          invoice: p.numerario.invoice,
          cotacao_moeda_e4: paraE4(p.numerario.cotacaoMoeda),
          status: p.numerario.status,
        })
        for (const [ordem, item] of p.numerario.tributos.entries()) {
          gravar('numerario_tributos', {
            id: randomUUID(),
            numerario_id: numerarioId,
            descricao: item.descricao,
            valor_centavos: paraCentavos(item.valor),
            ordem,
          })
        }
      }
      for (const [posicao, comentario] of p.comentarios.entries()) {
        gravar('comentarios', {
          id: comentario.id,
          processo_id: p.id,
          autor: comentario.autor,
          usuario_id: ID_ADMINISTRADOR,
          texto: comentario.texto,
          criado_em: instante(comentario.criadoEm, posicao),
          visivel_no_portal: Number(comentario.visivelNoPortal),
          estagio: comentario.estagio ?? null,
          ativo: Number(comentario.ativo),
        })
      }
      // Por último: os inserts dos itens mexem em `atualizado_em`.
      sqlite
        .prepare('update processos set atualizado_em = ? where id = ?')
        .run(instante(p.atualizadoEm), p.id)
    }
  })
  semear.immediate()
}

function executar() {
  // Sempre o modo de desenvolvimento, que recusa as pastas reais.
  const config = carregarConfig(['--dev'])
  mkdirSync(config.dirDados, { recursive: true })
  const sqlite = abrirSqlite(config.arquivoBanco)
  try {
    migrar(sqlite, DIR_MIGRACOES)
    semearDemo(sqlite)
  } finally {
    sqlite.close()
  }
  log.info(`Dados de demonstração gravados em ${config.arquivoBanco}.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    executar()
  } catch (erro) {
    encerrarComErro(erro)
  }
}
