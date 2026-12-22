import { useState, type FormEvent } from 'react'

import { CampoCodigoTotp } from '@/components/auth/CampoCodigoTotp'
import { MensagemErro } from '@/components/auth/MensagemErro'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useEnvioAcesso } from '@/hooks/use-envio-acesso'
import { useAuth } from '@/store/AuthContext'

interface EtapaCodigoProps {
  /** `recuperacao`: código de recuperação no lugar do app autenticador. */
  modo: 'totp' | 'recuperacao'
  aoAlternarModo: () => void
  aoVoltar: () => void
  aoExpirar: (mensagem: string) => void
}

export function EtapaCodigo({ modo, aoAlternarModo, aoVoltar, aoExpirar }: EtapaCodigoProps) {
  const { verificarCodigo, usarCodigoRecuperacao } = useAuth()
  const [codigo, setCodigo] = useState('')
  const { enviando, erro, enviar } = useEnvioAcesso(aoExpirar)

  function aoEnviar(e: FormEvent) {
    e.preventDefault()
    void enviar(() => (modo === 'totp' ? verificarCodigo(codigo) : usarCodigoRecuperacao(codigo)))
  }

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      {modo === 'totp' ? (
        <CampoCodigoTotp valor={codigo} aoMudar={setCodigo} />
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="codigo-recuperacao">Código de recuperação</Label>
          <Input
            id="codigo-recuperacao"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            className="font-mono text-base"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            required
          />
          <p className="text-muted-foreground text-xs">Cada código vale uma única vez.</p>
        </div>
      )}

      <MensagemErro>{erro}</MensagemErro>

      <Button type="submit" className="w-full" disabled={enviando}>
        {enviando ? 'Verificando...' : 'Verificar'}
      </Button>

      <div className="flex flex-col items-center gap-1">
        <Button type="button" variant="link" size="sm" onClick={aoAlternarModo}>
          {modo === 'totp' ? 'Usar código de recuperação' : 'Usar o app autenticador'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={aoVoltar}>
          Voltar
        </Button>
      </div>
    </form>
  )
}
