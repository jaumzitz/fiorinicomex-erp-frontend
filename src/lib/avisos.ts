// Avisos de falha ao usuário. Fora do React para que a camada de gravação possa
// avisar mesmo depois de o drawer (ou a tela) que pediu a escrita ter fechado.

export interface Aviso {
  id: number
  mensagem: string
}

const MAXIMO = 4

let avisos: Aviso[] = []
let ultimoId = 0
const ouvintes = new Set<() => void>()

function publicar(novos: Aviso[]) {
  avisos = novos
  for (const ouvinte of ouvintes) ouvinte()
}

export function avisar(mensagem: string) {
  if (avisos.some((a) => a.mensagem === mensagem)) return
  publicar([...avisos, { id: ++ultimoId, mensagem }].slice(-MAXIMO))
}

export function dispensarAviso(id: number) {
  publicar(avisos.filter((a) => a.id !== id))
}

export function assinarAvisos(ouvinte: () => void) {
  ouvintes.add(ouvinte)
  return () => void ouvintes.delete(ouvinte)
}

export const lerAvisos = () => avisos
