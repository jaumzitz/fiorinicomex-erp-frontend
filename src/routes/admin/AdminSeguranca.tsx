import { useState } from 'react'
import { Info } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Breadcrumb } from '@/components/layout/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { cn } from '@/lib/utils'
import { validarConfiguracaoSeguranca, type ErrosConfiguracaoSeguranca } from '@/lib/configuracao-seguranca'
import { useConfiguracaoSeguranca } from '@/store/ConfiguracaoSegurancaContext'
import {
  CAMPOS_CONFIGURACAO_SEGURANCA,
  CAMPO_CONFIGURACAO_SEGURANCA_LABELS,
  CAMPO_CONFIGURACAO_SEGURANCA_UNIDADES,
  LIMITES_CONFIGURACAO_SEGURANCA,
  type CampoConfiguracaoSeguranca,
  type ConfiguracaoSeguranca,
} from '@/types/domain'

type Rascunho = Record<CampoConfiguracaoSeguranca, string>

function paraRascunho(c: ConfiguracaoSeguranca): Rascunho {
  const r = {} as Rascunho
  for (const campo of CAMPOS_CONFIGURACAO_SEGURANCA) r[campo] = String(c[campo])
  return r
}

/** Texto vazio ou não numérico vira NaN, que a validação rejeita. */
function paraNumero(texto: string): number {
  return texto.trim() === '' ? NaN : Number(texto)
}

function formatarDuracao(min: number): string {
  if (!Number.isFinite(min) || min <= 0) return ''
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

function formatarAtualizadoEm(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export default function AdminSeguranca() {
  const { configuracao, atualizarConfiguracao, restaurarPadrao } = useConfiguracaoSeguranca()
  const [rascunho, setRascunho] = useState<Rascunho>(() => paraRascunho(configuracao))
  const [erros, setErros] = useState<ErrosConfiguracaoSeguranca>({})
  const [salvo, setSalvo] = useState(false)
  const [confirmandoRestaurar, setConfirmandoRestaurar] = useState(false)
  const [salvando, setSalvando] = useState(false)

  function alterar(campo: CampoConfiguracaoSeguranca, valor: string) {
    setRascunho((r) => ({ ...r, [campo]: valor }))
    setSalvo(false)
    setErros((e) => {
      if (!(campo in e)) return e
      const { [campo]: _removido, ...resto } = e
      return resto
    })
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (salvando) return
    const valores = {} as Record<CampoConfiguracaoSeguranca, number>
    for (const campo of CAMPOS_CONFIGURACAO_SEGURANCA) valores[campo] = paraNumero(rascunho[campo])
    const errosLocais = validarConfiguracaoSeguranca(valores)
    if (Object.keys(errosLocais).length > 0) {
      setErros(errosLocais)
      setSalvo(false)
      return
    }
    setSalvando(true)
    const resultado = await atualizarConfiguracao(valores)
    setSalvando(false)
    if (resultado.ok) {
      setErros({})
      setSalvo(true)
    } else {
      setErros(resultado.erros)
      setSalvo(false)
    }
  }

  async function restaurar() {
    setConfirmandoRestaurar(false)
    const restaurada = await restaurarPadrao()
    if (!restaurada) return
    setRascunho(paraRascunho(restaurada))
    setErros({})
    setSalvo(true)
  }

  return (
    <div>
      <PageHeader
        voltarTo="/admin"
        breadcrumb={
          <Breadcrumb
            items={[{ label: 'Administração', to: '/admin' }, { label: 'Segurança e autenticação' }]}
          />
        }
        title="Segurança e autenticação"
        description="Parâmetros do código de verificação (OTP) e da sessão aberta pelo link do cliente"
      />

      <div className="flex flex-col gap-4 px-4 py-6 sm:px-8">
        <div
          role="note"
          className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <Info className="mt-0.5 size-4 shrink-0" />
          <div className="flex flex-col gap-1">
            <p>
              A validação real dos limites é feita no servidor. Os valores fora da faixa são
              rejeitados mesmo que a tela os aceite.
            </p>
            <p>
              MFA, política de senha, tempo dos tokens e CORS são definidos na infraestrutura e
              não podem ser alterados aqui.
            </p>
          </div>
        </div>

        <Card>
          <CardContent>
            <form onSubmit={(e) => void salvar(e)} noValidate className="flex flex-col gap-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {CAMPOS_CONFIGURACAO_SEGURANCA.map((campo) => {
                  const { min, max, padrao } = LIMITES_CONFIGURACAO_SEGURANCA[campo]
                  const unidade = CAMPO_CONFIGURACAO_SEGURANCA_UNIDADES[campo]
                  const erro = erros[campo]
                  const id = `seguranca-${campo}`
                  const equivalente =
                    campo === 'sessaoLinkDuracaoMin' ? formatarDuracao(paraNumero(rascunho[campo])) : ''
                  return (
                    <div key={campo} className="flex flex-col gap-2">
                      <Label htmlFor={id}>{CAMPO_CONFIGURACAO_SEGURANCA_LABELS[campo]}</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id={id}
                          type="number"
                          inputMode="numeric"
                          min={min}
                          max={max}
                          step={1}
                          value={rascunho[campo]}
                          onChange={(e) => alterar(campo, e.target.value)}
                          aria-invalid={erro ? true : undefined}
                          aria-describedby={`${id}-ajuda`}
                          className={cn('w-full max-w-40', erro && 'border-destructive')}
                        />
                        <span className="text-muted-foreground text-sm">{unidade}</span>
                        {equivalente && (
                          <span className="text-muted-foreground text-sm">({equivalente})</span>
                        )}
                      </div>
                      <p
                        id={`${id}-ajuda`}
                        className={cn('text-xs', erro ? 'text-destructive' : 'text-muted-foreground')}
                      >
                        {erro ?? `Padrão ${padrao}, de ${min} a ${max} ${unidade}.`}
                      </p>
                    </div>
                  )
                })}
              </div>

              <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-muted-foreground text-xs" aria-live="polite">
                  {salvo
                    ? 'Alterações salvas.'
                    : configuracao.atualizadoEm
                      ? `Última alteração em ${formatarAtualizadoEm(configuracao.atualizadoEm)}.`
                      : 'Nenhuma alteração feita ainda.'}
                  {salvo && configuracao.atualizadoEm
                    ? ` Última alteração em ${formatarAtualizadoEm(configuracao.atualizadoEm)}.`
                    : ''}
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button type="button" variant="outline" onClick={() => setConfirmandoRestaurar(true)}>
                    Restaurar padrão
                  </Button>
                  <Button type="submit" disabled={salvando}>
                    Salvar
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmandoRestaurar} onOpenChange={setConfirmandoRestaurar}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restaurar valores padrão?</DialogTitle>
            <DialogDescription>
              Todos os parâmetros voltam aos valores padrão e a alteração é aplicada na hora.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmandoRestaurar(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void restaurar()}>Restaurar padrão</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
