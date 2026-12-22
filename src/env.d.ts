/// <reference types="vite/client" />

// Variáveis `VITE_*` vão para o bundle e são PÚBLICAS: nunca coloque segredo aqui.
interface ImportMetaEnv {
  /** `mock` | `mock-login` | `api`. Sem valor: `mock` em dev, `api` em produção. Ver `src/lib/auth/index.ts`. */
  readonly VITE_AUTH_MODE?: 'mock' | 'mock-login' | 'api'
  /** URL base da API, sem barra final. Padrão `/api` (mesma origem, necessária para o cookie de sessão). */
  readonly VITE_API_URL?: string
}
