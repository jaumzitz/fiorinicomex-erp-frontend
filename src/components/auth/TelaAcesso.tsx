import { useState, type ReactNode } from 'react'
import { Package } from 'lucide-react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { urlApi } from '@/lib/api/cliente'
import { cn } from '@/lib/utils'
import loginNavio from '@/assets/login-navio.jpg'

const NOME_EMPRESA = 'Fiorini Comex'

/** Logo enviado em Identidade visual (rota pública); sem ele (404), o nome. */
function Marca({ grande = false }: { grande?: boolean }) {
  const [semLogo, setSemLogo] = useState(false)

  if (!semLogo) {
    return (
      // Fundo claro: o logo costuma ser desenhado para papel.
      <img
        src={urlApi('/publico/identidade/logo')}
        alt={NOME_EMPRESA}
        onError={() => setSemLogo(true)}
        className="max-h-14 max-w-60 self-center rounded-md bg-white/90 p-2 lg:self-start"
      />
    )
  }

  return (
    <div className="flex items-center justify-center gap-2 lg:justify-start">
      <div
        className={cn(
          'flex items-center justify-center rounded-md bg-white/10 backdrop-blur-sm',
          grande ? 'size-9' : 'size-8',
        )}
      >
        <Package className={grande ? 'size-5' : 'size-4.5'} />
      </div>
      <span className="text-lg font-semibold">{NOME_EMPRESA}</span>
    </div>
  )
}

interface TelaAcessoProps {
  titulo: string
  descricao?: string
  children: ReactNode
}

/** Casca das telas de acesso (`/login`, `/redefinir-senha`), fora do `AppLayout`. */
export function TelaAcesso({ titulo, descricao, children }: TelaAcessoProps) {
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
        <Marca />
        <blockquote className="mt-6 max-w-md text-sm text-white/80">
          Gestão completa de processos de importação, do embarque ao desembaraço.
        </blockquote>
      </div>

      <div className="relative flex flex-col items-center justify-center gap-6 pt-[max(3rem,env(safe-area-inset-top))] pr-[max(1.5rem,env(safe-area-inset-right))] pb-[max(3rem,env(safe-area-inset-bottom))] pl-[max(1.5rem,env(safe-area-inset-left))]">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col text-white lg:hidden">
            <Marca grande />
          </div>

          <Card>
            <CardHeader className="text-center">
              <CardTitle className="text-xl">{titulo}</CardTitle>
              {descricao && <CardDescription>{descricao}</CardDescription>}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">{children}</CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
