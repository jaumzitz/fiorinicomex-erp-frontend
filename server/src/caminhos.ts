import { fileURLToPath } from 'node:url'

// `src/` e `dist/` têm a mesma profundidade: a raiz do repositório fica dois
// níveis acima tanto em desenvolvimento quanto no programa compilado.
const RAIZ = new URL('../../', import.meta.url)

/** Build do front servido pelo programa (`npm run build:local`, na raiz). */
export const DIR_FRONT = fileURLToPath(new URL('dist', RAIZ))

/** Migrações SQL do banco. */
export const DIR_MIGRACOES = fileURLToPath(new URL('db/migrations', RAIZ))
