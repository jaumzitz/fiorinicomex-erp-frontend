import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { MensagemErro } from '@/components/auth/MensagemErro'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useEnvioAcesso } from '@/hooks/use-envio-acesso'
import { MOCK_TOKEN_REDEFINICAO } from '@/lib/auth/provedor-mock'
import { useAuth } from '@/store/AuthContext'

interface EtapaEsqueciSenhaProps {
  email: string
  aoMudarEmail: (email: string) => void
  aoVoltar: () => void
}

export function EtapaEsqueciSenha({ email, aoMudarEmail, aoVoltar }: EtapaEsqueciSenhaProps) {
  const { pedirRedefinicaoSenha, simulado } = useAuth()
  const [enviado, setEnviado] = useState(false)
  const { enviando, erro, enviar } = useEnvioAcesso()

  function aoEnviar(e: FormEvent) {
    e.preventDefault()
    void enviar(async () => {
      await pedirRedefinicaoSenha(email)
      setEnviado(true)
    })
  }

  if (enviado) {
    return (
      <div className="flex flex-col gap-4">
        {/* Mesmo texto exista a conta ou não. */}
        <p role="status" className="text-center text-sm">
          Se houver uma conta com esse e-mail, você receberá um link para redefinir a senha.
          Confira também a caixa de spam.
        </p>
        {simulado && (
          <Button asChild variant="link" size="sm">
            <Link to={`/redefinir-senha?token=${MOCK_TOKEN_REDEFINICAO}`}>Abrir o link simulado</Link>
          </Button>
        )}
        <Button type="button" variant="outline" onClick={aoVoltar}>
          Voltar para o login
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email-recuperacao">E-mail</Label>
        <Input
          id="email-recuperacao"
          type="email"
          autoComplete="username"
          placeholder="voce@fiorinicomex.com.br"
          className="text-base md:text-sm"
          value={email}
          onChange={(e) => aoMudarEmail(e.target.value)}
          required
        />
      </div>

      <MensagemErro>{erro}</MensagemErro>

      <Button type="submit" className="w-full" disabled={enviando}>
        {enviando ? 'Enviando...' : 'Enviar link'}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={aoVoltar}>
        Voltar
      </Button>
    </form>
  )
}
