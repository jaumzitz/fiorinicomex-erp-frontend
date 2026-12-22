// Conversões entre o domínio (reais, kg, datas locais) e o banco (docs/04).

export const paraCentavos = (valor: number) => Math.round(valor * 100)
export const deCentavos = (centavos: number) => centavos / 100

/** Câmbio: 4 casas. */
export const paraE4 = (taxa: number) => Math.round(taxa * 10_000)
export const deE4 = (inteiro: number) => inteiro / 10_000

/** Quantidade: 3 casas. */
export const paraMilesimos = (quantidade: number) => Math.round(quantidade * 1000)
export const deMilesimos = (inteiro: number) => inteiro / 1000

/** `YYYY-MM-DD` no fuso do computador. */
export function dataLocal(data: Date): string {
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')
  return `${data.getFullYear()}-${mes}-${dia}`
}

export const hoje = () => dataLocal(new Date())

/** Instante UTC do banco -> data local. Cortar a string erraria o dia à noite. */
export const dataDoInstante = (instante: string) => dataLocal(new Date(instante))
