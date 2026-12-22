import { useState, type FormEvent } from 'react'

import { MensagemErro } from '@/components/auth/MensagemErro'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useEnvioAcesso } from '@/hooks/use-envio-acesso'
import type { EtapaLogin } from '@/lib/auth/provedor'
import { useAuth } from '@/store/AuthContext'

interface EtapaSenhaProps {
  email: string
  aoMudarEmail: (email: string) => void
  aoAvancar: (etapa: EtapaLogin) => void
  aoEsquecerSenha: () => void
}

export function EtapaSenha({ email, aoMudarEmail, aoAvancar, aoEsquecerSenha }: EtapaSenhaProps) {
  const { entrar } = useAuth()
  // Fica só neste componente: some quando a etapa muda.
  const [senha, setSenha] = useState('')
  const { enviando, erro, enviar } = useEnvioAcesso()

  function aoEnviar(e: FormEvent) {
    e.preventDefault()
    void enviar(async () => aoAvancar(await entrar(email, senha)))
  }

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          type="email"
          autoComplete="username"
          placeholder="voce@fiorinicomex.com.br"
          className="text-base md:text-sm"
          value={email}
          onChange={(e) => aoMudarEmail(e.target.value)}
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="senha">Senha</Label>
          <button
            type="button"
            className="text-muted-foreground text-xs hover:underline"
            onClick={aoEsquecerSenha}
          >
            Esqueci a senha
          </button>
        </div>
        <Input
          id="senha"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          className="text-base md:text-sm"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          required
        />
      </div>

      <MensagemErro>{erro}</MensagemErro>

      <Button type="submit" className="w-full" disabled={enviando}>
        {enviando ? 'Entrando...' : 'Entrar'}
      </Button>
    </form>
  )
}
