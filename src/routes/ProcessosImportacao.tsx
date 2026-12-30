import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Kanban, LayoutGrid, Plus, Search, Table2 } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { ProcessoDrawer } from '@/components/ProcessoDrawer'
import { ModalIcon } from '@/components/ModalIcon'
import { STATUS_DOT_CLASS } from '@/components/StatusBadge'
import { ProcessosTable } from '@/components/processos/ProcessosTable'
import { ProcessosCards } from '@/components/processos/ProcessosCards'
import { ProcessosKanban } from '@/components/processos/ProcessosKanban'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { useBuscarEmpresa, useEmpresasCadastradas } from '@/store/EmpresasCadastradasContext'
import { normalizarNumeroPi } from '@/lib/numero-pi'
import { cn } from '@/lib/utils'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useProcessos } from '@/store/ProcessosContext'
import { MODAL_LABELS, PI_STATUSES, PI_STATUS_LABELS, type Modal } from '@/types/domain'

const CHAVE_VISUALIZACAO = 'fiorini-comex:visualizacao-processos'

type Visualizacao = 'tabela' | 'cards' | 'kanban'

const OPCOES_VISUALIZACAO: { id: Visualizacao; label: string; icon: typeof Table2 }[] = [
  { id: 'tabela', label: 'Tabela', icon: Table2 },
  { id: 'cards', label: 'Cards', icon: LayoutGrid },
  { id: 'kanban', label: 'Kanban', icon: Kanban },
]

function visualizacaoInicial(): Visualizacao {
  const salvo = localStorage.getItem(CHAVE_VISUALIZACAO)
  return salvo === 'tabela' || salvo === 'cards' || salvo === 'kanban' ? salvo : 'tabela'
}

function ComboboxCliente({
  value,
  onChange,
  opcoes,
}: {
  value: string
  onChange: (id: string) => void
  opcoes: { id: string; nome: string }[]
}) {
  const [aberto, setAberto] = useState(false)
  const [rascunho, setRascunho] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  const rotuloSelecionado = opcoes.find((o) => o.id === value)?.nome ?? 'Todos os clientes'

  useEffect(() => {
    if (!aberto) return
    function aoClicarFora(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setAberto(false)
      }
    }
    document.addEventListener('mousedown', aoClicarFora)
    return () => document.removeEventListener('mousedown', aoClicarFora)
  }, [aberto])

  const termo = rascunho.trim().toLowerCase()
  const opcoesFiltradas = termo ? opcoes.filter((o) => o.nome.toLowerCase().includes(termo)) : opcoes

  function selecionar(id: string) {
    onChange(id)
    setRascunho('')
    setAberto(false)
  }

  return (
    <div ref={containerRef} className="relative w-full sm:w-52">
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
      <Input
        placeholder="Cliente"
        value={aberto ? rascunho : rotuloSelecionado}
        onFocus={() => {
          setRascunho('')
          setAberto(true)
        }}
        onChange={(e) => setRascunho(e.target.value)}
        className="pl-8"
      />
      {aberto && (
        <div className="bg-popover absolute top-full left-0 z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border py-1 shadow-md">
          <button
            type="button"
            onClick={() => selecionar('todos')}
            className="hover:bg-accent block w-full px-3 py-1.5 text-left text-sm"
          >
            Todos os clientes
          </button>
          {opcoesFiltradas.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => selecionar(o.id)}
              className="hover:bg-accent block w-full px-3 py-1.5 text-left text-sm"
            >
              {o.nome}
            </button>
          ))}
          {opcoesFiltradas.length === 0 && (
            <p className="text-muted-foreground px-3 py-1.5 text-sm">Nenhum cliente encontrado.</p>
          )}
        </div>
      )}
    </div>
  )
}

export default function ProcessosImportacao() {
  const { processos, criarProcesso } = useProcessos()
  const { empresas } = useEmpresasCadastradas()
  const clientes = empresas.filter((e) => e.ativo && e.tiposRelacionamento.includes('cliente'))
  const buscarEmpresa = useBuscarEmpresa()
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [searchParams, setSearchParams] = useSearchParams()
  const [busca, setBusca] = useState('')
  const [statusFiltro, setStatusFiltro] = useState<string>('todos')
  const [clienteFiltro, setClienteFiltro] = useState<string>('todos')
  const [novoAberto, setNovoAberto] = useState(false)
  const [novoClienteId, setNovoClienteId] = useState('')
  const [novoModal, setNovoModal] = useState<Modal | ''>('')
  const [criando, setCriando] = useState(false)
  const [visualizacao, setVisualizacao] = useState<Visualizacao>(visualizacaoInicial)

  useEffect(() => {
    localStorage.setItem(CHAVE_VISUALIZACAO, visualizacao)
  }, [visualizacao])

  const visualizacaoEfetiva: Visualizacao = isDesktop ? visualizacao : 'cards'

  // O processo aberto no drawer vive na URL (?pi=<número>), não em estado
  // local — é o que permite "abrir em nova aba" (ctrl/cmd+clique ou menu de
  // contexto) apontar para uma URL de verdade. Usa o número do PI (não o
  // uuid interno) porque é o identificador visível/estável do processo; a
  // busca por número aceita ambos os formatos (com/sem hífen), então o
  // parâmetro também aceita.
  const numeroSelecionado = searchParams.get('pi')
  const drawerAberto = numeroSelecionado !== null
  const selecionado = numeroSelecionado
    ? (processos.find(
        (p) => normalizarNumeroPi(p.numero) === normalizarNumeroPi(numeroSelecionado),
      ) ?? null)
    : null

  const clientesUnicos = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of processos) {
      const cliente = buscarEmpresa(p.clienteId)
      if (cliente) map.set(cliente.id, cliente.nomeFantasia)
    }
    return [...map.entries()].map(([id, nome]) => ({ id, nome }))
  }, [processos, buscarEmpresa])

  const processosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    const termoNumero = normalizarNumeroPi(busca.trim())
    return processos.filter((p) => {
      const cliente = buscarEmpresa(p.clienteId)
      const combinaTermo =
        termo === '' ||
        p.numero.toLowerCase().includes(termo) ||
        (termoNumero !== '' && normalizarNumeroPi(p.numero).includes(termoNumero)) ||
        cliente?.nomeFantasia.toLowerCase().includes(termo)
      const combinaStatus = statusFiltro === 'todos' || p.status === statusFiltro
      const combinaCliente = clienteFiltro === 'todos' || p.clienteId === clienteFiltro
      return combinaTermo && combinaStatus && combinaCliente
    })
  }, [processos, busca, statusFiltro, clienteFiltro, buscarEmpresa])

  function abrirNumero(numero: string) {
    setSearchParams((atual) => {
      const novo = new URLSearchParams(atual)
      novo.set('pi', numero)
      return novo
    })
  }

  function abrirProcesso(id: string) {
    const processo = processos.find((p) => p.id === id)
    if (processo) abrirNumero(processo.numero)
  }

  function abrirProcessoNovaAba(id: string) {
    const processo = processos.find((p) => p.id === id)
    if (!processo) return
    const url = new URL(window.location.href)
    url.searchParams.set('pi', processo.numero)
    window.open(url.toString(), '_blank', 'noopener,noreferrer')
  }

  function fecharDrawer(aberto: boolean) {
    if (aberto) return
    setSearchParams((atual) => {
      const novo = new URLSearchParams(atual)
      novo.delete('pi')
      return novo
    })
  }

  async function criar() {
    if (!novoClienteId || !novoModal || criando) return
    setCriando(true)
    const novo = await criarProcesso({ clienteId: novoClienteId, modal: novoModal })
    setCriando(false)
    if (!novo) return
    setNovoAberto(false)
    setNovoClienteId('')
    setNovoModal('')
    // O número é o que o servidor devolveu.
    abrirNumero(novo.numero)
  }

  return (
    <div>
      <PageHeader
        title="Processos de Importação"
        description={`${processosFiltrados.length} de ${processos.length} processos`}
        actions={
          <Button size="sm" onClick={() => setNovoAberto(true)}>
            <Plus className="size-4" />
            Novo Processo
          </Button>
        }
      />

      <div className="flex flex-col gap-3 px-4 py-4 sm:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              placeholder="Buscar por nº do PI ou cliente"
              className="pl-8"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>

          <ComboboxCliente value={clienteFiltro} onChange={setClienteFiltro} opcoes={clientesUnicos} />

          {isDesktop && (
            <div className="bg-muted inline-flex items-center gap-0.5 self-start rounded-md p-0.5 sm:ml-auto">
              {OPCOES_VISUALIZACAO.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setVisualizacao(op.id)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-sm font-medium transition-colors',
                    visualizacao === op.id
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <op.icon className="size-4" />
                  {op.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFiltro('todos')}
            className={cn(
              'cursor-pointer rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
              statusFiltro === 'todos'
                ? 'border-foreground bg-foreground text-background'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            Todos
          </button>
          {PI_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFiltro(statusFiltro === status ? 'todos' : status)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                statusFiltro === status
                  ? 'border-foreground bg-accent text-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <span className={cn('size-1.5 rounded-full', STATUS_DOT_CLASS[status])} />
              {PI_STATUS_LABELS[status]}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pb-8 sm:px-8">
        {processos.length === 0 && (
          <p className="bg-muted mb-3 rounded-md px-3 py-2 text-sm">
            {clientes.length === 0 ? (
              <>
                Nenhum processo ainda. Primeiro{' '}
                <Link to="/empresas" className="font-medium underline">
                  cadastre uma empresa do tipo Cliente
                </Link>
                .
              </>
            ) : (
              'Nenhum processo ainda. Crie o primeiro em "Novo Processo".'
            )}
          </p>
        )}
        {visualizacaoEfetiva === 'tabela' && (
          <ProcessosTable
            processos={processosFiltrados}
            onSelecionar={abrirProcesso}
            onAbrirNovaAba={abrirProcessoNovaAba}
          />
        )}
        {visualizacaoEfetiva === 'cards' && (
          <ProcessosCards
            processos={processosFiltrados}
            onSelecionar={abrirProcesso}
            onAbrirNovaAba={abrirProcessoNovaAba}
          />
        )}
        {visualizacaoEfetiva === 'kanban' && (
          <ProcessosKanban
            processos={processosFiltrados}
            onSelecionar={abrirProcesso}
            onAbrirNovaAba={abrirProcessoNovaAba}
          />
        )}
      </div>

      <Dialog open={novoAberto} onOpenChange={setNovoAberto}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Novo Processo de Importação</DialogTitle>
            <DialogDescription>
              O número do PI é gerado automaticamente. Os demais dados podem ser
              preenchidos em seguida, no drawer do processo.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="novo-cliente">Cliente</Label>
              <Select value={novoClienteId} onValueChange={setNovoClienteId}>
                <SelectTrigger id="novo-cliente" className="w-full">
                  <SelectValue placeholder="Selecione o cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clientes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nomeFantasia}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {clientes.length === 0 && (
                <p className="text-muted-foreground text-xs">
                  Nenhum cliente ativo.{' '}
                  <Link to="/empresas" className="font-medium underline">
                    Cadastre uma empresa do tipo Cliente
                  </Link>{' '}
                  antes de criar o processo.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="novo-modal">Modal</Label>
              <Select
                value={novoModal}
                onValueChange={(v) => setNovoModal(v as Modal)}
              >
                <SelectTrigger id="novo-modal" className="w-full">
                  <SelectValue placeholder="Selecione o modal" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(MODAL_LABELS).map(([valor, label]) => (
                    <SelectItem key={valor} value={valor}>
                      <span className="inline-flex items-center gap-1.5">
                        <ModalIcon modal={valor as Modal} className="size-4" />
                        {label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setNovoAberto(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => void criar()}
              disabled={criando || !novoClienteId || !novoModal}
            >
              Criar processo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProcessoDrawer
        processo={selecionado}
        open={drawerAberto}
        onOpenChange={fecharDrawer}
      />
    </div>
  )
}
