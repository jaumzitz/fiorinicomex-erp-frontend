import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { configurarClienteApi } from '@/lib/api/cliente'
import { criarProvedorPadrao } from '@/lib/auth'
import type { EtapaLogin, ProvedorAutenticacao, Sessao } from '@/lib/auth/provedor'
import type { PapelUsuario, Usuario } from '@/types/domain'

export type StatusAutenticacao = 'carregando' | 'autenticado' | 'anonimo'

interface AuthContextValue {
  usuario: Usuario | null
  papel: PapelUsuario | null
  status: StatusAutenticacao
  /**
   * Muda a cada `sair()`. `App.tsx` usa como `key` dos providers de negócio:
   * remontá-los descarta o estado em memória do usuário anterior
   * (docs/06-seguranca.md seção 5). Hoje volta ao seed do mock; com a API, aos
   * dados vazios até o próximo carregamento.
   */
  idSessao: number
  /** `true` enquanto o provedor é o mock (senha e código não são verificados). */
  simulado: boolean
  /** `true` se o último `sair()` não conseguiu apagar a sessão no servidor. */
  falhaAoSair: boolean
  /** E-mail e senha. Não autentica: devolve a etapa do segundo fator. */
  entrar: (email: string, senha: string) => Promise<EtapaLogin>
  verificarCodigo: (codigo: string) => Promise<void>
  usarCodigoRecuperacao: (codigo: string) => Promise<void>
  /**
   * Primeiro acesso: devolve os códigos de recuperação. A sessão só é aplicada
   * em `concluirCadastroTotp()`, para a tela dos códigos não ser pulada.
   */
  confirmarCadastroTotp: (codigo: string) => Promise<string[]>
  concluirCadastroTotp: () => void
  cancelarLogin: () => void
  pedirRedefinicaoSenha: (email: string) => Promise<void>
  redefinirSenha: (token: string, novaSenha: string) => Promise<void>
  /** Nunca rejeita: o estado local é descartado mesmo que o servidor falhe. */
  sair: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

/**
 * Fica no topo da árvore, acima dos providers de negócio. Guarda só a sessão
 * (quem é e o papel). Não há token no front: a sessão é um cookie `httpOnly`, e
 * nada dela vai para `localStorage` (docs/06-seguranca.md seção 2.3).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  // Um provedor por montagem do app (o lazy init garante instância única).
  const [provedor] = useState<ProvedorAutenticacao>(criarProvedorPadrao)
  const [sessao, setSessao] = useState<Sessao | null>(null)
  const [status, setStatus] = useState<StatusAutenticacao>('carregando')
  const [idSessao, setIdSessao] = useState(0)
  const [falhaAoSair, setFalhaAoSair] = useState(false)
  /** Sessão pronta, esperando o usuário guardar os códigos de recuperação. */
  const sessaoPendente = useRef<Sessao | null>(null)

  const aplicarSessao = useCallback((nova: Sessao) => {
    sessaoPendente.current = null
    setFalhaAoSair(false)
    setSessao(nova)
    setStatus('autenticado')
  }, [])

  useEffect(() => {
    let cancelado = false
    provedor
      .iniciar()
      .then((restaurada) => {
        if (cancelado) return
        setSessao(restaurada)
        setStatus(restaurada ? 'autenticado' : 'anonimo')
      })
      .catch(() => {
        if (!cancelado) setStatus('anonimo')
      })
    return () => {
      cancelado = true
    }
  }, [provedor])

  const entrar = useCallback(
    (email: string, senha: string) => {
      sessaoPendente.current = null
      return provedor.entrar(email, senha)
    },
    [provedor],
  )

  const verificarCodigo = useCallback(
    async (codigo: string) => aplicarSessao(await provedor.verificarCodigo(codigo)),
    [provedor, aplicarSessao],
  )

  const usarCodigoRecuperacao = useCallback(
    async (codigo: string) => aplicarSessao(await provedor.usarCodigoRecuperacao(codigo)),
    [provedor, aplicarSessao],
  )

  const confirmarCadastroTotp = useCallback(
    async (codigo: string) => {
      const { sessao: nova, codigosRecuperacao } = await provedor.confirmarCadastroTotp(codigo)
      sessaoPendente.current = nova
      return codigosRecuperacao
    },
    [provedor],
  )

  const concluirCadastroTotp = useCallback(() => {
    if (sessaoPendente.current) aplicarSessao(sessaoPendente.current)
  }, [aplicarSessao])

  const cancelarLogin = useCallback(() => {
    sessaoPendente.current = null
    // Falha aqui não importa: a sessão parcial não dá acesso a nada e expira no servidor.
    void provedor.cancelarLogin().catch(() => {})
  }, [provedor])

  const pedirRedefinicaoSenha = useCallback(
    (email: string) => provedor.pedirRedefinicaoSenha(email),
    [provedor],
  )

  const redefinirSenha = useCallback(
    (token: string, novaSenha: string) => provedor.redefinirSenha(token, novaSenha),
    [provedor],
  )

  const sair = useCallback(async () => {
    try {
      await provedor.sair()
      setFalhaAoSair(false)
    } catch {
      setFalhaAoSair(true)
    } finally {
      setSessao(null)
      setStatus('anonimo')
      setIdSessao((n) => n + 1)
    }
  }, [provedor])

  // Liga o cliente de API ao contexto sem import circular: o cliente não
  // conhece o React, só recebe esta função.
  useEffect(() => {
    configurarClienteApi({
      aoNaoAutorizado: () => {
        void sair()
      },
    })
  }, [sair])

  const valor = useMemo<AuthContextValue>(
    () => ({
      usuario: sessao?.usuario ?? null,
      papel: sessao?.papel ?? null,
      status,
      idSessao,
      simulado: provedor.nome === 'mock',
      falhaAoSair,
      entrar,
      verificarCodigo,
      usarCodigoRecuperacao,
      confirmarCadastroTotp,
      concluirCadastroTotp,
      cancelarLogin,
      pedirRedefinicaoSenha,
      redefinirSenha,
      sair,
    }),
    [
      sessao,
      status,
      idSessao,
      provedor,
      falhaAoSair,
      entrar,
      verificarCodigo,
      usarCodigoRecuperacao,
      confirmarCadastroTotp,
      concluirCadastroTotp,
      cancelarLogin,
      pedirRedefinicaoSenha,
      redefinirSenha,
      sair,
    ],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
