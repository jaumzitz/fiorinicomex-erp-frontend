/** Data de hoje (`YYYY-MM-DD`) no fuso do computador, não em UTC. */
export function hoje() {
  const agora = new Date()
  const mes = String(agora.getMonth() + 1).padStart(2, '0')
  const dia = String(agora.getDate()).padStart(2, '0')
  return `${agora.getFullYear()}-${mes}-${dia}`
}

const DIA_DO_INSTANTE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const DIA_E_HORA_DO_INSTANTE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Data e hora de um instante ISO da API, no fuso de São Paulo. */
export function formatarDataHora(iso: string): string {
  const instante = new Date(iso)
  return Number.isNaN(instante.getTime()) ? iso : DIA_E_HORA_DO_INSTANTE.format(instante)
}

/**
 * Exibe como dd/mm/aaaa uma data (`YYYY-MM-DD`) ou um instante ISO da API
 * (`criadoEm`, `enviadoEm`...), este no fuso de São Paulo.
 */
export function formatarData(iso?: string): string {
  if (!iso) return ''
  if (iso.includes('T')) {
    const instante = new Date(iso)
    return Number.isNaN(instante.getTime()) ? iso : DIA_DO_INSTANTE.format(instante)
  }
  const [ano, mes, dia] = iso.split('-')
  if (!ano || !mes || !dia) return iso
  return `${dia}/${mes}/${ano}`
}
