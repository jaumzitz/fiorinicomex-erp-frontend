import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { MensagemErro } from '@/components/auth/MensagemErro'
import { TelaAcesso } from '@/components/auth/TelaAcesso'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useEnvioAcesso } from '@/hooks/use-envio-acesso'
import { SENHA_TAMANHO_MAXIMO, SENHA_TAMANHO_MINIMO } from '@/lib/auth/provedor'
import { MOCK_TOKEN_REDEFINICAO } from '@/lib/auth/provedor-mock'
import { useAuth } from '@/store/AuthContext'

/**
 * Destino do link de e-mail: `?token=...` (recuperação de senha) ou
 * `?token=...&convite=1` (primeiro acesso de um convidado). `?error=...` indica
 * link recusado pela API antes de chegar aqui.
 */
export default function RedefinirSenha() {
  const { redefinirSenha } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  // Lido uma vez: o token passa a viver só na memória deste componente.
  const [link] = useState(() => ({
    token: searchParams.has('error') ? null : searchParams.get('token'),
    convite: searchParams.has('convite'),
  }))
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [concluido, setConcluido] = useState(false)
  const [divergente, setDivergente] = useState(false)
  const { enviando, erro, enviar } = useEnvioAcesso()

  // Tira o token da barra de endereço (e desta entrada do histórico).
  useEffect(() => {
    if (searchParams.size > 0) setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams])

  const titulo = link.convite ? 'Definir sua senha' : 'Redefinir senha'

  function aoEnviar(e: FormEvent) {
    e.preventDefault()
    const token = link.token
    if (!token) return
    if (senha !== confirmacao) {
      setDivergente(true)
      return
    }
    setDivergente(false)
    void enviar(async () => {
      await redefinirSenha(token, senha)
      setSenha('')
      setConfirmacao('')
      setConcluido(true)
    })
  }

  const voltarAoLogin = (
    <Button asChild variant="ghost" size="sm">
      <Link to="/login">Ir para o login</Link>
    </Button>
  )

  if (concluido) {
    return (
      <TelaAcesso titulo={titulo}>
        <p role="status" className="text-center text-sm">
          Senha definida. Entre com ela para continuar.
        </p>
        <Button asChild>
          <Link to="/login">Ir para o login</Link>
        </Button>
      </TelaAcesso>
    )
  }

  if (!link.token) {
    return (
      <TelaAcesso titulo={titulo}>
        <p role="alert" className="text-center text-sm">
          Link inválido ou incompleto. Abra novamente o link do e-mail ou peça um novo em
          "Esqueci a senha".
        </p>
        {voltarAoLogin}
      </TelaAcesso>
    )
  }

  return (
    <TelaAcesso
      titulo={titulo}
      descricao={`Use pelo menos ${SENHA_TAMANHO_MINIMO} caracteres`}
      dicaSimulacao={`Só o token "${MOCK_TOKEN_REDEFINICAO}" é aceito; a senha não é guardada.`}
    >
      <form onSubmit={aoEnviar} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nova-senha">Nova senha</Label>
          <Input
            id="nova-senha"
            type="password"
            autoComplete="new-password"
            className="text-base md:text-sm"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            minLength={SENHA_TAMANHO_MINIMO}
            maxLength={SENHA_TAMANHO_MAXIMO}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirmacao-senha">Repita a nova senha</Label>
          <Input
            id="confirmacao-senha"
            type="password"
            autoComplete="new-password"
            className="text-base md:text-sm"
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
            maxLength={SENHA_TAMANHO_MAXIMO}
            required
          />
        </div>

        <MensagemErro>{divergente ? 'As senhas não são iguais.' : erro}</MensagemErro>

        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? 'Salvando...' : 'Salvar senha'}
        </Button>
        {voltarAoLogin}
      </form>
    </TelaAcesso>
  )
}
