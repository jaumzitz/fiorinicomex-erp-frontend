import type { PapelUsuario } from '@/types/domain'

/**
 * Papéis que podem abrir telas administrativas sensíveis (usuários, segurança).
 * Só UX: a API decide de verdade (docs/06-seguranca.md, seção 1.1).
 */
export const PAPEIS_ADMINISTRATIVOS: PapelUsuario[] = ['admin', 'desenvolvedor']
