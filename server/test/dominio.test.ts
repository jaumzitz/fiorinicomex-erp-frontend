// `server/src/dominio.ts` é cópia de `src/types/domain.ts`: este arquivo acusa a
// divergência (tipos no `npm run typecheck`, valores no `npm test`).
import assert from 'node:assert/strict'
import { it } from 'node:test'
import * as front from '../../src/types/domain.js'
import * as servidor from '../src/dominio.js'

// `keyof` e `Required` pegam campo opcional que só exista de um lado.
type Igual<A, B> = [keyof A, keyof B, Required<A>, Required<B>] extends [
  keyof B,
  keyof A,
  Required<B>,
  Required<A>,
]
  ? true
  : false

export const tiposIguais: [
  Igual<servidor.ProcessoImportacao, front.ProcessoImportacao>,
  Igual<servidor.Empresa, front.Empresa>,
  Igual<servidor.ContatoEmpresa, front.ContatoEmpresa>,
  Igual<servidor.Produto, front.Produto>,
  Igual<servidor.Numerario, front.Numerario>,
  Igual<servidor.ItemTributo, front.ItemTributo>,
  Igual<servidor.Comentario, front.Comentario>,
  Igual<servidor.Anexo, front.Anexo>,
  Igual<servidor.TributoCatalogo, front.TributoCatalogo>,
  Igual<servidor.Usuario, front.Usuario>,
  Igual<servidor.EmpresaConfig, front.EmpresaConfig>,
  Igual<servidor.PreferenciasSistema, front.PreferenciasSistema>,
  Igual<servidor.ConfiguracaoSeguranca, front.ConfiguracaoSeguranca>,
] = [true, true, true, true, true, true, true, true, true, true, true, true, true]

it('enums e limites iguais aos do front', () => {
  const pares: [unknown, unknown][] = [
    [servidor.PI_STATUSES, front.PI_STATUSES],
    [servidor.MODAIS, Object.keys(front.MODAL_LABELS)],
    [servidor.TIPOS_CARGA, Object.keys(front.TIPO_CARGA_LABELS)],
    [servidor.CANAIS_PARAMETRIZACAO, front.CANAIS_PARAMETRIZACAO],
    [servidor.UNIDADES_MEDIDA, front.UNIDADES_MEDIDA],
    [servidor.TIPOS_RELACIONAMENTO_EMPRESA, front.TIPOS_RELACIONAMENTO_EMPRESA],
    [servidor.PAPEIS_USUARIO, front.PAPEIS_USUARIO],
    [servidor.NUMERARIO_STATUSES, front.NUMERARIO_STATUSES],
    [servidor.SEPARADORES_NUMERO_PI, front.SEPARADORES_NUMERO_PI],
    [servidor.LIMITES_CONFIGURACAO_SEGURANCA, front.LIMITES_CONFIGURACAO_SEGURANCA],
  ]
  for (const [a, b] of pares) assert.deepEqual(a, b)
})
