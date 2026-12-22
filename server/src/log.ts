// Mensagens do programa fora das requisições (inicialização, migração, backup).
// Regra: nunca registrar dado de negócio ou pessoal.

function linha(nivel: string, mensagem: string): string {
  return `${new Date().toISOString()} ${nivel} ${mensagem}`
}

export const log = {
  info: (mensagem: string) => console.log(linha('INFO ', mensagem)),
  aviso: (mensagem: string) => console.warn(linha('AVISO', mensagem)),
  erro: (mensagem: string) => console.error(linha('ERRO ', mensagem)),
}

/** Erro esperado, com mensagem pronta para o usuário (sem stack trace). */
export class ErroOperacao extends Error {}

export function mensagemDe(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro)
}

/** Tratamento final dos pontos de entrada. */
export function encerrarComErro(erro: unknown): never {
  if (erro instanceof ErroOperacao) log.erro(erro.message)
  else console.error(erro)
  process.exit(1)
}
