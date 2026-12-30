import type { ComponentProps } from 'react'

import { Input } from '@/components/ui/input'
import { useRascunho } from '@/hooks/use-rascunho'
import { cn } from '@/lib/utils'

export type InputSalvavelProps = Omit<
  ComponentProps<typeof Input>,
  'value' | 'defaultValue' | 'onChange' | 'onBlur'
> & {
  valor: string
  aoSalvar: (valor: string) => Promise<boolean>
  /** Ajusta o texto digitado (ex.: só dígitos). */
  filtrar?: (valor: string) => string
  grupo?: string
}

/** `Input` que grava ao sair do campo (ver `useRascunho`). */
export function InputSalvavel({
  valor,
  aoSalvar,
  filtrar,
  grupo,
  disabled,
  className,
  onKeyDown,
  title,
  ...props
}: InputSalvavelProps) {
  const campo = useRascunho(valor, aoSalvar, { desativado: disabled, grupo })

  return (
    <Input
      {...props}
      disabled={disabled}
      value={campo.valor}
      onChange={(e) => campo.mudar(filtrar ? filtrar(e.target.value) : e.target.value)}
      onBlur={campo.confirmar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') campo.confirmar()
        onKeyDown?.(e)
      }}
      aria-invalid={campo.falhou || props['aria-invalid'] || undefined}
      title={campo.falhou ? 'Não salvo' : title}
      className={cn(className, campo.falhou && 'border-destructive text-destructive')}
    />
  )
}
