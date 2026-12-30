import { useState } from 'react'
import { History, Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuditoria, type FiltrosAuditoria } from '@/hooks/use-auditoria'
import {
  linhasDoEvento,
  rotuloAcao,
  type ContextoAuditoria,
  type LinhaAuditoria,
} from '@/lib/auditoria'
import { formatarDataHora } from '@/lib/date'
import { useBuscarEmpresa } from '@/store/EmpresasCadastradasContext'
import { useFormatarNumeroPi } from '@/store/PreferenciasContext'
import { ACOES_AUDITORIA, type EventoAuditoria, type ProcessoImportacao } from '@/types/domain'

const TODAS_AS_ACOES = 'todas'

function Mudanca({ linha: { rotulo, antes, depois } }: { linha: LinhaAuditoria }) {
  if (depois.tipo === 'tributos') {
    return (
      <div className="flex flex-col gap-1">
        <dt className="text-muted-foreground">{rotulo}</dt>
        <dd>
          <ul className="flex flex-col gap-0.5 border-l pl-3">
            {depois.itens.map((item, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">{item.descricao}</span>
                <span className="shrink-0 tabular-nums">{item.valor}</span>
              </li>
            ))}
          </ul>
        </dd>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap gap-x-1.5">
      <dt className="text-muted-foreground">{rotulo}:</dt>
      <dd className="min-w-0 break-words">
        {antes?.tipo === 'texto' && (
          <>
            <span className="text-muted-foreground">{antes.texto}</span>
            <span aria-hidden> → </span>
            <span className="sr-only"> alterado para </span>
          </>
        )}
        {depois.texto}
      </dd>
    </div>
  )
}

function Evento({ evento, contexto }: { evento: EventoAuditoria; contexto: ContextoAuditoria }) {
  const linhas = linhasDoEvento(evento, contexto)

  return (
    <li className="flex flex-col gap-1.5 rounded-md border p-3 text-sm">
      <div className="flex flex-col gap-0.5">
        <span className="font-medium break-words">{rotuloAcao(evento.acao)}</span>
        <span className="text-muted-foreground text-xs">
          <time dateTime={evento.criadoEm}>{formatarDataHora(evento.criadoEm)}</time>
          {' · '}
          {evento.autor ? evento.autor.nome || 'Usuário sem nome' : 'Sistema'}
        </span>
      </div>
      {linhas.length > 0 && (
        <dl className="flex flex-col gap-1">
          {linhas.map((linha) => (
            <Mudanca key={linha.campo} linha={linha} />
          ))}
        </dl>
      )}
    </li>
  )
}

/** Remontada (`key`) a cada combinação de filtros. */
function ListaEventos({
  processoId,
  filtros,
}: {
  processoId: string
  filtros: FiltrosAuditoria
}) {
  const { eventos, carregando, erro, temMais, carregarMais, tentarDeNovo } = useAuditoria(
    processoId,
    filtros,
  )
  const buscarEmpresa = useBuscarEmpresa()
  const formatarPi = useFormatarNumeroPi()
  const contexto = { buscarEmpresa, formatarPi }
  const filtrado = Boolean(filtros.acao || filtros.de || filtros.ate)

  return (
    <div className="flex flex-col gap-2" aria-busy={carregando}>
      {eventos.length > 0 && (
        <ul className="flex flex-col gap-2">
          {eventos.map((evento) => (
            <Evento key={evento.id} evento={evento} contexto={contexto} />
          ))}
        </ul>
      )}

      {carregando && (
        <p
          role="status"
          className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm"
        >
          <Loader2 className="size-4 animate-spin" />
          Carregando...
        </p>
      )}

      {!carregando && erro && (
        <div role="alert" className="flex flex-col items-center gap-2 py-6 text-center">
          <p className="text-destructive text-sm">{erro}</p>
          <Button size="sm" variant="outline" onClick={tentarDeNovo}>
            Tentar de novo
          </Button>
        </div>
      )}

      {!carregando && !erro && eventos.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <History className="text-muted-foreground size-8" />
          <p className="text-muted-foreground text-sm">
            {filtrado
              ? 'Nenhum registro com estes filtros.'
              : 'Nenhum registro para este processo.'}
          </p>
        </div>
      )}

      {!carregando && !erro && temMais && (
        <Button size="sm" variant="outline" className="self-center" onClick={carregarMais}>
          Carregar mais
        </Button>
      )}
    </div>
  )
}

/** Montado a cada abertura do diálogo: os filtros zeram e os dados são relidos. */
function ConteudoAuditoria({ processoId }: { processoId: string }) {
  const [acao, setAcao] = useState(TODAS_AS_ACOES)
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')

  const filtros: FiltrosAuditoria = {
    acao: acao === TODAS_AS_ACOES ? undefined : acao,
    de: de || undefined,
    ate: ate || undefined,
  }
  const periodoInvertido = Boolean(de && ate && de > ate)
  const filtrado = Boolean(filtros.acao || de || ate)

  function limpar() {
    setAcao(TODAS_AS_ACOES)
    setDe('')
    setAte('')
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <div className="col-span-2 flex min-w-0 flex-col gap-1 sm:col-span-1">
          <Label htmlFor="auditoria-acao" className="text-muted-foreground text-xs font-normal">
            Ação
          </Label>
          <Select value={acao} onValueChange={setAcao}>
            <SelectTrigger id="auditoria-acao" size="sm" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS_AS_ACOES}>Todas as ações</SelectItem>
              {ACOES_AUDITORIA.map((a) => (
                <SelectItem key={a} value={a}>
                  {rotuloAcao(a)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor="auditoria-de" className="text-muted-foreground text-xs font-normal">
            De
          </Label>
          <Input
            id="auditoria-de"
            type="date"
            value={de}
            onChange={(e) => setDe(e.target.value)}
            className="h-8 min-w-0 appearance-none"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor="auditoria-ate" className="text-muted-foreground text-xs font-normal">
            Até
          </Label>
          <Input
            id="auditoria-ate"
            type="date"
            value={ate}
            onChange={(e) => setAte(e.target.value)}
            className="h-8 min-w-0 appearance-none"
          />
        </div>
      </div>
      {filtrado && (
        <Button size="sm" variant="link" className="h-auto self-end p-0" onClick={limpar}>
          Limpar filtros
        </Button>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {periodoInvertido ? (
          <p role="alert" className="text-destructive py-6 text-center text-sm">
            A data inicial é posterior à data final.
          </p>
        ) : (
          <ListaEventos
            key={`${filtros.acao ?? ''}|${de}|${ate}`}
            processoId={processoId}
            filtros={filtros}
          />
        )}
      </div>
    </>
  )
}

export function DialogoAuditoria({
  processo,
  open,
  onOpenChange,
}: {
  processo: ProcessoImportacao
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const formatarPi = useFormatarNumeroPi()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Altura fixa: a janela não muda de tamanho ao filtrar ou carregar. */}
      <DialogContent className="flex h-[85dvh] flex-col gap-3 p-4 sm:max-h-[40rem] sm:max-w-xl sm:p-6">
        <DialogHeader>
          <DialogTitle>Logs de auditoria</DialogTitle>
          <DialogDescription>
            Histórico do processo {formatarPi(processo.numero)}: quem mudou o quê e quando.
          </DialogDescription>
        </DialogHeader>
        <ConteudoAuditoria key={processo.id} processoId={processo.id} />
      </DialogContent>
    </Dialog>
  )
}
