import { Loader2, ShieldAlert } from 'lucide-react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { useAuth } from '@/store/AuthContext'
import type { PapelUsuario } from '@/types/domain'

/**
 * Layout route que só deixa passar quem está autenticado (e, se `papeis`
 * vier, tem um dos papéis).
 *
 * É SÓ UX: esconder uma tela no React não protege dado nenhum, porque o código
 * do front pode ser contornado. A autorização real é feita na API (token +
 * banco), a cada request (docs/06-seguranca.md, seção 1.1).
 */
export function RotaProtegida({ papeis }: { papeis?: PapelUsuario[] }) {
  const { status, papel } = useAuth()
  const location = useLocation()

  // Enquanto a sessão é restaurada nada de negócio é renderizado.
  if (status === 'carregando') {
    return (
      <div role="status" className="text-muted-foreground flex h-dvh items-center justify-center gap-2 text-sm">
        <Loader2 className="size-4 animate-spin" />
        Carregando...
      </div>
    )
  }

  if (status === 'anonimo') {
    const next = location.pathname + location.search + location.hash
    const destino = next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`
    return <Navigate to={destino} replace />
  }

  if (papeis && (!papel || !papeis.includes(papel))) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-6 py-24 text-center">
        <ShieldAlert className="text-muted-foreground size-8" />
        <h1 className="text-lg font-semibold">Acesso restrito</h1>
        <p className="text-muted-foreground max-w-sm text-sm">
          Seu perfil não tem permissão para abrir esta página.
        </p>
      </div>
    )
  }

  return <Outlet />
}
