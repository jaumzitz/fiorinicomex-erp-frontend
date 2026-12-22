import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface CampoCodigoTotpProps {
  valor: string
  aoMudar: (valor: string) => void
}

export function CampoCodigoTotp({ valor, aoMudar }: CampoCodigoTotpProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="codigo-totp">Código de 6 dígitos</Label>
      <Input
        id="codigo-totp"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        placeholder="000000"
        className="text-center text-lg tracking-[0.4em] md:text-lg"
        value={valor}
        // Filtra em vez de usar `maxLength`: colar "123 456" continua funcionando.
        onChange={(e) => aoMudar(e.target.value.replace(/\D/g, '').slice(0, 6))}
        pattern="\d{6}"
        title="Informe os 6 dígitos"
        required
      />
    </div>
  )
}
