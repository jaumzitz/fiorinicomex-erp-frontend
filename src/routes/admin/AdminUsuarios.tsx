import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Breadcrumb } from '@/components/layout/Breadcrumb'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useMediaQuery } from '@/hooks/use-media-query'
import { formatarData } from '@/lib/date'
import { useAuth } from '@/store/AuthContext'
import { useUsuarios } from '@/store/UsuariosContext'
import {
  PAPEIS_USUARIO,
  PAPEL_USUARIO_LABELS,
  type PapelUsuario,
  type Usuario,
} from '@/types/domain'

const FILTROS_STATUS = [
  { id: 'ativos', label: 'Ativos' },
  { id: 'inativos', label: 'Inativos' },
  { id: 'todos', label: 'Todos' },
] as const

type FiltroStatus = (typeof FILTROS_STATUS)[number]['id']

export default function AdminUsuarios() {
  const { usuarios, criarUsuario, atualizarUsuario, alternarAtivoUsuario } = useUsuarios()
  // Só UX: a API é quem barra. O desenvolvedor só ajusta o próprio nome e cargo.
  const { usuario: eu, papel } = useAuth()
  const admin = papel === 'admin'
  const podeEditar = (u: Usuario) => admin || u.id === eu?.id
  const podeInativar = (u: Usuario) => admin && u.id !== eu?.id
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('ativos')
  const [dialogAberto, setDialogAberto] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [formNome, setFormNome] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formCargo, setFormCargo] = useState('')
  const [formPapel, setFormPapel] = useState<PapelUsuario>('admin')
  const [convidado, setConvidado] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const usuariosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return usuarios.filter((u) => {
      if (filtroStatus === 'ativos' && !u.ativo) return false
      if (filtroStatus === 'inativos' && u.ativo) return false
      if (!termo) return true
      return (
        u.nome.toLowerCase().includes(termo) ||
        u.email.toLowerCase().includes(termo) ||
        (u.cargo ?? '').toLowerCase().includes(termo)
      )
    })
  }, [usuarios, busca, filtroStatus])

  function abrirNovo() {
    setEditandoId(null)
    setFormNome('')
    setFormEmail('')
    setFormCargo('')
    setFormPapel('admin')
    setDialogAberto(true)
  }

  function abrirEdicao(usuario: Usuario) {
    setEditandoId(usuario.id)
    setFormNome(usuario.nome)
    setFormEmail(usuario.email)
    setFormCargo(usuario.cargo ?? '')
    setFormPapel(usuario.papel ?? 'admin')
    setDialogAberto(true)
  }

  async function salvar() {
    if (salvando || !formNome.trim() || !formEmail.trim()) return
    const nome = formNome.trim()
    const cargo = formCargo.trim() || undefined
    setSalvando(true)
    let gravou: boolean
    if (editandoId) {
      const anterior = usuarios.find((u) => u.id === editandoId)
      gravou = await atualizarUsuario(editandoId, {
        nome,
        cargo,
        // Só o admin pode mandar `papel`, e só quando muda.
        ...(admin && formPapel !== (anterior?.papel ?? 'admin') ? { papel: formPapel } : {}),
      })
    } else {
      const email = formEmail.trim()
      gravou = (await criarUsuario({ nome, email, cargo, papel: formPapel })) !== null
      if (gravou) setConvidado(email)
    }
    setSalvando(false)
    // Recusado: o dialog fica aberto com o que foi digitado.
    if (gravou) setDialogAberto(false)
  }

  return (
    <div>
      <PageHeader
        voltarTo="/admin"
        breadcrumb={
          <Breadcrumb items={[{ label: 'Administração', to: '/admin' }, { label: 'Usuários' }]} />
        }
        title="Usuários"
        description={`${usuariosFiltrados.length} de ${usuarios.length} usuários`}
        actions={
          admin ? (
            <Button size="sm" onClick={abrirNovo}>
              <Plus className="size-4" />
              Novo usuário
            </Button>
          ) : undefined
        }
      />

      {convidado && (
        <p role="status" className="bg-muted mx-4 mt-4 rounded-md px-3 py-2 text-sm sm:mx-8">
          Convite enviado para <span className="break-all">{convidado}</span>. O acesso é liberado
          quando a pessoa definir a senha pelo link do e-mail.
        </p>
      )}

      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-8">
        <div className="relative w-full sm:w-72">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            placeholder="Buscar por nome, e-mail ou cargo"
            className="pl-8"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <Select value={filtroStatus} onValueChange={(v) => setFiltroStatus(v as FiltroStatus)}>
          <SelectTrigger size="sm" className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILTROS_STATUS.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="px-4 pb-8 sm:px-8">
        {isDesktop ? (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Papel</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usuariosFiltrados.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.nome}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell className="text-muted-foreground">{u.cargo || '—'}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {PAPEL_USUARIO_LABELS[u.papel ?? 'admin']}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatarData(u.criadoEm)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.ativo ? 'default' : 'outline'} className="text-xs">
                        {u.ativo ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {podeEditar(u) && (
                          <Button size="sm" variant="outline" onClick={() => abrirEdicao(u)}>
                            Editar
                          </Button>
                        )}
                        {podeInativar(u) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void alternarAtivoUsuario(u.id)}
                          >
                            {u.ativo ? 'Inativar' : 'Ativar'}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {usuariosFiltrados.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-muted-foreground py-10 text-center">
                      Nenhum usuário encontrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {usuariosFiltrados.map((u) => (
              <Card key={u.id}>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="font-medium">{u.nome}</span>
                      <span className="text-muted-foreground text-sm break-all">{u.email}</span>
                      <span className="text-muted-foreground text-xs">
                        {[u.cargo, PAPEL_USUARIO_LABELS[u.papel ?? 'admin']]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    <Badge variant={u.ativo ? 'default' : 'outline'} className="text-xs">
                      {u.ativo ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </div>
                  <div className="flex gap-2">
                    {podeEditar(u) && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => abrirEdicao(u)}
                      >
                        Editar
                      </Button>
                    )}
                    {podeInativar(u) && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => void alternarAtivoUsuario(u.id)}
                      >
                        {u.ativo ? 'Inativar' : 'Ativar'}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
            {usuariosFiltrados.length === 0 && (
              <p className="text-muted-foreground py-10 text-center text-sm">
                Nenhum usuário encontrado.
              </p>
            )}
          </div>
        )}
      </div>

      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editandoId ? 'Editar usuário' : 'Novo usuário'}</DialogTitle>
            <DialogDescription>
              {editandoId
                ? 'Atualize os dados de acesso deste usuário.'
                : 'A pessoa recebe um e-mail para definir a senha.'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="usuario-nome">Nome</Label>
              <Input
                id="usuario-nome"
                value={formNome}
                onChange={(e) => setFormNome(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="usuario-email">E-mail</Label>
              <Input
                id="usuario-email"
                type="email"
                value={formEmail}
                // O e-mail é o login e não muda depois do convite.
                disabled={editandoId !== null}
                onChange={(e) => setFormEmail(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="usuario-cargo">Cargo</Label>
              <Input
                id="usuario-cargo"
                placeholder="Opcional"
                value={formCargo}
                onChange={(e) => setFormCargo(e.target.value)}
              />
            </div>
            {admin && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="usuario-papel">Papel</Label>
                <Select value={formPapel} onValueChange={(v) => setFormPapel(v as PapelUsuario)}>
                  <SelectTrigger id="usuario-papel" size="sm" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAPEIS_USUARIO.map((p) => (
                      <SelectItem key={p} value={p}>
                        {PAPEL_USUARIO_LABELS[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogAberto(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => void salvar()}
              disabled={salvando || !formNome.trim() || !formEmail.trim()}
            >
              {editandoId ? 'Salvar' : 'Criar usuário'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
