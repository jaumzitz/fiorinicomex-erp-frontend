import { InputSalvavel } from '@/components/InputSalvavel'
import { Label } from '@/components/ui/label'

export function Campo({
  id,
  label,
  value,
  onSave,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onSave: (value: string) => Promise<boolean>
  placeholder?: string
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <InputSalvavel id={id} valor={value} placeholder={placeholder} aoSalvar={onSave} />
    </div>
  )
}
