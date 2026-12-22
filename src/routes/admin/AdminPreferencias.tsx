import { useState } from 'react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Breadcrumb } from '@/components/layout/Breadcrumb'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { usePreferencias } from '@/store/PreferenciasContext'
import { useProcessos } from '@/store/ProcessosContext'
import { calcularProximoNumeroPi, formatarNumeroPi, menorNumeroPiLivre } from '@/lib/numero-pi'
import {
  SEPARADORES_NUMERO_PI,
  SEPARADOR_NUMERO_PI_LABELS,
  type SeparadorNumeroPi,
} from '@/types/domain'

export default function AdminPreferencias() {
  const { preferencias, atualizarPreferencias } = usePreferencias()
  const { processos } = useProcessos()
  const numeros = processos.map((p) => p.numero)
  const menorLivre = menorNumeroPiLivre(numeros)
  const proximo = calcularProximoNumeroPi(numeros, preferencias.proximoNumeroPi)
  // `null` = sem edição em andamento; o campo mostra o valor em vigor.
  const [rascunho, setRascunho] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  function salvarProximoNumero() {
    if (rascunho === null) return
    const numero = Number(rascunho)
    setRascunho(null)
    if (!Number.isSafeInteger(numero) || numero < menorLivre) {
      setErro(`Use ${menorLivre} ou maior.`)
      return
    }
    setErro(null)
    atualizarPreferencias({ proximoNumeroPi: numero })
  }

  return (
    <div>
      <PageHeader
        voltarTo="/admin"
        breadcrumb={
          <Breadcrumb
            items={[{ label: 'Administração', to: '/admin' }, { label: 'Preferências do sistema' }]}
          />
        }
        title="Preferências do sistema"
        description="Parâmetros que mudam o comportamento do front-end para todos os usuários"
      />

      <div className="px-4 py-6 sm:px-8">
        <Card>
          <CardContent>
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Parâmetro</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="w-48">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">Separador do Nº PI</TableCell>
                    <TableCell className="text-muted-foreground max-w-md text-sm whitespace-normal">
                      Forma de exibição da chave do processo (
                      {formatarNumeroPi('PI-123', 'hifen')} ou{' '}
                      {formatarNumeroPi('PI-123', 'nenhum')}) em Processos, Boas-vindas,
                      Numerário e demais telas. A busca por número de processo entende
                      os dois formatos, independente desta escolha.
                    </TableCell>
                    <TableCell>
                      <Select
                        value={preferencias.separadorNumeroPi}
                        onValueChange={(v) =>
                          atualizarPreferencias({ separadorNumeroPi: v as SeparadorNumeroPi })
                        }
                      >
                        <SelectTrigger size="sm" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SEPARADORES_NUMERO_PI.map((separador) => (
                            <SelectItem key={separador} value={separador}>
                              {SEPARADOR_NUMERO_PI_LABELS[separador]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Próximo Nº PI</TableCell>
                    <TableCell className="text-muted-foreground max-w-md text-sm whitespace-normal">
                      Número que o próximo processo criado vai receber. Use para continuar
                      uma numeração que já existe. Não pode repetir nem voltar antes do
                      maior PI cadastrado.
                    </TableCell>
                    <TableCell>
                      <Input
                        inputMode="numeric"
                        aria-label="Próximo número do PI"
                        aria-invalid={erro !== null}
                        value={rascunho ?? String(proximo)}
                        onChange={(e) => setRascunho(e.target.value.replace(/\D/g, ''))}
                        onBlur={salvarProximoNumero}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur()
                        }}
                      />
                      {erro && <p className="text-destructive mt-1 text-xs">{erro}</p>}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
