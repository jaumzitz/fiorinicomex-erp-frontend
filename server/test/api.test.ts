// Teste de fumaça da API: caminho feliz, recusas principais e ida e volta dos
// valores. Os casos de cada bloco dependem dos anteriores (mesmo banco).
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { hoje } from '../src/banco/conversao.js'
import { subirApi } from './apoio.js'

const ADMIN = '00000000-0000-4000-8000-000000000001'

let api: Awaited<ReturnType<typeof subirApi>>
let clienteId: string
let exportadorId: string
let freteA: string
let freteB: string

const empresa = (nome: string, tipo: string, extra: object = {}) =>
  api.ok(
    'POST',
    '/empresas',
    { nomeFantasia: nome, razaoSocial: nome, tiposRelacionamento: [tipo], estrangeira: false, ...extra },
    201,
  )

const auditadas = (acao: string) =>
  api.sqlite.prepare('select * from auditoria where acao = ?').all(acao) as {
    usuario_id: string
    grupo: string
    valor_anterior: string | null
    valor_novo: string | null
  }[]

before(async () => {
  api = await subirApi()
  clienteId = (await empresa('Cliente A', 'cliente')).id
  exportadorId = (await empresa('Exportador', 'exportador', { estrangeira: true })).id
  freteA = (await empresa('Frete A', 'fornecedor_frete')).id
  freteB = (await empresa('Frete B', 'fornecedor_frete')).id
})

after(() => api.fechar())

describe('processos', () => {
  let pi: string

  it('cria com número do servidor, datas locais e sem campos vazios', async () => {
    const criado = await api.ok('POST', '/processos', { clienteId, modal: 'maritimo' }, 201)
    pi = criado.id
    assert.deepEqual(criado, {
      id: pi,
      numero: 'PI-1',
      clienteId,
      status: 'aberto',
      modal: 'maritimo',
      produtos: [],
      criadoEm: hoje(),
      atualizadoEm: hoje(),
      comentarios: [],
      anexos: [],
    })
    assert.equal((await api.ok('GET', `/processos/${pi}`)).numero, 'PI-1')
    assert.equal((await api.ok('GET', '/processos')).length, 1)
    const [registro] = auditadas('processo.criado')
    assert.equal(registro.usuario_id, ADMIN)
    assert.equal(registro.grupo, 'admin')
  })

  it('recusa criação inválida sem gastar número', async () => {
    await api.recusa('POST', '/processos', { clienteId: freteA, modal: 'aereo' }, 422, 'validacao', 'clienteId')
    await api.recusa('POST', '/processos', { clienteId, modal: 'navio' }, 422, 'validacao', 'modal')
    await api.recusa('POST', '/processos', { clienteId, modal: 'aereo', numero: 'PI-9' }, 422, 'validacao', 'numero')
    await api.recusa('POST', '/processos', {}, 422, 'validacao', 'clienteId')
    assert.equal((await api.ok('GET', '/preferencias')).proximoNumeroPi, 2)
  })

  it('PATCH: grava, preserva o que não veio e limpa com null', async () => {
    const preenchido = await api.ok('PATCH', `/processos/${pi}`, {
      exportadorId,
      referenciaCliente: ' OC-1 ',
      licencaImportacao: false,
      tipoCarga: 'FCL',
      previsaoEmbarque: '2028-02-29',
      numeroDi: 'DI-1',
      canalParametrizacao: 'verde',
    })
    assert.equal(preenchido.referenciaCliente, 'OC-1')
    assert.equal(preenchido.licencaImportacao, false)
    assert.equal(preenchido.previsaoEmbarque, '2028-02-29')
    assert.equal(preenchido.exportadorId, exportadorId)

    const depois = await api.ok('PATCH', `/processos/${pi}`, { navio: 'MSC', numeroDi: null })
    assert.equal(depois.referenciaCliente, 'OC-1')
    assert.equal(depois.navio, 'MSC')
    assert.ok(!('numeroDi' in depois))

    const limpo = await api.ok('PATCH', `/processos/${pi}`, {
      exportadorId: null,
      referenciaCliente: '',
      licencaImportacao: null,
      tipoCarga: null,
      previsaoEmbarque: null,
      canalParametrizacao: null,
      navio: null,
    })
    for (const campo of ['exportadorId', 'referenciaCliente', 'licencaImportacao', 'tipoCarga', 'previsaoEmbarque', 'canalParametrizacao', 'navio']) {
      assert.ok(!(campo in limpo), campo)
    }
    assert.equal(auditadas('processo.atualizado').length, 2)
  })

  it('PATCH recusa campo fora da lista, data inexistente e empresa errada', async () => {
    const url = `/processos/${pi}`
    for (const corpo of [{ status: 'cancelado' }, { clienteId }, { numero: 'PI-99' }, { criadoEm: '2020-01-01' }]) {
      await api.recusa('PATCH', url, corpo, 422, 'validacao', Object.keys(corpo)[0])
    }
    await api.recusa('PATCH', url, { dataCi: '2027-02-29' }, 422, 'validacao', 'dataCi')
    await api.recusa('PATCH', url, { dataCi: '29/12/2026' }, 422, 'validacao', 'dataCi')
    await api.recusa('PATCH', url, { modal: null }, 422, 'validacao', 'modal')
    await api.recusa('PATCH', url, { exportadorId: clienteId }, 422, 'validacao', 'exportadorId')
    await api.recusa('PATCH', '/processos/nao-existe', { navio: 'X' }, 404, 'nao_encontrado')
  })

  it('cotações e fornecedor aceito', async () => {
    const url = `/processos/${pi}`
    let atual = await api.ok('PATCH', url, { fornecedoresCotadosIds: [freteA] })
    atual = await api.ok('PATCH', url, { fornecedoresCotadosIds: [freteA, freteB], fornecedorFreteId: freteB })
    assert.deepEqual(atual.fornecedoresCotadosIds, [freteA, freteB])
    assert.equal(atual.fornecedorFreteId, freteB)

    await api.recusa('PATCH', url, { fornecedoresCotadosIds: [exportadorId] }, 422, 'validacao', 'fornecedoresCotadosIds')
    // Tirar a cotação do aceito o desfaz.
    atual = await api.ok('PATCH', url, { fornecedoresCotadosIds: [freteA] })
    assert.ok(!('fornecedorFreteId' in atual))
    await api.recusa('PATCH', url, { fornecedorFreteId: freteB }, 422, 'validacao', 'fornecedorFreteId')

    atual = await api.ok('PATCH', url, { fornecedoresCotadosIds: [] })
    assert.ok(!('fornecedoresCotadosIds' in atual))
  })

  it('status', async () => {
    const atual = await api.ok('POST', `/processos/${pi}/status`, { status: 'em_transito' })
    assert.equal(atual.status, 'em_transito')
    await api.recusa('POST', `/processos/${pi}/status`, { status: 'x' }, 422, 'validacao', 'status')
    const [registro] = auditadas('processo.status_alterado')
    assert.equal(registro.valor_anterior, '{"status":"aberto"}')
  })

  it('produtos: linha em branco, quantidade com 3 casas e exclusão real', async () => {
    const url = `/processos/${pi}/produtos`
    let atual = await api.ok('POST', url, { nome: '', quantidade: 1, unidadeMedida: 'unidade' }, 201)
    const produtoId = atual.produtos[0].id
    atual = await api.ok('PATCH', `${url}/${produtoId}`, { nome: 'Argamassa', quantidade: 1234.567, unidadeMedida: 'kg' })
    assert.deepEqual(atual.produtos, [{ id: produtoId, nome: 'Argamassa', quantidade: 1234.567, unidadeMedida: 'kg' }])
    await api.recusa('PATCH', `${url}/${produtoId}`, { quantidade: -1 }, 422, 'validacao', 'quantidade')
    await api.recusa('PATCH', `${url}/${produtoId}`, { quantidade: '1' }, 422, 'validacao', 'quantidade')
    atual = await api.ok('DELETE', `${url}/${produtoId}`)
    assert.deepEqual(atual.produtos, [])
    await api.recusa('DELETE', `${url}/${produtoId}`, undefined, 404, 'nao_encontrado')
  })

  it('comentários: autor do servidor e soft delete', async () => {
    const url = `/processos/${pi}/comentarios`
    let atual = await api.ok('POST', url, { texto: 'Olá', estagio: 'em_transito' }, 201)
    const [comentario] = atual.comentarios
    assert.deepEqual(comentario, {
      id: comentario.id,
      autor: 'Fiorini',
      usuarioId: ADMIN,
      texto: 'Olá',
      criadoEm: hoje(),
      visivelNoPortal: false,
      estagio: 'em_transito',
      ativo: true,
    })
    await api.recusa('POST', url, { texto: '  ' }, 422, 'validacao', 'texto')
    await api.recusa('POST', url, { texto: 'x', autor: 'Outro' }, 422, 'validacao', 'autor')
    atual = await api.ok('PATCH', `${url}/${comentario.id}`, { visivelNoPortal: true })
    assert.equal(atual.comentarios[0].visivelNoPortal, true)
    assert.equal(auditadas('comentario.visibilidade_alterada').length, 1)
    atual = await api.ok('DELETE', `${url}/${comentario.id}`)
    assert.equal(atual.comentarios[0].ativo, false)
    await api.recusa('PATCH', `${url}/${comentario.id}`, { texto: 'y' }, 404, 'nao_encontrado')
  })

  it('numerário: rascunho, liberação, pagamento e envio', async () => {
    const url = `/processos/${pi}/numerario`
    const rascunho = {
      invoice: '9000',
      cotacaoMoeda: 5.1634,
      tributos: [
        { descricao: 'ICMS', valor: 21500.29 },
        { descricao: '', valor: 0.1 },
        { descricao: 'Avulso', valor: 0.2 },
      ],
    }
    await api.recusa('POST', `${url}/liberar`, {}, 404, 'nao_encontrado')
    let atual = await api.ok('PUT', url, rascunho, 201)
    assert.deepEqual(atual.numerario, { ...rascunho, status: 'nao_liberado' })
    await api.recusa('PUT', url, { ...rascunho, status: 'pago' }, 422, 'validacao', 'status')
    await api.recusa('PUT', url, { invoice: '', cotacaoMoeda: 0, tributos: [{ descricao: 'x', valor: -1 }] }, 422, 'validacao', 'tributos.0.valor')
    await api.recusa('POST', `${url}/registrar-pagamento`, {}, 409, 'transicao_invalida')
    await api.recusa('POST', `${url}/enviar`, {}, 409, 'transicao_invalida')
    atual = await api.ok('PUT', url, { ...rascunho, tributos: rascunho.tributos.slice(0, 2) })
    assert.equal(atual.numerario.tributos.length, 2)

    atual = await api.ok('POST', `${url}/liberar`, {})
    assert.equal(atual.numerario.status, 'liberado')
    await api.recusa('PUT', url, rascunho, 409, 'transicao_invalida')
    await api.recusa('DELETE', url, undefined, 409, 'transicao_invalida')
    atual = await api.ok('POST', `${url}/desfazer-liberacao`, {})
    assert.equal(atual.numerario.status, 'nao_liberado')
    atual = await api.ok('DELETE', url)
    assert.ok(!('numerario' in atual))

    await api.ok('PUT', url, rascunho, 201)
    await api.ok('POST', `${url}/liberar`, {})
    atual = await api.ok('POST', `${url}/enviar`, {})
    assert.equal(atual.numerarioEnviadoEm, hoje())
    atual = await api.ok('POST', `${url}/registrar-pagamento`, {})
    assert.equal(atual.numerario.status, 'pago')
    assert.equal(atual.numerarioPagoEm, hoje())
    await api.recusa('POST', `${url}/desfazer-liberacao`, {}, 409, 'transicao_invalida')
    // As datas continuam editáveis pelo PATCH.
    atual = await api.ok('PATCH', `/processos/${pi}`, { numerarioPagoEm: '2026-01-02', numerarioEnviadoEm: null })
    assert.equal(atual.numerarioPagoEm, '2026-01-02')
    assert.ok(!('numerarioEnviadoEm' in atual))
    assert.equal(auditadas('numerario.excluido').length, 1)
  })
})

describe('empresas e contatos', () => {
  it('cria, edita, limpa e inativa', async () => {
    const criada = await empresa('Nova', 'cliente', { cnpj: '11.222.333/0001-81', site: '' })
    assert.ok(!('site' in criada))
    assert.equal(criada.ativo, true)
    const url = `/empresas/${criada.id}`
    let atual = await api.ok('PATCH', url, {
      tiposRelacionamento: ['recinto', 'cliente'],
      telefone: '(11) 1',
      email: 'a@b.com',
    })
    assert.deepEqual(atual.tiposRelacionamento, ['cliente', 'recinto'])
    atual = await api.ok('PATCH', url, { telefone: null, email: '' })
    assert.ok(!('telefone' in atual) && !('email' in atual))
    assert.equal(atual.cnpj, '11.222.333/0001-81')
    assert.deepEqual((await api.ok('PATCH', url, { tiposRelacionamento: [] })).tiposRelacionamento, [])
    assert.equal((await api.ok('POST', `${url}/inativar`, {})).ativo, false)
    await api.recusa('POST', '/processos', { clienteId: criada.id, modal: 'aereo' }, 422, 'validacao', 'clienteId')
    assert.equal((await api.ok('POST', `${url}/reativar`, {})).ativo, true)
    assert.equal((await api.ok('GET', url)).id, criada.id)
    assert.equal((await api.ok('GET', '/empresas'))[0].id, criada.id)
  })

  it('recusa CNPJ repetido ou inválido e campo obrigatório vazio', async () => {
    const base = { nomeFantasia: 'X', razaoSocial: 'X', tiposRelacionamento: ['cliente'], estrangeira: false }
    await api.recusa('POST', '/empresas', { ...base, cnpj: '11222333000181' }, 409, 'cnpj_duplicado')
    await api.recusa('POST', '/empresas', { ...base, cnpj: '11.222.333/0001-82' }, 422, 'validacao', 'cnpj')
    await api.recusa('POST', '/empresas', { ...base, tiposRelacionamento: [] }, 422, 'validacao', 'tiposRelacionamento')
    await api.recusa('POST', '/empresas', { ...base, ativo: false }, 422, 'validacao', 'ativo')
    await api.recusa('PATCH', `/empresas/${clienteId}`, { nomeFantasia: '' }, 422, 'validacao', 'nomeFantasia')
    await api.recusa('PATCH', `/empresas/${clienteId}`, { email: 'sem-arroba' }, 422, 'validacao', 'email')
    // CNPJ alfanumérico (2026).
    await api.ok('PATCH', `/empresas/${clienteId}`, { cnpj: '12.ABC.345/01DE-35' })
  })

  it('contatos', async () => {
    const url = `/empresas/${clienteId}/contatos`
    let atual = await api.ok('POST', url, {}, 201)
    const contatoId = atual.contatos[0].id
    assert.deepEqual(atual.contatos, [{ id: contatoId, nome: '', ativo: true }])
    atual = await api.ok('PATCH', `${url}/${contatoId}`, { nome: 'Ana', telefone: '1', email: 'ana@x.com' })
    atual = await api.ok('PATCH', `${url}/${contatoId}`, { telefone: null })
    assert.deepEqual(atual.contatos, [{ id: contatoId, nome: 'Ana', email: 'ana@x.com', ativo: true }])
    assert.equal((await api.ok('POST', `${url}/${contatoId}/inativar`, {})).contatos[0].ativo, false)
    assert.equal((await api.ok('POST', `${url}/${contatoId}/reativar`, {})).contatos[0].ativo, true)
    await api.recusa('PATCH', `/empresas/${freteA}/contatos/${contatoId}`, { nome: 'x' }, 404, 'nao_encontrado')
  })
})

describe('cadastros e configurações', () => {
  it('catálogo de tributos', async () => {
    assert.equal((await api.ok('GET', '/tributos-catalogo')).length, 6)
    const novo = await api.ok('POST', '/tributos-catalogo', { nome: 'Anuência' }, 201)
    assert.deepEqual(novo, { id: novo.id, nome: 'Anuência', ativo: true, padrao: false })
    const url = `/tributos-catalogo/${novo.id}`
    assert.equal((await api.ok('PATCH', url, { padrao: true })).padrao, true)
    assert.equal((await api.ok('POST', `${url}/inativar`, {})).ativo, false)
    const reativado = await api.ok('POST', '/tributos-catalogo', { nome: 'ANUÊNCIA' })
    assert.deepEqual(reativado, { id: novo.id, nome: 'Anuência', ativo: true, padrao: true })
    await api.recusa('PATCH', url, { nome: 'Outro' }, 422, 'validacao', 'nome')
    await api.recusa('POST', '/tributos-catalogo', { nome: ' ' }, 422, 'validacao', 'nome')
  })

  it('usuários', async () => {
    const eu = await api.ok('GET', '/eu')
    assert.equal(eu.id, ADMIN)
    assert.equal(eu.papel, 'admin')
    const novo = await api.ok('POST', '/usuarios', { nome: 'Dev', email: 'dev@x.com', cargo: 'TI', papel: 'desenvolvedor' }, 201)
    assert.equal(novo.criadoEm, hoje())
    const editado = await api.ok('PATCH', `/usuarios/${novo.id}`, { cargo: null, email: 'dev2@x.com' })
    assert.ok(!('cargo' in editado))
    assert.equal(editado.email, 'dev2@x.com')
    await api.recusa('POST', '/usuarios', { nome: 'N', email: 'DEV2@x.com' }, 409, 'email_duplicado')
    await api.recusa('POST', '/usuarios', { nome: 'N', email: 'x' }, 422, 'validacao', 'email')
    await api.recusa('POST', `/usuarios/${ADMIN}/inativar`, {}, 409, 'usuario_do_programa')
    await api.recusa('PATCH', `/usuarios/${ADMIN}`, { papel: 'desenvolvedor' }, 409, 'usuario_do_programa')
    assert.equal((await api.ok('POST', `/usuarios/${novo.id}/inativar`, {})).ativo, false)
    assert.equal((await api.ok('POST', `/usuarios/${novo.id}/reativar`, {})).ativo, true)
    assert.equal((await api.ok('GET', '/usuarios')).length, 2)
  })

  it('preferências e próximo número do PI', async () => {
    const depois = await api.ok('PATCH', '/preferencias', { separadorNumeroPi: 'nenhum', proximoNumeroPi: 500 })
    assert.deepEqual(depois, { separadorNumeroPi: 'nenhum', proximoNumeroPi: 500 })
    assert.equal((await api.ok('POST', '/processos', { clienteId, modal: 'aereo' }, 201)).numero, 'PI-500')
    await api.recusa('PATCH', '/preferencias', { proximoNumeroPi: 500 }, 422, 'validacao', 'proximoNumeroPi')
    assert.equal((await api.ok('PATCH', '/preferencias', { proximoNumeroPi: 501 })).proximoNumeroPi, 501)
    assert.equal((await api.ok('GET', '/preferencias')).separadorNumeroPi, 'nenhum')
  })

  it('dados da empresa', async () => {
    const atual = await api.ok('PATCH', '/empresa-config', {
      razaoSocial: 'Fiorini Ltda',
      dadosBancarios: { pix: 'chave', banco: 'BB' },
    })
    assert.equal(atual.razaoSocial, 'Fiorini Ltda')
    assert.deepEqual(atual.dadosBancarios, { banco: 'BB', agencia: '', conta: '', pix: 'chave' })
    const limpo = await api.ok('PATCH', '/empresa-config', { razaoSocial: null, dadosBancarios: { pix: '' } })
    assert.equal(limpo.razaoSocial, '')
    assert.equal(limpo.dadosBancarios.banco, 'BB')
    assert.deepEqual(await api.ok('GET', '/empresa-config'), limpo)
    await api.recusa('PATCH', '/empresa-config', { logoHorizontalUrl: 'x' }, 422, 'validacao', 'logoHorizontalUrl')
    assert.equal(auditadas('empresa_config.atualizada').length, 2)
  })

  it('configuração de segurança', async () => {
    const url = '/configuracao-seguranca'
    assert.ok(!('atualizadoEm' in (await api.ok('GET', url))))
    const atual = await api.ok('PATCH', url, { otpValidadeMin: 10 })
    assert.equal(atual.otpValidadeMin, 10)
    assert.equal(atual.atualizadoPor, ADMIN)
    assert.match(atual.atualizadoEm, /^\d{4}-\d\d-\d\dT/)
    await api.recusa('PATCH', url, { otpValidadeMin: 31 }, 422, 'validacao', 'otpValidadeMin')
    await api.recusa('PATCH', url, { otpTentativas: 3.5 }, 422, 'validacao', 'otpTentativas')
    assert.equal((await api.ok('POST', `${url}/restaurar-padrao`, {})).otpValidadeMin, 5)
  })
})

describe('transações', () => {
  it('criações simultâneas recebem números diferentes e seguidos', async () => {
    const { proximoNumeroPi } = await api.ok('GET', '/preferencias')
    const criados = await Promise.all(
      Array.from({ length: 8 }, () => api.ok('POST', '/processos', { clienteId, modal: 'aereo' }, 201)),
    )
    assert.deepEqual(
      criados.map((p) => Number(p.numero.slice(3))).sort((a, b) => a - b),
      Array.from({ length: 8 }, (_, i) => proximoNumeroPi + i),
    )
  })

  it('falha no meio desfaz tudo', async () => {
    const antes = (await api.ok('GET', '/empresas')).length
    await api.recusa(
      'POST',
      '/empresas',
      {
        nomeFantasia: 'Meio',
        razaoSocial: 'Meio',
        tiposRelacionamento: ['cliente'],
        estrangeira: false,
        contatos: [{ nome: 'ok' }, { nome: 'ruim', email: 'x' }],
      },
      422,
      'validacao',
      'email',
    )
    assert.equal((await api.ok('GET', '/empresas')).length, antes)
  })
})

describe('proteções', () => {
  it('recusa origem de fora, rota inexistente e JSON quebrado', async () => {
    const corpo = { status: 'aberto' }
    const fora = await api.chamar('POST', '/processos/x/status', corpo, { origin: 'http://exemplo.com' })
    assert.equal(fora.status, 403)
    // O Vite só é aceito quando o programa roda com --dev.
    const vite = await api.chamar('GET', '/eu', undefined, { origin: 'http://localhost:5173' })
    assert.equal(vite.status, 403)
    await api.recusa('DELETE', '/processos', undefined, 404, 'nao_encontrado')
    const quebrado = await api.chamar('POST', '/processos', '{', { 'content-type': 'application/json' })
    assert.equal(quebrado.status, 400)
  })
})
