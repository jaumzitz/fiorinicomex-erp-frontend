import type { Usuario } from '@/types/domain'
import {
  ErroAutenticacao,
  ErroEtapaExpirada,
  SENHA_TAMANHO_MINIMO,
  sessaoDe,
  type ProvedorAutenticacao,
  type Sessao,
} from './provedor'

interface OpcoesProvedorMock {
  /** Diretório de identidades simulado (na Fase 2 são os usuários do banco). */
  obterUsuarios: () => Usuario[]
  /** `true`: `iniciar()` já devolve o primeiro admin ativo (o app abre direto, como na Fase 1). */
  autoLogin: boolean
}

// Gatilhos para exercitar as telas. Os textos de ajuda do login citam estes valores.
export const MOCK_EMAIL_PRIMEIRO_ACESSO = 'dev@fiorinicomex.com.br'
export const MOCK_SENHA_RECUSADA = 'errada'
export const MOCK_CODIGO_RECUSADO = '000000'
export const MOCK_TOKEN_REDEFINICAO = 'simulado'

const MOCK_CHAVE_TOTP = 'JBSWY3DPEHPK3PXP'
const MOCK_CODIGOS_RECUPERACAO = Array.from({ length: 10 }, (_, i) => `SIMUL-${String(i + 1).padStart(5, '0')}`)

function normalizarEmail(email: string) {
  return email.trim().toLowerCase()
}

// Atraso fixo e igual nos dois desfechos, só para exercitar o estado de envio das telas.
function atraso() {
  return new Promise<void>((resolve) => setTimeout(resolve, 400))
}

/**
 * ATENÇÃO — SÓ DESENVOLVIMENTO. Este provedor NÃO autentica de verdade: aceita
 * qualquer senha de um usuário ativo e qualquer código de 6 dígitos. Em build
 * de produção só é usado com `VITE_AUTH_MODE` explícito (ver `./index.ts`).
 * Tudo vive em memória: um reload perde a sessão e os cadastros de TOTP.
 */
export function criarProvedorMock({ obterUsuarios, autoLogin }: OpcoesProvedorMock): ProvedorAutenticacao {
  let sessao: Sessao | null = null
  /** Usuário que acertou a senha e ainda não passou pelo segundo fator. */
  let pendente: Usuario | null = null
  const semTotp = new Set([MOCK_EMAIL_PRIMEIRO_ACESSO])

  async function concluirSegundoFator(valido: boolean, mensagemRecusa: string): Promise<Sessao> {
    await atraso()
    if (!pendente) throw new ErroEtapaExpirada()
    if (!valido) throw new ErroAutenticacao(mensagemRecusa)
    sessao = sessaoDe(pendente)
    pendente = null
    return sessao
  }

  const codigoTotpValido = (codigo: string) => /^\d{6}$/.test(codigo) && codigo !== MOCK_CODIGO_RECUSADO

  return {
    nome: 'mock',

    async iniciar() {
      if (sessao) return sessao
      if (!autoLogin) return null
      const admin = obterUsuarios().find((u) => u.ativo && (u.papel ?? 'admin') === 'admin')
      sessao = admin ? sessaoDe(admin) : null
      return sessao
    },

    async entrar(email, senha) {
      await atraso()
      pendente = null
      const alvo = normalizarEmail(email)
      const usuario = obterUsuarios().find((u) => u.ativo && normalizarEmail(u.email) === alvo)
      // E-mail desconhecido, usuário inativo e senha errada caem no mesmo erro, de propósito.
      if (!usuario || senha === MOCK_SENHA_RECUSADA) throw new ErroAutenticacao()
      pendente = usuario
      if (!semTotp.has(alvo)) return { tipo: 'codigo-totp' }
      return {
        tipo: 'cadastrar-totp',
        chave: MOCK_CHAVE_TOTP,
        uri: `otpauth://totp/Netuno%20ERP:${encodeURIComponent(alvo)}?secret=${MOCK_CHAVE_TOTP}&issuer=Netuno%20ERP`,
      }
    },

    verificarCodigo(codigo) {
      return concluirSegundoFator(codigoTotpValido(codigo), 'Código inválido')
    },

    usarCodigoRecuperacao(codigo) {
      const valido = /^[a-z0-9]{5}-?[a-z0-9]{5}$/i.test(codigo.trim())
      return concluirSegundoFator(valido, 'Código de recuperação inválido')
    },

    async confirmarCadastroTotp(codigo) {
      const nova = await concluirSegundoFator(codigoTotpValido(codigo), 'Código inválido')
      semTotp.delete(normalizarEmail(nova.usuario.email))
      return { sessao: nova, codigosRecuperacao: MOCK_CODIGOS_RECUPERACAO }
    },

    async cancelarLogin() {
      pendente = null
    },

    async sair() {
      sessao = null
      pendente = null
    },

    async pedirRedefinicaoSenha(_email) {
      // Nada é enviado. Resolve igual para qualquer e-mail.
      await atraso()
    },

    async redefinirSenha(token, novaSenha) {
      await atraso()
      if (token !== MOCK_TOKEN_REDEFINICAO) {
        throw new ErroAutenticacao('Este link é inválido ou expirou. Peça um novo.')
      }
      if (novaSenha.length < SENHA_TAMANHO_MINIMO) {
        throw new ErroAutenticacao(`A senha precisa ter pelo menos ${SENHA_TAMANHO_MINIMO} caracteres.`)
      }
    },
  }
}
