import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, urlApi } from '@/lib/api/cliente'
import { avisar } from '@/lib/avisos'
import { formatarData } from '@/lib/date'
import { useProcessos } from '@/store/ProcessosContext'
import type { Anexo, ProcessoImportacao, TiposAnexoAceitos } from '@/types/domain'

/** Lido a cada abertura da aba: o administrador pode mudar a lista a qualquer momento. */
function useTiposAceitos() {
  const [tipos, setTipos] = useState<TiposAnexoAceitos | null>(null)

  useEffect(() => {
    const controlador = new AbortController()
    api
      .get<TiposAnexoAceitos>('/interno/anexos/tipos-aceitos', { signal: controlador.signal })
      .then(setTipos)
      // Sem a lista o envio continua: quem valida é o servidor.
      .catch(() => {})
    return () => controlador.abort()
  }, [])

  return tipos
}

function tamanho(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
}

function AnexoRow({
  processoId,
  anexo,
  onRename,
  onToggleVisibilidade,
  onExcluir,
}: {
  processoId: string
  anexo: Anexo
  onRename: (nome: string) => void
  onToggleVisibilidade: (visivel: boolean) => void
  onExcluir: () => void
}) {
  const [editando, setEditando] = useState(false)
  const [nome, setNome] = useState(anexo.nomeArquivo)
  /** O `blur` que vem depois do Enter ou do Esc não grava de novo. */
  const encerrado = useRef(false)
  const url = urlApi(
    `/interno/processos/${encodeURIComponent(processoId)}/anexos/${encodeURIComponent(anexo.id)}/download`,
  )
  const imagem = anexo.tipoMime?.startsWith('image/') ?? false

  function editar() {
    encerrado.current = false
    setNome(anexo.nomeArquivo)
    setEditando(true)
  }

  function encerrar(gravar: boolean) {
    if (encerrado.current) return
    encerrado.current = true
    setEditando(false)
    const valor = nome.trim()
    if (gravar && valor && valor !== anexo.nomeArquivo) onRename(valor)
  }

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border p-2 text-sm">
      <div className="bg-muted flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border">
        {imagem ? (
          <img src={url} alt="" className="size-full object-cover" />
        ) : (
          <FileText className="text-muted-foreground size-4" />
        )}
      </div>
      <div className="min-w-40 flex-1">
        {editando ? (
          <Input
            autoFocus
            aria-label="Título do anexo"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onBlur={() => encerrar(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') encerrar(true)
              if (e.key === 'Escape') encerrar(false)
            }}
            className="h-7"
          />
        ) : (
          // Imagem abre em outra aba; o resto o servidor entrega como download.
          <a
            href={url}
            target={imagem ? '_blank' : undefined}
            rel="noreferrer"
            download={imagem ? undefined : anexo.nomeArquivo}
            className="block w-full truncate hover:underline"
          >
            {anexo.nomeArquivo}
          </a>
        )}
        <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <span>{tamanho(anexo.tamanhoBytes)}</span>
          <span>·</span>
          <span>{formatarData(anexo.enviadoEm)}</span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          title="Editar título"
          onClick={editar}
          className="text-muted-foreground hover:text-foreground"
        >
          <Pencil className="size-4" />
        </button>
        <a
          href={url}
          download={anexo.nomeArquivo}
          title="Baixar"
          className="text-muted-foreground hover:text-foreground"
        >
          <Download className="size-4" />
        </a>
        <button
          type="button"
          title="Excluir anexo"
          onClick={onExcluir}
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      <button
        type="button"
        className="shrink-0"
        onClick={() => onToggleVisibilidade(!anexo.visivelNoPortal)}
      >
        <Badge
          variant={anexo.visivelNoPortal ? 'default' : 'outline'}
          className="cursor-pointer text-xs"
        >
          {anexo.visivelNoPortal ? 'Visível no portal' : 'Visível só para mim'}
        </Badge>
      </button>
    </li>
  )
}

export function AbaAnexos({ processo }: { processo: ProcessoImportacao }) {
  const { enviarAnexo, atualizarAnexo, removerAnexo, anexosEnviando } = useProcessos()
  const tipos = useTiposAceitos()
  const [anexoParaExcluir, setAnexoParaExcluir] = useState<Anexo | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const enviando = anexosEnviando(processo.id)
  const aceitos = tipos?.tipos.flatMap((t) => [...t.extensoes.map((e) => `.${e}`), t.mime])

  function selecionarArquivos(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? [])
    e.target.value = ''
    for (const arquivo of arquivos) {
      // Evita subir um arquivo grande só para ser recusado.
      if (tipos && arquivo.size > tipos.tamanhoMaximoBytes) {
        avisar(`Não foi enviado "${arquivo.name}": passa de ${tipos.tamanhoMaximoMb} MB.`)
        continue
      }
      void enviarAnexo(processo.id, arquivo)
    }
  }

  return (
    <div className="flex flex-col gap-3 px-5 py-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {processo.anexos.length} anexo{processo.anexos.length === 1 ? '' : 's'}
        </span>
        <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
          <Plus className="size-4" />
          Adicionar
        </Button>
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={aceitos?.join(',')}
        className="hidden"
        onChange={selecionarArquivos}
      />
      {enviando > 0 && (
        <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" />
          Enviando {enviando} arquivo{enviando === 1 ? '' : 's'}...
        </p>
      )}
      {processo.anexos.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nenhum anexo.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {processo.anexos.map((a) => (
            <AnexoRow
              key={a.id}
              processoId={processo.id}
              anexo={a}
              onRename={(nomeArquivo) => void atualizarAnexo(processo.id, a.id, { nomeArquivo })}
              onToggleVisibilidade={(visivelNoPortal) =>
                void atualizarAnexo(processo.id, a.id, { visivelNoPortal })
              }
              onExcluir={() => setAnexoParaExcluir(a)}
            />
          ))}
        </ul>
      )}
      {tipos && (
        <p className="text-muted-foreground text-xs">
          Aceitos: {tipos.tipos.map((t) => t.rotulo).join(', ')}. Até {tipos.tamanhoMaximoMb} MB por
          arquivo.
        </p>
      )}
      <div className="h-10" />

      <Dialog
        open={anexoParaExcluir !== null}
        onOpenChange={(aberto) => !aberto && setAnexoParaExcluir(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir anexo?</DialogTitle>
            <DialogDescription className="break-words">
              O arquivo "{anexoParaExcluir?.nomeArquivo}" será removido deste processo. Essa ação
              não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnexoParaExcluir(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (anexoParaExcluir) void removerAnexo(processo.id, anexoParaExcluir.id)
                setAnexoParaExcluir(null)
              }}
            >
              Excluir anexo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
