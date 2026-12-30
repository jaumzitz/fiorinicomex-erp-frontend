import { createContext, useContext, type ReactNode } from 'react'

import { useEstadoAtual } from '@/hooks/use-estado-atual'
import { api } from '@/lib/api/cliente'
import { corpoPatch, gravar } from '@/lib/api/gravacao'
import type { Usuario } from '@/types/domain'

/** `email` é o login e não muda (a API recusa o campo). */
type PatchUsuario = Partial<Pick<Usuario, 'nome' | 'cargo' | 'papel'>>

/** A conta nasce por convite: a API envia o link para definir a senha. */
type NovoUsuario = Pick<Usuario, 'nome' | 'email' | 'cargo' | 'papel'>

interface UsuariosContextValue {
  usuarios: Usuario[]
  /** `null` se não foi criado (o usuário já foi avisado). */
  criarUsuario: (dados: NovoUsuario) => Promise<Usuario | null>
  // `false` quando nada foi gravado.
  atualizarUsuario: (id: string, patch: PatchUsuario) => Promise<boolean>
  alternarAtivoUsuario: (id: string) => Promise<boolean>
}

const UsuariosContext = createContext<UsuariosContextValue | null>(null)

const ROTA = '/interno/usuarios'
const rota = (id: string) => `${ROTA}/${encodeURIComponent(id)}`

export function UsuariosProvider({
  inicial,
  children,
}: {
  inicial: Usuario[]
  children: ReactNode
}) {
  const [usuarios, atual, mudarUsuarios] = useEstadoAtual(inicial)

  const criarUsuario: UsuariosContextValue['criarUsuario'] = (dados) =>
    gravar('usuarios:novo', async () => {
      const novo = await api.post<Usuario>(ROTA, dados)
      mudarUsuarios((lista) => [novo, ...lista])
      return novo
    })

  async function escrever(id: string, tarefa: (usuario: Usuario) => Promise<Usuario>) {
    const resultado = await gravar(
      id,
      async () => {
        const usuario = atual.current.find((u) => u.id === id)
        if (!usuario) return true
        const novo = await tarefa(usuario)
        mudarUsuarios((lista) => lista.map((u) => (u.id === id ? novo : u)))
        return true
      },
      async () => {
        const lista = await api.get<Usuario[]>(ROTA)
        mudarUsuarios(() => lista)
      },
    )
    return resultado === true
  }

  const atualizarUsuario = (id: string, patch: PatchUsuario) =>
    escrever(id, () => api.patch<Usuario>(rota(id), corpoPatch(patch)))

  const alternarAtivoUsuario = (id: string) =>
    escrever(id, (usuario) =>
      api.post<Usuario>(`${rota(id)}/${usuario.ativo ? 'inativar' : 'reativar'}`),
    )

  return (
    <UsuariosContext.Provider
      value={{ usuarios, criarUsuario, atualizarUsuario, alternarAtivoUsuario }}
    >
      {children}
    </UsuariosContext.Provider>
  )
}

export function useUsuarios() {
  const ctx = useContext(UsuariosContext)
  if (!ctx) throw new Error('useUsuarios deve ser usado dentro de UsuariosProvider')
  return ctx
}
