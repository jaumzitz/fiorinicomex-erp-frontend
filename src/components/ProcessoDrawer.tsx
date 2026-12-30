import { Fragment, useEffect, useRef, useState } from 'react'
import {
  FileText,
  Plus,
  Check,
  Container,
  Boxes,
  Wallet,
  X,
  Construction,
  Trash2,
  Mail,
  CircleDollarSign,
  History,
  Undo,
} from 'lucide-react'

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { EditableField } from '@/components/EditableField'
import { InputSalvavel } from '@/components/InputSalvavel'
import { ModalIcon } from '@/components/ModalIcon'
import { SecaoDrawer } from '@/components/SecaoDrawer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { StatusBadge } from '@/components/StatusBadge'
import { NumerarioPreview } from '@/components/NumerarioPreview'
import { AbaAnexos } from '@/components/processos/AbaAnexos'
import { formatarData } from '@/lib/date'
import { cn } from '@/lib/utils'
import { useMediaQuery } from '@/hooks/use-media-query'
import { grupoNumerario } from '@/lib/api/gravacao'
import { useRascunho } from '@/hooks/use-rascunho'
import { useProcessos, type TributoNaTela } from '@/store/ProcessosContext'
import { useEmpresaConfig } from '@/store/EmpresaConfigContext'
import { useBuscarEmpresa, useEmpresasCadastradas } from '@/store/EmpresasCadastradasContext'
import { useTributosCatalogo } from '@/store/TributosCatalogoContext'
import { usePreferencias } from '@/store/PreferenciasContext'
import { formatarNumeroPi } from '@/lib/numero-pi'
import {
  CANAIS_PARAMETRIZACAO,
  CANAL_PARAMETRIZACAO_LABELS,
  MODAL_LABELS,
  NUMERARIO_STATUS_LABELS,
  PI_STATUSES,
  PI_STATUS_LABELS,
  TIPO_CARGA_LABELS,
  UNIDADES_MEDIDA,
  UNIDADE_MEDIDA_LABELS,
  type CanalParametrizacao,
  type Modal,
  type Numerario,
  type NumerarioStatus,
  type PiStatus,
  type ProcessoImportacao,
  type TipoCarga,
  type UnidadeMedida,
} from '@/types/domain'

function CampoMoeda({
  value,
  onSave,
  rotulo,
  placeholder,
  disabled,
  grupo,
  className,
}: {
  value: number
  onSave: (valor: number) => Promise<boolean>
  rotulo: string
  placeholder?: string
  disabled?: boolean
  grupo?: string
  className?: string
}) {
  return (
    <div className={cn('relative', className)}>
      <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm">
        R$
      </span>
      <InputSalvavel
        type="number"
        step="0.01"
        min={0}
        aria-label={rotulo}
        placeholder={placeholder}
        valor={value ? String(value) : ''}
        aoSalvar={(texto) => onSave(Number(texto) || 0)}
        disabled={disabled}
        grupo={grupo}
        className="h-8 pl-9"
      />
    </div>
  )
}

function ComboBoxTexto({
  value,
  onSave,
  opcoesDisponiveis,
  rotulo,
  placeholder,
  disabled,
  grupo,
  permitirNovo,
  className,
}: {
  value: string
  /** Chamado ao escolher, no Enter ou ao sair do campo; devolve `false` se não gravou. */
  onSave: (valor: string) => Promise<boolean>
  opcoesDisponiveis: string[]
  rotulo: string
  placeholder?: string
  disabled?: boolean
  grupo?: string
  permitirNovo?: boolean
  className?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [posicao, setPosicao] = useState<'baixo' | 'cima'>('baixo')
  const [digitou, setDigitou] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const campo = useRascunho(value, onSave, { desativado: disabled, grupo })
  const rascunho = campo.valor

  const opcoes = digitou
    ? opcoesDisponiveis.filter((t) => t.toLowerCase().includes(rascunho.trim().toLowerCase()))
    : opcoesDisponiveis

  const jaExiste = opcoesDisponiveis.some(
    (t) => t.toLowerCase() === rascunho.trim().toLowerCase(),
  )

  function escolher(valor: string) {
    campo.mudar(valor)
    campo.confirmar()
    setAberto(false)
  }

  function abrir() {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect()
      const espacoAbaixo = window.innerHeight - rect.bottom
      const espacoAcima = rect.top
      setPosicao(espacoAbaixo < 220 && espacoAcima > espacoAbaixo ? 'cima' : 'baixo')
    }
    setAberto(true)
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <Input
        aria-label={rotulo}
        aria-invalid={campo.falhou || undefined}
        placeholder={placeholder}
        value={rascunho}
        disabled={disabled}
        onFocus={() => {
          setDigitou(false)
          abrir()
        }}
        onChange={(e) => {
          campo.mudar(e.target.value)
          setDigitou(true)
          abrir()
        }}
        onBlur={() => {
          setAberto(false)
          campo.confirmar()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            escolher(rascunho.trim())
          }
        }}
        className={cn('h-8', campo.falhou && 'border-destructive text-destructive')}
      />
      {aberto && (opcoes.length > 0 || (permitirNovo && rascunho.trim() && !jaExiste)) && (
        <div
          // Clicar numa opção não pode tirar o foco (e gravar o texto pela metade).
          onMouseDown={(e) => e.preventDefault()}
          className={cn(
            'bg-popover absolute left-0 z-20 max-h-48 w-full overflow-auto rounded-md border py-1 shadow-md',
            posicao === 'baixo' ? 'top-full mt-1' : 'bottom-full mb-1',
          )}
        >
          {opcoes.map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => escolher(op)}
              className="hover:bg-accent block w-full px-3 py-1.5 text-left text-sm"
            >
              {op}
            </button>
          ))}
          {permitirNovo && rascunho.trim() && !jaExiste && (
            <button
              type="button"
              onClick={() => escolher(rascunho.trim())}
              className="hover:bg-accent text-muted-foreground block w-full px-3 py-1.5 text-left text-sm"
            >
              Adicionar "{rascunho.trim()}"
            </button>
          )}
        </div>
      )}
    </div>
  )
}

const NUMERARIO_STATUS_DOT: Record<NumerarioStatus, string> = {
  nao_liberado: 'bg-muted-foreground',
  liberado: 'bg-blue-500',
  pago: 'bg-emerald-500',
  cancelado: 'bg-destructive',
}

const CANAL_PARAMETRIZACAO_DOT: Record<CanalParametrizacao, string> = {
  verde: 'bg-emerald-500',
  amarelo: 'bg-amber-500',
  vermelho: 'bg-destructive',
}

const SECOES_PADRAO: Record<string, boolean> = {
  frete: false,
  produtos: false,
}

const ABAS_DRAWER = [
  { id: 'processo', label: 'Processo' },
  { id: 'transporte', label: 'Transporte' },
  { id: 'desembaraco', label: 'Desembaraço' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'di', label: 'DI' },
  { id: 'anexos', label: 'Anexos' },
  { id: 'comentarios', label: 'Comentários' },
] as const

type AbaDrawer = (typeof ABAS_DRAWER)[number]['id']

const CHAVE_LARGURA_DRAWER = 'fiorini-comex:largura-drawer-processo'
const LARGURA_DRAWER_PADRAO = 720
const LARGURA_DRAWER_MINIMA = 420

function larguraDrawerInicial(): number {
  const salva = Number(localStorage.getItem(CHAVE_LARGURA_DRAWER))
  return salva >= LARGURA_DRAWER_MINIMA ? salva : LARGURA_DRAWER_PADRAO
}

export function ProcessoDrawer({
  processo,
  open,
  onOpenChange,
}: {
  processo: ProcessoImportacao | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const {
    atualizarProcesso,
    alterarStatus,
    adicionarComentario,
    atualizarComentario,
    inativarComentario,
    alternarFornecedorCotado,
    definirFornecedorAceito,
    adicionarProduto,
    atualizarProduto,
    removerProduto,
    criarNumerario,
    alterarNumerario,
    excluirNumerario,
    liberarNumerario,
    desfazerLiberacaoNumerario,
    registrarPagamentoNumerario,
    registrarEnvioNumerario,
  } = useProcessos()
  const { empresas, obterOuCriarExportador } = useEmpresasCadastradas()
  const buscarEmpresa = useBuscarEmpresa()
  const { tributosCatalogo, adicionarTributoCatalogo } = useTributosCatalogo()
  const { empresa: empresaConfig } = useEmpresaConfig()
  const [numerarioAberto, setNumerarioAberto] = useState(false)
  const [confirmarDesfazerAberto, setConfirmarDesfazerAberto] = useState(false)
  const [confirmarExcluirAberto, setConfirmarExcluirAberto] = useState(false)
  const [confirmarPagamentoAberto, setConfirmarPagamentoAberto] = useState(false)
  const [auditoriaAberto, setAuditoriaAberto] = useState(false)
  const [emailAberto, setEmailAberto] = useState(false)
  const [emailContatoId, setEmailContatoId] = useState('outro')
  const [emailDestinoCustom, setEmailDestinoCustom] = useState('')
  const [emailAssunto, setEmailAssunto] = useState('')
  const [emailCorpo, setEmailCorpo] = useState('')
  const [novoComentario, setNovoComentario] = useState('')
  const [comentarioVisivel, setComentarioVisivel] = useState(false)
  const [enviandoComentario, setEnviandoComentario] = useState(false)

  const [secoesAbertas, setSecoesAbertas] = useState<Record<string, boolean>>(SECOES_PADRAO)
  const [abaAtiva, setAbaAtiva] = useState<AbaDrawer>('processo')
  const { preferencias } = usePreferencias()
  const formatarPi = (numero: string) => formatarNumeroPi(numero, preferencias.separadorNumeroPi)

  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [larguraDrawer, setLarguraDrawer] = useState(larguraDrawerInicial)
  const [redimensionando, setRedimensionando] = useState(false)
  const redimensionandoRef = useRef(false)

  useEffect(() => {
    localStorage.setItem(CHAVE_LARGURA_DRAWER, String(Math.round(larguraDrawer)))
  }, [larguraDrawer])

  useEffect(() => {
    if (!redimensionando) return
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    return () => {
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [redimensionando])

  function iniciarRedimensionamento(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // pointer pode não estar "ativo" (ex.: eventos sintéticos) — o arraste
      // ainda funciona sem captura, só não sobrevive se o ponteiro sair do puxador
    }
    redimensionandoRef.current = true
    setRedimensionando(true)
  }

  function moverRedimensionamento(e: React.PointerEvent<HTMLDivElement>) {
    if (!redimensionandoRef.current) return
    const largura = window.innerWidth - e.clientX
    const maxima = window.innerWidth * 0.9
    setLarguraDrawer(Math.min(Math.max(largura, LARGURA_DRAWER_MINIMA), maxima))
  }

  function pararRedimensionamento(e: React.PointerEvent<HTMLDivElement>) {
    redimensionandoRef.current = false
    setRedimensionando(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // idem: nada a liberar se a captura não foi estabelecida
    }
  }

  function aoRolarAbas(e: React.WheelEvent<HTMLDivElement>) {
    const el = e.currentTarget
    if (el.scrollWidth <= el.clientWidth) return
    el.scrollLeft += e.deltaY
  }

  useEffect(() => {
    setSecoesAbertas(SECOES_PADRAO)
    setAbaAtiva('processo')
    // Um comentário digitado para um PI não pode ir parar em outro.
    setNovoComentario('')
    setComentarioVisivel(false)
  }, [processo?.id])

  function alternarSecao(chave: string) {
    setSecoesAbertas((atual) => ({ ...atual, [chave]: !atual[chave] }))
  }

  function abrirSecao(chave: string) {
    setSecoesAbertas((atual) => ({ ...atual, [chave]: true }))
  }

  useEffect(() => {
    if (open && processo) {
      const clienteAtual = buscarEmpresa(processo.clienteId)
      document.title = `${formatarNumeroPi(processo.numero, preferencias.separadorNumeroPi)} | ${clienteAtual?.nomeFantasia ?? 'ERP Fiorini Comex'}`
    }
    return () => {
      document.title = 'ERP Fiorini Comex'
    }
  }, [open, processo?.numero, processo?.clienteId, preferencias.separadorNumeroPi, buscarEmpresa])

  if (!processo) return null

  const cliente = buscarEmpresa(processo.clienteId)
  const contatosComEmail = (cliente?.contatos ?? []).filter((c) => c.ativo && c.email)
  const fornecedoresFrete = empresas.filter(
    (e) => e.ativo && e.tiposRelacionamento.includes('fornecedor_frete'),
  )
  const exportadores = empresas.filter(
    (e) => e.ativo && e.tiposRelacionamento.includes('exportador'),
  )
  const exportadorAtual = empresas.find((e) => e.id === processo.exportadorId)
  const cotados = processo.fornecedoresCotadosIds ?? []
  const maritimo = processo.modal === 'maritimo'
  const nomesTributosAtivos = tributosCatalogo.filter((t) => t.ativo).map((t) => t.nome)

  type CampoTexto =
    | 'referenciaCliente'
    | 'origem'
    | 'destino'
    | 'navio'
    | 'previsaoEmbarque'
    | 'previsaoChegada'
    | 'hblHawb'
    | 'conhecimentoEmbarque'
    | 'dataLiberacaoMapa'
    | 'dataChegada'
    | 'dataPresencaCarga'
    | 'numerarioEnviadoEm'
    | 'numerarioPagoEm'
    | 'numeroDi'
    | 'dataCi'
    | 'dataSiscargo'
    | 'dataIcms'
    | 'dataEncerramento'

  function patch(campo: CampoTexto, valor: string) {
    return atualizarProcesso(processo!.id, { [campo]: valor || null })
  }

  async function selecionarExportador(nome: string) {
    const limpo = nome.trim()
    if (!limpo) return atualizarProcesso(processo!.id, { exportadorId: null })
    // Cadastra o que não existe e só então vincula.
    const exportador = await obterOuCriarExportador(limpo)
    return exportador ? atualizarProcesso(processo!.id, { exportadorId: exportador.id }) : false
  }

  const numerarioAtual: Numerario = processo.numerario ?? {
    invoice: '',
    cotacaoMoeda: 0,
    tributos: [],
    status: 'nao_liberado',
  }
  const tributos = numerarioAtual.tributos as TributoNaTela[]
  const totalTributos = tributos.reduce((soma, item) => soma + item.valor, 0)
  const numerarioBloqueado = numerarioAtual.status !== 'nao_liberado'
  const numerarioEmDigitacao = numerarioAtual.status === 'nao_liberado'
  const numerarioAguardandoPagamento = numerarioAtual.status === 'liberado'
  const numerarioVisivelParaCliente =
    numerarioAtual.status === 'liberado' || numerarioAtual.status === 'pago'
  const grupoCampos = grupoNumerario(processo.id)

  function patchNumerario(campo: Partial<Numerario>) {
    return alterarNumerario(processo!.id, (atual) => ({ ...atual, ...campo }))
  }

  function alterarTributos(mudar: (itens: TributoNaTela[]) => TributoNaTela[]) {
    return alterarNumerario(processo!.id, (atual) => ({
      ...atual,
      tributos: mudar(atual.tributos as TributoNaTela[]),
    }))
  }

  function adicionarTributo() {
    void alterarTributos((itens) => [
      ...itens,
      { descricao: '', valor: 0, chave: crypto.randomUUID() },
    ])
  }

  function atualizarTributo(chave: string, campo: Partial<TributoNaTela>) {
    return alterarTributos((itens) =>
      itens.map((item) => (item.chave === chave ? { ...item, ...campo } : item)),
    )
  }

  function descreverTributo(chave: string, descricao: string) {
    const gravacao = atualizarTributo(chave, { descricao: descricao.trim() })
    // Descrição nova entra no catálogo compartilhado.
    if (descricao.trim()) void adicionarTributoCatalogo(descricao)
    return gravacao
  }

  function removerTributo(chave: string) {
    void alterarTributos((itens) => itens.filter((item) => item.chave !== chave))
  }

  function adicionarNumerario() {
    void criarNumerario(
      processo!.id,
      tributosCatalogo
        .filter((t) => t.padrao && t.ativo)
        .map((t) => ({ descricao: t.nome, valor: 0 })),
    )
  }

  function abrirEmailNumerario() {
    const statusPago = numerarioAtual.status === 'pago'
    setEmailContatoId(contatosComEmail[0]?.id ?? 'outro')
    setEmailDestinoCustom('')
    setEmailAssunto(
      `Numerário ${statusPago ? 'pago' : 'aguardando pagamento'} (${formatarPi(processo!.numero)})`,
    )
    setEmailCorpo(
      `Olá${cliente ? `, ${cliente.nomeFantasia}` : ''}!\n\n` +
        `Segue o numerário do processo ${formatarPi(processo!.numero)}` +
        `${statusPago ? ', referente ao pagamento já registrado.' : ' para pagamento.'}\n` +
        `Valor total: ${totalTributos.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.\n\n` +
        `Qualquer dúvida, estamos à disposição.\n\n` +
        `Atenciosamente,\n${empresaConfig.nome}`,
    )
    setEmailAberto(true)
  }

  const emailDestinoFinal =
    emailContatoId === 'outro'
      ? emailDestinoCustom.trim()
      : (contatosComEmail.find((c) => c.id === emailContatoId)?.email ?? '')

  function confirmarEnvioEmail() {
    if (!emailDestinoFinal) return
    void registrarEnvioNumerario(processo!.id)
    setEmailAberto(false)
  }

  async function enviarComentario() {
    const texto = novoComentario
    if (!texto.trim() || enviandoComentario) return
    setEnviandoComentario(true)
    const gravou = await adicionarComentario(processo!.id, {
      texto: texto.trim(),
      visivelNoPortal: comentarioVisivel,
      estagio: processo!.status,
    })
    setEnviandoComentario(false)
    if (!gravou) return
    setNovoComentario((atual) => (atual === texto ? '' : atual))
    setComentarioVisivel(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="w-full gap-0 overflow-y-auto sm:max-w-none"
        style={isDesktop ? { width: larguraDrawer, maxWidth: '95vw' } : undefined}
        showCloseButton={false}
        onEscapeKeyDown={(e) => {
          const alvo = e.target
          if (alvo instanceof HTMLInputElement || alvo instanceof HTMLTextAreaElement) {
            e.preventDefault()
          }
        }}
      >
        {isDesktop && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Redimensionar painel"
            title="Arraste para redimensionar"
            onPointerDown={iniciarRedimensionamento}
            onPointerMove={moverRedimensionamento}
            onPointerUp={pararRedimensionamento}
            onPointerCancel={pararRedimensionamento}
            className="group absolute inset-y-0 left-0 z-30 flex w-3 -translate-x-1/2 cursor-col-resize touch-none justify-center select-none"
          >
            <div
              className={cn(
                'group-hover:bg-border h-full w-px',
                redimensionando && 'bg-border',
              )}
            />
          </div>
        )}
        <div className="bg-background sticky top-0 z-10 flex flex-col gap-0">
          <SheetHeader>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-ml-1 size-7 shrink-0"
              title="Fechar"
              onClick={() => onOpenChange(false)}
            >
              <X className="size-4" />
            </Button>
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <SheetTitle className="text-lg">{formatarPi(processo.numero)}</SheetTitle>
                <SheetDescription>{cliente?.nomeFantasia}</SheetDescription>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Select
                  value={processo.status}
                  onValueChange={(v) => alterarStatus(processo.id, v as PiStatus)}
                >
                  <SelectTrigger
                    size="sm"
                    className="h-7 w-fit shrink-0 border-none px-2 shadow-none"
                  >
                    <StatusBadge status={processo.status} />
                  </SelectTrigger>
                  <SelectContent>
                    {PI_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {PI_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </SheetHeader>

          <div
            className="scrollbar-hide flex items-center gap-1 overflow-x-auto overflow-y-hidden border-b px-5"
            onWheel={aoRolarAbas}
          >
            {ABAS_DRAWER.map((aba) => (
              <button
                key={aba.id}
                type="button"
                onClick={() => setAbaAtiva(aba.id)}
                className={cn(
                  '-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors',
                  abaAtiva === aba.id
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {aba.label}
                {aba.id === 'anexos' && processo.anexos.length > 0 && (
                  <Badge variant="secondary">{processo.anexos.length}</Badge>
                )}
                {aba.id === 'comentarios' && processo.comentarios.filter((c) => c.ativo).length > 0 && (
                  <Badge variant="secondary">
                    {processo.comentarios.filter((c) => c.ativo).length}
                  </Badge>
                )}
              </button>
            ))}
          </div>
        </div>

        {processo.numerario && (
          <Dialog open={numerarioAberto} onOpenChange={setNumerarioAberto}>
            <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Numerário — {formatarPi(processo.numero)}</DialogTitle>
                <DialogDescription>
                  Prévia do documento enviado ao cliente
                  {processo.numerarioEnviadoEm
                    ? ` em ${formatarData(processo.numerarioEnviadoEm)}`
                    : ''}
                  .
                </DialogDescription>
              </DialogHeader>
              <NumerarioPreview processo={processo} />
            </DialogContent>
          </Dialog>
        )}

        <Dialog open={confirmarDesfazerAberto} onOpenChange={setConfirmarDesfazerAberto}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Desfazer liberação do numerário?</DialogTitle>
              <DialogDescription>
                O numerário voltará ao status "Em digitação" e os campos ficarão
                editáveis novamente. Essa ação não afeta os dados já preenchidos.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmarDesfazerAberto(false)}>
                Cancelar
              </Button>
              <Button
                onClick={() => {
                  void desfazerLiberacaoNumerario(processo.id)
                  setConfirmarDesfazerAberto(false)
                }}
              >
                Desfazer liberação
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={confirmarExcluirAberto} onOpenChange={setConfirmarExcluirAberto}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Excluir numerário?</DialogTitle>
              <DialogDescription>
                Todos os dados preenchidos (invoice, cotação e tributos/despesas)
                serão perdidos. Essa ação não pode ser desfeita.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmarExcluirAberto(false)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  void excluirNumerario(processo.id)
                  setConfirmarExcluirAberto(false)
                }}
              >
                Excluir numerário
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={confirmarPagamentoAberto} onOpenChange={setConfirmarPagamentoAberto}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Registrar pagamento?</DialogTitle>
              <DialogDescription>
                O numerário passa para o status "Pago". Se a data de pagamento ainda
                não estiver preenchida, hoje será usada.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmarPagamentoAberto(false)}>
                Cancelar
              </Button>
              <Button
                onClick={() => {
                  void registrarPagamentoNumerario(processo.id)
                  setConfirmarPagamentoAberto(false)
                }}
              >
                Registrar pagamento
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={auditoriaAberto} onOpenChange={setAuditoriaAberto}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Logs de auditoria</DialogTitle>
              <DialogDescription>
                Histórico de alterações do numerário (quem mudou o quê e quando).
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <Construction className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                As alterações já são registradas no banco; a consulta ainda não tem tela.
              </p>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={emailAberto} onOpenChange={setEmailAberto}>
          <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Enviar numerário por e-mail</DialogTitle>
              <DialogDescription>
                {formatarPi(processo.numero)} — {cliente?.nomeFantasia}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label className="text-muted-foreground text-xs font-normal">
                  Destinatário
                </Label>
                <Select value={emailContatoId} onValueChange={setEmailContatoId}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {contatosComEmail.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nome} — {c.email}
                      </SelectItem>
                    ))}
                    <SelectItem value="outro">Outro e-mail...</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {emailContatoId === 'outro' && (
                <div className="flex flex-col gap-1.5">
                  <Label className="text-muted-foreground text-xs font-normal">
                    E-mail de destino
                  </Label>
                  <Input
                    type="email"
                    placeholder="nome@empresa.com"
                    value={emailDestinoCustom}
                    onChange={(e) => setEmailDestinoCustom(e.target.value)}
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <Label className="text-muted-foreground text-xs font-normal">Assunto</Label>
                <Input value={emailAssunto} onChange={(e) => setEmailAssunto(e.target.value)} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label className="text-muted-foreground text-xs font-normal">Mensagem</Label>
                <Textarea
                  rows={8}
                  value={emailCorpo}
                  onChange={(e) => setEmailCorpo(e.target.value)}
                />
              </div>
              <p className="text-muted-foreground text-xs">
                O sistema ainda não envia e-mail: copie a mensagem, envie pelo seu programa de
                e-mail e registre o envio aqui.
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEmailAberto(false)}>
                Cancelar
              </Button>
              <Button disabled={!emailDestinoFinal} onClick={confirmarEnvioEmail}>
                <Mail className="size-4" />
                Registrar envio
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* `key`: o texto ainda não salvo de um PI nunca passa para outro. */}
        <Fragment key={processo.id}>
        {abaAtiva === 'processo' && (
        <>
        <Separator />

        {/* Informações primárias */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 px-5 py-5">
          <div className="flex flex-col gap-1">
            <Label className="text-muted-foreground text-xs font-normal">Cliente</Label>
            <span className="text-sm">{cliente?.nomeFantasia}</span>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-muted-foreground text-xs font-normal">CNPJ</Label>
            <span className="text-sm">{cliente?.cnpj}</span>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-muted-foreground text-xs font-normal">Exportador</Label>
            <ComboBoxTexto
              rotulo="Exportador"
              value={exportadorAtual?.nomeFantasia ?? ''}
              onSave={selecionarExportador}
              opcoesDisponiveis={exportadores.map((e) => e.nomeFantasia)}
              className="w-full"
            />
          </div>
          <EditableField
            label="Referência cliente"
            value={processo.referenciaCliente ?? ''}
            onSave={(v) => patch('referenciaCliente', v)}
          />
        </div>

        <Separator />

        <SecaoDrawer
          icon={Boxes}
          titulo="Produtos"
          badge={<Badge variant="secondary">{processo.produtos.length}</Badge>}
          aberto={secoesAbertas.produtos}
          onToggle={() => alternarSecao('produtos')}
        >
          <div className="flex flex-col gap-3">
            {processo.produtos.length === 0 ? (
              <p className="text-muted-foreground text-sm">Nenhum produto cadastrado.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {processo.produtos.map((produto) => (
                  <li key={produto.id} className="flex flex-wrap items-center gap-2">
                    <InputSalvavel
                      aria-label="Nome do produto"
                      placeholder="Nome do produto"
                      valor={produto.nome}
                      aoSalvar={(nome) => atualizarProduto(processo.id, produto.id, { nome })}
                      className="h-8 min-w-32 flex-1"
                    />
                    <InputSalvavel
                      type="number"
                      min={0}
                      aria-label="Quantidade"
                      placeholder="Qtd."
                      valor={String(produto.quantidade)}
                      aoSalvar={(texto) =>
                        atualizarProduto(processo.id, produto.id, {
                          quantidade: Number(texto) || 0,
                        })
                      }
                      className="h-8 w-20 shrink-0"
                    />
                    <Select
                      value={produto.unidadeMedida}
                      onValueChange={(v) =>
                        atualizarProduto(processo.id, produto.id, {
                          unidadeMedida: v as UnidadeMedida,
                        })
                      }
                    >
                      <SelectTrigger size="sm" className="h-8 w-28 shrink-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {UNIDADES_MEDIDA.map((unidade) => (
                          <SelectItem key={unidade} value={unidade}>
                            {UNIDADE_MEDIDA_LABELS[unidade]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8 shrink-0"
                      onClick={() => removerProduto(processo.id, produto.id)}
                    >
                      <X className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              size="sm"
              variant="outline"
              className="w-fit"
              onClick={() =>
                adicionarProduto(processo.id, { nome: '', quantidade: 1, unidadeMedida: 'unidade' })
              }
            >
              <Plus className="size-4" />
              Adicionar
            </Button>
          </div>
        </SecaoDrawer>
        <div className="h-10" />
        </>
        )}

        {abaAtiva === 'transporte' && (
        <>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4 px-5 py-5">
            <div className="flex flex-col gap-1">
              <Label className="text-muted-foreground text-xs font-normal">Modal</Label>
              <Select
                value={processo.modal}
                onValueChange={(v) => atualizarProcesso(processo.id, { modal: v as Modal })}
              >
                <SelectTrigger size="sm" className="h-8 w-full">
                  <SelectValue />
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
            <div className="flex flex-col gap-1">
              <Label className="text-muted-foreground text-xs font-normal">
                LPCO
              </Label>
              <div className="flex h-8 items-center gap-2">
                <Switch
                  checked={!!processo.licencaImportacao}
                  onCheckedChange={(v) =>
                    atualizarProcesso(processo.id, { licencaImportacao: v })
                  }
                />
                <span className="text-sm">
                  {processo.licencaImportacao ? 'Necessária' : 'Não necessária'}
                </span>
              </div>
            </div>
            <EditableField
              label="Origem"
              value={processo.origem ?? ''}
              onSave={(v) => patch('origem', v)}
            />
            <EditableField
              label="Destino"
              value={processo.destino ?? ''}
              onSave={(v) => patch('destino', v)}
            />
            {maritimo && (
              <div className="flex flex-col gap-1">
                <Label className="text-muted-foreground text-xs font-normal">
                  Tipo de carga
                </Label>
                <Select
                  value={processo.tipoCarga ?? ''}
                  onValueChange={(v) =>
                    atualizarProcesso(processo.id, { tipoCarga: v as TipoCarga })
                  }
                >
                  <SelectTrigger size="sm" className="h-8 w-full">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TIPO_CARGA_LABELS).map(([valor, label]) => (
                      <SelectItem key={valor} value={valor}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {maritimo && (
              <EditableField
                label="Navio"
                value={processo.navio ?? ''}
                onSave={(v) => patch('navio', v)}
              />
            )}
            <EditableField
              label="Previsão de embarque"
              type="date"
              value={processo.previsaoEmbarque ?? ''}
              onSave={(v) => patch('previsaoEmbarque', v)}
            />
            <EditableField
              label="Previsão de chegada"
              type="date"
              value={processo.previsaoChegada ?? ''}
              onSave={(v) => patch('previsaoChegada', v)}
            />
            <div className={maritimo ? '' : 'col-span-2'}>
              <EditableField
                label="HBL / HAWB"
                value={processo.hblHawb ?? ''}
                onSave={(v) => patch('hblHawb', v)}
              />
            </div>
            {maritimo && (
              <EditableField
                label="CE Mercante"
                value={processo.conhecimentoEmbarque ?? ''}
                onSave={(v) => patch('conhecimentoEmbarque', v)}
              />
            )}
            <div className="col-span-2">
              <EditableField
                label="Liberação MAPA"
                type="date"
                value={processo.dataLiberacaoMapa ?? ''}
                onSave={(v) => patch('dataLiberacaoMapa', v)}
              />
            </div>
            <EditableField
              label="Data de chegada"
              type="date"
              value={processo.dataChegada ?? ''}
              onSave={(v) => patch('dataChegada', v)}
            />
            <EditableField
              label="Presença de carga"
              type="date"
              value={processo.dataPresencaCarga ?? ''}
              onSave={(v) => patch('dataPresencaCarga', v)}
            />
          </div>

          <Separator />

          <SecaoDrawer
            icon={Container}
            titulo="Frete internacional"
            badge={
              cotados.length > 0 && <Badge variant="secondary">{cotados.length}</Badge>
            }
            acoes={
              processo.status === 'contratacao_frete' && cotados.length === 0 ? (
                <Button size="sm" variant="outline" onClick={() => abrirSecao('frete')}>
                  <Plus className="size-4" />
                  Adicionar cotação
                </Button>
              ) : undefined
            }
            aberto={secoesAbertas.frete}
            onToggle={() => alternarSecao('frete')}
          >
            <p className="text-muted-foreground text-xs">
              Selecione os fornecedores com quem foi solicitada cotação para este
              processo.
            </p>
            <div className="flex flex-wrap gap-2">
              {fornecedoresFrete.map((f) => {
                const cotado = cotados.includes(f.id)
                const aceito = f.id === processo.fornecedorFreteId
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => alternarFornecedorCotado(processo.id, f.id)}
                  >
                    <Badge
                      variant={aceito ? 'default' : cotado ? 'secondary' : 'outline'}
                      className="cursor-pointer"
                    >
                      {cotado && <Check />}
                      {f.nomeFantasia}
                      {aceito ? ' · Aceito' : ''}
                    </Badge>
                  </button>
                )
              })}
            </div>
            {cotados.length > 0 && (
              <div className="flex flex-col gap-1">
                <Label className="text-muted-foreground text-xs font-normal">
                  Fornecedor aceito
                </Label>
                <Select
                  value={processo.fornecedorFreteId ?? 'nenhum'}
                  onValueChange={(v) =>
                    void definirFornecedorAceito(processo.id, v === 'nenhum' ? undefined : v)
                  }
                >
                  <SelectTrigger size="sm" className="h-8 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhum">Nenhum</SelectItem>
                    {cotados.map((id) => {
                      const f = buscarEmpresa(id)
                      return (
                        <SelectItem key={id} value={id}>
                          {f?.nomeFantasia}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              </div>
            )}
          </SecaoDrawer>
          <div className="h-10" />
        </>
        )}

        {abaAtiva === 'desembaraco' && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-4 px-5 py-5">
            <div className="col-span-2">
              <EditableField
                label="Nº DI"
                value={processo.numeroDi ?? ''}
                onSave={(v) => patch('numeroDi', v)}
              />
            </div>
            <EditableField
              label="Data do CI"
              type="date"
              value={processo.dataCi ?? ''}
              onSave={(v) => patch('dataCi', v)}
            />
            <EditableField
              label="Siscarga"
              type="date"
              value={processo.dataSiscargo ?? ''}
              onSave={(v) => patch('dataSiscargo', v)}
            />
            <EditableField
              label="Pagamento ICMS"
              type="date"
              value={processo.dataIcms ?? ''}
              onSave={(v) => patch('dataIcms', v)}
            />
            <div className="flex flex-col gap-1">
              <Label className="text-muted-foreground text-xs font-normal">
                Canal de parametrização
              </Label>
              <Select
                value={processo.canalParametrizacao ?? 'nenhum'}
                onValueChange={(v) =>
                  atualizarProcesso(processo.id, {
                    canalParametrizacao:
                      v === 'nenhum' ? null : (v as CanalParametrizacao),
                  })
                }
              >
                <SelectTrigger size="sm" className="h-8 w-full">
                  <SelectValue placeholder="Ainda não conhecido" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhum">Ainda não conhecido</SelectItem>
                  {CANAIS_PARAMETRIZACAO.map((canal) => (
                    <SelectItem key={canal} value={canal}>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={cn('size-2 rounded-full', CANAL_PARAMETRIZACAO_DOT[canal])}
                        />
                        {CANAL_PARAMETRIZACAO_LABELS[canal]}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <EditableField
              label="Data de encerramento"
              type="date"
              value={processo.dataEncerramento ?? ''}
              onSave={(v) => patch('dataEncerramento', v)}
            />
          </div>
        )}

        {abaAtiva === 'financeiro' && !processo.numerario && (
          <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">
            <Wallet className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              Nenhum numerário cadastrado para este processo.
            </p>
            <Button size="sm" onClick={adicionarNumerario}>
              <Plus className="size-4" />
              Adicionar numerário
            </Button>
          </div>
        )}

        {abaAtiva === 'financeiro' && processo.numerario && (
          <>
          <div className="flex flex-col gap-4 px-5 py-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">Numerário</span>
                <span className="inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium">
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      NUMERARIO_STATUS_DOT[numerarioAtual.status],
                    )}
                  />
                  {NUMERARIO_STATUS_LABELS[numerarioAtual.status]}
                </span>
              </div>

              {/* Um único grupo flex-wrap: ícones secundários (corretivos/meta,
                  sem relação com o fluxo) primeiro, depois as ações do fluxo de
                  trabalho (digitar → liberar → enviar → pagar). Fica tudo num
                  nível só de flex-wrap — aninhar flex-wrap dentro de flex-wrap
                  quebrava no mobile, porque o grupo interno não encolhia. */}
              <div className="flex flex-wrap items-center gap-2">
                {numerarioEmDigitacao && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive size-8"
                    title="Excluir numerário"
                    onClick={() => setConfirmarExcluirAberto(true)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
                {numerarioAguardandoPagamento && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8"
                    title="Desfazer liberação"
                    onClick={() => setConfirmarDesfazerAberto(true)}
                  >
                    <Undo className="size-4" />
                  </Button>
                )}
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  title="Logs de auditoria"
                  onClick={() => setAuditoriaAberto(true)}
                >
                  <History className="size-4" />
                </Button>

                {(numerarioEmDigitacao || numerarioVisivelParaCliente) && (
                  <div className="bg-border hidden h-5 w-px sm:block" />
                )}

                {numerarioVisivelParaCliente && (
                  <Button size="sm" variant="outline" onClick={abrirEmailNumerario}>
                    <Mail className="size-4" />
                    Enviar por e-mail
                  </Button>
                )}
                {numerarioVisivelParaCliente && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setNumerarioAberto(true)}
                  >
                    <FileText className="size-4" />
                    Ver Numerário
                  </Button>
                )}
                {numerarioEmDigitacao && (
                  <Button size="sm" onClick={() => void liberarNumerario(processo.id)}>
                    Liberar numerário
                  </Button>
                )}
                {numerarioAguardandoPagamento && (
                  <Button size="sm" onClick={() => setConfirmarPagamentoAberto(true)}>
                    <CircleDollarSign className="size-4" />
                    Registrar pagamento
                  </Button>
                )}
              </div>
            </div>

            {numerarioBloqueado && (
              <p className="text-muted-foreground text-xs">
                {numerarioAguardandoPagamento
                  ? 'Numerário liberado — os dados abaixo não podem mais ser alterados. Clique em "Desfazer liberação" para ajustar.'
                  : 'Numerário pago — os dados abaixo não podem mais ser alterados.'}
              </p>
            )}

            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <EditableField
                label="Data de emissão"
                type="date"
                value={processo.numerarioEnviadoEm ?? ''}
                onSave={(v) => patch('numerarioEnviadoEm', v)}
              />
              <EditableField
                label="Data de pagamento"
                type="date"
                value={processo.numerarioPagoEm ?? ''}
                onSave={(v) => patch('numerarioPagoEm', v)}
              />
            </div>

            <fieldset disabled={numerarioBloqueado} className="contents">
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                <EditableField
                  label="Invoice"
                  value={numerarioAtual.invoice}
                  onSave={(v) => patchNumerario({ invoice: v })}
                  disabled={numerarioBloqueado}
                  grupo={grupoCampos}
                />
                <div className="flex flex-col gap-1">
                  <Label className="text-muted-foreground text-xs font-normal">
                    Cotação moeda
                  </Label>
                  <CampoMoeda
                    rotulo="Cotação moeda"
                    value={numerarioAtual.cotacaoMoeda}
                    onSave={(v) => patchNumerario({ cotacaoMoeda: v })}
                    disabled={numerarioBloqueado}
                    grupo={grupoCampos}
                    className="w-full"
                  />
                </div>
              </div>

              <Separator />

              <Label className="text-muted-foreground text-xs font-normal">
                Tributos / Despesas
              </Label>

              {tributos.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Nenhum tributo ou despesa cadastrado.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {tributos.map((item) => (
                    <li key={item.chave} className="flex items-center gap-2">
                      <ComboBoxTexto
                        rotulo="Descrição do tributo"
                        value={item.descricao}
                        onSave={(v) => descreverTributo(item.chave, v)}
                        opcoesDisponiveis={nomesTributosAtivos}
                        placeholder="Descrição"
                        disabled={numerarioBloqueado}
                        grupo={grupoCampos}
                        permitirNovo
                        className="flex-1"
                      />
                      <CampoMoeda
                        rotulo="Valor do tributo"
                        placeholder="Valor"
                        value={item.valor}
                        onSave={(v) => atualizarTributo(item.chave, { valor: v })}
                        disabled={numerarioBloqueado}
                        grupo={grupoCampos}
                        className="w-32 shrink-0"
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8 shrink-0"
                        title="Remover"
                        onClick={() => removerTributo(item.chave)}
                      >
                        <X className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              <Button size="sm" variant="outline" className="w-fit" onClick={adicionarTributo}>
                <Plus className="size-4" />
                Adicionar
              </Button>
            </fieldset>
            <div className="h-10" />
          </div>

          <div className="bg-background sticky bottom-0 z-10 flex items-center justify-between border-t px-5 py-3 text-sm font-medium">
            <span>Total</span>
            <span>
              {totalTributos.toLocaleString('pt-BR', {
                style: 'currency',
                currency: 'BRL',
              })}
            </span>
          </div>
          </>
        )}

        {abaAtiva === 'di' && (
          <div className="flex flex-col items-center gap-2 px-5 py-16 text-center">
            <Construction className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              Digitação de DI em construção.
            </p>
          </div>
        )}

        {abaAtiva === 'anexos' && <AbaAnexos processo={processo} />}

        {abaAtiva === 'comentarios' && (
          <div className="flex flex-col gap-3 px-5 py-5">
            {processo.comentarios.filter((c) => c.ativo).length > 0 && (
              <ul className="flex flex-col gap-3">
                {processo.comentarios.filter((c) => c.ativo).map((c) => (
                  <li key={c.id} className="flex flex-col gap-1 rounded-md border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{c.autor}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            atualizarComentario(processo.id, c.id, {
                              visivelNoPortal: !c.visivelNoPortal,
                            })
                          }
                        >
                          <Badge
                            variant={c.visivelNoPortal ? 'default' : 'outline'}
                            className="cursor-pointer text-xs"
                          >
                            {c.visivelNoPortal ? 'Visível no portal' : 'Visível só para mim'}
                          </Badge>
                        </button>
                        <span className="text-muted-foreground text-xs">
                          {formatarData(c.criadoEm)}
                        </span>
                        <button
                          type="button"
                          title="Inativar comentário"
                          onClick={() => inativarComentario(processo.id, c.id)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-sm">{c.texto}</p>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-col gap-2 rounded-md border p-3">
              <Textarea
                placeholder="Adicionar um comentário..."
                value={novoComentario}
                onChange={(e) => setNovoComentario(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault()
                    void enviarComentario()
                  }
                }}
              />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={comentarioVisivel}
                    onCheckedChange={(v) => setComentarioVisivel(v === true)}
                  />
                  Visível no portal do cliente
                </label>
                <Button
                  size="sm"
                  onClick={() => void enviarComentario()}
                  disabled={!novoComentario.trim() || enviandoComentario}
                >
                  Adicionar
                </Button>
              </div>
            </div>
            <div className="h-10" />
          </div>
        )}
        </Fragment>
      </SheetContent>
    </Sheet>
  )
}
