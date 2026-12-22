import type { ReactNode } from 'react'
import { Package } from 'lucide-react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/store/AuthContext'
import { useEmpresaConfig } from '@/store/EmpresaConfigContext'
import loginNavio from '@/assets/login-navio.jpg'

interface TelaAcessoProps {
  titulo: string
  descricao?: string
  /** Como exercitar a etapa no mock. Só aparece quando o provedor é simulado. */
  dicaSimulacao?: ReactNode
  children: ReactNode
}

/** Casca das telas de acesso (`/login`, `/redefinir-senha`), fora do `AppLayout`. */
export function TelaAcesso({ titulo, descricao, dicaSimulacao, children }: TelaAcessoProps) {
  const { empresa } = useEmpresaConfig()
  const { simulado } = useAuth()

  return (
    <div className="relative grid min-h-svh lg:grid-cols-2">
      <div
        aria-hidden
        className="absolute inset-0 bg-cover bg-center lg:hidden"
        style={{
          backgroundImage: `linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.5)), url(${loginNavio})`,
        }}
      />

      <div
        className="relative hidden flex-col justify-end p-10 text-white lg:flex"
        style={{
          backgroundImage: `linear-gradient(to top, rgba(0,0,0,0.8), rgba(0,0,0,0.1) 60%), url(${loginNavio})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-md bg-white/10 backdrop-blur-sm">
            <Package className="size-4.5" />
          </div>
          <span className="text-lg font-semibold">{empresa.nome}</span>
        </div>
        <blockquote className="mt-6 max-w-md text-sm text-white/80">
          Gestão completa de processos de importação, do embarque ao desembaraço.
        </blockquote>
      </div>

      <div className="relative flex flex-col items-center justify-center gap-6 pt-[max(3rem,env(safe-area-inset-top))] pr-[max(1.5rem,env(safe-area-inset-right))] pb-[max(3rem,env(safe-area-inset-bottom))] pl-[max(1.5rem,env(safe-area-inset-left))]">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex items-center justify-center gap-2 text-white lg:hidden">
            <div className="flex size-9 items-center justify-center rounded-md bg-white/10 backdrop-blur-sm">
              <Package className="size-5" />
            </div>
            <span className="text-lg font-semibold">{empresa.nome}</span>
          </div>

          <Card>
            <CardHeader className="text-center">
              <CardTitle className="text-xl">{titulo}</CardTitle>
              {descricao && <CardDescription>{descricao}</CardDescription>}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {children}
              {simulado && (
                <div className="bg-muted text-muted-foreground rounded-md px-3 py-2 text-center text-xs">
                  <strong className="font-medium">Simulação:</strong> nada é verificado de verdade.
                  {dicaSimulacao && <div className="mt-1">{dicaSimulacao}</div>}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
