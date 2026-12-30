import { useEffect, useState } from 'react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Breadcrumb } from '@/components/layout/Breadcrumb'
import { Card, CardContent } from '@/components/ui/card'
import { InputSalvavel } from '@/components/InputSalvavel'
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
import { formatarNumeroPi, menorNumeroPiLivre } from '@/lib/numero-pi'
import {
  SEPARADORES_NUMERO_PI,
  SEPARADOR_NUMERO_PI_LABELS,
  type SeparadorNumeroPi,
} from '@/types/domain'

/** Limite da API. */
const MAIOR_NUMERO_PI = 999_999_999

export default function AdminPreferencias() {
  const { preferencias, atualizarPreferencias, recarregarPreferencias } = usePreferencias()
  const { processos } = useProcessos()
  const numeros = processos.map((p) => p.numero)
  const menorLivre = menorNumeroPiLivre(numeros)
  const proximo = preferencias.proximoNumeroPi
  const [erro, setErro] = useState<string | null>(null)

  // Outra pessoa (ou outra aba) pode ter criado um PI desde a carga.
  useEffect(() => {
    recarregarPreferencias().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function salvarProximoNumero(texto: string) {
    const numero = Number(texto)
    if (!Number.isSafeInteger(numero) || numero < menorLivre || numero > MAIOR_NUMERO_PI) {
      // O campo volta ao valor em vigor, com o motivo embaixo.
      setErro(`Use um número de ${menorLivre} a ${MAIOR_NUMERO_PI}.`)
      return true
    }
    setErro(null)
    return atualizarPreferencias({ proximoNumeroPi: numero })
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
        description="Parâmetros que mudam o comportamento do sistema"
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
                      <InputSalvavel
                        inputMode="numeric"
                        aria-label="Próximo número do PI"
                        aria-invalid={erro !== null}
                        valor={String(proximo)}
                        filtrar={(v) => v.replace(/\D/g, '')}
                        aoSalvar={salvarProximoNumero}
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
