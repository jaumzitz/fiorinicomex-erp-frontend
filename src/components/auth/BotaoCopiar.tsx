import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

import { Button } from '@/components/ui/button'

/** Copia um texto por ação do usuário (chave do TOTP, códigos de recuperação). */
export function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [resultado, setResultado] = useState<'copiado' | 'falhou' | null>(null)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setResultado('copiado')
    } catch {
      setResultado('falhou')
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={copiar} aria-live="polite">
      {resultado === 'copiado' ? <Check /> : <Copy />}
      {resultado === 'copiado' ? 'Copiado' : resultado === 'falhou' ? 'Copie manualmente' : rotulo}
    </Button>
  )
}
