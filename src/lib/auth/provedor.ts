import type { PapelUsuario, Usuario } from '@/types/domain'

/**
 * Sessão autenticada: quem é e com que papel. Não há token no front: a sessão é
 * um cookie `httpOnly` que o JavaScript não lê (docs/06-seguranca.md, seção 2.3).
 */
export interface Sessao {
  usuario: Usuario
  papel: PapelUsuario
}

export function sessaoDe(usuario: Usuario): Sessao {
  // `papel` ausente = admin (regra do domínio, ver `Usuario.papel`).
  return { usuario, papel: usuario.papel ?? 'admin' }
}

/** Política de senha (docs/06, seção 2.1). A API valida de novo; aqui é só UX. */
export const SENHA_TAMANHO_MINIMO = 12
export const SENHA_TAMANHO_MAXIMO = 128

/** Dados para cadastrar o TOTP no app autenticador. É segredo: só em memória, nunca em log ou URL. */
export interface CadastroTotp {
  /** Segredo em base32, para digitação manual. */
  chave: string
  /** URI `otpauth://` com o mesmo segredo, para abrir o app autenticador. */
  uri: string
}

/**
 * Próximo passo depois de e-mail e senha corretos. Não existe variante
 * "autenticado": o TOTP é obrigatório, então a senha sozinha nunca entra.
 */
export type EtapaLogin = { tipo: 'codigo-totp' } | ({ tipo: 'cadastrar-totp' } & CadastroTotp)

/** Credencial, código ou link recusado. A mensagem é genérica de propósito: não revela se a conta existe. */
export class ErroAutenticacao extends Error {
  constructor(mensagem = 'E-mail ou senha inválidos') {
    super(mensagem)
    this.name = 'ErroAutenticacao'
  }
}

/** A etapa do segundo fator venceu: é preciso informar e-mail e senha de novo. */
export class ErroEtapaExpirada extends ErroAutenticacao {
  constructor() {
    super('A verificação expirou. Entre novamente com e-mail e senha.')
    this.name = 'ErroEtapaExpirada'
  }
}

/**
 * Contrato entre o `AuthContext` e quem de fato autentica: `provedor-mock.ts`
 * (desenvolvimento) ou `provedor-api.ts` (nossa API com Better Auth). A escolha
 * é de `criarProvedorPadrao()` (`./index.ts`).
 *
 * Login: `entrar()` -> `verificarCodigo()` ou `usarCodigoRecuperacao()`; no
 * primeiro acesso, `confirmarCadastroTotp()`. Os métodos lançam
 * `ErroAutenticacao` quando recusam e `ErroApi` em falha de rede ou limite.
 * O provedor não guarda senha.
 */
export interface ProvedorAutenticacao {
  readonly nome: 'mock' | 'api'
  /** Chamado uma vez ao montar o app. Devolve a sessão restaurada ou `null`. */
  iniciar(): Promise<Sessao | null>
  entrar(email: string, senha: string): Promise<EtapaLogin>
  verificarCodigo(codigo: string): Promise<Sessao>
  usarCodigoRecuperacao(codigo: string): Promise<Sessao>
  /** Ativa o TOTP do primeiro acesso. Os códigos de recuperação só aparecem aqui. */
  confirmarCadastroTotp(codigo: string): Promise<{ sessao: Sessao; codigosRecuperacao: string[] }>
  /** Desiste de um login pela metade (voltar da etapa do código). */
  cancelarLogin(): Promise<void>
  /** Apaga a sessão no servidor. */
  sair(): Promise<void>
  /** Resolve igual exista a conta ou não. */
  pedirRedefinicaoSenha(email: string): Promise<void>
  /** Define a senha com o token do link (recuperação ou convite). */
  redefinirSenha(token: string, novaSenha: string): Promise<void>
}
