import { api, ErroApi } from '@/lib/api/cliente'
import type { Usuario } from '@/types/domain'
import {
  ErroAutenticacao,
  ErroEtapaExpirada,
  SENHA_TAMANHO_MAXIMO,
  SENHA_TAMANHO_MINIMO,
  sessaoDe,
  type EtapaLogin,
  type ProvedorAutenticacao,
  type Sessao,
} from './provedor'

/**
 * Login pela nossa API (Better Auth). Caminhos, corpos e códigos de erro
 * conferidos contra o back-end (`docs/07-contrato-api.md` de lá, seção 2.1).
 * Tudo o que depende do Better Auth está neste arquivo. Caminhos relativos à
 * base (`/api`).
 */
const ROTAS = {
  entrar: '/auth/sign-in/email',
  sair: '/auth/sign-out',
  ativarTotp: '/auth/two-factor/enable',
  verificarTotp: '/auth/two-factor/verify-totp',
  verificarCodigoRecuperacao: '/auth/two-factor/verify-backup-code',
  pedirRedefinicao: '/auth/request-password-reset',
  redefinirSenha: '/auth/reset-password',
  /** Rota nossa, não do Better Auth. */
  eu: '/interno/eu',
} as const

interface RespostaEntrar {
  twoFactorRedirect?: boolean
  user?: { twoFactorEnabled?: boolean | null }
}

interface RespostaAtivarTotp {
  totpURI?: string
  backupCodes?: string[]
}

/** Nenhuma chamada de autenticação encerra a sessão em 401 (`autenticada: false`). */
function postar<T>(caminho: string, corpo: unknown) {
  return api.post<T>(caminho, corpo, { autenticada: false })
}

/** `postar` traduzindo a recusa do servidor em `ErroAutenticacao`. Rede, 422, 429 e 5xx passam como `ErroApi`. */
async function postarCredencial<T>(caminho: string, corpo: unknown, mensagemRecusa: string): Promise<T> {
  try {
    return await postar<T>(caminho, corpo)
  } catch (erro) {
    if (erro instanceof ErroApi && erro.tipo === 'http') {
      switch (erro.codigo) {
        case 'INVALID_TWO_FACTOR_COOKIE':
          throw new ErroEtapaExpirada()
        // Códigos errados demais: o desafio morreu, volta para a senha.
        case 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE':
          throw new ErroEtapaExpirada('Muitos códigos errados. Entre novamente com e-mail e senha.')
        case 'PASSWORD_TOO_SHORT':
        case 'PASSWORD_TOO_LONG':
          throw new ErroAutenticacao(
            `A senha precisa ter de ${SENHA_TAMANHO_MINIMO} a ${SENHA_TAMANHO_MAXIMO} caracteres.`,
          )
        // Endereço não autorizado no servidor: não é senha errada.
        case 'origem_invalida':
          throw erro
      }
      if ([400, 401, 403].includes(erro.status)) throw new ErroAutenticacao(mensagemRecusa)
    }
    throw erro
  }
}

async function carregarSessao(): Promise<Sessao> {
  const usuario = await api.get<Usuario>(ROTAS.eu, { autenticada: false })
  if (typeof usuario?.id !== 'string' || typeof usuario.email !== 'string') {
    throw new ErroAutenticacao('Não foi possível entrar com esta conta.')
  }
  return sessaoDe(usuario)
}

async function encerrarNoServidor() {
  try {
    await postar(ROTAS.sair, {})
  } catch (erro) {
    // 401: já não havia sessão.
    if (!(erro instanceof ErroApi && erro.status === 401)) throw erro
  }
}

export function criarProvedorApi(): ProvedorAutenticacao {
  // Preenchido só durante o cadastro do TOTP (primeiro acesso), em memória.
  // Também indica que há uma sessão parcial aberta no servidor.
  let codigosPendentes: string[] | null = null

  async function iniciarCadastroTotp(senha: string): Promise<EtapaLogin> {
    const resposta = await postarCredencial<RespostaAtivarTotp>(
      ROTAS.ativarTotp,
      { password: senha },
      'Não foi possível iniciar a verificação em duas etapas.',
    )
    const uri = resposta.totpURI ?? ''
    const chave = uri.startsWith('otpauth://') ? new URL(uri).searchParams.get('secret') : null
    if (!chave) throw new ErroAutenticacao('Não foi possível iniciar a verificação em duas etapas.')
    codigosPendentes = resposta.backupCodes ?? []
    return { tipo: 'cadastrar-totp', chave, uri }
  }

  return {
    async iniciar() {
      try {
        return await carregarSessao()
      } catch (erro) {
        // Sem resposta do servidor não dá para saber se há sessão: quem chama mostra
        // "indisponível". Sem cookie (401) ou sem TOTP (403) é anônimo.
        if (erro instanceof ErroApi && (erro.tipo !== 'http' || erro.status >= 500)) throw erro
        return null
      }
    },

    async entrar(email, senha) {
      codigosPendentes = null
      const resposta = await postarCredencial<RespostaEntrar>(
        ROTAS.entrar,
        { email: email.trim(), password: senha },
        'E-mail ou senha inválidos',
      )
      if (resposta.twoFactorRedirect) return { tipo: 'codigo-totp' }

      // Sem redirecionamento, a conta ainda não tem TOTP e o servidor abriu uma
      // sessão parcial, usada só para cadastrá-lo. Qualquer outra resposta é recusada.
      try {
        if (!resposta.user || resposta.user.twoFactorEnabled === true) {
          throw new ErroAutenticacao('Não foi possível concluir a verificação em duas etapas.')
        }
        return await iniciarCadastroTotp(senha)
      } catch (erro) {
        await encerrarNoServidor().catch(() => {})
        throw erro
      }
    },

    async verificarCodigo(codigo) {
      await postarCredencial(ROTAS.verificarTotp, { code: codigo }, 'Código inválido')
      return carregarSessao()
    },

    async usarCodigoRecuperacao(codigo) {
      await postarCredencial(
        ROTAS.verificarCodigoRecuperacao,
        { code: codigo.trim() },
        'Código de recuperação inválido',
      )
      return carregarSessao()
    },

    async confirmarCadastroTotp(codigo) {
      await postarCredencial(ROTAS.verificarTotp, { code: codigo }, 'Código inválido')
      const sessao = await carregarSessao()
      const codigosRecuperacao = codigosPendentes ?? []
      codigosPendentes = null
      return { sessao, codigosRecuperacao }
    },

    async cancelarLogin() {
      if (codigosPendentes === null) return
      codigosPendentes = null
      await encerrarNoServidor()
    },

    async sair() {
      codigosPendentes = null
      await encerrarNoServidor()
    },

    async pedirRedefinicaoSenha(email) {
      // O servidor responde igual exista a conta ou não.
      await postar(ROTAS.pedirRedefinicao, {
        email: email.trim(),
        redirectTo: `${window.location.origin}/redefinir-senha`,
      })
    },

    async redefinirSenha(token, novaSenha) {
      await postarCredencial(
        ROTAS.redefinirSenha,
        { token, newPassword: novaSenha },
        'Este link é inválido ou expirou. Peça um novo.',
      )
    },
  }
}
