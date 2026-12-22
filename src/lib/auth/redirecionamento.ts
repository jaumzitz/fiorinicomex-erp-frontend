/**
 * Valida o parâmetro `?next=` do login. Só aceita caminho interno (começa com
 * uma única `/`), para não virar open redirect. Qualquer outra coisa cai no padrão.
 */
export function caminhoInternoSeguro(next: string | null, padrao = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return padrao
  if (/\p{Cc}/u.test(next)) return padrao
  try {
    const url = new URL(next, window.location.origin)
    if (url.origin !== window.location.origin) return padrao
    if (url.pathname === '/login') return padrao
  } catch {
    return padrao
  }
  return next
}
