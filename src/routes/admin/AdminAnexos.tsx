import { useEffect, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'

import { Breadcrumb } from '@/components/layout/Breadcrumb'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api/cliente'
import { gravar } from '@/lib/api/gravacao'
import { useUsuarios } from '@/store/UsuariosContext'
import type { ConfiguracaoAnexos } from '@/types/domain'

const ROTA = '/interno/configuracao-anexos'

/**
 * Tipos de anexo aceitos e tamanho máximo. Só o papel `admin` (a rota é
 * protegida em `App.tsx` e a API recusa os demais). Lida ao abrir a tela: não
 * faz parte da carga inicial, que o desenvolvedor também faz.
 */
export default function AdminAnexos() {
  const [configuracao, setConfiguracao] = useState<ConfiguracaoAnexos | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    const controlador = new AbortController()
    api.get<ConfiguracaoAnexos>(ROTA, { signal: controlador.signal }).then(
      (lida) => {
        if (!controlador.signal.aborted) setConfiguracao(lida)
      },
      () => {
        if (!controlador.signal.aborted) setFalhou(true)
      },
    )
    return () => controlador.abort()
  }, [tentativa])

  return (
    <div>
      <PageHeader
        voltarTo="/admin"
        breadcrumb={
          <Breadcrumb items={[{ label: 'Administração', to: '/admin' }, { label: 'Anexos' }]} />
        }
        title="Anexos"
        description="Tipos de arquivo aceitos nos processos e tamanho máximo"
      />

      <div className="px-4 py-6 sm:px-8">
        {configuracao ? (
          <Formulario inicial={configuracao} />
        ) : falhou ? (
          <div role="alert" className="flex flex-col items-start gap-2 text-sm">
            Não foi possível carregar a configuração.
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setFalhou(false)
                setTentativa((n) => n + 1)
              }}
            >
              Tentar de novo
            </Button>
          </div>
        ) : (
          <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" />
            Carregando...
          </p>
        )}
      </div>
    </div>
  )
}

function Formulario({ inicial }: { inicial: ConfiguracaoAnexos }) {
  const { usuarios } = useUsuarios()
  const [configuracao, setConfiguracao] = useState(inicial)
  const [tipos, setTipos] = useState(inicial.tiposPermitidos)
  const [tamanho, setTamanho] = useState(String(inicial.tamanhoMaximoMb))
  const [erro, setErro] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [confirmandoRestaurar, setConfirmandoRestaurar] = useState(false)

  const autor = usuarios.find((u) => u.id === configuracao.atualizadoPor)

  async function escrever(tarefa: () => Promise<ConfiguracaoAnexos>) {
    setSalvando(true)
    setSalvo(false)
    const nova = await gravar('configuracao-anexos', tarefa)
    setSalvando(false)
    if (!nova) return
    setConfiguracao(nova)
    setTipos(nova.tiposPermitidos)
    setTamanho(String(nova.tamanhoMaximoMb))
    setErro(null)
    setSalvo(true)
  }

  function salvar(e: FormEvent) {
    e.preventDefault()
    if (salvando) return
    const mb = Number(tamanho)
    if (tipos.length === 0) {
      setErro('Marque pelo menos um tipo de arquivo.')
      return
    }
    if (!Number.isInteger(mb) || mb < 1 || mb > configuracao.tetoMb) {
      setErro(`O tamanho máximo vai de 1 a ${configuracao.tetoMb} MB.`)
      return
    }
    void escrever(() =>
      api.put<ConfiguracaoAnexos>(ROTA, { tiposPermitidos: tipos, tamanhoMaximoMb: mb }),
    )
  }

  return (
    <Card className="max-w-lg">
      <CardContent>
        <form onSubmit={salvar} noValidate className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Tipos aceitos</legend>
            {configuracao.catalogo.map((t) => (
              <label key={t.chave} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={tipos.includes(t.chave)}
                  onCheckedChange={(marcado) => {
                    setSalvo(false)
                    setTipos((atual) =>
                      marcado === true
                        ? [...atual, t.chave]
                        : atual.filter((c) => c !== t.chave),
                    )
                  }}
                />
                <span>{t.rotulo}</span>
                <span className="text-muted-foreground text-xs">
                  {t.extensoes.map((e) => `.${e}`).join(', ')}
                </span>
              </label>
            ))}
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tamanho-maximo">Tamanho máximo por arquivo (MB)</Label>
            <Input
              id="tamanho-maximo"
              type="number"
              inputMode="numeric"
              min={1}
              max={configuracao.tetoMb}
              className="w-32"
              value={tamanho}
              onChange={(e) => {
                setSalvo(false)
                setTamanho(e.target.value)
              }}
            />
            <p className="text-muted-foreground text-xs">
              O servidor não aceita mais que {configuracao.tetoMb} MB. O conteúdo de cada arquivo é
              conferido no envio; anexos já guardados continuam disponíveis.
            </p>
          </div>

          {erro && (
            <p role="alert" className="text-destructive text-sm">
              {erro}
            </p>
          )}
          {salvo && (
            <p role="status" className="text-sm">
              Configuração salva. Vale a partir do próximo envio.
            </p>
          )}
          {configuracao.atualizadoEm && (
            <p className="text-muted-foreground text-xs">
              Última alteração em{' '}
              {new Date(configuracao.atualizadoEm).toLocaleString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                dateStyle: 'short',
                timeStyle: 'short',
              })}
              {autor ? ` por ${autor.nome}` : ''}.
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmandoRestaurar(true)}>
              Restaurar padrão
            </Button>
            <Button type="submit" disabled={salvando}>
              Salvar
            </Button>
          </div>
        </form>
      </CardContent>

      <Dialog open={confirmandoRestaurar} onOpenChange={setConfirmandoRestaurar}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Restaurar o padrão?</DialogTitle>
            <DialogDescription>
              Volta a aceitar todos os tipos do catálogo, até {configuracao.tetoMb} MB.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmandoRestaurar(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                setConfirmandoRestaurar(false)
                void escrever(() => api.post<ConfiguracaoAnexos>(`${ROTA}/restaurar-padrao`))
              }}
            >
              Restaurar padrão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
