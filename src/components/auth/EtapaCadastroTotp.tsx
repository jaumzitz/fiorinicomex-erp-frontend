import { useState, type FormEvent } from 'react'
import { Smartphone } from 'lucide-react'

import { BotaoCopiar } from '@/components/auth/BotaoCopiar'
import { CampoCodigoTotp } from '@/components/auth/CampoCodigoTotp'
import { MensagemErro } from '@/components/auth/MensagemErro'
import { Button } from '@/components/ui/button'
import { useEnvioAcesso } from '@/hooks/use-envio-acesso'
import type { CadastroTotp } from '@/lib/auth/provedor'
import { useAuth } from '@/store/AuthContext'

interface EtapaCadastroTotpProps extends CadastroTotp {
  aoConfirmar: (codigosRecuperacao: string[]) => void
  aoVoltar: () => void
  aoExpirar: (mensagem: string) => void
}

/** Primeiro acesso: o TOTP é obrigatório. QR code é pendência (sem dependência nova). */
export function EtapaCadastroTotp({ chave, uri, aoConfirmar, aoVoltar, aoExpirar }: EtapaCadastroTotpProps) {
  const { confirmarCadastroTotp } = useAuth()
  const [codigo, setCodigo] = useState('')
  const { enviando, erro, enviar } = useEnvioAcesso(aoExpirar)

  function aoEnviar(e: FormEvent) {
    e.preventDefault()
    void enviar(async () => aoConfirmar(await confirmarCadastroTotp(codigo)))
  }

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <p className="text-sm">
        No app autenticador (Google Authenticator, Microsoft Authenticator, Senhas da Apple),
        adicione uma conta digitando a chave abaixo, do tipo "baseada em tempo".
      </p>

      <div className="flex flex-col gap-2">
        <code className="bg-muted rounded-md px-3 py-2 text-center font-mono text-sm break-words">
          {chave.match(/.{1,4}/g)?.join(' ')}
        </code>
        <div className="flex flex-wrap justify-center gap-2">
          <BotaoCopiar texto={chave} rotulo="Copiar chave" />
          <Button asChild variant="outline" size="sm">
            <a href={uri}>
              <Smartphone />
              Abrir no autenticador
            </a>
          </Button>
        </div>
      </div>

      <CampoCodigoTotp valor={codigo} aoMudar={setCodigo} />

      <MensagemErro>{erro}</MensagemErro>

      <Button type="submit" className="w-full" disabled={enviando}>
        {enviando ? 'Confirmando...' : 'Confirmar'}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={aoVoltar}>
        Voltar
      </Button>
    </form>
  )
}
