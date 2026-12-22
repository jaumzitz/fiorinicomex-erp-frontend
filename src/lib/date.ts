/** Data de hoje (`YYYY-MM-DD`) no fuso do computador, não em UTC. */
export function hoje() {
  const agora = new Date()
  const mes = String(agora.getMonth() + 1).padStart(2, '0')
  const dia = String(agora.getDate()).padStart(2, '0')
  return `${agora.getFullYear()}-${mes}-${dia}`
}

/** Converte uma data ISO (YYYY-MM-DD) para exibição no formato dd/mm/yyyy. */
export function formatarData(iso?: string): string {
  if (!iso) return ''
  const [ano, mes, dia] = iso.split('-')
  if (!ano || !mes || !dia) return iso
  return `${dia}/${mes}/${ano}`
}
