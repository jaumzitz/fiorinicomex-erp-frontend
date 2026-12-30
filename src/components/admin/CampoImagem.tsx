import { useRef, useState } from 'react'
import { Loader2, Trash2, Upload } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { avisar } from '@/lib/avisos'

/** Limite da API para logo e ícone (as dimensões ela mesma confere). */
const MAXIMO_BYTES = 2 * 1024 * 1024

export function CampoImagem({
  label,
  descricao,
  url,
  onEnviar,
  onRemover,
}: {
  label: string
  descricao: string
  url?: string
  onEnviar: (arquivo: File) => Promise<boolean>
  onRemover: () => Promise<boolean>
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)

  async function executar(acao: () => Promise<boolean>) {
    setOcupado(true)
    await acao()
    setOcupado(false)
  }

  function selecionar(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo) return
    if (arquivo.size > MAXIMO_BYTES) {
      avisar(`Não foi enviado "${arquivo.name}": passa de 2 MB.`)
      return
    }
    void executar(() => onEnviar(arquivo))
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <p className="text-muted-foreground text-xs">{descricao}</p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="bg-muted flex h-16 w-32 items-center justify-center overflow-hidden rounded-md border">
          {ocupado ? (
            <Loader2 className="text-muted-foreground size-4 animate-spin" />
          ) : url ? (
            <img src={url} alt={label} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-muted-foreground text-xs">Sem imagem</span>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={ocupado}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="size-4" />
          Enviar
        </Button>
        {url && (
          <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => setConfirmando(true)}>
            <Trash2 className="size-4" />
            Remover
          </Button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={selecionar}
        />
      </div>

      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Remover imagem?</DialogTitle>
            <DialogDescription>
              "{label}" deixará de aparecer no sistema. O arquivo é apagado do servidor.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmando(false)
                void executar(onRemover)
              }}
            >
              Remover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
