/// <reference types="vite/client" />

// Variáveis `VITE_*` vão para o bundle e são PÚBLICAS: nunca coloque segredo aqui.
interface ImportMetaEnv {
  /** URL base da API, sem barra final. Padrão `/api` (mesma origem, necessária para o cookie de sessão). */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
