// Peças de validação usadas por todas as rotas.
//
// SEMÂNTICA DE PATCH: campo ausente = não mexer; `null` = limpar. Os esquemas
// abaixo preservam essa diferença (`undefined` x `null`).
import { z } from 'zod'
import { invalido, invalidos, type CampoInvalido } from './erros.js'

/** Id vindo do cliente (rota ou corpo). Não exige uuid: os dados de demonstração usam `emp-1`. */
export const id = z.string().min(1).max(64)

/** Texto que não pode ficar vazio. */
export const textoObrigatorio = (max: number) => z.string().trim().min(1).max(max)

/** Texto que o domínio exige mas pode ficar em branco (linha recém-criada): `null` vira `''`. */
export const textoLivre = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .transform((v) => (v ?? '').trim())

/** Campo opcional do domínio: `''` e `null` limpam. */
export const textoOpcional = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .transform((v) => v?.trim() || null)
    .optional()

export const dataOpcional = z
  .string()
  .nullable()
  .transform((v) => v || null)
  .pipe(z.iso.date().nullable())
  .optional()

/** Os tetos mantêm o inteiro escalado dentro do que o JavaScript representa. */
export const dinheiro = z.number().min(0).max(1e12)
export const cambio = z.number().min(0).max(1e9)
export const quantidade = z.number().min(0).max(1e12)

function valorEm(corpo: unknown, caminho: PropertyKey[]): unknown {
  return caminho.reduce<unknown>(
    (atual, parte) =>
      typeof atual === 'object' && atual !== null
        ? (atual as Record<PropertyKey, unknown>)[parte]
        : undefined,
    corpo,
  )
}

/** Só nome do campo e motivo: o valor enviado pode ser dado pessoal. */
function camposDe(erro: z.ZodError, corpo: unknown): CampoInvalido[] {
  return erro.issues.flatMap((problema) => {
    const nome = (partes: PropertyKey[]) => partes.map(String).join('.').slice(0, 100) || 'corpo'
    if (problema.code === 'unrecognized_keys') {
      return problema.keys.map((chave) => ({
        campo: nome([...problema.path, chave]),
        motivo: 'campo_nao_permitido',
      }))
    }
    const vazio = valorEm(corpo, problema.path) ?? null
    const motivo =
      problema.code === 'invalid_type'
        ? vazio === null
          ? 'obrigatorio'
          : 'tipo_invalido'
        : problema.code === 'too_small'
          ? problema.origin === 'string' || problema.origin === 'array'
            ? 'obrigatorio'
            : 'abaixo_do_minimo'
          : problema.code === 'too_big'
            ? 'acima_do_maximo'
            : problema.code === 'invalid_format'
              ? 'formato_invalido'
              : 'valor_invalido'
    return [{ campo: nome(problema.path), motivo }]
  })
}

/** Valida o corpo; corpo ausente vale como `{}`. */
export function validar<T extends z.ZodType>(esquema: T, corpo: unknown): z.output<T> {
  const lido = esquema.safeParse(corpo ?? {})
  if (!lido.success) throw invalidos(camposDe(lido.error, corpo ?? {}))
  return lido.data
}

/** Rotas de ação não recebem campos. */
export const semCorpo = (corpo: unknown) => void validar(z.strictObject({}), corpo)

/** Confere o formato só quando o valor muda: dado antigo não trava a edição de outro campo. */
export function exigirEmail(campo: string, novo: string | null | undefined, atual?: string | null) {
  if (novo && novo !== atual && !z.email().safeParse(novo).success) {
    throw invalido(campo, 'formato_invalido')
  }
}

/** CNPJ sem pontuação, para comparar. Aceita o formato alfanumérico (2026). */
export const normalizarCnpj = (cnpj: string) => cnpj.toUpperCase().replace(/[\s./-]/g, '')

export function cnpjValido(cnpj: string): boolean {
  const limpo = normalizarCnpj(cnpj)
  if (!/^[0-9A-Z]{12}\d{2}$/.test(limpo) || /^(.)\1{13}$/.test(limpo)) return false
  // Cada caractere vale o código ASCII menos 48; pesos 2..9 da direita para a esquerda.
  const digito = (base: string) => {
    let soma = 0
    for (let i = 0; i < base.length; i++) {
      soma += (base.charCodeAt(base.length - 1 - i) - 48) * (2 + (i % 8))
    }
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const primeiro = digito(limpo.slice(0, 12))
  return limpo.slice(12) === `${primeiro}${digito(limpo.slice(0, 12) + primeiro)}`
}
