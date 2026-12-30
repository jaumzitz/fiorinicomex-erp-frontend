import { Loader2, PlugZap } from 'lucide-react'

import { Button } from '@/components/ui/button'

export function TelaCarregando() {
  return (
    <div
      role="status"
      className="text-muted-foreground flex h-dvh items-center justify-center gap-2 text-sm"
    >
      <Loader2 className="size-4 animate-spin" />
      Carregando...
    </div>
  )
}

export function TelaIndisponivel({ aoTentarDeNovo }: { aoTentarDeNovo: () => void }) {
  return (
    <div role="alert" className="flex h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <PlugZap className="text-muted-foreground size-8" />
      <h1 className="text-lg font-semibold">Servidor indisponível</h1>
      <p className="text-muted-foreground max-w-md text-sm">
        Não foi possível falar com o servidor do Netuno. Verifique sua conexão e tente de novo
        em instantes.
      </p>
      <Button onClick={aoTentarDeNovo}>Tentar de novo</Button>
    </div>
  )
}
