import { usuarios as usuariosSeed } from '@/data/mock-data'
import type { ProvedorAutenticacao } from './provedor'
import { criarProvedorApi } from './provedor-api'
import { criarProvedorMock } from './provedor-mock'

/**
 * `VITE_AUTH_MODE` (público no bundle, não é segredo):
 * - `mock`: o app abre já autenticado como o primeiro admin.
 * - `mock-login`: mock que inicia anônimo, para exercitar `/login` e as rotas protegidas.
 * - `api`: login pela nossa API.
 *
 * Sem a variável: `mock` em desenvolvimento e **`api` em build de produção**. O
 * mock aceita qualquer senha, então em produção só entra se pedido por nome;
 * um valor desconhecido também cai na API.
 */
export function criarProvedorPadrao(): ProvedorAutenticacao {
  const modo = import.meta.env.VITE_AUTH_MODE || (import.meta.env.PROD ? 'api' : 'mock')

  if (modo !== 'mock' && modo !== 'mock-login') return criarProvedorApi()

  // O diretório simulado é o seed: usuários criados/inativados em /admin/usuarios
  // durante a sessão não mudam quem consegue entrar (o login real consulta
  // o banco, não o estado em memória).
  return criarProvedorMock({
    obterUsuarios: () => usuariosSeed,
    autoLogin: modo === 'mock',
  })
}
