import { useEffect, useRef, useSyncExternalStore } from 'react'
import { AlertTriangle, X } from 'lucide-react'

import { assinarAvisos, dispensarAviso, lerAvisos } from '@/lib/avisos'

/** Falhas de gravação, por cima de qualquer tela, dialog ou drawer. */
export function Avisos() {
  const avisos = useSyncExternalStore(assinarAvisos, lerAvisos)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const elemento = ref.current
    if (!elemento) return
    // Dialog e Sheet (Radix) tratam um clique fora deles como "fechar", ouvindo
    // no `document`: clicar no aviso não pode fechar o que está aberto.
    const parar = (e: Event) => e.stopPropagation()
    elemento.addEventListener('pointerdown', parar)
    return () => elemento.removeEventListener('pointerdown', parar)
  }, [])

  return (
    // A região fica sempre montada, senão o leitor de tela não anuncia.
    <div
      ref={ref}
      role="alert"
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 bottom-16 z-[100] flex flex-col items-center gap-2 px-4 lg:bottom-4"
    >
      {avisos.map((aviso) => (
        <div
          key={aviso.id}
          className="bg-background border-destructive pointer-events-auto flex w-full max-w-md items-start gap-2 rounded-md border p-3 text-sm shadow-lg"
        >
          <AlertTriangle className="text-destructive mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 flex-1">{aviso.mensagem}</span>
          <button
            type="button"
            aria-label="Dispensar aviso"
            onClick={() => dispensarAviso(aviso.id)}
            className="text-muted-foreground hover:text-foreground shrink-0"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  )
}
