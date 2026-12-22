import { useState } from 'react'

import { BotaoCopiar } from '@/components/auth/BotaoCopiar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/store/AuthContext'

/** Última etapa do primeiro acesso. Os códigos não voltam a ser exibidos. */
export function EtapaCodigosRecuperacao({ codigos }: { codigos: string[] }) {
  const { concluirCadastroTotp } = useAuth()
  const [guardados, setGuardados] = useState(false)

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        Se perder o celular, um destes códigos substitui o app. Guarde-os num gerenciador de
        senhas: eles não serão mostrados de novo.
      </p>

      <ul className="bg-muted grid grid-cols-2 gap-x-4 gap-y-1 rounded-md px-3 py-2 text-center font-mono text-sm">
        {codigos.map((codigo) => (
          <li key={codigo}>{codigo}</li>
        ))}
      </ul>

      <BotaoCopiar texto={codigos.join('\n')} rotulo="Copiar códigos" />

      <div className="flex items-center gap-2">
        <Checkbox
          id="codigos-guardados"
          checked={guardados}
          onCheckedChange={(marcado) => setGuardados(marcado === true)}
        />
        <Label htmlFor="codigos-guardados">Guardei os códigos em local seguro</Label>
      </div>

      <Button type="button" className="w-full" disabled={!guardados} onClick={concluirCadastroTotp}>
        Continuar
      </Button>
    </div>
  )
}
