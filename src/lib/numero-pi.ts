import type { SeparadorNumeroPi } from '@/types/domain'

/**
 * Formata o número do PI para exibição de acordo com a preferência do
 * sistema. O armazenamento interno (`processo.numero`) é sempre "PI-{n}" —
 * isso é só uma transformação de exibição, nunca muda o dado salvo.
 */
export function formatarNumeroPi(numero: string, separador: SeparadorNumeroPi): string {
  const digitos = numero.replace(/\D/g, '')
  return separador === 'hifen' ? `PI-${digitos}` : `PI${digitos}`
}

/** Menor número que um PI novo pode receber: o maior existente + 1. */
export function menorNumeroPiLivre(numeros: string[]): number {
  return numeros.reduce((menor, numero) => {
    const n = Number(numero.replace(/\D/g, ''))
    return Number.isSafeInteger(n) ? Math.max(menor, n + 1) : menor
  }, 1)
}

/** Número do próximo PI: o configurado em preferências, se ainda estiver livre. */
export function calcularProximoNumeroPi(numeros: string[], configurado: number): number {
  return Math.max(configurado, menorNumeroPiLivre(numeros))
}

/**
 * Normaliza um número de PI (ou um termo de busca) removendo hífen/espaços
 * e caixa, para que "PI-123", "pi123" e "123" comparem como equivalentes
 * independente do separador configurado.
 */
export function normalizarNumeroPi(valor: string): string {
  return valor.toUpperCase().replace(/[\s-]/g, '')
}
