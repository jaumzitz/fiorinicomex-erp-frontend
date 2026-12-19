import {
  CAMPOS_CONFIGURACAO_SEGURANCA,
  CAMPO_CONFIGURACAO_SEGURANCA_LABELS,
  CAMPO_CONFIGURACAO_SEGURANCA_UNIDADES,
  LIMITES_CONFIGURACAO_SEGURANCA,
  type CampoConfiguracaoSeguranca,
  type ConfiguracaoSeguranca,
} from '@/types/domain'

export type ErrosConfiguracaoSeguranca = Partial<Record<CampoConfiguracaoSeguranca, string>>

/**
 * Valida os campos presentes em `valores` (inteiro, min <= valor <= max) e
 * devolve as mensagens de erro por campo. Objeto vazio = válido.
 *
 * A validação real é no servidor (e nos CHECKs do banco); esta existe só
 * para dar retorno imediato na UI.
 */
export function validarConfiguracaoSeguranca(
  valores: Partial<ConfiguracaoSeguranca>,
): ErrosConfiguracaoSeguranca {
  const erros: ErrosConfiguracaoSeguranca = {}
  for (const campo of CAMPOS_CONFIGURACAO_SEGURANCA) {
    if (!(campo in valores)) continue
    const valor = valores[campo]
    const { min, max } = LIMITES_CONFIGURACAO_SEGURANCA[campo]
    const unidade = CAMPO_CONFIGURACAO_SEGURANCA_UNIDADES[campo]
    const rotulo = CAMPO_CONFIGURACAO_SEGURANCA_LABELS[campo]
    if (typeof valor !== 'number' || !Number.isFinite(valor) || !Number.isInteger(valor)) {
      erros[campo] = `${rotulo}: informe um número inteiro.`
    } else if (valor < min || valor > max) {
      erros[campo] = `${rotulo}: informe um valor entre ${min} e ${max} ${unidade}.`
    }
  }
  return erros
}
